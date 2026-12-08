import pino from 'pino';

export const logger = pino({
  level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === 'test' ? 'silent' : 'info'),
  base: { service: 'metromap-server' },
  redact: {
    paths: ['req.headers.authorization', 'req.body.imageBase64'],
    censor: '[REDACTED]',
  },
});
