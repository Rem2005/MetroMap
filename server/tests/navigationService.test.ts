import { describe, expect, it, vi } from 'vitest';
import { districtCourtGraph, resolveAiLocalization } from '../../shared/src/index';
import { parseLocalizationJson, type VisionLocalizer } from '../ai/visionLocalizer';
import { NavigationService, NavigationServiceError, type RouteCache } from '../navigationService';

function createMemoryCache(): RouteCache {
  const store = new Map<string, unknown>();
  return {
    get: <T>(key: string) => store.get(key) as T | undefined,
    set: <T>(key: string, value: T) => {
      store.set(key, value);
      return true;
    },
  };
}

describe('parseLocalizationJson', () => {
  it('strips markdown fences and parses valid JSON objects', () => {
    const parsed = parseLocalizationJson('```json\n{"detectedLevel":"L2","confidence":0.9}\n```');
    expect(parsed).toEqual({ detectedLevel: 'L2', confidence: 0.9 });
  });

  it('rejects empty or non-object JSON', () => {
    expect(() => parseLocalizationJson('')).toThrow();
    expect(() => parseLocalizationJson('["bad"]')).toThrow();
  });
});

describe('resolveAiLocalization', () => {
  it('uses matched landmark and aligns level when confidence >= 0.4', () => {
    const resolved = resolveAiLocalization(
      {
        detectedStation: 'district-court',
        detectedLevel: 'L1', // intentionally inconsistent with landmark to verify alignment
        matchedLandmarkId: 'platform-l2-ramwadi',
        confidence: 0.85,
        plainLanguageLocation: 'You are at Ramwadi platform.',
        warning: null,
        feederTip: null,
      },
      districtCourtGraph,
      'gate-g-main',
      'en',
    );
    expect(resolved.uncertain).toBe(false);
    expect(resolved.landmark.id).toBe('platform-l2-ramwadi');
    expect(resolved.level).toBe('L2');
  });

  it('falls back to fallbackLandmarkId with uncertainty note when confidence is low', () => {
    const resolved = resolveAiLocalization(
      {
        detectedStation: 'district-court',
        detectedLevel: 'B1',
        matchedLandmarkId: 'lift-b1',
        confidence: 0.2,
        plainLanguageLocation: 'Blurry sign',
      },
      districtCourtGraph,
      'gate-g-main',
      'en',
    );
    expect(resolved.uncertain).toBe(true);
    expect(resolved.landmark.id).toBe('gate-g-main');
    expect(resolved.level).toBe('G');
    expect(resolved.plainLanguageLocation).toContain('Location could not be confirmed');
  });

  it('falls back to a landmark on detectedLevel when matchedLandmarkId is unknown but level confidence >= 0.4', () => {
    const resolved = resolveAiLocalization(
      {
        detectedStation: 'district-court',
        detectedLevel: 'B2',
        matchedLandmarkId: 'non-existent-landmark',
        confidence: 0.75,
        plainLanguageLocation: 'Purple Line platform level.',
      },
      districtCourtGraph,
      'gate-g-main',
      'en',
    );
    expect(resolved.uncertain).toBe(false);
    expect(resolved.level).toBe('B2');
    expect(resolved.landmark.level).toBe('B2');
  });
});

describe('NavigationService (deterministic graph + AI localization)', () => {
  it('computes deterministic graph route from AI-detected landmark and caches text queries', async () => {
    const localize = vi.fn().mockResolvedValue({
      detectedStation: 'district-court',
      detectedLevel: 'L2',
      matchedLandmarkId: 'platform-l2-ramwadi',
      confidence: 0.92,
      plainLanguageLocation: 'You are at the Ramwadi Aqua Line platform.',
      warning: null,
      feederTip: null,
    });
    const localizer: VisionLocalizer = { isConfigured: true, localize };
    const service = new NavigationService(localizer, createMemoryCache(), 5000);

    const first = await service.navigate({
      destination: 'swargate',
      liftFirst: true,
      language: 'en',
      query: 'Ramwadi board',
    });
    expect(first.response.detectedLevel).toBe('L2');
    expect(first.response.detectedLandmarkId).toBe('platform-l2-ramwadi');
    expect(first.response.routeId).toBe('dc-swargate-lift');
    expect(first.response.mapSteps?.map((s) => s.level)).toEqual(['L2', 'L1', 'G', 'B1', 'B2']);
    expect(first.response.steps).toHaveLength(5);
    expect(first.response.cached).toBeUndefined();

    const second = await service.navigate({
      destination: 'swargate',
      liftFirst: true,
      language: 'en',
      query: 'Ramwadi board',
    });
    expect(second.response.cached).toBe(true);
    expect(localize).toHaveBeenCalledTimes(1);
  });

  it('throws 503 when Gemini API key is unconfigured', async () => {
    const localizer: VisionLocalizer = { isConfigured: false, localize: vi.fn() };
    const service = new NavigationService(localizer, createMemoryCache(), 5000);
    await expect(
      service.navigate({ destination: 'swargate', liftFirst: false, language: 'en' }),
    ).rejects.toMatchObject({ statusCode: 503 });
  });

  it('throws 503 on timeout abort and 502 on provider error', async () => {
    const slowLocalizer: VisionLocalizer = {
      isConfigured: true,
      localize: ({ signal }) =>
        new Promise((_, reject) => {
          signal.addEventListener('abort', () => reject(new Error('Aborted')));
        }),
    };
    const slowService = new NavigationService(slowLocalizer, createMemoryCache(), 20);
    await expect(
      slowService.navigate({
        destination: 'swargate',
        liftFirst: false,
        language: 'en',
        imageBase64: 'abc',
      }),
    ).rejects.toMatchObject({ statusCode: 503 });

    const failingLocalizer: VisionLocalizer = {
      isConfigured: true,
      localize: vi.fn().mockRejectedValue(new Error('Upstream 500')),
    };
    const failService = new NavigationService(failingLocalizer, createMemoryCache(), 5000);
    await expect(
      failService.navigate({
        destination: 'swargate',
        liftFirst: false,
        language: 'en',
        imageBase64: 'abc',
      }),
    ).rejects.toBeInstanceOf(NavigationServiceError);
  });
});
