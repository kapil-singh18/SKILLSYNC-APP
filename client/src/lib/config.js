const apiUrl = import.meta.env.VITE_API_URL;

if (!apiUrl || typeof apiUrl !== 'string' || apiUrl.trim().length === 0) {
  throw new Error(
    'Missing required environment variable: VITE_API_URL. Define it in client/.env (see client/.env.example).',
  );
}

export const config = Object.freeze({
  apiUrl: apiUrl.trim().replace(/\/+$/, ''),
});

export default config;
