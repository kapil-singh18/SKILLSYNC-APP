import app from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import config from './config/env.js';
import logger from './config/logger.js';
import { ensureSkillsBootstrapped } from './services/bootstrapService.js';

let server;
let isShuttingDown = false;

async function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info({ signal }, 'Shutdown signal received, closing server');

  const forceExitTimer = setTimeout(() => {
    logger.error('Graceful shutdown timed out, forcing exit');
    process.exit(1);
  }, 10000);
  forceExitTimer.unref();

  try {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
      logger.info('HTTP server closed');
    }

    await disconnectDB();
    logger.info('Database connection closed');
    process.exit(0);
  } catch (err) {
    logger.error({ err }, 'Error during graceful shutdown');
    process.exit(1);
  }
}

async function start() {
  try {
    await connectDB();
    await ensureSkillsBootstrapped();

    server = app.listen(config.PORT, () => {
      logger.info(
        { port: config.PORT, env: config.NODE_ENV },
        `SkillSync API listening on port ${config.PORT}`,
      );
    });

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (err) {
    logger.fatal(
      { err },
      'Failed to start SkillSync API: unable to connect to MongoDB',
    );
    process.exit(1);
  }
}

start();
