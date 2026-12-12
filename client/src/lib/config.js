const rawApiUrl = import.meta.env.VITE_API_URL;

if (!rawApiUrl || typeof rawApiUrl !== 'string' || rawApiUrl.trim().length === 0) {
  throw new Error(
    'Missing required environment variable: VITE_API_URL. Define it in client/.env (see client/.env.example).',
  );
}

const trimmed = rawApiUrl.trim();
const isValidRelativePath = trimmed.startsWith('/') && !trimmed.startsWith('//');

let isValidAbsoluteUrl = false;
if (!isValidRelativePath) {
  try {
    const parsed = new URL(trimmed);
    isValidAbsoluteUrl =
      parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    isValidAbsoluteUrl = false;
  }
}

if (!isValidRelativePath && !isValidAbsoluteUrl) {
  throw new Error(
    `Invalid VITE_API_URL "${trimmed}". Expected an http(s) URL or a path starting with "/".`,
  );
}

export const config = Object.freeze({
  apiUrl: trimmed === '/' ? '/' : trimmed.replace(/\/+$/, ''),
});

export default config;
