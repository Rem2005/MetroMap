import { getStationGraph, hasStation, type DestinationId, type Language } from '@metromap/shared';
import { z } from 'zod';

const MAX_IMAGE_BYTES = 1_500_000; // 1.5 MB decoded image cap (fits inside 2 MB JSON limit)
const MAX_QUERY_LENGTH = 300;

const navigateBodySchema = z.object({
  stationId: z.string().trim().min(1).max(64).optional().default('district-court'),
  destination: z.string().trim().min(1, 'Valid destination is required').max(64),
  language: z
    .enum(['en', 'mr', 'hi'] as [Language, ...Language[]])
    .optional()
    .default('en'),
  liftFirst: z.boolean().optional().default(false),
  query: z
    .string()
    .trim()
    .max(MAX_QUERY_LENGTH, `query must be at most ${MAX_QUERY_LENGTH} characters`)
    .optional(),
  landmarkId: z.string().trim().max(64).optional(),
  imageBase64: z.string().max(2_100_000, 'image payload too large').optional(),
});

export type ValidatedImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

export interface ValidatedNavigateRequest {
  stationId: string;
  destination: DestinationId;
  language: Language;
  liftFirst: boolean;
  query?: string;
  landmarkId?: string;
  imageBase64?: string;
  imageMimeType?: ValidatedImageMime;
}

export function detectImageMimeType(buf: Buffer): ValidatedImageMime | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

export function validateAndNormalizeImage(raw: string): {
  base64: string;
  mimeType: ValidatedImageMime;
} {
  let stripped = raw.trim();
  if (stripped.startsWith('data:')) {
    const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i.exec(
      stripped,
    );
    if (!match) {
      throw new Error('Unsupported data URL image format');
    }
    stripped = match[2];
  }

  const normalized = stripped.replace(/\s+/g, '');
  if (!normalized || normalized.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(normalized)) {
    throw new Error('Invalid base64 image encoding');
  }

  const decoded = Buffer.from(normalized, 'base64');
  if (decoded.length === 0 || decoded.length > MAX_IMAGE_BYTES) {
    throw new Error(`Image size must be between 1 byte and ${MAX_IMAGE_BYTES} bytes`);
  }

  const mimeType = detectImageMimeType(decoded);
  if (!mimeType) {
    throw new Error('Invalid image content; JPEG, PNG, or WebP required');
  }

  return { base64: normalized, mimeType };
}

export type ValidationResult =
  { ok: true; data: ValidatedNavigateRequest } | { ok: false; error: string };

export function validateNavigatePayload(rawBody: unknown): ValidationResult {
  const parsed = navigateBodySchema.safeParse(rawBody ?? {});
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return { ok: false, error: firstIssue?.message ?? 'Invalid request payload' };
  }

  const { stationId, destination, language, liftFirst, query, landmarkId, imageBase64 } =
    parsed.data;
  if (!hasStation(stationId)) {
    return { ok: false, error: 'Unknown stationId' };
  }

  const graph = getStationGraph(stationId);
  const validDestinations = new Set(graph.destinations.map((d) => d.id));
  if (!validDestinations.has(destination)) {
    return { ok: false, error: 'Valid destination is required' };
  }

  const validLandmarks = new Set(graph.landmarks.map((l) => l.id));
  if (landmarkId && !validLandmarks.has(landmarkId)) {
    return { ok: false, error: 'Unknown landmarkId' };
  }

  let validatedImage: { base64: string; mimeType: ValidatedImageMime } | undefined;
  if (imageBase64 && imageBase64.trim().length > 0) {
    try {
      validatedImage = validateAndNormalizeImage(imageBase64);
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Invalid image' };
    }
  }

  return {
    ok: true,
    data: {
      stationId,
      destination,
      language,
      liftFirst,
      ...(query ? { query } : {}),
      ...(landmarkId ? { landmarkId } : {}),
      ...(validatedImage
        ? { imageBase64: validatedImage.base64, imageMimeType: validatedImage.mimeType }
        : {}),
    },
  };
}
