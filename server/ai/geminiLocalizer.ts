import { GoogleGenAI, Type, type Schema } from '@google/genai';
import {
  getStationGraph,
  type AiLocalizationResult,
  type Language,
  type StationGraph,
} from '@metromap/shared';
import {
  parseLocalizationJson,
  type LocalizeParams,
  type VisionLocalizer,
} from './visionLocalizer';

const languageNames: Record<Language, string> = {
  en: 'English',
  mr: 'Marathi',
  hi: 'Hindi',
};

function buildLocalizationSchema(graph: StationGraph): Schema {
  const landmarkIds = graph.landmarks.map((lm) => lm.id);
  const floorLevels = graph.floors.map((floor) => floor.level);

  return {
    type: Type.OBJECT,
    properties: {
      detectedStation: {
        type: Type.STRING,
        enum: [graph.station.id],
      },
      detectedLevel: {
        type: Type.STRING,
        enum: floorLevels,
      },
      matchedLandmarkId: {
        type: Type.STRING,
        enum: landmarkIds,
        nullable: true,
      },
      confidence: {
        type: Type.NUMBER,
      },
      plainLanguageLocation: {
        type: Type.STRING,
      },
      warning: {
        type: Type.STRING,
        nullable: true,
      },
      feederTip: {
        type: Type.STRING,
        nullable: true,
      },
    },
    required: [
      'detectedStation',
      'detectedLevel',
      'matchedLandmarkId',
      'confidence',
      'plainLanguageLocation',
      'warning',
      'feederTip',
    ],
  };
}

function buildSystemPrompt(graph: StationGraph): string {
  const stationName = graph.station.label.en;
  const floorList = [...graph.floors]
    .sort((a, b) => b.rank - a.rank)
    .map((floor) => `- ${floor.level}: ${floor.plainName.en}`)
    .join('\n');
  const landmarkCatalog = graph.landmarks
    .map((lm) => `- ${lm.id} (${lm.level}, ${lm.category}): ${lm.label.en}`)
    .join('\n');
  const destinationNames = graph.destinations.map((d) => d.label.en).join(', ');

  return `You are MetroMap's visual and text localization assistant for ${stationName} metro station.
Your ONLY job is to identify where the user currently is inside ${stationName} station (which level and which closest landmark).
NEVER generate navigation routes, turn-by-turn steps, or route IDs.

Valid levels:
${floorList}

Valid landmarks (matchedLandmarkId MUST be one of these IDs or null if uncertain):
${landmarkCatalog}

Rules:
- Interpret signboards, lift panels, platform signs, or user descriptions.
- Set confidence between 0.0 and 1.0 (use < 0.4 when blurry, unclear, or ambiguous).
- Never use jargon like "mezzanine" or "concourse" in plainLanguageLocation; keep it short (under 20 words) in the requested language.
- Set warning and feederTip to null unless the user asks about a destination outside: ${destinationNames}.`;
}

export class GeminiVisionLocalizer implements VisionLocalizer {
  private readonly ai: GoogleGenAI | null;
  private readonly model: string;

  constructor(apiKey: string | undefined, model = 'gemini-2.5-flash') {
    this.ai = apiKey ? new GoogleGenAI({ apiKey }) : null;
    this.model = model;
  }

  get isConfigured(): boolean {
    return this.ai !== null;
  }

  async localize(params: LocalizeParams): Promise<Partial<AiLocalizationResult>> {
    if (!this.ai) {
      throw new Error('GEMINI_API_KEY is not configured');
    }

    const graph = params.graph ?? getStationGraph(params.stationId ?? 'district-court');
    const userPrompt = params.query
      ? `Identify my current floor and closest landmark from this description or photo: ${params.query}`
      : 'Identify my current floor and closest landmark from this station photo.';

    const response = await this.ai.models.generateContent({
      model: this.model,
      contents: [
        {
          role: 'user',
          parts: [
            { text: userPrompt },
            ...(params.imageBase64
              ? [
                  {
                    inlineData: {
                      mimeType: params.imageMimeType ?? 'image/jpeg',
                      data: params.imageBase64,
                    },
                  },
                ]
              : []),
          ],
        },
      ],
      config: {
        systemInstruction: `${buildSystemPrompt(graph)}\nWrite plainLanguageLocation, warning, and feederTip in ${languageNames[params.language]}.`,
        responseMimeType: 'application/json',
        responseSchema: buildLocalizationSchema(graph),
        temperature: 0.1,
        abortSignal: params.signal,
      },
    });

    return parseLocalizationJson(response.text ?? '');
  }
}
