import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ExternalLink, Languages, TrendingUp } from 'lucide-react';
import { api } from '../lib/api';
import { LabelBadge, RelationshipBadge, StrengthBadge } from '../components/Badges';
import { FloatingChat } from '../components/FloatingChat';

export function LandingPage() {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="px-6 py-4 border-b border-border flex items-center justify-between max-w-6xl w-full mx-auto">
        <span className="font-bold text-lg text-foreground">{t('app.name')}</span>
        <div className="flex items-center gap-3">
          <Link to="/trending" className="text-sm text-muted-foreground hover:text-foreground hidden sm:inline">
            {isHi ? 'ट्रेंडिंग' : 'Trending'}
          </Link>
          <button
            type="button"
            onClick={() => void i18n.changeLanguage(isHi ? 'en' : 'hi')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-border text-xs hover:bg-muted"
          >
            <Languages className="w-3.5 h-3.5" />
            {isHi ? 'HI' : 'EN'}
          </button>
        </div>
      </header>

      <main className="flex-1 px-6 py-12 max-w-5xl w-full mx-auto space-y-12">
        <section className="max-w-2xl mx-auto text-center space-y-6">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent text-accent-foreground text-xs font-medium border border-accent-foreground/10">
            <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
            {isHi ? 'अंग्रेज़ी और हिन्दी में साक्ष्य-आधारित जांच' : 'Evidence-first verification · EN & HI'}
          </span>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-foreground">
            {t('app.name')}
          </h1>
          <p className="text-lg text-muted-foreground leading-relaxed">{t('app.tagline')}</p>
          <div className="flex flex-wrap gap-3 justify-center">
            <Link to="/auth/signup" className="inline-flex items-center px-6 py-2.5 rounded-lg bg-primary text-primary-foreground font-medium hover:bg-primary/90 transition-colors">
              {t('auth.signUp')}
            </Link>
            <Link to="/auth/signin" className="inline-flex items-center px-6 py-2.5 rounded-lg border border-border bg-card text-foreground font-medium hover:bg-muted transition-colors">
              {t('auth.signIn')}
            </Link>
            <Link to="/trending" className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg border border-border bg-card text-foreground font-medium hover:bg-muted transition-colors">
              <TrendingUp className="w-4 h-4" />
              {isHi ? 'सार्वजनिक रिपोर्ट' : 'Trending Checks'}
            </Link>
          </div>
          <p className="text-xs text-muted-foreground">{t('methodology.stance')}</p>
        </section>

        {/* Clearly labelled Sample Report preview (no login required) */}
        <section className="bg-card border border-border rounded-2xl p-6 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div>
              <span className="inline-block px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[11px] font-semibold uppercase tracking-wide">
                {isHi ? 'नमूना डेमो रिपोर्ट (लॉगिन आवश्यक नहीं)' : 'Sample Demo Report — No Login Needed'}
              </span>
              <h2 className="text-lg font-bold mt-1">
                {isHi ? 'उदाहरण: बेंगलुरु हाउसिंग मार्केट दावा' : 'Example: Standard Reference Fact-Check'}
              </h2>
            </div>
            <Link to="/auth/signup" className="text-xs text-primary font-medium hover:underline">
              {isHi ? 'अपना लेख जांचें →' : 'Verify your own article →'}
            </Link>
          </div>

          <div className="border border-border rounded-xl p-4 space-y-3 bg-background/50">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="font-medium text-sm">
                {isHi
                  ? 'दावा: "समुद्र तल पर शुद्ध पानी 100°C (212°F) पर उबलता है।"'
                  : 'Claim: "Pure water boils at 100°C (212°F) at standard sea-level atmospheric pressure."'}
              </p>
              <div className="flex items-center gap-1.5">
                <LabelBadge label="SUPPORTED" />
                <StrengthBadge strength="HIGH" />
              </div>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {isHi
                ? 'उच्च-विश्वसनीयता वाले वैज्ञानिक और संदर्भ स्रोत इस बात की सीधी पुष्टि करते हैं कि 1 atm दाब पर शुद्ध पानी 100°C पर उबलता है।'
                : 'Multiple authoritative reference sources directly confirm that at 1 atm (standard sea-level pressure), pure water boils at 100°C (212°F). This is a static example showing how Verity AI formats verdicts, evidence strength, and citations.'}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px]">
              {[
                { k: isHi ? 'स्रोत गुणवत्ता' : 'Source Quality', v: 95 },
                { k: isHi ? 'पुष्टि' : 'Corroboration', v: 90 },
                { k: isHi ? 'नवीनता' : 'Recency', v: 85 },
                { k: isHi ? 'प्रत्यक्षता' : 'Directness', v: 95 },
              ].map((m) => (
                <div key={m.k} className="space-y-1">
                  <div className="flex justify-between text-muted-foreground">
                    <span>{m.k}</span>
                    <span>{m.v}%</span>
                  </div>
                  <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-600" style={{ width: `${m.v}%` }} />
                  </div>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between text-xs pt-2 border-t border-border">
              <span className="text-muted-foreground">britannica.com · REFERENCE</span>
              <RelationshipBadge relationship="SUPPORTS" />
            </div>
          </div>
        </section>
      </main>

      <footer className="px-6 py-4 border-t border-border text-xs text-muted-foreground flex flex-wrap items-center justify-between gap-3 max-w-6xl w-full mx-auto">
        <span>{t('methodology.stance')}</span>
        <div className="flex flex-wrap gap-4">
          <Link to="/about" className="hover:underline">{isHi ? 'हमारे बारे में' : 'About'}</Link>
          <Link to="/methodology" className="hover:underline">{isHi ? 'यह कैसे काम करता है' : 'How It Works'}</Link>
          <Link to="/privacy" className="hover:underline">{isHi ? 'गोपनीयता' : 'Privacy'}</Link>
          <Link to="/terms" className="hover:underline">{isHi ? 'शर्तें' : 'Terms'}</Link>
        </div>
      </footer>
      <FloatingChat />
    </div>
  );
}

export function TrendingPage() {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  const { data = [], isLoading, error, refetch } = useQuery({
    queryKey: ['trending'],
    queryFn: async () => {
      const res = await api.get<{
        data: Array<{
          id: string;
          title: string;
          inputType: string;
          reportLanguage: string;
          completedAt: string | null;
          claimCount: number;
          leadLabel: string | null;
          leadStrength: string | null;
        }>;
      }>('/trending');
      return res.data.data;
    },
  });

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link to="/" className="text-xs text-primary hover:underline">← {t('app.back')}</Link>
          <Link to="/app" className="text-xs text-primary hover:underline">{isHi ? 'डैशबोर्ड →' : 'Dashboard →'}</Link>
        </div>
        <div>
          <h1 className="text-3xl font-bold">{isHi ? 'ट्रेंडिंग सार्वजनिक रिपोर्ट' : 'Trending Public Checks'}</h1>
          <p className="text-sm text-muted-foreground">
            {isHi
              ? 'केवल वे रिपोर्ट दिखाई जाती हैं जिन्हें उनके स्वामी ने स्वेच्छा से सार्वजनिक किया है।'
              : 'Only reports explicitly opted into public sharing by their owners appear here.'}
          </p>
        </div>

        {isLoading && <p className="text-sm text-muted-foreground">{t('app.loading')}</p>}
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 text-sm flex items-center justify-between">
            <span>{t('app.error')}</span>
            <button onClick={() => void refetch()} className="underline">{t('app.retry')}</button>
          </div>
        )}
        {!isLoading && !error && data.length === 0 && (
          <div className="bg-card border border-border rounded-xl p-8 text-center text-sm text-muted-foreground">
            {isHi
              ? 'अभी कोई सार्वजनिक रिपोर्ट नहीं है। अपनी किसी भी रिपोर्ट पर "Make Public" चालू करें।'
              : 'No public reports yet. Toggle "Public" on any completed report to feature it here.'}
          </div>
        )}
        <div className="grid gap-3">
          {data.map((item) => (
            <Link
              key={item.id}
              to={`/public/${item.id}`}
              className="bg-card border border-border rounded-xl p-4 hover:bg-muted/40 transition-colors flex flex-wrap items-center justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <p className="font-medium text-sm truncate">{item.title}</p>
                <p className="text-xs text-muted-foreground">
                  {item.claimCount} {isHi ? 'दावे' : 'claims'} · {item.reportLanguage.toUpperCase()} · {item.completedAt ? new Date(item.completedAt).toLocaleDateString() : ''}
                </p>
              </div>
              {item.leadLabel && (
                <div className="flex gap-1.5">
                  <LabelBadge label={item.leadLabel} />
                  {item.leadStrength && <StrengthBadge strength={item.leadStrength} />}
                </div>
              )}
            </Link>
          ))}
        </div>
      </div>
      <FloatingChat />
    </div>
  );
}

export function PublicReportPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const { data: report, isLoading, error, refetch } = useQuery({
    queryKey: ['public-report', id],
    queryFn: async () => (await api.get<{ data: SharedReportData }>(`/trending/${id}`)).data.data,
  });
  return <ReportViewer report={report} isLoading={isLoading} error={Boolean(error)} onRetry={() => void refetch()} />;
}

interface SharedReportData {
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
}

function ReportViewer({
  report,
  isLoading,
  error,
  onRetry,
}: {
  report: SharedReportData | undefined;
  isLoading: boolean;
  error: boolean;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  if (isLoading) return <div className="min-h-screen flex items-center justify-center text-sm">{t('app.loading')}</div>;
  if (error || !report) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 p-6 text-center">
        <h1 className="text-xl font-bold">Report unavailable</h1>
        <p className="text-sm text-muted-foreground">This link is invalid, private, revoked, or expired.</p>
        <div className="flex gap-3">
          <button onClick={onRetry} className="px-3 py-1.5 rounded border border-border text-xs">{t('app.retry')}</button>
          <Link to="/" className="text-primary underline text-sm">Go home</Link>
        </div>
      </div>
    );
  }
  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="space-y-2 border-b border-border pb-4">
          <p className="text-xs font-semibold text-primary">Verity AI · Public Report (v{report.methodologyVersion})</p>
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

export function SharedReportPage() {
  const { token = '' } = useParams();
  const { data: report, isLoading, error, refetch } = useQuery({
    queryKey: ['share', token],
    queryFn: async () => (await api.get<{ data: SharedReportData }>(`/shares/${token}`)).data.data,
  });
  return <ReportViewer report={report} isLoading={isLoading} error={Boolean(error)} onRetry={() => void refetch()} />;
}

export function AboutPage() {
  const { i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-2xl mx-auto space-y-4">
        <Link to="/" className="text-xs text-primary hover:underline">← {isHi ? 'वापस' : 'Back'}</Link>
        <h1 className="text-3xl font-bold">{isHi ? 'Verity AI के बारे में' : 'About Verity AI'}</h1>
        <p className="text-sm text-muted-foreground leading-relaxed">
          {isHi
            ? 'Verity AI एक शोध-आधारित तथ्य-जांच मंच है जो समाचारों और दावों को तोड़कर स्वतंत्र वेब स्रोतों से उनकी तुलना करता है।'
            : 'Verity AI is an evidence-first research workbench built to help readers, journalists, and students break down articles and verify claims against independent web sources in English and Hindi.'}
        </p>
        <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-4 text-xs">
          {isHi
            ? 'अस्वीकरण: AI-सहायता प्राप्त विश्लेषण गलतियाँ कर सकता है। महत्वपूर्ण निर्णय लेने से पहले हमेशा मूल स्रोतों की जांच करें।'
            : 'AI Accuracy Disclaimer: AI-assisted evidence analysis can make mistakes or miss context. Always inspect the cited primary sources before drawing conclusions.'}
        </div>
      </div>
    </div>
  );
}

export function MethodologyPage() {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-2xl mx-auto space-y-4">
        <Link to="/" className="text-xs text-primary hover:underline">← {isHi ? 'वापस' : 'Back'}</Link>
        <h1 className="text-3xl font-bold">{t('methodology.title')}</h1>
        <p className="text-muted-foreground">{t('methodology.stance')}</p>
        <div className="bg-card border border-border rounded-xl p-5 space-y-2 text-sm">
          <p className="font-semibold">{isHi ? 'साक्ष्य शक्ति सूत्र' : 'Evidence Strength Formula'}</p>
          <p className="font-mono text-xs bg-muted p-2 rounded">S = 0.35 × SourceQuality + 0.25 × Corroboration + 0.20 × Recency + 0.20 × Directness</p>
          <p className="text-muted-foreground">HIGH ≥ 0.70 · MODERATE ≥ 0.40 · LOW &lt; 0.40</p>
        </div>
      </div>
    </div>
  );
}

export function PrivacyPage() {
  const { i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-2xl mx-auto space-y-4">
        <Link to="/" className="text-xs text-primary hover:underline">← {isHi ? 'वापस' : 'Back'}</Link>
        <h1 className="text-3xl font-bold">{isHi ? 'गोपनीयता नीति' : 'Privacy Policy'}</h1>
        <p className="text-sm text-muted-foreground leading-relaxed">
          {isHi
            ? 'आपकी जांच डिफ़ॉल्ट रूप से निजी रहती हैं। केवल वे रिपोर्ट सार्वजनिक होती हैं जिन्हें आप स्वयं साझा या सार्वजनिक करते हैं। आप सेटिंग्स से किसी भी समय अपना खाता हटा सकते हैं।'
            : 'Submitted investigations are private by default. They are never shown to other users unless you create a share link or explicitly opt into public visibility. Refresh tokens are stored hashed in httpOnly cookies, and you can delete your account anytime from Settings.'}
        </p>
      </div>
    </div>
  );
}

export function TermsPage() {
  const { i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-2xl mx-auto space-y-4">
        <Link to="/" className="text-xs text-primary hover:underline">← {isHi ? 'वापस' : 'Back'}</Link>
        <h1 className="text-3xl font-bold">{isHi ? 'उपयोग की शर्तें' : 'Terms of Service'}</h1>
        <p className="text-sm text-muted-foreground leading-relaxed">
          {isHi
            ? 'Verity AI शैक्षिक और शोध सहायता के लिए प्रदान किया जाता है। दुरुपयोग, दर-सीमा बायपास या अवैध सामग्री अपलोड करना निषिद्ध है।'
            : 'Verity AI is provided for informational and research assistance only. Automated verdicts are not legal, medical, or financial advice. Abuse, quota circumvention, or uploading malicious/illegal files is prohibited.'}
        </p>
      </div>
    </div>
  );
}
