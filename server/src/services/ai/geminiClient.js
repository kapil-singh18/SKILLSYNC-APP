import config from '../../config/env.js';
import logger from '../../config/logger.js';
import AppError from '../../utils/AppError.js';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const MAX_RETRIES = 2;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Extracts valid JSON text from a model response that may include
 * markdown code fences or surrounding prose.
 *
 * @param {string} rawText
 * @returns {string}
 */
export function extractJsonText(rawText) {
  if (typeof rawText !== 'string') {
    throw new Error('Empty model response');
  }

  let text = rawText.trim();

  // Strip fenced blocks such as ```json ... ``` or ``` ... ```
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenceMatch && fenceMatch[1]) {
    text = fenceMatch[1].trim();
  }

  const firstObj = text.indexOf('{');
  const firstArr = text.indexOf('[');

  let startIdx = -1;
  let closeChar = '';

  if (firstObj !== -1 && (firstArr === -1 || firstObj < firstArr)) {
    startIdx = firstObj;
    closeChar = '}';
  } else if (firstArr !== -1) {
    startIdx = firstArr;
    closeChar = ']';
  }

  if (startIdx !== -1) {
    const endIdx = text.lastIndexOf(closeChar);
    if (endIdx > startIdx) {
      text = text.slice(startIdx, endIdx + 1);
    }
  }

  return text;
}

function isRetryableStatus(status) {
  return status === 429 || (status >= 500 && status <= 599);
}

/**
 * Creates a reusable server-side Gemini REST client.
 */
export function createGeminiClient({
  apiKey = config.GEMINI_API_KEY,
  model = config.GEMINI_MODEL,
  timeoutMs = config.GEMINI_TIMEOUT_MS,
  fetchImpl = globalThis.fetch,
  retryBaseDelayMs = 400,
} = {}) {
  function isConfigured() {
    return Boolean(apiKey);
  }

  function ensureConfigured() {
    if (!apiKey) {
      throw new AppError(
        'AI assessment generation is not configured on this server. Set GEMINI_API_KEY.',
        503,
        'SERVICE_NOT_CONFIGURED',
      );
    }
  }

  async function generateJson({
    system,
    prompt,
    schema,
    zodSchema,
    temperature = 0.7,
  }) {
    ensureConfigured();

    const startedAt = Date.now();
    const endpoint = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`;

    const requestBody = {
      contents: [
        {
          role: 'user',
          parts: [{ text: prompt }],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        ...(schema ? { responseSchema: schema } : {}),
        ...(typeof temperature === 'number' ? { temperature } : {}),
      },
    };

    if (system) {
      requestBody.systemInstruction = {
        parts: [{ text: system }],
      };
    }

    let lastStatus = null;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      const attemptsMade = attempt + 1;
      const controller = new AbortController();
      const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await fetchImpl(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify(requestBody),
          signal: controller.signal,
        });

        clearTimeout(timeoutHandle);
        lastStatus = response.status;

        if (!response.ok) {
          if (isRetryableStatus(response.status) && attempt < MAX_RETRIES) {
            await sleep(retryBaseDelayMs * 2 ** attempt);
            continue;
          }

          logger.warn(
            {
              model,
              latencyMs: Date.now() - startedAt,
              outcome: 'http_error',
              statusCode: response.status,
              attempts: attemptsMade,
            },
            'Gemini request failed',
          );

          throw new AppError(
            'AI service is temporarily unavailable. Please try again shortly.',
            503,
            'AI_UNAVAILABLE',
          );
        }

        const payload = await response.json();
        const candidateParts =
          payload?.candidates?.[0]?.content?.parts || [];
        const rawText = candidateParts
          .map((part) => (typeof part?.text === 'string' ? part.text : ''))
          .join('');

        const jsonText = extractJsonText(rawText);
        const parsed = JSON.parse(jsonText);

        let validated = parsed;
        if (zodSchema) {
          const check = zodSchema.safeParse(parsed);
          if (!check.success) {
            logger.warn(
              {
                model,
                latencyMs: Date.now() - startedAt,
                outcome: 'schema_validation_failed',
                attempts: attemptsMade,
              },
              'Gemini JSON failed schema validation',
            );
            throw new AppError(
              'AI service returned an unusable response. Please try again.',
              503,
              'AI_UNAVAILABLE',
            );
          }
          validated = check.data;
        }

        logger.info(
          {
            model,
            latencyMs: Date.now() - startedAt,
            outcome: 'success',
            attempts: attemptsMade,
          },
          'Gemini JSON generation succeeded',
        );

        return validated;
      } catch (err) {
        clearTimeout(timeoutHandle);

        if (err instanceof AppError) {
          throw err;
        }

        const isSyntax = err instanceof SyntaxError;
        if (!isSyntax && attempt < MAX_RETRIES) {
          await sleep(retryBaseDelayMs * 2 ** attempt);
          continue;
        }

        logger.warn(
          {
            model,
            latencyMs: Date.now() - startedAt,
            outcome: isSyntax
              ? 'invalid_json'
              : err?.name === 'AbortError'
                ? 'timeout'
                : 'network_error',
            statusCode: lastStatus,
            attempts: attemptsMade,
          },
          'Gemini request failed',
        );

        throw new AppError(
          'AI service is temporarily unavailable. Please try again shortly.',
          503,
          'AI_UNAVAILABLE',
        );
      }
    }

    throw new AppError(
      'AI service is temporarily unavailable. Please try again shortly.',
      503,
      'AI_UNAVAILABLE',
    );
  }

  return {
    model,
    isConfigured,
    ensureConfigured,
    generateJson,
  };
}

const defaultGeminiClient = createGeminiClient();

export default defaultGeminiClient;
