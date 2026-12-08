import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../app';
import type { VisionLocalizer } from '../ai/visionLocalizer';

describe('Express API Integration Tests', () => {
  it('GET /api/health returns 200 ok with aiConfigured flag and Helmet security headers', async () => {
    const app = createApp({
      localizer: { isConfigured: false, localize: vi.fn() },
    });
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.aiConfigured).toBe(false);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-request-id']).toBeTruthy();
  });

  it('GET /api/unknown returns 404 JSON instead of SPA index.html', async () => {
    const app = createApp({
      localizer: { isConfigured: false, localize: vi.fn() },
    });
    const res = await request(app).get('/api/unknown');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('API route not found');
  });

  it('POST /api/navigate returns 400 on invalid destination or spoofed image', async () => {
    const app = createApp({
      localizer: { isConfigured: true, localize: vi.fn() },
    });

    const badDest = await request(app)
      .post('/api/navigate')
      .send({ destination: 'not-a-real-station' });
    expect(badDest.status).toBe(400);

    const badImg = await request(app)
      .post('/api/navigate')
      .send({
        destination: 'swargate',
        imageBase64: Buffer.from('<script>alert(1)</script>').toString('base64'),
      });
    expect(badImg.status).toBe(400);
  });

  it('POST /api/navigate returns deterministic graph route from mocked Gemini localization', async () => {
    const localize = vi.fn().mockResolvedValue({
      detectedStation: 'district-court',
      detectedLevel: 'L2',
      matchedLandmarkId: 'platform-l2-vanaz',
      confidence: 0.91,
      plainLanguageLocation: 'You are on the Vanaz platform.',
      warning: null,
      feederTip: null,
    });
    const app = createApp({
      localizer: { isConfigured: true, localize },
    });

    const res = await request(app).post('/api/navigate').send({
      destination: 'pcmc',
      liftFirst: true,
      language: 'en',
      query: 'Vanaz sign',
    });

    expect(res.status).toBe(200);
    expect(res.body.detectedLevel).toBe('L2');
    expect(res.body.detectedLandmarkId).toBe('platform-l2-vanaz');
    expect(res.body.routeId).toBe('dc-pcmc-lift');
    expect(res.body.mapSteps.map((s: { level: string }) => s.level)).toEqual([
      'L2',
      'L1',
      'G',
      'B1',
      'B2',
    ]);
    expect(res.body.steps).toHaveLength(5);

    // Second identical request hits LRUCache without calling localizer again
    const cached = await request(app).post('/api/navigate').send({
      destination: 'pcmc',
      liftFirst: true,
      language: 'en',
      query: 'Vanaz sign',
    });
    expect(cached.status).toBe(200);
    expect(cached.body.cached).toBe(true);
    expect(localize).toHaveBeenCalledTimes(1);
  });

  it('POST /api/navigate returns 503 when Gemini key is unconfigured', async () => {
    const app = createApp({
      localizer: { isConfigured: false, localize: vi.fn() },
    });
    const res = await request(app).post('/api/navigate').send({
      destination: 'swargate',
    });
    expect(res.status).toBe(503);
  });

  it('enforces express-rate-limit on /api/navigate', async () => {
    const app = createApp({
      localizer: {
        isConfigured: true,
        localize: vi.fn().mockResolvedValue({
          detectedStation: 'district-court',
          detectedLevel: 'G',
          matchedLandmarkId: 'gate-g-main',
          confidence: 0.9,
          plainLanguageLocation: 'At main gate.',
          warning: null,
          feederTip: null,
        }),
      },
      rateLimitPerMinute: 2,
    });

    const r1 = await request(app).post('/api/navigate').send({ destination: 'swargate' });
    const r2 = await request(app).post('/api/navigate').send({ destination: 'swargate' });
    const r3 = await request(app).post('/api/navigate').send({ destination: 'swargate' });

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(429);
  });
});
