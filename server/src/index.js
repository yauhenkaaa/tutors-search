import { createApp } from './app.js';
import { config } from './config.js';
import { logger } from './logger.js';

const { httpServer } = await createApp();
httpServer.listen(config.port, () => {
  logger.info({ port: config.port }, 'API listening');
});
