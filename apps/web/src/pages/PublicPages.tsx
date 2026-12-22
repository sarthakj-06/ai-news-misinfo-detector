import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  ExternalLink,
  TrendingUp,
  ArrowRight,
  SearchCheck,
  FileText,
  Scale,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  AlertTriangle,
  ArrowLeft,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { LabelBadge, RelationshipBadge, StrengthBadge } from '../components/Badges';
import { PublicShell } from '../components/Layout';
import {
  Badge,
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  ListSkeleton,
  ReportSkeleton,
  buttonVariants,
} from '../components/ui';
import { cn } from '../lib/utils';

export function LandingPage() {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  const { user } = useAuth();
  const [excerptOpen, setExcerptOpen] = useState(false);

  const steps = [
    {
      icon: FileText,
      title: isHi ? '1. दावा या लेख जोड़ें' : '1. Submit a claim or URL',
      desc: isHi
        ? 'अंग्रेज़ी या हिन्दी में लेख का लिंक, पाठ, दावा या स्क्रीनशॉट/PDF जमा करें।'
        : 'Paste a news URL, article text, single claim, or upload a screenshot/PDF in EN or HI.',
    },
    {
      icon: SearchCheck,
      title: isHi ? '2. वास्तविक स्रोत खोजें' : '2. Cross-check live sources',
      desc: isHi
        ? 'हमारा 8-चरणीय पाइपलाइन दावे निकालता है और स्वतंत्र वेब स्रोतों को पढ़ता है।'
        : 'Our 8-stage pipeline extracts factual claims, searches the web, and scores source quality.',
    },
    {
      icon: Scale,
      title: isHi ? '3. पारदर्शी रिपोर्ट पाएं' : '3. Read cited evidence',
      desc: isHi
        ? 'हर निर्णय के साथ साक्ष्य शक्ति, सीधे उद्धरण और सीमाएं स्पष्ट रूप से दिखाई जाती हैं।'
        : 'Inspect the verdict badge, evidence strength bars, direct excerpts, and limitations.',
    },
  ];

  const sampleMetrics = [
    { k: isHi ? 'स्रोत गुणवत्ता' : 'Source Quality', v: 95 },
    { k: isHi ? 'पुष्टि' : 'Corroboration', v: 90 },
    { k: isHi ? 'नवीनता' : 'Recency', v: 85 },
    { k: isHi ? 'प्रत्यक्षता' : 'Directness', v: 95 },
  ];

  return (
    <PublicShell showChat>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-16 space-y-14 sm:space-y-16">
        {/* Hero */}
        <section className="max-w-2xl mx-auto text-center space-y-6">
          <Badge tone="primary" size="md" className="mx-auto">
            <span className="w-2 h-2 rounded-full bg-primary animate-pulse" aria-hidden="true" />
            {isHi ? 'अंग्रेज़ी और हिन्दी में साक्ष्य-आधारित जांच' : 'Evidence-first verification · EN & HI'}
          </Badge>

          <div className="space-y-3">
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-foreground leading-[1.12]">
              {t('app.name')}
            </h1>
            <p className="text-base sm:text-lg text-muted-foreground leading-relaxed max-w-xl mx-auto">
              {t('app.tagline')}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 justify-center items-stretch sm:items-center pt-1">
            {user ? (
              <Link to="/app" className={buttonVariants({ variant: 'primary', size: 'lg' })}>
                {isHi ? 'डैशबोर्ड पर जाएं' : 'Go to Dashboard'}
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link to="/auth/signup" className={buttonVariants({ variant: 'primary', size: 'lg' })}>
                  {t('auth.signUp')}
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link to="/auth/signin" className={buttonVariants({ variant: 'outline', size: 'lg' })}>
                  {t('auth.signIn')}
                </Link>
              </>
            )}
            <Link to="/trending" className={buttonVariants({ variant: 'ghost', size: 'lg' })}>
              <TrendingUp className="w-4 h-4" />
              {isHi ? 'सार्वजनिक रिपोर्ट' : 'Trending Checks'}
            </Link>
          </div>

          <p className="text-sm sm:text-xs text-muted-foreground flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <span>{t('methodology.stance')}</span>
          </p>
        </section>

        {/* How It Works */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
          {steps.map(({ icon: Icon, title, desc }) => (
            <Card key={title} className="p-5 sm:p-6 space-y-2.5 card-interactive">
              <div className="w-10 h-10 rounded-lg bg-accent text-primary flex items-center justify-center">
                <Icon className="w-5 h-5" />
              </div>
              <h2 className="text-base font-semibold text-foreground">{title}</h2>
              <p className="text-sm text-muted-foreground leading-relaxed">{desc}</p>
            </Card>
          ))}
        </section>

        {/* Clearly Labelled Sample Report (No Login Needed) */}
        <section aria-labelledby="sample-report-heading">
          <Card className="overflow-hidden border-primary/20 shadow-elevated">
            <div className="p-4 sm:p-6 border-b border-border bg-accent/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1.5 min-w-0">
                <Badge tone="partial">
                  {isHi ? 'नमूना डेमो रिपोर्ट · लॉगिन आवश्यक नहीं' : 'Sample Demo Report · No Login Needed'}
                </Badge>
                <h2 id="sample-report-heading" className="text-lg sm:text-xl font-bold text-foreground">
                  {isHi ? 'उदाहरण: मानक वैज्ञानिक संदर्भ दावा' : 'Example: Standard Reference Fact-Check'}
                </h2>
              </div>
              <Link
                to="/auth/signup"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline min-h-[44px] sm:min-h-0 shrink-0"
              >
                {isHi ? 'अपना लेख जांचें' : 'Verify your own article'}
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <CardContent className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <p className="text-base font-semibold text-foreground leading-snug">
                  {isHi
                    ? 'दावा: "समुद्र तल पर शुद्ध पानी 100°C (212°F) पर उबलता है।"'
                    : 'Claim: "Pure water boils at 100°C (212°F) at standard sea-level atmospheric pressure."'}
                </p>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <LabelBadge label="SUPPORTED" size="md" />
                  <StrengthBadge strength="HIGH" />
                </div>
              </div>

              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                {isHi
                  ? 'उच्च-विश्वसनीयता वाले वैज्ञानिक और संदर्भ स्रोत इस बात की सीधी पुष्टि करते हैं कि 1 atm दाब पर शुद्ध पानी 100°C पर उबलता है। यह एक स्थिर उदाहरण है जो दिखाता है कि Verity AI निर्णय, साक्ष्य शक्ति और उद्धरण कैसे प्रस्तुत करता है।'
                  : 'Multiple authoritative reference sources directly confirm that at 1 atm (standard sea-level pressure), pure water boils at 100°C (212°F). This static example illustrates how Verity AI presents verdicts, evidence strength, and citations.'}
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {sampleMetrics.map((m) => (
                  <div key={m.k} className="space-y-1.5">
                    <div className="flex justify-between text-xs font-medium text-muted-foreground">
                      <span>{m.k}</span>
                      <span className="text-foreground tabular-nums">{m.v}%</span>
                    </div>
                    <div className="h-2 bg-muted rounded-full overflow-hidden">
                      <div className="h-full bg-primary rounded-full" style={{ width: `${m.v}%` }} />
                    </div>
                  </div>
                ))}
              </div>

              {/* Collapsible source excerpt preview */}
              <div className="border border-border rounded-xl overflow-hidden bg-background/60">
                <button
                  type="button"
                  onClick={() => setExcerptOpen((o) => !o)}
                  aria-expanded={excerptOpen}
                  className="w-full px-4 py-3 min-h-[48px] flex flex-wrap items-center justify-between gap-2 text-left hover:bg-muted/50 transition-colors"
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="text-sm font-medium text-foreground">britannica.com</span>
                    <Badge tone="neutral">REFERENCE</Badge>
                    <RelationshipBadge relationship="SUPPORTS" />
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-primary shrink-0">
                    {excerptOpen
                      ? isHi ? 'उद्धरण छिपाएं' : 'Hide excerpt'
                      : isHi ? 'उद्धरण देखें' : 'Show excerpt'}
                    {excerptOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </span>
                </button>
                {excerptOpen && (
                  <div className="px-4 pb-4 pt-2 border-t border-border text-sm text-muted-foreground leading-relaxed">
                    {isHi
                      ? '"मानक वायुमंडलीय दबाव (1 atm या 101.325 kPa) पर शुद्ध जल का क्वथनांक 100°C (212°F) होता है।"'
                      : '"At standard atmospheric pressure (1 atm, or 101.325 kPa), the normal boiling point of pure water is 100°C (212°F)."'}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </section>
      </div>
    </PublicShell>
  );
}

export function TrendingPage() {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  const { user } = useAuth();
  const [langFilter, setLangFilter] = useState<'all' | 'en' | 'hi'>('all');
  const [search, setSearch] = useState('');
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

  const filtered = data.filter((item) => {
    const matchLang = langFilter === 'all' || item.reportLanguage === langFilter;
    const matchSearch = !search.trim() || item.title.toLowerCase().includes(search.trim().toLowerCase());
    return matchLang && matchSearch;
  });

  return (
    <PublicShell showChat>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        <div className="space-y-1.5">
          <Link to={user ? '/app' : '/'} className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline min-h-[44px] sm:min-h-0">
            <ArrowLeft className="w-4 h-4" /> {user ? (isHi ? 'डैशबोर्ड पर वापस' : 'Back to Dashboard') : t('app.back')}
          </Link>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            {isHi ? 'ट्रेंडिंग सार्वजनिक रिपोर्ट' : 'Trending Public Checks'}
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground">
            {isHi
              ? 'केवल वे रिपोर्ट दिखाई जाती हैं जिन्हें उनके स्वामी ने स्वेच्छा से सार्वजनिक किया है।'
              : 'Only reports explicitly opted into public sharing by their owners appear here.'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isHi ? 'सार्वजनिक रिपोर्ट खोजें...' : 'Search public reports...'}
            className="flex-1 min-h-[44px] px-3.5 rounded-lg border border-input bg-card text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <div className="flex gap-1.5" role="group" aria-label={isHi ? 'भाषा फ़िल्टर' : 'Filter by language'}>
            {(['all', 'en', 'hi'] as const).map((lng) => (
              <button
                key={lng}
                type="button"
                onClick={() => setLangFilter(lng)}
                className={cn(
                  'min-h-[44px] px-3.5 rounded-lg border text-sm font-medium transition-colors',
                  langFilter === lng
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-card text-foreground border-border hover:bg-muted',
                )}
              >
                {lng === 'all' ? (isHi ? 'सभी' : 'All') : lng.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {isLoading && <ListSkeleton rows={5} />}
        {error && <ErrorState onRetry={() => void refetch()} />}
        {!isLoading && !error && filtered.length === 0 && (
          <EmptyState
            icon={TrendingUp}
            title={isHi ? 'कोई सार्वजनिक रिपोर्ट नहीं मिली' : 'No public reports found'}
            description={
              data.length === 0
                ? isHi
                  ? 'अपनी किसी भी पूर्ण रिपोर्ट पर "Public" चालू करके यहाँ साझा करें।'
                  : 'Toggle "Public" on any completed report to feature it here.'
                : isHi
                  ? 'खोज या भाषा फ़िल्टर बदलकर पुनः प्रयास करें।'
                  : 'Try clearing your search or language filter.'
            }
            action={
              <Link to="/app/new" className={buttonVariants({ variant: 'primary' })}>
                {isHi ? 'नई जांच शुरू करें' : 'Start a check'}
              </Link>
            }
          />
        )}

        {!isLoading && !error && filtered.length > 0 && (
          <div className="grid gap-3">
            {filtered.map((item) => (
              <Link
                key={item.id}
                to={`/public/${item.id}`}
                className="block bg-card border border-border rounded-xl p-4 sm:p-5 card-interactive"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-semibold text-base text-foreground break-words">{item.title}</p>
                    <p className="text-sm sm:text-xs text-muted-foreground">
                      {item.claimCount} {isHi ? 'दावे' : 'claims'} · {item.reportLanguage.toUpperCase()}
                      {item.completedAt ? ` · ${new Date(item.completedAt).toLocaleDateString()}` : ''}
                    </p>
                  </div>
                  {item.leadLabel && (
                    <div className="flex flex-wrap gap-1.5 shrink-0">
                      <LabelBadge label={item.leadLabel} />
                      {item.leadStrength && <StrengthBadge strength={item.leadStrength} />}
                    </div>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </PublicShell>
  );
}

export function PublicReportPage() {
  const { id = '' } = useParams();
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
  const { i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');

  return (
    <PublicShell showChat>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        {isLoading ? (
          <ReportSkeleton />
        ) : error || !report ? (
          <ErrorState
            title={isHi ? 'रिपोर्ट उपलब्ध नहीं है' : 'Report unavailable'}
            message={
              isHi
                ? 'यह लिंक अमान्य, निजी, रद्द या समाप्त हो गया है।'
                : 'This link is invalid, private, revoked, or expired.'
            }
            onRetry={onRetry}
          />
        ) : (
          <>
            <header className="space-y-2 border-b border-border pb-5">
              <Badge tone="primary">
                {isHi ? `सार्वजनिक रिपोर्ट (v${report.methodologyVersion})` : `Public Report · v${report.methodologyVersion}`}
              </Badge>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                {report.title || (isHi ? 'जांच रिपोर्ट' : 'Investigation Report')}
              </h1>
              <p className="text-sm text-muted-foreground">{report.disclaimer}</p>
            </header>

            <div className="space-y-4">
              {report.claims.map((c) => (
                <Card key={c.id} className="p-4 sm:p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                    <p className="text-base font-semibold text-foreground leading-snug">
                      <span className="text-muted-foreground mr-1.5">#{c.ordinal}</span>
                      {c.originalText}
                    </p>
                    {c.assessment && (
                      <div className="flex flex-wrap gap-1.5 shrink-0">
                        <LabelBadge label={c.assessment.label} />
                        <StrengthBadge strength={c.assessment.evidenceStrength} />
                      </div>
                    )}
                  </div>
                  {c.assessment && (
                    <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">{c.assessment.summary}</p>
                  )}
                  {c.evidence.length > 0 && (
                    <div className="space-y-2 pt-3 border-t border-border">
                      {c.evidence.map((ev, i) => (
                        <div key={i} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                          <a
                            href={ev.url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-primary hover:underline inline-flex items-center gap-1 break-all min-h-[36px]"
                          >
                            {ev.title || ev.publisherDomain}
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                          </a>
                          <RelationshipBadge relationship={ev.relationship} />
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              ))}
            </div>
          </>
        )}
      </div>
    </PublicShell>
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

function InfoLayout({ title, children }: { title: string; children: React.ReactNode }) {
  const { i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  return (
    <PublicShell showChat>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline min-h-[44px] sm:min-h-0">
          <ArrowLeft className="w-4 h-4" /> {isHi ? 'वापस' : 'Back'}
        </Link>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">{title}</h1>
        <div className="space-y-4 text-base text-muted-foreground leading-relaxed">{children}</div>
      </div>
    </PublicShell>
  );
}

export function AboutPage() {
  const { i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  return (
    <InfoLayout title={isHi ? 'Verity AI के बारे में' : 'About Verity AI'}>
      <p>
        {isHi
          ? 'Verity AI एक शोध-आधारित तथ्य-जांच मंच है जो समाचारों और दावों को तोड़कर स्वतंत्र वेब स्रोतों से उनकी तुलना करता है।'
          : 'Verity AI is an evidence-first research workbench built to help readers, journalists, and students break down articles and verify claims against independent web sources in English and Hindi.'}
      </p>
      <div className={cn('tone-partial border rounded-xl p-4 sm:p-5 flex items-start gap-3 text-sm')}>
        <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
        <p>
          {isHi
            ? 'AI सटीकता अस्वीकरण: AI-सहायता प्राप्त विश्लेषण गलतियाँ कर सकता है या संदर्भ छोड़ सकता है। महत्वपूर्ण निर्णय लेने से पहले हमेशा मूल स्रोतों की जांच करें।'
            : 'AI Accuracy Disclaimer: AI-assisted evidence analysis can make mistakes or miss context. Always inspect the cited primary sources before drawing conclusions.'}
        </p>
      </div>
    </InfoLayout>
  );
}

export function MethodologyPage() {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  return (
    <InfoLayout title={t('methodology.title')}>
      <p>{t('methodology.stance')}</p>
      <Card className="p-5 space-y-3 text-foreground">
        <p className="font-semibold text-base">{isHi ? 'साक्ष्य शक्ति सूत्र' : 'Evidence Strength Formula'}</p>
        <p className="font-mono text-sm bg-muted p-3 rounded-lg overflow-x-auto">
          S = 0.35 × SourceQuality + 0.25 × Corroboration + 0.20 × Recency + 0.20 × Directness
        </p>
        <p className="text-sm text-muted-foreground">HIGH ≥ 0.70 · MODERATE ≥ 0.40 · LOW &lt; 0.40</p>
      </Card>
    </InfoLayout>
  );
}

export function PrivacyPage() {
  const { i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  return (
    <InfoLayout title={isHi ? 'गोपनीयता नीति' : 'Privacy Policy'}>
      <p>
        {isHi
          ? 'आपकी जांच डिफ़ॉल्ट रूप से निजी रहती हैं। केवल वे रिपोर्ट सार्वजनिक होती हैं जिन्हें आप स्वयं साझा या सार्वजनिक करते हैं। रिफ्रेश टोकन हैश करके httpOnly कुकीज़ में रखे जाते हैं, और आप सेटिंग्स से किसी भी समय अपना खाता हटा सकते हैं।'
          : 'Submitted investigations are private by default. They are never shown to other users unless you create a share link or explicitly opt into public visibility. Refresh tokens are stored hashed in httpOnly cookies, and you can delete your account anytime from Settings.'}
      </p>
    </InfoLayout>
  );
}

export function TermsPage() {
  const { i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  return (
    <InfoLayout title={isHi ? 'उपयोग की शर्तें' : 'Terms of Service'}>
      <p>
        {isHi
          ? 'Verity AI शैक्षिक और शोध सहायता के लिए प्रदान किया जाता है। स्वचालित निर्णय कानूनी, चिकित्सा या वित्तीय सलाह नहीं हैं। दुरुपयोग, दर-सीमा बायपास या अवैध सामग्री अपलोड करना निषिद्ध है।'
          : 'Verity AI is provided for informational and research assistance only. Automated verdicts are not legal, medical, or financial advice. Abuse, quota circumvention, or uploading malicious or illegal files is prohibited.'}
      </p>
    </InfoLayout>
  );
}
