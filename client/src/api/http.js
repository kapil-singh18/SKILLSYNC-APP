import axios from 'axios';
import config from '../lib/config';

let getAccessToken = () => null;

/**
 * Registers a token getter from the auth store (wired in Module 2).
 * @param {() => string | null | undefined} getter
 */
export function registerAuthTokenGetter(getter) {
  getAccessToken = typeof getter === 'function' ? getter : () => null;
}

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
  (error) => Promise.reject(normalizeApiError(error)),
);

export default http;
