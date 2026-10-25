import { z } from 'zod';
import {
  InputType,
  InvestigationStatus,
  JobStage,
  JobStatus,
  AssessmentLabel,
  ClaimStatus,
  EvidenceStrength,
  EvidenceRelationship,
  ExportFormat,
} from './enums.js';

// ============================================================
// Common
// ============================================================

export const PaginationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().optional(),
});

export const ApiResponseSchema = <T extends z.ZodTypeAny>(dataSchema: T) =>
  z.object({
    data: dataSchema,
    meta: z
      .object({
        nextCursor: z.string().optional(),
        total: z.number().optional(),
      })
      .optional(),
  });

// ============================================================
// Auth
// ============================================================

export const RegisterSchema = z
  .object({
    email: z.string().email().max(255).toLowerCase(),
    name: z.string().min(1).max(100).trim(),
    password: z
      .string()
      .min(10, 'Password must be at least 10 characters')
      .max(128),
    confirmPassword: z.string(),
  })
  .strict()
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const LoginSchema = z
  .object({
    email: z.string().email().toLowerCase(),
    password: z.string().min(1),
  })
  .strict();

export const ForgotPasswordSchema = z
  .object({
    email: z.string().email().toLowerCase(),
  })
  .strict();

export const ResetPasswordSchema = z
  .object({
    token: z.string().min(1),
    password: z.string().min(10).max(128),
    confirmPassword: z.string(),
  })
  .strict()
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const ChangePasswordSchema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(10).max(128),
    confirmPassword: z.string(),
  })
  .strict()
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

// ============================================================
// Investigations
// ============================================================

export const CreateInvestigationSchema = z
  .object({
    inputType: z.nativeEnum(InputType),
    rawInput: z.string().min(1).max(50000),
    inputUrl: z.string().url().optional(),
    reportLanguage: z.enum(['en', 'hi']).default('en'),
    topic: z.string().max(200).optional(),
    contextNote: z.string().max(1000).optional(),
    contextDate: z.string().datetime().optional(),
    title: z.string().max(300).optional(),
  })
  .strict()
  .refine(
    (d) => {
      if (d.inputType === InputType.URL) {
        return !!d.inputUrl;
      }
      return true;
    },
    { message: 'inputUrl is required for URL input type', path: ['inputUrl'] },
  );

export const InvestigationListQuerySchema = z
  .object({
    status: z.nativeEnum(InvestigationStatus).optional(),
    language: z.enum(['en', 'hi']).optional(),
    q: z.string().max(200).optional(),
    cursor: z.string().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

// ============================================================
// Reports / Exports
// ============================================================

export const CreateExportSchema = z
  .object({
    format: z.nativeEnum(ExportFormat),
    version: z.number().int().positive().optional(),
  })
  .strict();

// ============================================================
// Sharing
// ============================================================

export const CreateShareSchema = z
  .object({
    expiresAt: z.string().datetime().optional(),
    includeEvidence: z.boolean().default(true),
    version: z.number().int().positive().optional(),
  })
  .strict();

// ============================================================
// Collections
// ============================================================

export const CreateCollectionSchema = z
  .object({
    name: z.string().min(1).max(100).trim(),
    description: z.string().max(500).optional(),
    isShared: z.boolean().default(false),
  })
  .strict();

export const UpdateCollectionSchema = z
  .object({
    name: z.string().min(1).max(100).trim().optional(),
    description: z.string().max(500).optional(),
    isShared: z.boolean().optional(),
  })
  .strict();

// ============================================================
// API Response Types (for frontend consumption)
// ============================================================

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, string[]>;
  requestId?: string;
}

export interface InvestigationJobResponse {
  id: string;
  investigationId: string;
  status: JobStatus;
  stage: JobStage;
  attempt: number;
  stageLog: Array<{
    stage: JobStage;
    status: string;
    startedAt: string;
    endedAt?: string;
    note?: string;
  }>;
  startedAt?: string;
  completedAt?: string;
  errorClass?: string;
  errorMessage?: string;
  claimStatuses?: Array<{
    claimId: string;
    ordinal: number;
    status: ClaimStatus;
    label?: AssessmentLabel;
    strength?: EvidenceStrength;
  }>;
}

export interface ClaimEvidenceLink {
  evidenceSourceId: string;
  relationship: EvidenceRelationship;
  directness: string;
  relevanceScore: number;
  excerpt: string;
  relevanceNote: string;
  limitationNote?: string;
}

export interface StrengthComponents {
  independentOrigins: number;
  directRelevanceShare: number;
  primaryShare: number;
  agreement: number;
  score: number;
  strength: EvidenceStrength;
  disputedCap: boolean;
  modelReportedConfidence?: number;
  modelConfidenceUsed: false;
}
