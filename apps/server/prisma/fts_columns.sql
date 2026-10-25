-- Add FTS generated tsvector columns for full-text search (not expressible in Prisma schema)
-- Run once after initial migration via: psql -U verity -d verity -f prisma/fts_columns.sql

-- Investigation: search across title + rawInput
ALTER TABLE "Investigation" ADD COLUMN IF NOT EXISTS "searchVector" tsvector
    GENERATED ALWAYS AS (
        to_tsvector('english', coalesce("title", '') || ' ' || coalesce("rawInput", ''))
    ) STORED;

CREATE INDEX IF NOT EXISTS "Investigation_searchVector_idx"
    ON "Investigation" USING GIN ("searchVector");

-- Claim: search across originalText + normalizedText
ALTER TABLE "Claim" ADD COLUMN IF NOT EXISTS "searchVector" tsvector
    GENERATED ALWAYS AS (
        to_tsvector('english', coalesce("originalText", '') || ' ' || coalesce("normalizedText", ''))
    ) STORED;

CREATE INDEX IF NOT EXISTS "Claim_searchVector_idx"
    ON "Claim" USING GIN ("searchVector");
