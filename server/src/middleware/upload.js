import path from 'node:path';
import { fileTypeFromBuffer } from 'file-type';
import multer from 'multer';
import {
  ALLOWED_RESUME_MIME_TYPES,
  RESUME_MAX_FILE_BYTES,
  RESUME_MIME_BY_EXT,
} from '../config/resumes.js';
import AppError from '../utils/AppError.js';
import { sanitizeText } from '../utils/sanitize.js';

export const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB
export const ALLOWED_AVATAR_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_AVATAR_BYTES,
    files: 1,
  },
});

const singleAvatar = upload.single('avatar');

const resumeUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: RESUME_MAX_FILE_BYTES,
    files: 1,
  },
});

const singleResume = resumeUpload.single('resume');

/**
 * Inspects file header magic bytes to verify the buffer genuinely contains
 * JPEG, PNG, or WebP image data rather than trusting client-supplied headers.
 *
 * @param {Buffer} buffer
 * @returns {'image/jpeg' | 'image/png' | 'image/webp' | null}
 */
export function detectImageMimeType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

export function sanitizeResumeFileName(rawName) {
  if (typeof rawName !== 'string' || !rawName.trim()) {
    return 'resume';
  }
  const withoutUnixDir = rawName.split('/').pop() || '';
  const baseName = withoutUnixDir.split('\\').pop() || '';
  const cleaned = sanitizeText(baseName).replace(/[/\\:*?"<>|]/g, '_');
  const sliced = cleaned.slice(0, 120).trim();
  return sliced || 'resume';
}

export function uploadAvatarMiddleware(req, res, next) {
  singleAvatar(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return next(
            new AppError(
              'Avatar file size must be 2 MB or less',
              422,
              'FILE_TOO_LARGE',
              [{ location: 'body', field: 'avatar', message: 'Max file size is 2 MB' }],
            ),
          );
        }
        return next(
          new AppError(
            err.message || 'Invalid file upload',
            422,
            'VALIDATION_ERROR',
          ),
        );
      }
      return next(err);
    }

    if (!req.file || !req.file.buffer) {
      return next(
        new AppError(
          'Please upload an avatar image file (JPEG, PNG, or WebP)',
          422,
          'VALIDATION_ERROR',
          [{ location: 'body', field: 'avatar', message: 'Image file is required' }],
        ),
      );
    }

    if (!ALLOWED_AVATAR_MIME_TYPES.has(req.file.mimetype)) {
      return next(
        new AppError(
          'Only JPEG, PNG, and WebP images are allowed',
          422,
          'INVALID_IMAGE_FILE',
          [
            {
              location: 'body',
              field: 'avatar',
              message: 'Only JPEG, PNG, and WebP images are allowed',
            },
          ],
        ),
      );
    }

    const detectedType = detectImageMimeType(req.file.buffer);
    if (!detectedType || detectedType !== req.file.mimetype) {
      return next(
        new AppError(
          'Uploaded file contents do not match a valid JPEG, PNG, or WebP image',
          422,
          'INVALID_IMAGE_FILE',
          [
            {
              location: 'body',
              field: 'avatar',
              message: 'File signature does not match declared image type',
            },
          ],
        ),
      );
    }

    return next();
  });
}

export function uploadResumeMiddleware(req, res, next) {
  singleResume(req, res, async (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return next(
            new AppError(
              'Resume file size must be 5 MB or less',
              422,
              'FILE_TOO_LARGE',
              [{ location: 'body', field: 'resume', message: 'Max file size is 5 MB' }],
            ),
          );
        }
        return next(
          new AppError(
            err.message || 'Invalid resume upload',
            422,
            'VALIDATION_ERROR',
          ),
        );
      }
      return next(err);
    }

    if (!req.file || !Buffer.isBuffer(req.file.buffer) || req.file.buffer.length === 0) {
      return next(
        new AppError(
          'Please upload a PDF or DOCX resume file',
          422,
          'VALIDATION_ERROR',
          [{ location: 'body', field: 'resume', message: 'Resume file is required' }],
        ),
      );
    }

    const cleanFileName = sanitizeResumeFileName(req.file.originalname);
    const ext = path.extname(cleanFileName).toLowerCase().replace(/^\./, '');
    const expectedMime = RESUME_MIME_BY_EXT[ext];

    if (!expectedMime) {
      return next(
        new AppError(
          'Only PDF (.pdf) and DOCX (.docx) files are supported. Legacy .doc files are not accepted.',
          422,
          'INVALID_RESUME_FILE',
          [{ location: 'body', field: 'resume', message: 'File extension must be .pdf or .docx' }],
        ),
      );
    }

    if (!ALLOWED_RESUME_MIME_TYPES.has(req.file.mimetype) || req.file.mimetype !== expectedMime) {
      return next(
        new AppError(
          'Uploaded file MIME type does not match a valid PDF or DOCX resume',
          422,
          'INVALID_RESUME_FILE',
          [{ location: 'body', field: 'resume', message: 'Declared MIME type must match .pdf or .docx' }],
        ),
      );
    }

    try {
      const detected = await fileTypeFromBuffer(req.file.buffer);
      if (!detected || detected.ext !== ext || detected.mime !== expectedMime) {
        return next(
          new AppError(
            'Uploaded file contents do not match the declared PDF or DOCX file type',
            422,
            'INVALID_RESUME_FILE',
            [
              {
                location: 'body',
                field: 'resume',
                message: 'File signature does not match declared file type',
              },
            ],
          ),
        );
      }

      req.resumeFile = {
        buffer: req.file.buffer,
        originalName: cleanFileName,
        ext,
        mimeType: expectedMime,
        sizeBytes: req.file.size || req.file.buffer.length,
      };
      return next();
    } catch {
      return next(
        new AppError(
          'Could not verify uploaded file type',
          422,
          'INVALID_RESUME_FILE',
        ),
      );
    }
  });
}
