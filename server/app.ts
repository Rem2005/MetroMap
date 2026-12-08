import crypto from 'crypto';
import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { LRUCache } from 'lru-cache';
import path from 'path';
import type { VisionLocalizer } from './ai/visionLocalizer';
import { createNavigateHandler } from './gemini';
import { logger } from './infrastructure/logger';
import type { RouteCache } from './navigationService';

export interface AppOptions {
  localizer?: VisionLocalizer;
  cacheMaxKeys?: number;
  cacheTtlMs?: number;
  rateLimitPerMinute?: number;
}

export function createBoundedCache(max = 500, ttl = 3_600_000): RouteCache {
  const lru = new LRUCache<string, Record<string, unknown>>({ max, ttl });
  return {
    get: <T>(key: string) => lru.get(key) as T | undefined,
    set: <T>(key: string, value: T) => lru.set(key, value as Record<string, unknown>),
  };
}

export function createApp(options: AppOptions = {}) {
  const app = express();
  const clientDist = path.join(__dirname, '../../client/dist');
  const routeCache = createBoundedCache(
    options.cacheMaxKeys ?? 500,
    options.cacheTtlMs ?? 3_600_000,
  );
  const aiConfigured = options.localizer
    ? options.localizer.isConfigured
    : Boolean(process.env.GEMINI_API_KEY);

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(express.json({ limit: '2mb' }));

  app.use('/api', (req, res, next) => {
    const requestId = req.header('x-request-id') || crypto.randomUUID();
    res.locals.requestId = requestId;
    res.setHeader('x-request-id', requestId);
    const start = Date.now();
    res.on('finish', () => {
      logger.info(
        {
          requestId,
          method: req.method,
          path: req.originalUrl,
          statusCode: res.statusCode,
          latencyMs: Date.now() - start,
        },
        'API request completed',
      );
    });
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', aiConfigured });
  });

  const navigateLimiter = rateLimit({
    windowMs: 60_000,
    limit: options.rateLimitPerMinute ?? 15,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many navigation requests. Please try again shortly.' },
  });

  app.post('/api/navigate', navigateLimiter, createNavigateHandler(routeCache, options.localizer));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found' });
  });

  app.use(
    express.static(clientDist, {
      setHeaders: (res, filePath) => {
        const fileName = path.basename(filePath);
        if (
          fileName === 'index.html' ||
          fileName === 'sw.js' ||
          fileName === 'registerSW.js' ||
          fileName.startsWith('workbox-')
        ) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    }),
  );

  app.get('*', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.sendFile(path.join(clientDist, 'index.html'));
  });

  return app;
}
