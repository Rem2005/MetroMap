import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  registerStationGraph,
  unregisterStationGraph,
  type StationGraph,
} from '../../shared/src/index';
import { createApp } from '../app';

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

  describe('Multi-station API scoping', () => {
    afterEach(() => {
      unregisterStationGraph('synthetic-hub');
    });

    it('rejects unknown stationId with 400 and scopes routing cleanly per registered station', async () => {
      const synthetic: StationGraph = {
        schemaVersion: 2,
        station: {
          id: 'synthetic-hub',
          lines: ['aqua'],
          defaultEntryLandmarkId: 'sh-gate',
          label: { en: 'Synthetic Hub', mr: 'सिंथेटिक हब', hi: 'सिंथेटिक हब' },
        },
        floors: [
          {
            level: 'S1',
            rank: 1,
            viewBox: [800, 400],
            svgAsset: '/maps/synthetic-hub-s1.svg',
            plainName: { en: 'the hub concourse', mr: 'हब मजला', hi: 'हब तल' },
          },
        ],
        destinations: [
          {
            id: 'sh-platform',
            station: 'synthetic-hub',
            goalNodeIds: ['sh-plat'],
            expectedZone: 'paid',
            label: { en: 'Hub Platform', mr: 'हब प्लॅटफॉर्म', hi: 'हब प्लेटफ़ॉर्म' },
            arrivalInstruction: {
              en: 'Train awaits ahead.',
              mr: 'ट्रेन पुढे आहे.',
              hi: 'ट्रेन आगे है।',
            },
            routeIdPrefix: 'sh-plat',
            warning: null,
            feederTip: null,
          },
        ],
        landmarks: [
          {
            id: 'sh-gate',
            nodeId: 'sh-gate',
            station: 'synthetic-hub',
            level: 'S1',
            category: 'gate',
            line: 'neutral',
            zone: 'unpaid',
            pin: [100, 200],
            label: { en: 'Hub Gate', mr: 'हब गेट', hi: 'हब गेट' },
            plainLanguageLocation: {
              en: 'You are at Hub Gate.',
              mr: 'तुम्ही हब गेटजवळ आहात.',
              hi: 'आप हब गेट पर हैं।',
            },
          },
          {
            id: 'sh-plat',
            nodeId: 'sh-plat',
            station: 'synthetic-hub',
            level: 'S1',
            category: 'station',
            line: 'aqua',
            zone: 'paid',
            pin: [700, 200],
            label: { en: 'Hub Platform', mr: 'हब प्लॅटफॉर्म', hi: 'हब प्लेटफ़ॉर्म' },
            plainLanguageLocation: {
              en: 'You are at Hub Platform.',
              mr: 'तुम्ही हब प्लॅटफॉर्मवर आहात.',
              hi: 'आप हब प्लेटफ़ॉर्म पर हैं।',
            },
          },
        ],
        nodes: [
          {
            id: 'sh-gate',
            station: 'synthetic-hub',
            level: 'S1',
            x: 100,
            y: 200,
            kind: 'landmark',
            zone: 'unpaid',
            label: { en: 'Hub Gate', mr: 'हब गेट', hi: 'हब गेट' },
          },
          {
            id: 'sh-plat',
            station: 'synthetic-hub',
            level: 'S1',
            x: 700,
            y: 200,
            kind: 'landmark',
            zone: 'paid',
            label: { en: 'Hub Platform', mr: 'हब प्लॅटफॉर्म', hi: 'हब प्लेटफ़ॉर्म' },
          },
        ],
        edges: [
          {
            from: 'sh-gate',
            to: 'sh-plat',
            mode: 'fare-gate',
            cost: 3,
            bidirectional: true,
            accessible: true,
          },
        ],
      };

      registerStationGraph(synthetic);

      const app = createApp({
        localizer: {
          isConfigured: true,
          localize: vi.fn().mockResolvedValue({
            detectedStation: 'synthetic-hub',
            detectedLevel: 'S1',
            matchedLandmarkId: 'sh-gate',
            confidence: 0.9,
            plainLanguageLocation: 'At Hub Gate.',
            warning: null,
            feederTip: null,
          }),
        },
      });

      const badStation = await request(app)
        .post('/api/navigate')
        .send({ stationId: 'missing-station', destination: 'swargate' });
      expect(badStation.status).toBe(400);

      // Cross-station destination rejected cleanly
      const mismatchedDest = await request(app)
        .post('/api/navigate')
        .send({ stationId: 'synthetic-hub', destination: 'swargate' });
      expect(mismatchedDest.status).toBe(400);

      const ok = await request(app)
        .post('/api/navigate')
        .send({ stationId: 'synthetic-hub', destination: 'sh-platform', query: 'Hub Gate' });
      expect(ok.status).toBe(200);
      expect(ok.body.detectedStation).toBe('synthetic-hub');
      expect(ok.body.detectedLandmarkId).toBe('sh-gate');
    });
  });
});
