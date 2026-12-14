import crypto from 'node:crypto';
import mammoth from 'mammoth';
import { PDFParse, VerbosityLevel } from 'pdf-parse';
import {
  RESUME_DOCX_MIME,
  RESUME_MAX_PDF_PAGES,
  RESUME_MAX_TEXT_CHARS,
  RESUME_MIN_TEXT_CHARS,
  RESUME_PARSE_TIMEOUT_MS,
  RESUME_PDF_MIME,
} from '../../config/resumes.js';
import AppError from '../../utils/AppError.js';

/**
 * Normalizes extracted resume text while preserving line breaks so deterministic
 * heading-based ATS checks remain accurate.
 *
 * @param {unknown} rawText
 * @returns {string}
 */
export function normalizeResumeText(rawText) {
  if (typeof rawText !== 'string') return '';
  return rawText
    .replace(/\r\n?/g, '\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, ' ')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function hashNormalizedText(normalizedText) {
  return crypto
    .createHash('sha256')
    .update(String(normalizedText || ''), 'utf8')
    .digest('hex');
}

async function defaultPdfExtractor(buffer) {
  const parser = new PDFParse({
    data: buffer,
    verbosity: VerbosityLevel.ERRORS,
    isEvalSupported: false,
  });

  try {
    const info = await parser.getInfo();
    const totalPages = Number(info?.total) || 0;

    if (totalPages > RESUME_MAX_PDF_PAGES) {
      throw new AppError(
        `PDF exceeds the ${RESUME_MAX_PDF_PAGES}-page limit. Please upload a shorter resume.`,
        422,
        'FILE_TOO_LONG',
      );
    }

    const result = await parser.getText();
    return {
      text: typeof result?.text === 'string' ? result.text : '',
      pageCount: Number(result?.total) || totalPages || 1,
    };
  } finally {
    await parser.destroy().catch(() => {});
  }
}

async function defaultDocxExtractor(buffer) {
  const result = await mammoth.extractRawText({ buffer });
  return {
    text: typeof result?.value === 'string' ? result.value : '',
    pageCount: null,
  };
}

function runWithTimeout(taskPromise, timeoutMs) {
  let timeoutId;
  const timeoutPromise = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(
        new AppError(
          'Resume parsing timed out after 20 seconds. Please upload a simpler PDF or DOCX file.',
          422,
          'PARSE_TIMEOUT',
        ),
      );
    }, timeoutMs);
  });

  return Promise.race([taskPromise, timeoutPromise]).finally(() => {
    clearTimeout(timeoutId);
  });
}

/**
 * Extracts, normalizes, validates bounds, and hashes text from a validated
 * PDF or DOCX buffer. Never executes embedded scripts or renders content.
 */
export async function parseResumeBuffer(
  buffer,
  mimeType,
  {
    timeoutMs = RESUME_PARSE_TIMEOUT_MS,
    pdfExtractor = defaultPdfExtractor,
    docxExtractor = defaultDocxExtractor,
  } = {},
) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new AppError(
      'Uploaded resume file is empty',
      422,
      'TEXT_TOO_SHORT',
    );
  }

  let extracted;
  try {
    const parseTask =
      mimeType === RESUME_PDF_MIME
        ? pdfExtractor(buffer)
        : mimeType === RESUME_DOCX_MIME
          ? docxExtractor(buffer)
          : Promise.reject(
              new AppError(
                'Unsupported resume file type',
                422,
                'INVALID_RESUME_FILE',
              ),
            );

    extracted = await runWithTimeout(parseTask, timeoutMs);
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError(
      'Could not extract text from this file. Make sure it is a valid, unencrypted PDF or DOCX document.',
      422,
      'RESUME_PARSE_FAILED',
    );
  }

  const pageCount =
    mimeType === RESUME_PDF_MIME ? extracted?.pageCount ?? null : null;

  if (
    mimeType === RESUME_PDF_MIME &&
    typeof pageCount === 'number' &&
    pageCount > RESUME_MAX_PDF_PAGES
  ) {
    throw new AppError(
      `PDF exceeds the ${RESUME_MAX_PDF_PAGES}-page limit. Please upload a shorter resume.`,
      422,
      'FILE_TOO_LONG',
    );
  }

  const normalizedText = normalizeResumeText(extracted?.text || '');
  const textLength = normalizedText.length;

  if (textLength < RESUME_MIN_TEXT_CHARS) {
    throw new AppError(
      `Could not extract enough readable text (found ${textLength} characters; minimum is ${RESUME_MIN_TEXT_CHARS}). If this is a scanned or image-only PDF, OCR is not supported—please upload a text-based PDF or DOCX.`,
      422,
      'TEXT_TOO_SHORT',
    );
  }

  if (textLength > RESUME_MAX_TEXT_CHARS) {
    throw new AppError(
      `Extracted resume text exceeds the ${RESUME_MAX_TEXT_CHARS.toLocaleString()}-character limit. Please upload a more concise resume.`,
      422,
      'FILE_TOO_LONG',
    );
  }

  const textHash = hashNormalizedText(normalizedText);

  return {
    text: normalizedText,
    textHash,
    textLength,
    pageCount,
  };
}
