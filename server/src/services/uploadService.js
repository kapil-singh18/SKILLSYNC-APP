import { v2 as cloudinary } from 'cloudinary';
import config from '../config/env.js';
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

  function ensureConfigured() {
    if (!client) {
      throw new AppError(
        'Avatar storage is not configured on this server. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.',
        503,
        'SERVICE_NOT_CONFIGURED',
      );
    }
  }

  async function uploadAvatar(buffer, userId) {
    ensureConfigured();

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
    ensureConfigured();
    if (!publicId) {
      return { deleted: false };
    }

    await client.uploader.destroy(publicId, {
      invalidate: true,
      resource_type: 'image',
    });

    return { deleted: true };
  }

  return {
    isConfigured,
    ensureConfigured,
    uploadAvatar,
    deleteAvatar,
  };
}

const defaultUploadService = createUploadService();

export default defaultUploadService;
