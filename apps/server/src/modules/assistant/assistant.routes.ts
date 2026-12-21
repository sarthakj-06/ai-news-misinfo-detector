import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../../database/prisma';
import { env } from '../../config/env';
import { verifyAccessToken } from '../auth/auth.service';
import { chatAssistant } from '../ai/aiClient';
import * as investigationService from '../investigation/investigation.service';
import { AppError } from '../../middleware/errorHandler';
import { anonLimiter } from '../../middleware/rateLimiter';

export const assistantRouter: Router = Router();

assistantRouter.use(anonLimiter);

const ChatSchema = z.object({
  message: z.string().trim().min(1).max(1000),
  language: z.enum(['en', 'hi']).default('en'),
});

async function getOptionalUserId(req: Request): Promise<string | null> {
  try {
    const authHeader = req.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) return null;
    const payload = await verifyAccessToken(authHeader.slice(7));
    return payload.sub;
  } catch {
    return null;
  }
}

assistantRouter.get('/history', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = await getOptionalUserId(req);
    const ip = req.ip ?? 'unknown';
    const messages = await prisma.chatMessage.findMany({
      where: userId ? { userId } : { userId: null, ip },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    res.json({ data: messages.reverse() });
  } catch (err) {
    next(err);
  }
});

assistantRouter.post('/chat', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = ChatSchema.parse(req.body ?? {});
    const userId = await getOptionalUserId(req);
    const ip = req.ip ?? 'unknown';

    // Daily message limits
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const limit = userId ? env.CHAT_DAILY_MESSAGES : env.CHAT_DAILY_MESSAGES_PER_IP;
    const usedToday = await prisma.chatMessage.count({
      where: {
        ...(userId ? { userId } : { userId: null, ip }),
        role: 'user',
        createdAt: { gte: startOfDay },
      },
    });
    if (usedToday >= limit) {
      throw new AppError(429, 'RATE_LIMITED', `Daily chat limit (${limit} messages) reached.`);
    }

    // Recent chat memory (last 6 messages)
    const recent = await prisma.chatMessage.findMany({
      where: userId ? { userId } : { userId: null, ip },
      orderBy: { createdAt: 'desc' },
      take: 6,
    });
    const history = recent.reverse().map((m) => ({
      role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
      content: m.content,
    }));

    // Strictly scoped to this user's own reports (never leak another user's private reports)
    let userReportsSummary = '';
    if (userId) {
      const ownReports = await prisma.investigation.findMany({
        where: { userId, deletedAt: null },
        select: { id: true, title: true, rawInput: true, status: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 10,
      });
      userReportsSummary = ownReports
        .map(
          (r) =>
            `- ID ${r.id} (${r.status}, ${r.createdAt.toISOString().slice(0, 10)}): ${r.title || r.rawInput.slice(0, 70)}`,
        )
        .join('\n');
    }

    await prisma.chatMessage.create({
      data: { userId, ip, role: 'user', content: body.message },
    });

    const ai = await chatAssistant({
      message: body.message,
      history,
      user_reports_summary: userReportsSummary,
      language: body.language,
    });

    let startedInvestigationId: string | null = null;
    let reply = ai.reply;

    if (ai.intent === 'FACT_CHECK' && ai.claim_to_check) {
      if (userId) {
        try {
          const created = await investigationService.createInvestigation(
            userId,
            {
              inputType: 'CLAIM',
              rawInput: ai.claim_to_check,
              reportLanguage: body.language,
            },
            req.ip,
          );
          startedInvestigationId = created.investigationId;
        } catch (err) {
          reply =
            body.language === 'hi'
              ? `तथ्य-जांच शुरू नहीं हो सकी: ${err instanceof Error ? err.message : 'सीमा समाप्त'}`
              : `Could not start the fact-check pipeline: ${err instanceof Error ? err.message : 'Limit reached'}`;
        }
      } else {
        reply =
          body.language === 'hi'
            ? 'इस दावे की वास्तविक स्रोतों से जांच करने के लिए कृपया पहले साइन इन करें — हम कभी भी अनुमान से निर्णय नहीं देते।'
            : 'Please sign in so I can start the full fact-check pipeline on that claim using real web sources. Verity AI never guesses verdicts from memory.';
      }
    }

    const saved = await prisma.chatMessage.create({
      data: {
        userId,
        ip,
        role: 'assistant',
        content: reply,
        investigationId: startedInvestigationId,
      },
    });

    res.json({
      data: {
        id: saved.id,
        reply: saved.content,
        intent: ai.intent,
        investigationId: startedInvestigationId,
        remainingToday: Math.max(0, limit - usedToday - 1),
      },
    });
  } catch (err) {
    next(err);
  }
});
