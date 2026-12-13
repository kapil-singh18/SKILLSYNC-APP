import { io } from 'socket.io-client';
import config from './config';

let socketInstance = null;
let getToken = () => null;

export function registerSocketTokenGetter(getter) {
  getToken = typeof getter === 'function' ? getter : () => null;
}

/**
 * Derives the Socket.io server origin from VITE_API_URL:
 * - Relative "/api" -> window.location.origin (Vite dev/preview proxies /socket.io)
 * - Absolute URL -> strip trailing "/api" path so Socket.io connects to server root
 */
export function resolveSocketOrigin() {
  const apiUrl = config.apiUrl;
  if (apiUrl.startsWith('/')) {
    return window.location.origin;
  }

  const parsed = new URL(apiUrl);
  const cleanPath = parsed.pathname.replace(/\/api\/?$/i, '');
  return `${parsed.origin}${cleanPath === '/' ? '' : cleanPath}`;
}

export function isSocketAuthErrorMessage(message = '') {
  return /^(UNAUTHORIZED|TOKEN_EXPIRED|INVALID_TOKEN|TOKEN_REVOKED|ACCOUNT_DISABLED|EMAIL_NOT_VERIFIED)\b/.test(
    String(message),
  );
}

export function getSocket() {
  const token = getToken();
  if (!token) {
    return null;
  }

  if (socketInstance) {
    if (!socketInstance.connected && !socketInstance.active) {
      socketInstance.connect();
    }
    return socketInstance;
  }

  socketInstance = io(resolveSocketOrigin(), {
    autoConnect: true,
    withCredentials: true,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
    randomizationFactor: 0.4,
    auth: (cb) => {
      cb({ token: getToken() || '' });
    },
  });

  return socketInstance;
}

export function disconnectSocket() {
  if (!socketInstance) return;
  socketInstance.removeAllListeners();
  socketInstance.disconnect();
  socketInstance = null;
}

export function emitWithAck(event, payload, timeoutMs = 8000) {
  const socket = getSocket();
  if (!socket || !socket.connected) {
    const err = new Error('Not connected to chat server.');
    err.code = 'OFFLINE';
    return Promise.reject(err);
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      const err = new Error('Request timed out. Please retry.');
      err.code = 'ACK_TIMEOUT';
      reject(err);
    }, timeoutMs);

    socket.emit(event, payload, (response) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);

      if (response?.ok) {
        resolve(response.data);
        return;
      }

      const err = new Error(
        response?.error?.message || 'Unable to complete chat action.',
      );
      err.code = response?.error?.code || 'SOCKET_ERROR';
      reject(err);
    });
  });
}
