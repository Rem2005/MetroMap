import type {
  AiLocalizationResult,
  Language,
  LevelId,
  ResolvedLocalization,
  StationGraph,
} from '../types/navigation';

const LOW_CONFIDENCE_THRESHOLD = 0.4;

const UNCERTAIN_NOTE: Record<Language, string> = {
  en: 'Location could not be confirmed from the photo or message; using your selected landmark.',
  mr: 'फोटो किंवा संदेशावरून ठिकाण निश्चित करता आले नाही; निवडलेला खुणेचा बिंदू वापरत आहोत.',
  hi: 'फ़ोटो या संदेश से स्थान की पुष्टि नहीं हो सकी; चयनित स्थान का उपयोग किया जा रहा है।',
};

export function resolveAiLocalization(
  raw: Partial<AiLocalizationResult>,
  graph: StationGraph,
  fallbackLandmarkId: string | undefined,
  language: Language,
): ResolvedLocalization {
  const validLevels = new Set<LevelId>(graph.floors.map((f) => f.level));
  const fallbackLandmark =
    graph.landmarks.find((l) => l.id === fallbackLandmarkId) ?? graph.landmarks[0];

  const rawConfidence =
    typeof raw.confidence === 'number' && Number.isFinite(raw.confidence)
      ? Math.max(0, Math.min(1, raw.confidence))
      : 0;

  const detectedLevel: LevelId | null =
    typeof raw.detectedLevel === 'string' && validLevels.has(raw.detectedLevel as LevelId)
      ? (raw.detectedLevel as LevelId)
      : null;

  const matchedLandmark =
    typeof raw.matchedLandmarkId === 'string'
      ? graph.landmarks.find((l) => l.id === raw.matchedLandmarkId)
      : undefined;

  let landmark = fallbackLandmark;
  let uncertain = true;

  if (matchedLandmark && rawConfidence >= LOW_CONFIDENCE_THRESHOLD) {
    landmark = matchedLandmark;
    uncertain = false;
  } else if (detectedLevel && rawConfidence >= LOW_CONFIDENCE_THRESHOLD) {
    const levelFallback = graph.landmarks.find((l) => l.level === detectedLevel);
    if (levelFallback) {
      landmark = levelFallback;
      uncertain = false;
    }
  }

  const aiLocationText =
    typeof raw.plainLanguageLocation === 'string' && raw.plainLanguageLocation.trim().length > 0
      ? raw.plainLanguageLocation.trim()
      : landmark.plainLanguageLocation[language];

  const plainLanguageLocation = uncertain
    ? `${landmark.plainLanguageLocation[language]} (${UNCERTAIN_NOTE[language]})`
    : aiLocationText;

  return {
    stationId: graph.station.id,
    level: landmark.level,
    landmark,
    confidence: rawConfidence,
    uncertain,
    plainLanguageLocation,
    warning: typeof raw.warning === 'string' && raw.warning.trim() ? raw.warning.trim() : null,
    feederTip:
      typeof raw.feederTip === 'string' && raw.feederTip.trim() ? raw.feederTip.trim() : null,
  };
}
