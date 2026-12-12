import { useEffect, useRef, useState } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import { Avatar, Button } from '../ui';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_SIZE_BYTES = 2 * 1024 * 1024;

export function AvatarUploader({
  name,
  avatarUrl,
  uploading = false,
  onUpload,
  onRemove,
}) {
  const fileInputRef = useRef(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const clearPreview = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl('');
    }
  };

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setLocalError('');

    if (!ALLOWED_TYPES.has(file.type)) {
      setLocalError('Please choose a JPEG, PNG, or WebP image.');
      return;
    }

    if (file.size > MAX_SIZE_BYTES) {
      setLocalError('Image must be 2 MB or smaller.');
      return;
    }

    const nextPreview = URL.createObjectURL(file);
    clearPreview();
    setPreviewUrl(nextPreview);

    try {
      await onUpload?.(file);
      clearPreview();
    } catch (err) {
      clearPreview();
      setLocalError(err?.message || 'Could not upload avatar.');
    }
  };

  const handleRemove = async () => {
    setLocalError('');
    try {
      await onRemove?.();
    } catch (err) {
      setLocalError(err?.message || 'Could not remove avatar.');
    }
  };

  const displaySrc = previewUrl || avatarUrl;

  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-4">
      <Avatar src={displaySrc} name={name} size="xl" />

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="sr-only"
            aria-label="Choose profile photo"
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={uploading}
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            <span>{avatarUrl ? 'Change photo' : 'Upload photo'}</span>
          </Button>

          {avatarUrl && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={uploading}
              onClick={handleRemove}
              className="text-danger-text hover:bg-danger-subtle"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Remove</span>
            </Button>
          )}
        </div>

        <p className="text-xs text-muted">
          JPEG, PNG, or WebP up to 2 MB.
        </p>

        {localError && (
          <p className="text-xs text-danger-text" role="alert">
            {localError}
          </p>
        )}
      </div>
    </div>
  );
}
