import type { Request, Response } from 'express';
import { GeminiVisionLocalizer } from './ai/geminiLocalizer';
import type { VisionLocalizer } from './ai/visionLocalizer';
import { logger } from './infrastructure/logger';
import { NavigationService, NavigationServiceError, type RouteCache } from './navigationService';
import { validateNavigatePayload } from './validation/navigateRequest';

const TIMEOUT_MS = 5000;
const defaultLocalizer = new GeminiVisionLocalizer(process.env.GEMINI_API_KEY);

export function createNavigateHandler(
  cache: RouteCache,
  localizer: VisionLocalizer = defaultLocalizer,
) {
  const service = new NavigationService(localizer, cache, TIMEOUT_MS);

  return async (req: Request, res: Response) => {
    const requestId = res.locals.requestId as string | undefined;
    const validated = validateNavigatePayload(req.body);
    if (!validated.ok) {
      logger.warn({ requestId, reason: validated.error }, 'Invalid /api/navigate payload');
      return res.status(400).json({ error: validated.error });
    }

    try {
      const { response } = await service.navigate(validated.data);
      return res.json(response);
    } catch (error) {
      if (error instanceof NavigationServiceError) {
        logger.error(
          { requestId, statusCode: error.statusCode, err: error.causeError },
          error.message,
        );
        return res.status(error.statusCode).json({ error: error.message });
      }
      logger.error({ requestId, err: error }, 'Unexpected navigation error');
      return res.status(502).json({ error: 'Navigation unavailable' });
    }
  };
}

export async function navigate(req: Request, res: Response, cache: RouteCache) {
  return createNavigateHandler(cache)(req, res);
}
