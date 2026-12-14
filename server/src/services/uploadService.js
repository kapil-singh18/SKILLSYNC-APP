import crypto from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import config from '../config/env.js';
import {
  RESUME_MAX_FILE_BYTES,
  RESUME_PARSE_TIMEOUT_MS,
  RESUME_SIGNED_URL_TTL_SECONDS,
} from '../config/resumes.js';
import AppError from '../utils/AppError.js';

function configureCloudinaryClient() {
  if (!config.isCloudinaryConfigured) {
    return null;
  }

  cloudinary.config({
    cloud_name: config.CLOUDINARY_CLOUD_NAME,
    api_key: config.CLOUDINARY_API_KEY,
    api_secret: config.CLOUDINARY_API_SECRET,
    secure: true,
  });

  return cloudinary;
}

export function createUploadService(customClient = null) {
  const client = customClient || configureCloudinaryClient();

  function isConfigured() {
    return Boolean(client);
  }

  function ensureConfigured(purpose = 'File storage') {
    if (!client) {
      throw new AppError(
        `${purpose} is not configured on this server. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.`,
        503,
        'SERVICE_NOT_CONFIGURED',
      );
    }
  }

  async function uploadAvatar(buffer, userId) {
    ensureConfigured('Avatar storage');

    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      throw new AppError('Invalid image buffer', 422, 'INVALID_IMAGE_FILE');
    }

    return new Promise((resolve, reject) => {
      const stream = client.uploader.upload_stream(
        {
          folder: 'skillsync/avatars',
          public_id: String(userId),
          overwrite: true,
          invalidate: true,
          resource_type: 'image',
          transformation: [
            { width: 512, height: 512, crop: 'fill', gravity: 'face' },
            { quality: 'auto', fetch_format: 'auto' },
          ],
        },
        (err, result) => {
          if (err || !result?.secure_url || !result?.public_id) {
            return reject(
              new AppError(
                'Failed to upload avatar image',
                502,
                'UPLOAD_FAILED',
              ),
            );
          }
          return resolve({
            url: result.secure_url,
            publicId: result.public_id,
          });
        },
      );

      stream.end(buffer);
    });
  }

  async function deleteAvatar(publicId) {
    ensureConfigured('Avatar storage');
    if (!publicId) {
      return { deleted: false };
    }

    await client.uploader.destroy(publicId, {
      invalidate: true,
      resource_type: 'image',
    });

    return { deleted: true };
  }

  async function uploadResume(buffer, ext = 'pdf') {
    ensureConfigured('Resume storage');

    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      throw new AppError('Invalid resume buffer', 422, 'INVALID_RESUME_FILE');
    }

    const safeExt = ext === 'docx' ? 'docx' : 'pdf';
    const randomId = `${crypto.randomBytes(16).toString('hex')}.${safeExt}`;

    return new Promise((resolve, reject) => {
      const stream = client.uploader.upload_stream(
        {
          folder: 'skillsync/resumes',
          public_id: randomId,
          overwrite: false,
          resource_type: 'raw',
          type: 'authenticated',
        },
        (err, result) => {
          if (err || !result?.public_id) {
            return reject(
              new AppError(
                'Failed to store resume file',
                502,
                'UPLOAD_FAILED',
              ),
            );
          }
          return resolve({
            publicId: result.public_id,
            // Never store or expose a permanent public URL for authenticated resumes
            url: '',
          });
        },
      );

      stream.end(buffer);
    });
  }

  function generateResumeSignedUrl(
    publicId,
    ttlSeconds = RESUME_SIGNED_URL_TTL_SECONDS,
  ) {
    ensureConfigured('Resume storage');

    if (!publicId) {
      throw new AppError('Resume file is missing', 404, 'RESUME_NOT_FOUND');
    }

    const nowSeconds = Math.floor(Date.now() / 1000);
    const expiresAtEpoch = nowSeconds + ttlSeconds;
    const expiresAt = new Date(expiresAtEpoch * 1000).toISOString();

    const url = client.utils.private_download_url(publicId, '', {
      resource_type: 'raw',
      type: 'authenticated',
      expires_at: expiresAtEpoch,
    });

    return {
      url,
      expiresAt,
    };
  }

  async function downloadResumeBuffer(publicId) {
    ensureConfigured('Resume storage');

    if (typeof client.downloadResumeBuffer === 'function') {
      const mocked = await client.downloadResumeBuffer(publicId);
      if (!Buffer.isBuffer(mocked) || mocked.length === 0) {
        throw new AppError(
          'Stored resume file could not be retrieved',
          502,
          'RESUME_STORAGE_ERROR',
        );
      }
      return mocked;
    }

    const { url } = generateResumeSignedUrl(publicId, RESUME_SIGNED_URL_TTL_SECONDS);
    const controller = new AbortController();
    const timeoutId = setTimeout(
      () => controller.abort(),
      RESUME_PARSE_TIMEOUT_MS,
    );

    try {
      const response = await globalThis.fetch(url, {
        method: 'GET',
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new AppError(
          'Stored resume file could not be retrieved',
          502,
          'RESUME_STORAGE_ERROR',
        );
      }

      const arrayBuf = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      if (buffer.length === 0 || buffer.length > RESUME_MAX_FILE_BYTES) {
        throw new AppError(
          'Stored resume file is invalid or exceeds size limit',
          502,
          'RESUME_STORAGE_ERROR',
        );
      }
      return buffer;
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(
        'Stored resume file could not be retrieved',
        502,
        'RESUME_STORAGE_ERROR',
      );
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async function deleteResume(publicId) {
    ensureConfigured('Resume storage');
    if (!publicId) {
      return { deleted: false };
    }

    await client.uploader.destroy(publicId, {
      invalidate: true,
      resource_type: 'raw',
      type: 'authenticated',
    });

    return { deleted: true };
  }

  return {
    isConfigured,
    ensureConfigured,
    uploadAvatar,
    deleteAvatar,
    uploadResume,
    generateResumeSignedUrl,
    downloadResumeBuffer,
    deleteResume,
  };
}

const defaultUploadService = createUploadService();

export default defaultUploadService;
