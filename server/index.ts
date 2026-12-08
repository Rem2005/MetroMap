import { createApp } from './app';
import { logger } from './infrastructure/logger';

const app = createApp();
const port = process.env.PORT || 8080;

const server = app.listen(port, () => {
  logger.info({ port }, 'MetroMap server listening');
});

function shutdown(signal: string) {
  logger.info({ signal }, 'Shutdown signal received; closing HTTP server');
  const forceTimer = setTimeout(() => {
    logger.error('Graceful shutdown timed out; forcing exit');
    process.exit(1);
  }, 10_000);
  forceTimer.unref();

  server.close((err) => {
    clearTimeout(forceTimer);
    if (err) {
      logger.error({ err }, 'Error closing HTTP server');
      process.exit(1);
    }
    logger.info('HTTP server closed cleanly');
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
