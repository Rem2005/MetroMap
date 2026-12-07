import { GoogleGenAI, Type, type Schema } from '@google/genai';
import { districtCourtGraph, type AiLocalizationResult, type Language } from '@metromap/shared';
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

const landmarkIds = districtCourtGraph.landmarks.map((lm) => lm.id);
const landmarkCatalog = districtCourtGraph.landmarks
  .map((lm) => `- ${lm.id} (${lm.level}, ${lm.category}): ${lm.label.en}`)
  .join('\n');

const LOCALIZATION_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    detectedStation: {
      type: Type.STRING,
      enum: ['district-court'],
    },
    detectedLevel: {
      type: Type.STRING,
      enum: ['L2', 'L1', 'G', 'B1', 'B2'],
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

const SYSTEM_PROMPT = `You are MetroMap's visual and text localization assistant for Pune Metro's District Court interchange.
Your ONLY job is to identify where the user currently is inside District Court station (which level and which closest landmark).
NEVER generate navigation routes, turn-by-turn steps, or route IDs.

Valid levels:
- L2: Elevated Aqua Line platforms (Ramwadi / Vanaz)
- L1: Upper interchange concourse (1 floor above street)
- G: Street level (Entry/Exit gates, ticket/enquiry desk)
- B1: Lower transfer concourse (1 floor below street)
- B2: Underground Purple Line island platform (Swargate / PCMC)

Valid landmarks (matchedLandmarkId MUST be one of these IDs or null if uncertain):
${landmarkCatalog}

Rules:
- Interpret signboards, lift panels (M3, C, P, L2, L1, G, B1, B2), platform signs, or user descriptions.
- Set confidence between 0.0 and 1.0 (use < 0.4 when blurry, unclear, or ambiguous).
- Never use jargon like "mezzanine" or "concourse" in plainLanguageLocation; keep it short (under 20 words) in the requested language.
- Set warning and feederTip to null unless the user asks about a line or destination outside Purple Line (Swargate, PCMC), Aqua Line (Vanaz, Ramwadi), or District Court Entry/Exit Gates.`;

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
        systemInstruction: `${SYSTEM_PROMPT}\nWrite plainLanguageLocation, warning, and feederTip in ${languageNames[params.language]}.`,
        responseMimeType: 'application/json',
        responseSchema: LOCALIZATION_SCHEMA,
        temperature: 0.1,
        abortSignal: params.signal,
      },
    });

    return parseLocalizationJson(response.text ?? '');
  }
}
