import {
  computeGraphRoute,
  getStationGraph,
  resolveAiLocalization,
  UnknownStationError,
  UnreachableRouteError,
  type AiLocalizationResult,
  type DestinationId,
  type Language,
  type NavigationResponse,
} from '@metromap/shared';
import type { VisionLocalizer } from './ai/visionLocalizer';

export interface RouteCache {
  get<T>(key: string): T | undefined;
  set<T>(key: string, value: T): unknown;
}

export interface NavigateInput {
  stationId?: string;
  imageBase64?: string;
  imageMimeType?: string;
  query?: string;
  destination: DestinationId;
  liftFirst: boolean;
  language: Language;
  landmarkId?: string;
}

export interface NavigateOutput {
  response: NavigationResponse & { cached?: boolean };
}

export class NavigationServiceError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly causeError?: unknown,
  ) {
    super(message);
    this.name = 'NavigationServiceError';
  }
}

export class NavigationService {
  constructor(
    private readonly localizer: VisionLocalizer,
    private readonly cache: RouteCache,
    private readonly timeoutMs = 5000,
  ) {}

  async navigate(input: NavigateInput): Promise<NavigateOutput> {
    if (!this.localizer.isConfigured) {
      throw new NavigationServiceError(503, 'GEMINI_API_KEY is not configured');
    }

    const stationId = input.stationId ?? 'district-court';
    let graph;
    try {
      graph = getStationGraph(stationId);
    } catch (error) {
      if (error instanceof UnknownStationError) {
        throw new NavigationServiceError(400, error.message, error);
      }
      throw error;
    }

    const normalizedQuery = (input.query ?? '').trim();
    const cacheKey = `${stationId}:${input.language}:${input.destination}:${input.liftFirst}:${input.landmarkId ?? ''}:${normalizedQuery.toLowerCase()}`;

    let localizationRaw: Partial<AiLocalizationResult> | undefined;
    let fromCache = false;

    if (!input.imageBase64) {
      const cached = this.cache.get<Partial<AiLocalizationResult>>(cacheKey);
      if (cached) {
        localizationRaw = cached;
        fromCache = true;
      }
    }

    if (!localizationRaw) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        localizationRaw = await this.localizer.localize({
          stationId,
          graph,
          imageBase64: input.imageBase64,
          imageMimeType: input.imageMimeType,
          query: normalizedQuery || undefined,
          language: input.language,
          signal: controller.signal,
        });
        if (!input.imageBase64) {
          this.cache.set(cacheKey, localizationRaw);
        }
      } catch (error) {
        if (controller.signal.aborted) {
          throw new NavigationServiceError(503, 'Navigation timed out', error);
        }
        throw new NavigationServiceError(502, 'Navigation unavailable', error);
      } finally {
        clearTimeout(timer);
      }
    }

    const resolved = resolveAiLocalization(
      localizationRaw,
      graph,
      input.landmarkId,
      input.language,
    );

    let computed;
    try {
      computed = computeGraphRoute(
        graph,
        resolved.landmark.id,
        input.destination,
        input.liftFirst,
        input.language,
      );
    } catch (error) {
      if (error instanceof UnreachableRouteError) {
        throw new NavigationServiceError(400, error.message, error);
      }
      throw error;
    }

    // Deterministic route steps & mapSteps come strictly from the graph router;
    // AI supplies only localization, confidence, and optional feeder/warning context.
    const response: NavigationResponse & { cached?: boolean } = {
      ...computed.route,
      detectedStation: resolved.stationId,
      detectedLevel: resolved.level,
      detectedLandmarkId: resolved.landmark.id,
      confidence: resolved.confidence,
      plainLanguageLocation: resolved.plainLanguageLocation,
      warning: resolved.warning ?? computed.route.warning,
      feederTip: resolved.feederTip ?? computed.route.feederTip,
      ...(fromCache ? { cached: true } : {}),
    };

    return { response };
  }
}
