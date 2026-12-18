import http from 'http';
import app from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import config from './config/env.js';
import logger from './config/logger.js';
import { ensureSkillsBootstrapped } from './services/bootstrapService.js';
import { defaultSweeper } from './services/notifications/sweeper.js';
import { closeSocketServer, initSocketServer } from './socket/index.js';

let server;
let io;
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
    defaultSweeper.stop();

    if (io) {
      await closeSocketServer(io);
      logger.info('Socket.io server closed');
    }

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

    server = http.createServer(app);
    io = initSocketServer(server);

    server.listen(config.PORT, () => {
      defaultSweeper.runOnce().catch((err) => {
        logger.error({ err }, 'Initial catch-up sweeper tick failed');
      });
      defaultSweeper.start();
      logger.info(
        { port: config.PORT, env: config.NODE_ENV },
        `SkillSync API and Socket.io listening on port ${config.PORT}`,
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
