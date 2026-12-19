import logger from '../config/logger.js';

export function createGracefulShutdown({
  server = null,
  io = null,
  sweeper = null,
  disconnect = async () => {},
  closeSockets = async () => {},
  exit = (code) => process.exit(code),
  timeoutMs = 10000,
  log = logger,
} = {}) {
  let isShuttingDown = false;

  return async function shutdown(signal, fatalErr = null) {
    if (isShuttingDown) return;
    isShuttingDown = true;

    if (fatalErr) {
      log.fatal(
        { err: fatalErr, signal },
        `Fatal ${signal}; starting graceful shutdown`,
      );
    } else {
      log.info({ signal }, 'Shutdown signal received, closing server');
    }

    const forceExitTimer = setTimeout(() => {
      log.error('Graceful shutdown timed out, forcing exit');
      exit(1);
    }, timeoutMs);
    if (typeof forceExitTimer.unref === 'function') {
      forceExitTimer.unref();
    }

    try {
      if (sweeper && typeof sweeper.stop === 'function') {
        sweeper.stop();
      }

      if (io) {
        await closeSockets(io);
        log.info('Socket.io server closed');
      }

      if (server) {
        await new Promise((resolve, reject) => {
          server.close((err) => (err ? reject(err) : resolve()));
        });
        log.info('HTTP server closed');
      }

      await disconnect();
      log.info('Database connection closed');
      clearTimeout(forceExitTimer);
      exit(fatalErr ? 1 : 0);
    } catch (err) {
      clearTimeout(forceExitTimer);
      log.error({ err }, 'Error during graceful shutdown');
      exit(1);
    }
  };
}
