import multer from 'multer';
import AppError from '../utils/AppError.js';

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
