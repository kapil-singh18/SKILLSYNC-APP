import axios from 'axios';
import config from '../lib/config';

let getAccessToken = () => null;
let onUnauthorized = null;

/**
 * Registers a token getter from the auth store.
 * @param {() => string | null | undefined} getter
 */
export function registerAuthTokenGetter(getter) {
  getAccessToken = typeof getter === 'function' ? getter : () => null;
}

/**
 * Registers a handler invoked when a protected/non-auth request receives 401.
 * @param {(url: string) => void} handler
 */
export function registerUnauthorizedHandler(handler) {
  onUnauthorized = typeof handler === 'function' ? handler : null;
}

const PUBLIC_AUTH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/verify-email',
  '/auth/resend-verification',
  '/auth/forgot-password',
  '/auth/reset-password',
];

export class ApiClientError extends Error {
  constructor({
    message,
    code = 'REQUEST_FAILED',
    status = 0,
    details = undefined,
    isNetworkError = false,
  }) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.status = status;
    this.details = details;
    this.isNetworkError = isNetworkError;
  }
}

export function normalizeApiError(error) {
  if (error instanceof ApiClientError) {
    return error;
  }

  if (axios.isAxiosError(error)) {
    const response = error.response;
    if (!response) {
      return new ApiClientError({
        message: 'Unable to reach the server. Please check your connection.',
        code: 'NETWORK_ERROR',
        status: 0,
        isNetworkError: true,
      });
    }

    const envelopeError = response.data?.error;
    return new ApiClientError({
      message:
        envelopeError?.message ||
        error.message ||
        'Request failed. Please try again.',
      code: envelopeError?.code || 'API_ERROR',
      status: response.status,
      details: envelopeError?.details,
      isNetworkError: false,
    });
  }

  return new ApiClientError({
    message: error?.message || 'An unexpected error occurred.',
    code: 'UNKNOWN_ERROR',
    status: 0,
  });
}

const http = axios.create({
  baseURL: config.apiUrl,
  withCredentials: true,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

http.interceptors.request.use(
  (requestConfig) => {
    const token = getAccessToken();
    if (token) {
      requestConfig.headers.Authorization = `Bearer ${token}`;
    }
    return requestConfig;
  },
  (error) => Promise.reject(normalizeApiError(error)),
);

http.interceptors.response.use(
  (response) => response,
  (error) => {
    const normalized = normalizeApiError(error);
    const reqUrl = String(error?.config?.url || '');
    const isPublicAuth = PUBLIC_AUTH_PATHS.some((path) => reqUrl.includes(path));

    if (
      normalized.status === 401 &&
      !isPublicAuth &&
      !reqUrl.includes('/auth/me')
    ) {
      onUnauthorized?.(reqUrl);
    }

    return Promise.reject(normalized);
  },
);

export default http;
