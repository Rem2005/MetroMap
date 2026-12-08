import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { LRUCache } from 'lru-cache';
import path from 'path';
import type { VisionLocalizer } from './ai/visionLocalizer';
import { createNavigateHandler } from './gemini';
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

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  const navigateLimiter = rateLimit({
    windowMs: 60_000,
    limit: options.rateLimitPerMinute ?? 15,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many navigation requests. Please try again shortly.' },
  });

  app.post('/api/navigate', navigateLimiter, createNavigateHandler(routeCache, options.localizer));

  app.use(express.static(clientDist));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });

  return app;
}
