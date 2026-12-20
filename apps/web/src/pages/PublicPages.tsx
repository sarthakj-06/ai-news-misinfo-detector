import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ExternalLink, Languages } from 'lucide-react';
import { api } from '../lib/api';
import { LabelBadge, RelationshipBadge, StrengthBadge } from '../components/Badges';

export function LandingPage() {
  const { t, i18n } = useTranslation();
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <div className="max-w-xl text-center space-y-6">
        <div className="inline-flex items-center gap-2">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent text-accent-foreground text-sm font-medium border border-accent-foreground/10">
            <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
            Beta
          </span>
          <button
            type="button"
            onClick={() => void i18n.changeLanguage(i18n.language?.startsWith('hi') ? 'en' : 'hi')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-border text-xs hover:bg-muted"
          >
            <Languages className="w-3.5 h-3.5" />
            {i18n.language?.startsWith('hi') ? 'HI' : 'EN'}
          </button>
        </div>
        <h1 className="text-4xl font-bold tracking-tight text-foreground">{t('app.name')}</h1>
        <p className="text-lg text-muted-foreground leading-relaxed">{t('app.tagline')}</p>
        <div className="flex gap-3 justify-center">
          <Link to="/auth/signup" className="inline-flex items-center px-6 py-2.5 rounded-lg bg-primary text-primary-foreground font-medium hover:bg-primary/90 transition-colors">
            {t('auth.signUp')}
          </Link>
          <Link to="/auth/signin" className="inline-flex items-center px-6 py-2.5 rounded-lg border border-border bg-card text-foreground font-medium hover:bg-muted transition-colors">
            {t('auth.signIn')}
          </Link>
        </div>
        <p className="text-xs text-muted-foreground mt-8">{t('methodology.stance')}</p>
      </div>
    </div>
  );
}

export function SharedReportPage() {
  const { token = '' } = useParams();
  const { t } = useTranslation();

  const { data: report, isLoading, error } = useQuery({
    queryKey: ['share', token],
    queryFn: async () => {
      const res = await api.get<{
        data: {
          title: string | null;
          disclaimer: string;
          methodologyVersion: string;
          createdAt: string;
          claims: Array<{
            id: string;
            ordinal: number;
            originalText: string;
            assessment: { label: string; evidenceStrength: string; summary: string } | null;
            evidence: Array<{ url: string; title: string | null; publisherDomain: string; relationship: string }>;
          }>;
        };
      }>(`/shares/${token}`);
      return res.data.data;
    },
  });

  if (isLoading) return <div className="min-h-screen flex items-center justify-center text-sm">{t('app.loading')}</div>;
  if (error || !report) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 p-6 text-center">
        <h1 className="text-xl font-bold">Report unavailable</h1>
        <p className="text-sm text-muted-foreground">This share link is invalid, revoked, or expired.</p>
        <Link to="/" className="text-primary underline text-sm">Go home</Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="space-y-2 border-b border-border pb-4">
          <p className="text-xs font-semibold text-primary">Verity AI · Shared Report (v{report.methodologyVersion})</p>
          <h1 className="text-2xl font-bold">{report.title || 'Investigation Report'}</h1>
          <p className="text-xs text-muted-foreground">{report.disclaimer}</p>
        </header>
        {report.claims.map((c) => (
          <div key={c.id} className="bg-card border border-border rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="font-medium text-sm">#{c.ordinal} {c.originalText}</p>
              {c.assessment && (
                <div className="flex gap-1.5">
                  <LabelBadge label={c.assessment.label} />
                  <StrengthBadge strength={c.assessment.evidenceStrength} />
                </div>
              )}
            </div>
            {c.assessment && <p className="text-sm text-muted-foreground">{c.assessment.summary}</p>}
            {c.evidence.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-border">
                {c.evidence.map((ev, i) => (
                  <div key={i} className="flex items-center justify-between text-xs gap-2">
                    <a href={ev.url} target="_blank" rel="noreferrer" className="text-primary hover:underline inline-flex items-center gap-1">
                      {ev.title || ev.publisherDomain} <ExternalLink className="w-3 h-3" />
                    </a>
                    <RelationshipBadge relationship={ev.relationship} />
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function MethodologyPage() {
  const { t } = useTranslation();
  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-2xl mx-auto space-y-4">
        <Link to="/" className="text-xs text-primary hover:underline">← Back</Link>
        <h1 className="text-3xl font-bold">{t('methodology.title')}</h1>
        <p className="text-muted-foreground">{t('methodology.stance')}</p>
        <div className="bg-card border border-border rounded-xl p-5 space-y-2 text-sm">
          <p className="font-semibold">Evidence Strength Formula</p>
          <p className="font-mono text-xs bg-muted p-2 rounded">S = 0.35 × SourceQuality + 0.25 × Corroboration + 0.20 × Recency + 0.20 × Directness</p>
          <p className="text-muted-foreground">HIGH ≥ 0.70 · MODERATE ≥ 0.40 · LOW &lt; 0.40</p>
        </div>
      </div>
    </div>
  );
}

export function PrivacyPage() {
  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-2xl mx-auto space-y-4">
        <Link to="/" className="text-xs text-primary hover:underline">← Back</Link>
        <h1 className="text-3xl font-bold">Privacy Policy</h1>
        <p className="text-sm text-muted-foreground">
          Submitted investigations and evidence excerpts are stored solely to deliver reports, exports, and user-created share links. Refresh tokens are stored hashed in httpOnly cookies. Share links can be revoked at any time.
        </p>
      </div>
    </div>
  );
}
