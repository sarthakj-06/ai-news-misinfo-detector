import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth';
import { authLimiter } from '../../middleware/rateLimiter';
import { AppError } from '../../middleware/errorHandler';
import { extractMediaText } from '../ai/aiClient';

export const uploadRouter: Router = Router();

uploadRouter.use(requireAuth);
uploadRouter.use(authLimiter);

const ALLOWED_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'application/pdf']);
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

const ExtractUploadSchema = z.object({
  mimeType: z.string().min(1),
  base64Data: z.string().min(16),
  languageHint: z.enum(['en', 'hi']).default('en'),
});

function verifyMagicBytes(buf: Buffer, mimeType: string): boolean {
  if (mimeType === 'image/png') {
    return buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mimeType === 'image/jpeg') {
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === 'image/webp') {
    return buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP';
  }
  if (mimeType === 'application/pdf') {
    return buf.length >= 5 && buf.toString('ascii', 0, 5) === '%PDF-';
  }
  return false;
}

uploadRouter.post('/extract-text', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = ExtractUploadSchema.parse(req.body ?? {});
    if (!ALLOWED_MIMES.has(body.mimeType)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Only PNG, JPEG, WEBP images and PDF files are supported.');
    }

    const cleanedBase64 = body.base64Data.includes(',')
      ? body.base64Data.slice(body.base64Data.indexOf(',') + 1)
      : body.base64Data;

    const buffer = Buffer.from(cleanedBase64, 'base64');
    if (buffer.length === 0 || buffer.length > MAX_BYTES) {
      throw new AppError(400, 'VALIDATION_ERROR', 'File must be non-empty and under 5 MB.');
    }
    if (!verifyMagicBytes(buffer, body.mimeType)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'File content does not match the declared file type.');
    }

    const result = await extractMediaText({
      mime_type: body.mimeType,
      base64_data: cleanedBase64,
      language_hint: body.languageHint,
    });

    res.json({ data: result });
  } catch (err) {
    next(err);
  }
});
