import config from '../../config/env.js';

const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';
const REQUEST_TIMEOUT_MS = 10000;
const MAX_RETRIES = 2;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createBrevoProvider(fetchImpl = globalThis.fetch) {
  return {
    name: 'brevo',

    async send({ to, subject, htmlContent, textContent, headers }) {
      const payload = {
        sender: {
          name: config.EMAIL_FROM_NAME,
          email: config.EMAIL_FROM_ADDRESS,
        },
        to: [
          {
            email: to.email,
            name: to.name,
          },
        ],
        subject,
        htmlContent,
        textContent,
        ...(headers && Object.keys(headers).length ? { headers } : {}),
      };

      let lastError = null;

      for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
        try {
          const response = await fetchImpl(BREVO_ENDPOINT, {
            method: 'POST',
            headers: {
              'api-key': config.BREVO_API_KEY,
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
          });

          if (response.ok) {
            const data = await response.json().catch(() => ({}));
            return {
              sent: true,
              messageId: data.messageId || null,
            };
          }

          const errorText = await response.text().catch(() => '');
          lastError = new Error(
            `Brevo API error (${response.status}): ${errorText || response.statusText}`,
          );

          // Retry only on 5xx server errors
          if (response.status >= 500 && attempt < MAX_RETRIES) {
            await sleep(300 * 3 ** attempt);
            continue;
          }

          throw lastError;
        } catch (err) {
          lastError = err;
          const isClientHttpError =
            err?.message?.startsWith('Brevo API error (4');

          if (!isClientHttpError && attempt < MAX_RETRIES) {
            await sleep(300 * 3 ** attempt);
            continue;
          }

          throw lastError;
        }
      }

      throw lastError || new Error('Brevo email delivery failed');
    },
  };
}

export default createBrevoProvider;
