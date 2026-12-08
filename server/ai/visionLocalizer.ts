import type { AiLocalizationResult, Language, StationGraph } from '@metromap/shared';

export interface LocalizeParams {
  stationId?: string;
  graph?: StationGraph;
  imageBase64?: string;
  imageMimeType?: string;
  query?: string;
  language: Language;
  signal: AbortSignal;
}

export interface VisionLocalizer {
  readonly isConfigured: boolean;
  localize(params: LocalizeParams): Promise<Partial<AiLocalizationResult>>;
}

export function parseLocalizationJson(raw: string): Partial<AiLocalizationResult> {
  const cleaned = raw
    .replace(/^```(?:json)?/i, '')
    .replace(/```$/i, '')
    .trim();
  if (!cleaned) {
    throw new Error('Empty AI localization response');
  }
  const parsed = JSON.parse(cleaned) as unknown;
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('AI localization response must be a JSON object');
  }
  return parsed as Partial<AiLocalizationResult>;
}
