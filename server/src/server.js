import http from 'http';
import app from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import config from './config/env.js';
import logger from './config/logger.js';
import { ensureSkillsBootstrapped } from './services/bootstrapService.js';
import { defaultSweeper } from './services/notifications/sweeper.js';
import { closeSocketServer, initSocketServer } from './socket/index.js';
import { createGracefulShutdown } from './utils/shutdown.js';

let server;
let io;
let shutdownHandler;

async function start() {
  try {
    await connectDB();
    await ensureSkillsBootstrapped();

    server = http.createServer(app);
    io = initSocketServer(server);

    shutdownHandler = createGracefulShutdown({
      server,
      io,
      sweeper: defaultSweeper,
      disconnect: disconnectDB,
      closeSockets: closeSocketServer,
      exit: (code) => process.exit(code),
      log: logger,
    });

    process.on('SIGTERM', () => shutdownHandler('SIGTERM'));
    process.on('SIGINT', () => shutdownHandler('SIGINT'));
    process.on('unhandledRejection', (reason) => {
      const err =
        reason instanceof Error
          ? reason
          : new Error(String(reason || 'Unhandled promise rejection'));
      shutdownHandler('unhandledRejection', err);
    });
    process.on('uncaughtException', (err) => {
      shutdownHandler('uncaughtException', err);
    });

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
  } catch (err) {
    logger.fatal(
      { err },
      'Failed to start SkillSync API: unable to connect to MongoDB',
    );
    process.exit(1);
  }
}

start();
