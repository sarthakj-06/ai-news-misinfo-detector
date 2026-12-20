/**
 * Structured report builder & Markdown exporter (M7 / M10).
 */
import { prisma } from '../../database/prisma';

export interface InvestigationReport {
  id: string;
  title: string | null;
  inputType: string;
  inputUrl: string | null;
  reportLanguage: string;
  status: string;
  currentVersion: number;
  createdAt: string;
  completedAt: string | null;
  methodologyVersion: string;
  disclaimer: string;
  summary: {
    claimCount: number;
    evidenceCount: number;
    labelBreakdown: Record<string, number>;
  };
  claims: Array<{
    id: string;
    ordinal: number;
    originalText: string;
    normalizedText: string | null;
    category: string;
    status: string;
    assessment: {
      version: number;
      label: string;
      evidenceStrength: string;
      strengthComponents: unknown;
      summary: string;
      reasoning: unknown;
      limitations: unknown;
      modelReportedConfidence: number | null;
      methodologyVersion: string;
    } | null;
    evidence: Array<{
      url: string;
      title: string | null;
      publisherDomain: string;
      sourceType: string;
      fetchStatus: string;
      relationship: string;
      directness: string;
      relevanceScore: number;
      excerpt: string;
      relevanceNote: string;
      publishedAt: string | null;
    }>;
  }>;
}

const DISCLAIMER_EN =
  'Verity AI examines retrieved evidence. It is not an infallible truth detector.';
const DISCLAIMER_HI =
  'Verity AI प्राप्त साक्ष्यों का विश्लेषण करता है। यह कोई अचूक सत्य-परीक्षण यंत्र नहीं है।';

export async function buildInvestigationReport(
  investigationId: string,
  version?: number,
): Promise<InvestigationReport | null> {
  const investigation = await prisma.investigation.findFirst({
    where: { id: investigationId, deletedAt: null },
    include: {
      claims: {
        orderBy: { ordinal: 'asc' },
        include: {
          assessments: {
            ...(version ? { where: { version } } : {}),
            orderBy: { version: 'desc' },
            take: 1,
            include: {
              evidence: {
                include: { evidenceSource: true },
                orderBy: { relevanceScore: 'desc' },
              },
            },
          },
        },
      },
    },
  });

  if (!investigation) return null;

  const labelBreakdown: Record<string, number> = {};
  let evidenceCount = 0;

  const claims = investigation.claims.map((c) => {
    const latest = c.assessments[0] ?? null;
    if (latest) {
      labelBreakdown[latest.label] = (labelBreakdown[latest.label] ?? 0) + 1;
    }
    const evidence = (latest?.evidence ?? []).map((ev) => {
      evidenceCount += 1;
      return {
        url: ev.evidenceSource.url,
        title: ev.evidenceSource.title,
        publisherDomain: ev.evidenceSource.publisherDomain,
        sourceType: ev.evidenceSource.sourceType,
        fetchStatus: ev.evidenceSource.fetchStatus,
        relationship: ev.relationship,
        directness: ev.directness,
        relevanceScore: ev.relevanceScore,
        excerpt: ev.excerpt,
        relevanceNote: ev.relevanceNote,
        publishedAt: ev.evidenceSource.publishedAt
          ? ev.evidenceSource.publishedAt.toISOString()
          : null,
      };
    });

    return {
      id: c.id,
      ordinal: c.ordinal,
      originalText: c.originalText,
      normalizedText: c.normalizedText,
      category: c.category,
      status: c.status,
      assessment: latest
        ? {
            version: latest.version,
            label: latest.label,
            evidenceStrength: latest.evidenceStrength,
            strengthComponents: latest.strengthComponents,
            summary: latest.summary,
            reasoning: latest.reasoning,
            limitations: latest.limitations,
            modelReportedConfidence: latest.modelReportedConfidence,
            methodologyVersion: latest.methodologyVersion,
          }
        : null,
      evidence,
    };
  });

  return {
    id: investigation.id,
    title: investigation.title,
    inputType: investigation.inputType,
    inputUrl: investigation.inputUrl,
    reportLanguage: investigation.reportLanguage,
    status: investigation.status,
    currentVersion: investigation.currentVersion,
    createdAt: investigation.createdAt.toISOString(),
    completedAt: investigation.completedAt ? investigation.completedAt.toISOString() : null,
    methodologyVersion: '1.0',
    disclaimer: investigation.reportLanguage === 'hi' ? DISCLAIMER_HI : DISCLAIMER_EN,
    summary: {
      claimCount: claims.length,
      evidenceCount,
      labelBreakdown,
    },
    claims,
  };
}

export function renderMarkdownReport(report: InvestigationReport): string {
  const lines: string[] = [];
  lines.push(`# ${report.title || 'Verity AI Investigation Report'}`);
  lines.push('');
  lines.push(`- **ID:** \`${report.id}\``);
  lines.push(`- **Status:** ${report.status}`);
  lines.push(`- **Language:** ${report.reportLanguage}`);
  lines.push(`- **Claims Analyzed:** ${report.summary.claimCount}`);
  lines.push(`- **Evidence Sources:** ${report.summary.evidenceCount}`);
  lines.push(`- **Methodology:** v${report.methodologyVersion}`);
  lines.push(`- **Created:** ${report.createdAt}`);
  if (report.inputUrl) lines.push(`- **Source URL:** ${report.inputUrl}`);
  lines.push('');
  lines.push(`> ${report.disclaimer}`);
  lines.push('');

  for (const claim of report.claims) {
    lines.push(`## Claim ${claim.ordinal}: ${claim.assessment?.label ?? 'PENDING'}`);
    lines.push('');
    lines.push(`> ${claim.originalText}`);
    lines.push('');
    if (claim.assessment) {
      lines.push(`- **Category:** ${claim.category}`);
      lines.push(`- **Evidence Strength:** ${claim.assessment.evidenceStrength}`);
      lines.push('');
      lines.push(claim.assessment.summary);
      lines.push('');
      if (Array.isArray(claim.assessment.reasoning) && claim.assessment.reasoning.length > 0) {
        lines.push('**Reasoning:**');
        for (const r of claim.assessment.reasoning) lines.push(`- ${String(r)}`);
        lines.push('');
      }
      if (Array.isArray(claim.assessment.limitations) && claim.assessment.limitations.length > 0) {
        lines.push('**Limitations:**');
        for (const l of claim.assessment.limitations) lines.push(`- ${String(l)}`);
        lines.push('');
      }
    }

    if (claim.evidence.length > 0) {
      lines.push('**Evidence Sources:**');
      lines.push('');
      for (const ev of claim.evidence) {
        const title = ev.title || ev.publisherDomain;
        lines.push(
          `- [${title}](${ev.url}) — *${ev.relationship}* (${ev.directness}, ${ev.sourceType}, ${ev.fetchStatus})`,
        );
      }
      lines.push('');
    }
  }

  return lines.join('\n');
}
