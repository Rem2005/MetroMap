import type { Request, Response } from 'express';
import type NodeCache from 'node-cache';
import { districtCourtGraph, type DestinationId, type Language } from '@metromap/shared';
import { GeminiVisionLocalizer } from './ai/geminiLocalizer';
import { NavigationService, NavigationServiceError } from './navigationService';

const TIMEOUT_MS = 5000;
const validDestinations = new Set(districtCourtGraph.destinations.map((d) => d.id));
const languageNames: Record<string, string> = { en: 'English', mr: 'Marathi', hi: 'Hindi' };
const defaultLocalizer = new GeminiVisionLocalizer(process.env.GEMINI_API_KEY);

export async function navigate(req: Request, res: Response, cache: NodeCache) {
  const body = req.body ?? {};
  const destinationRaw = typeof body.destination === 'string' ? body.destination.trim() : '';
  if (!destinationRaw || !validDestinations.has(destinationRaw as DestinationId)) {
    return res.status(400).json({ error: 'Valid destination is required' });
  }

  const language: Language = languageNames[body.language] ? (body.language as Language) : 'en';
  const liftFirst = body.liftFirst === true;
  const query = typeof body.query === 'string' ? body.query.trim() : undefined;
  const imageBase64 = typeof body.imageBase64 === 'string' && body.imageBase64.length > 0 ? body.imageBase64 : undefined;
  const landmarkId = typeof body.landmarkId === 'string' && body.landmarkId.trim() ? body.landmarkId.trim() : undefined;

  const service = new NavigationService(defaultLocalizer, cache, TIMEOUT_MS);
  try {
    const { response } = await service.navigate({
      destination: destinationRaw as DestinationId,
      liftFirst,
      language,
      query,
      imageBase64,
      landmarkId,
    });
    return res.json(response);
  } catch (error) {
    if (error instanceof NavigationServiceError) {
      if (error.statusCode >= 500 && error.causeError) {
        console.error('Gemini navigation failed:', error.causeError);
      }
      return res.status(error.statusCode).json({ error: error.message });
    }
    console.error('Unexpected navigation error:', error);
    return res.status(502).json({ error: 'Navigation unavailable' });
  }
}
