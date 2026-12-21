import { useState, useEffect, type FormEvent } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  Download,
  Share2,
  Bookmark,
  ExternalLink,
  Send,
  ArrowLeft,
  Flag,
  Image as ImageIcon,
  RotateCcw,
  Globe,
  Lock,
  Clock,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Loader2,
  AlertTriangle,
  FileSearch,
  Copy,
} from 'lucide-react';
import { api } from '../lib/api';
import { LabelBadge, RelationshipBadge, StatusBadge, StrengthBadge } from '../components/Badges';
import { downloadVerdictCard } from '../lib/verdictCard';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Label,
  Modal,
  ReportSkeleton,
  Select,
  Textarea,
  buttonVariants,
  notify,
} from '../components/ui';
import { cn } from '../lib/utils';

const STAGES = [
  'QUEUED',
  'FETCHING',
  'EXTRACTING_CLAIMS',
  'SEARCHING',
  'RETRIEVING_EVIDENCE',
  'ASSESSING',
  'VALIDATING_CITATIONS',
  'FINALIZING',
  'DONE',
];

const VERDICT_DOT_COLORS: Record<string, string> = {
  SUPPORTED: 'bg-emerald-500',
  CONTRADICTED: 'bg-red-500',
  PARTIALLY_SUPPORTED: 'bg-amber-500',
  DISPUTED: 'bg-purple-500',
  INSUFFICIENT_EVIDENCE: 'bg-slate-400',
  NOT_VERIFIABLE: 'bg-zinc-400',
};

interface EvidenceItem {
  id: string;
  relationship: string;
  directness: string;
  relevanceScore: number;
  excerpt: string;
  relevanceNote: string;
  evidenceSource: {
    url: string;
    title: string | null;
    publisherDomain: string;
    sourceType: string;
    fetchStatus: string;
    publishedAt: string | null;
  };
}

interface InvestigationDetail {
  id: string;
  title: string | null;
  inputType: string;
  inputUrl: string | null;
  rawInput: string;
  reportLanguage: string;
  status: string;
  isPublic: boolean;
  createdAt: string;
  completedAt: string | null;
  jobs: Array<{ status: string; stage: string; errorMessage: string | null }>;
  claims: Array<{
    id: string;
    ordinal: number;
    originalText: string;
    category: string;
    status: string;
    assessments: Array<{
      id: string;
      label: string;
      evidenceStrength: string;
      strengthComponents: Record<string, number>;
      summary: string;
      reasoning: string[];
      limitations: string[];
      evidence: EvidenceItem[];
    }>;
  }>;
}

function EvidenceSourceCard({ ev, isHi }: { ev: EvidenceItem; isHi: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="border border-border rounded-xl overflow-hidden bg-background/60">
      <div className="p-3.5 sm:p-4 flex flex-col gap-2.5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
          <a
            href={ev.evidenceSource.url}
            target="_blank"
            rel="noreferrer"
            className="text-sm font-semibold text-primary hover:underline inline-flex items-start gap-1.5 break-words min-w-0"
          >
            <span className="break-words">{ev.evidenceSource.title || ev.evidenceSource.publisherDomain}</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-1" aria-hidden="true" />
          </a>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <RelationshipBadge relationship={ev.relationship} />
            <Badge tone="neutral">{ev.evidenceSource.sourceType}</Badge>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="truncate max-w-full">
            {ev.evidenceSource.publisherDomain}
            {ev.evidenceSource.publishedAt
              ? ` · ${new Date(ev.evidenceSource.publishedAt).toLocaleDateString()}`
              : ''}
          </span>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className="inline-flex items-center gap-1 min-h-[40px] sm:min-h-[32px] px-2.5 rounded-lg border border-border bg-card text-xs font-medium text-foreground hover:bg-muted transition-colors"
          >
            {open
              ? isHi ? 'उद्धरण छिपाएं' : 'Hide excerpt'
              : isHi ? 'उद्धरण देखें' : 'Show excerpt'}
            {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        {open && (
          <div className="pt-3 border-t border-border space-y-2 text-sm text-foreground/90 leading-relaxed animate-fade-in">
            <blockquote className="pl-3 border-l-2 border-primary/40 text-muted-foreground italic break-words">
              {ev.excerpt || (isHi ? 'कोई उद्धरण उपलब्ध नहीं।' : 'No excerpt captured.')}
            </blockquote>
            {ev.relevanceNote && (
              <p className="text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">{isHi ? 'प्रासंगिकता:' : 'Relevance:'}</span>{' '}
                {ev.relevanceNote}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function InvestigationDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  const queryClient = useQueryClient();

  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [qaHistory, setQaHistory] = useState<Array<{ q: string; a: string }>>([]);
  const [asking, setAsking] = useState(false);
  const [activeClaimId, setActiveClaimId] = useState<string | null>(null);
  const [bookmarked, setBookmarked] = useState(false);
  const [feedbackClaimId, setFeedbackClaimId] = useState<string | null>(null);
  const [feedbackReason, setFeedbackReason] = useState('INCORRECT_LABEL');
  const [feedbackDetails, setFeedbackDetails] = useState('');
  const [submittingFeedback, setSubmittingFeedback] = useState(false);

  const { data: inv, isLoading, error, refetch } = useQuery({
    queryKey: ['investigation', id],
    queryFn: async () => (await api.get<{ data: InvestigationDetail }>(`/investigations/${id}`)).data.data,
    refetchInterval: (query) => {
      const s = query.state.data?.status;
      return s === 'QUEUED' || s === 'PROCESSING' ? 3000 : false;
    },
  });

  useEffect(() => {
    if (inv?.claims?.length && !activeClaimId) {
      setActiveClaimId(inv.claims[0]!.id);
    }
  }, [inv?.claims, activeClaimId]);

  const jumpToClaim = (claimId: string) => {
    setActiveClaimId(claimId);
    const el = document.getElementById(`claim-${claimId}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleDownloadMd = async () => {
    try {
      const res = await api.get<string>(`/investigations/${id}/report/markdown`, { responseType: 'text' });
      const blob = new Blob([res.data], { type: 'text/markdown' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `verity-report-${id}.md`;
      a.click();
      URL.revokeObjectURL(url);
      notify.success(isHi ? 'Markdown रिपोर्ट डाउनलोड हुई' : 'Markdown report exported');
    } catch {
      notify.error(isHi ? 'निर्यात विफल' : 'Failed to export report');
    }
  };

  const handleShare = async () => {
    try {
      const res = await api.post<{ data: { path: string } }>(`/investigations/${id}/share`, {
        expiresInDays: 30,
        includeEvidence: true,
      });
      const full = `${window.location.origin}${res.data.data.path}`;
      setShareUrl(full);
      await navigator.clipboard?.writeText(full).catch(() => {});
      notify.success(isHi ? 'साझा लिंक बन गया और कॉपी हो गया!' : 'Share link created & copied!');
    } catch {
      notify.error(isHi ? 'साझा लिंक बनाने में विफल' : 'Failed to create share link');
    }
  };

  const handleTogglePublic = async () => {
    if (!inv) return;
    try {
      const next = !inv.isPublic;
      await api.patch(`/investigations/${id}/visibility`, { isPublic: next });
      notify.success(
        next
          ? isHi ? 'रिपोर्ट सार्वजनिक की गई' : 'Listed on Trending (Public)'
          : isHi ? 'रिपोर्ट निजी की गई' : 'Report set to Private',
      );
      void queryClient.invalidateQueries({ queryKey: ['investigation', id] });
    } catch {
      notify.error(isHi ? 'दृश्यता अपडेट करने में विफल' : 'Failed to update visibility');
    }
  };

  const handleRerun = async () => {
    try {
      const res = await api.post<{ data: { investigationId: string } }>(`/investigations/${id}/rerun`);
      notify.success(isHi ? 'पुनः जांच शुरू' : 'Re-run queued');
      navigate(`/app/investigations/${res.data.data.investigationId}`);
    } catch {
      notify.error(isHi ? 'पुनः जांच विफल' : 'Re-run failed');
    }
  };

  const handleSubmitFeedback = async (e: FormEvent) => {
    e.preventDefault();
    if (!feedbackClaimId) return;
    setSubmittingFeedback(true);
    try {
      await api.post(`/investigations/${id}/claims/${feedbackClaimId}/report-verdict`, {
        reason: feedbackReason,
        details: feedbackDetails.trim() || undefined,
      });
      notify.success(isHi ? 'समीक्षा के लिए भेजा गया' : 'Submitted for admin review');
      setFeedbackClaimId(null);
      setFeedbackDetails('');
    } catch {
      notify.error(isHi ? 'फीडबैक भेजने में विफल' : 'Failed to submit feedback');
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const handleBookmark = async () => {
    try {
      await api.post('/library/bookmarks', { targetType: 'INVESTIGATION', targetId: id });
      setBookmarked(true);
      notify.success(isHi ? 'पुस्तकालय में सहेजा गया' : 'Saved to Research Library');
    } catch {
      notify.error(isHi ? 'सहेजने में विफल' : 'Could not bookmark');
    }
  };

  const handleCancel = async () => {
    try {
      await api.post(`/investigations/${id}/cancel`);
      notify.success(isHi ? 'रद्द करने का अनुरोध भेजा गया' : 'Cancellation requested');
      void queryClient.invalidateQueries({ queryKey: ['investigation', id] });
    } catch {
      notify.error(isHi ? 'रद्द करने में विफल' : 'Could not cancel investigation');
    }
  };

  const handleAsk = async (e: FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    setAsking(true);
    try {
      const q = question.trim();
      const res = await api.post<{ data: { answer: string } }>(`/investigations/${id}/ask`, { question: q });
      setQaHistory((prev) => [...prev, { q, a: res.data.data.answer }]);
      setQuestion('');
    } catch {
      notify.error(isHi ? 'सहायक अनुरोध विफल' : 'Assistant request failed');
    } finally {
      setAsking(false);
    }
  };

  if (isLoading) return <ReportSkeleton />;
  if (error) return <ErrorState onRetry={() => void refetch()} />;
  if (!inv) {
    return (
      <EmptyState
        icon={FileSearch}
        title={isHi ? 'जांच नहीं मिली' : 'Investigation not found'}
        action={
          <Link to="/app/investigations" className={buttonVariants({ variant: 'primary' })}>
            {t('app.back')}
          </Link>
        }
      />
    );
  }

  const latestJob = inv.jobs[0];
  const stageIdx = latestJob ? Math.max(0, STAGES.indexOf(latestJob.stage)) : 0;
  const pct = Math.round(((stageIdx + 1) / STAGES.length) * 100);
  const inProgress = inv.status === 'QUEUED' || inv.status === 'PROCESSING';

  const strengthLabels: Record<string, string> = {
    source_quality: isHi ? 'स्रोत गुणवत्ता' : 'Source Quality',
    corroboration: isHi ? 'पुष्टि' : 'Corroboration',
    recency: isHi ? 'नवीनता' : 'Recency',
    directness: isHi ? 'प्रत्यक्षता' : 'Directness',
  };

  return (
    <div className="space-y-6 pb-20 md:pb-4 min-w-0">
      <Link
        to="/app/investigations"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground min-h-[44px] sm:min-h-0"
      >
        <ArrowLeft className="w-4 h-4" /> {t('app.back')}
      </Link>

      {/* Report Header */}
      <header className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="space-y-2 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={inv.status} />
            <Badge tone="neutral">
              {t(`investigation.inputType.${inv.inputType}`, inv.inputType)} · {inv.reportLanguage.toUpperCase()}
            </Badge>
            <span className="text-xs text-muted-foreground">
              {new Date(inv.completedAt ?? inv.createdAt).toLocaleString()}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground break-words">
            {inv.title || `${isHi ? 'जांच' : 'Investigation'} ${inv.id.slice(0, 8)}`}
          </h1>
          {inv.inputUrl && (
            <a
              href={inv.inputUrl}
              target="_blank"
              rel="noreferrer"
              className="text-sm text-primary hover:underline inline-flex items-center gap-1.5 break-all"
            >
              <span className="break-all">{inv.inputUrl}</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </a>
          )}
        </div>

        {/* Desktop Actions */}
        <div className="hidden md:flex flex-wrap gap-2 shrink-0">
          {inProgress && (
            <Button variant="outline" size="sm" onClick={() => void handleCancel()} className="text-destructive border-contradicted-border">
              {t('app.cancel')}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => void handleRerun()}>
            <RotateCcw className="w-4 h-4" /> {isHi ? 'पुनः जांच' : 'Re-run'}
          </Button>
          <Button variant="outline" size="sm" onClick={() => void handleTogglePublic()}>
            {inv.isPublic ? <Globe className="w-4 h-4 text-supported" /> : <Lock className="w-4 h-4" />}
            {inv.isPublic ? (isHi ? 'सार्वजनिक' : 'Public') : (isHi ? 'निजी' : 'Private')}
          </Button>
          <Button variant="outline" size="sm" onClick={() => void handleBookmark()}>
            <Bookmark className={cn('w-4 h-4', bookmarked && 'fill-primary text-primary')} />
            {isHi ? 'सहेजें' : 'Save'}
          </Button>
          <Button variant="outline" size="sm" onClick={() => void handleDownloadMd()}>
            <Download className="w-4 h-4" /> Markdown
          </Button>
          <Button variant="primary" size="sm" onClick={() => void handleShare()}>
            <Share2 className="w-4 h-4" /> {t('app.share')}
          </Button>
        </div>

        {/* Mobile secondary actions (Public / Re-run / Cancel) */}
        <div className="flex md:hidden flex-wrap gap-2">
          {inProgress && (
            <Button variant="outline" size="sm" onClick={() => void handleCancel()} className="text-destructive border-contradicted-border">
              {t('app.cancel')}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => void handleRerun()}>
            <RotateCcw className="w-4 h-4" /> {isHi ? 'पुनः जांच' : 'Re-run'}
          </Button>
          <Button variant="outline" size="sm" onClick={() => void handleTogglePublic()}>
            {inv.isPublic ? <Globe className="w-4 h-4 text-supported" /> : <Lock className="w-4 h-4" />}
            {inv.isPublic ? (isHi ? 'सार्वजनिक' : 'Public') : (isHi ? 'निजी' : 'Private')}
          </Button>
        </div>
      </header>

      {/* Share URL Banner */}
      {shareUrl && (
        <div className="tone-info border rounded-xl p-3.5 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="font-semibold">{isHi ? 'सार्वजनिक लिंक:' : 'Share link:'}</span>{' '}
            <a href={shareUrl} target="_blank" rel="noreferrer" className="underline break-all">
              {shareUrl}
            </a>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void navigator.clipboard?.writeText(shareUrl);
              notify.success(t('app.copied'));
            }}
            className="bg-card text-foreground shrink-0"
          >
            <Copy className="w-4 h-4" /> {t('app.copy')}
          </Button>
        </div>
      )}

      {/* Live Pipeline Progress Stepper */}
      {inProgress && latestJob && (
        <Card className="p-5 sm:p-6 space-y-5 border-primary/25">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Loader2 className="w-5 h-5 animate-spin text-primary shrink-0" />
              <div>
                <p className="font-semibold text-base text-foreground">
                  {t(`investigation.stage.${latestJob.stage}`, latestJob.stage)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {isHi ? 'यह पृष्ठ हर 3 सेकंड में स्वतः अपडेट होता है।' : 'This page updates automatically every 3 seconds.'}
                </p>
              </div>
            </div>
            <span className="text-lg font-bold text-primary tabular-nums">{pct}%</span>
          </div>

          <div className="h-2.5 bg-muted rounded-full overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>

          <ol className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {STAGES.slice(0, -1).map((stage, idx) => {
              const done = idx < stageIdx;
              const current = idx === stageIdx;
              return (
                <li
                  key={stage}
                  className={cn(
                    'flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border',
                    done && 'tone-supported',
                    current && 'tone-info',
                    !done && !current && 'bg-muted/40 text-muted-foreground border-transparent',
                  )}
                >
                  {done ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : current ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <span className="w-4 h-4 rounded-full border border-current/40 shrink-0 text-[10px] flex items-center justify-center">
                      {idx + 1}
                    </span>
                  )}
                  <span className="truncate">{t(`investigation.stage.${stage}`, stage)}</span>
                </li>
              );
            })}
          </ol>
        </Card>
      )}

      {/* Failure Error */}
      {inv.status === 'FAILED' && latestJob?.errorMessage && (
        <ErrorState
          title={isHi ? 'जांच विफल रही' : 'Investigation failed'}
          message={latestJob.errorMessage}
          onRetry={() => void handleRerun()}
        />
      )}

      {/* Summary Bar */}
      {inv.status === 'COMPLETED' && (
        <Card className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-accent/25">
          <div>
            <p className="font-semibold text-base text-foreground">{isHi ? 'विश्लेषण रिपोर्ट' : 'Analysis Report'}</p>
            <p className="text-sm text-muted-foreground">
              {inv.claims.length}{' '}
              {isHi
                ? 'सत्यापन योग्य दावे निकाले और जांचे गए।'
                : `verifiable claim${inv.claims.length === 1 ? '' : 's'} extracted and checked against retrieved sources.`}
            </p>
          </div>
          <span className="text-xs text-muted-foreground">{t('methodology.stance')}</span>
        </Card>
      )}

      {/* Empty Claims */}
      {inv.status === 'COMPLETED' && inv.claims.length === 0 && (
        <div className="tone-partial border rounded-xl p-5 space-y-2">
          <p className="font-semibold flex items-center gap-2 text-base">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            {isHi ? 'कोई सत्यापन योग्य दावा नहीं मिला' : 'No verifiable factual claims were found'}
          </p>
          <p className="text-sm leading-relaxed">
            {isHi
              ? 'ऐसा अक्सर तब होता है जब वेबसाइट स्वचालित रीडिंग रोकती है या इनपुट में केवल विचार/प्रश्न होते हैं। लेख का पाठ कॉपी करके '
              : 'This usually happens if the URL blocked automated reading (or was JS-rendered), or if the input contained only opinions or questions. Try pasting the article text via '}
            <Link to="/app/new" className="underline font-semibold">
              {isHi ? 'नई जांच → पाठ चिपकाएं' : 'New Investigation → Paste text'}
            </Link>
            .
          </p>
        </div>
      )}

      {/* Claim-by-Claim Jump Navigation */}
      {inv.claims.length > 1 && (
        <nav
          aria-label={isHi ? 'दावा नेविगेशन' : 'Claim navigation'}
          className="sticky top-16 z-20 -mx-4 px-4 sm:mx-0 sm:px-0 py-2 bg-background/95 backdrop-blur-md border-b border-border/60"
        >
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            <span className="text-xs font-semibold text-muted-foreground whitespace-nowrap shrink-0 mr-1">
              {isHi ? 'दावे:' : 'Claims:'}
            </span>
            {inv.claims.map((claim) => {
              const label = claim.assessments[0]?.label;
              const isSelected = activeClaimId === claim.id;
              return (
                <button
                  key={claim.id}
                  type="button"
                  onClick={() => jumpToClaim(claim.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors',
                    isSelected
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-card text-foreground border-border hover:bg-muted',
                  )}
                >
                  {label && (
                    <span
                      className={cn(
                        'w-2 h-2 rounded-full shrink-0',
                        VERDICT_DOT_COLORS[label] ?? 'bg-slate-400',
                        isSelected && 'ring-2 ring-white/60',
                      )}
                      aria-hidden="true"
                    />
                  )}
                  <span>#{claim.ordinal}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Claim Cards */}
      <div className="space-y-5">
        {inv.claims.map((claim) => {
          const assessment = claim.assessments[0];
          const comp = assessment?.strengthComponents ?? {};
          const datedSources = (assessment?.evidence ?? [])
            .filter((ev) => ev.evidenceSource.publishedAt)
            .sort(
              (a, b) =>
                new Date(a.evidenceSource.publishedAt!).getTime() -
                new Date(b.evidenceSource.publishedAt!).getTime(),
            );

          return (
            <Card
              key={claim.id}
              id={`claim-${claim.id}`}
              className="p-4 sm:p-6 space-y-5 scroll-mt-32"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-primary">
                      {isHi ? `दावा ${claim.ordinal}` : `Claim ${claim.ordinal}`}
                    </span>
                    <Badge tone="neutral">{claim.category}</Badge>
                  </div>
                  <h2 className="text-base sm:text-lg font-semibold text-foreground leading-snug break-words">
                    {claim.originalText}
                  </h2>
                </div>
                {assessment && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <LabelBadge label={assessment.label} size="md" />
                    <StrengthBadge strength={assessment.evidenceStrength} />
                  </div>
                )}
              </div>

              {assessment && (
                <>
                  <p className="text-sm sm:text-base text-foreground/90 leading-relaxed">
                    {assessment.summary}
                  </p>

                  {/* Evidence Strength Bars */}
                  <div className="bg-muted/35 border border-border rounded-xl p-4 space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {isHi ? 'साक्ष्य शक्ति घटक' : 'Evidence Strength Breakdown'}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                      {(['source_quality', 'corroboration', 'recency', 'directness'] as const).map((k) => {
                        const val = Math.round(Number(comp[k] ?? 0) * 100);
                        return (
                          <div key={k} className="space-y-1.5">
                            <div className="flex justify-between text-xs font-medium">
                              <span className="text-muted-foreground">{strengthLabels[k]}</span>
                              <span className="text-foreground tabular-nums">{val}%</span>
                            </div>
                            <div
                              className="h-2 bg-muted rounded-full overflow-hidden"
                              role="progressbar"
                              aria-valuenow={val}
                              aria-valuemin={0}
                              aria-valuemax={100}
                              aria-label={strengthLabels[k]}
                            >
                              <div
                                className={cn(
                                  'h-full rounded-full transition-all duration-500',
                                  val >= 70 ? 'bg-emerald-600 dark:bg-emerald-400' : val >= 40 ? 'bg-amber-500' : 'bg-slate-500',
                                )}
                                style={{ width: `${val}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        downloadVerdictCard({
                          claimText: claim.originalText,
                          label: assessment.label,
                          strength: assessment.evidenceStrength,
                          date: new Date(inv.completedAt ?? inv.createdAt).toLocaleDateString(),
                          reportUrl: `${window.location.origin}/app/investigations/${inv.id}`,
                        })
                      }
                    >
                      <ImageIcon className="w-4 h-4" />
                      {isHi ? 'निर्णय कार्ड (PNG)' : 'Verdict Card (PNG)'}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setFeedbackClaimId(claim.id)}
                      className="text-partial border-partial-border"
                    >
                      <Flag className="w-4 h-4" />
                      {isHi ? 'गलत निर्णय रिपोर्ट करें' : 'Report wrong verdict'}
                    </Button>
                  </div>

                  {/* Dated Source Timeline */}
                  {datedSources.length > 0 && (
                    <div className="space-y-2.5 bg-muted/30 border border-border rounded-xl p-4">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <Clock className="w-4 h-4" /> {isHi ? 'स्रोत समयरेखा' : 'Source Timeline'}
                      </p>
                      <ol className="space-y-2 border-l-2 border-primary/30 pl-3.5 ml-1">
                        {datedSources.map((ev) => (
                          <li key={ev.id} className="flex flex-wrap items-center gap-2 text-sm sm:text-xs">
                            <span className="font-mono text-muted-foreground tabular-nums">
                              {new Date(ev.evidenceSource.publishedAt!).toISOString().slice(0, 10)}
                            </span>
                            <a
                              href={ev.evidenceSource.url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-primary font-medium hover:underline break-all"
                            >
                              {ev.evidenceSource.publisherDomain}
                            </a>
                            <RelationshipBadge relationship={ev.relationship} />
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {/* Reasoning & Limitations */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {Array.isArray(assessment.reasoning) && assessment.reasoning.length > 0 && (
                      <div className="space-y-1.5 text-sm">
                        <p className="font-semibold text-foreground">{isHi ? 'तर्क' : 'Reasoning'}</p>
                        <ul className="list-disc list-inside text-muted-foreground space-y-1 leading-relaxed">
                          {assessment.reasoning.map((r, i) => (
                            <li key={i}>{r}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {Array.isArray(assessment.limitations) && assessment.limitations.length > 0 && (
                      <div className="space-y-1.5 text-sm">
                        <p className="font-semibold text-partial">{isHi ? 'सीमाएं' : 'Limitations'}</p>
                        <ul className="list-disc list-inside text-muted-foreground space-y-1 leading-relaxed">
                          {assessment.limitations.map((l, i) => (
                            <li key={i}>{l}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Collapsible Evidence Excerpts */}
                  {assessment.evidence.length > 0 && (
                    <div className="space-y-3 pt-3 border-t border-border">
                      <p className="text-sm font-semibold text-foreground">
                        {isHi ? `साक्ष्य स्रोत (${assessment.evidence.length})` : `Evidence Sources (${assessment.evidence.length})`}
                      </p>
                      <div className="grid gap-3">
                        {assessment.evidence.map((ev) => (
                          <EvidenceSourceCard key={ev.id} ev={ev} isHi={isHi} />
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </Card>
          );
        })}
      </div>

      {/* Follow-up Q&A */}
      {inv.claims.length > 0 && (
        <Card className="p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold text-base text-foreground">
                {isHi ? 'इस रिपोर्ट के साक्ष्यों के बारे में पूछें' : 'Ask about the evidence in this report'}
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {isHi
                  ? 'यह बॉक्स केवल ऊपर दिए गए स्रोतों से उत्तर देता है।'
                  : 'Answers strictly from the retrieved sources above.'}
              </p>
            </div>
            <Link to="/app/new" className="text-sm font-medium text-primary hover:underline shrink-0">
              {isHi ? 'नया वेब खोज शुरू करें →' : 'Start new web check →'}
            </Link>
          </div>

          {qaHistory.length > 0 && (
            <div className="space-y-3">
              {qaHistory.map((item, i) => (
                <div key={i} className="space-y-1.5 text-sm">
                  <p className="font-semibold text-foreground">Q: {item.q}</p>
                  <p className="text-muted-foreground bg-muted/50 p-3.5 rounded-xl leading-relaxed">{item.a}</p>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={(e) => void handleAsk(e)} className="flex flex-col sm:flex-row gap-2">
            <Input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={isHi ? 'इन स्रोतों से संबंधित प्रश्न पूछें...' : 'Ask a follow-up question grounded in these sources...'}
              className="flex-1"
            />
            <Button type="submit" disabled={asking || !question.trim()} className="shrink-0">
              {asking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              {isHi ? 'पूछें' : 'Ask'}
            </Button>
          </form>
        </Card>
      )}

      {/* Sticky Mobile Report Action Bar (Share / Export / Bookmark) */}
      <div className="md:hidden fixed bottom-[calc(3.5rem+env(safe-area-inset-bottom))] inset-x-0 z-30 bg-card/95 backdrop-blur-md border-t border-border px-3 py-2 grid grid-cols-3 gap-2 shadow-elevated">
        <Button variant="outline" size="sm" onClick={() => void handleBookmark()} className="w-full px-2">
          <Bookmark className={cn('w-4 h-4 shrink-0', bookmarked && 'fill-primary text-primary')} />
          <span className="truncate">{isHi ? 'सहेजें' : 'Save'}</span>
        </Button>
        <Button variant="outline" size="sm" onClick={() => void handleDownloadMd()} className="w-full px-2">
          <Download className="w-4 h-4 shrink-0" />
          <span className="truncate">{isHi ? 'निर्यात' : 'Export'}</span>
        </Button>
        <Button variant="primary" size="sm" onClick={() => void handleShare()} className="w-full px-2">
          <Share2 className="w-4 h-4 shrink-0" />
          <span className="truncate">{t('app.share')}</span>
        </Button>
      </div>

      {/* Report Wrong Verdict Modal */}
      <Modal
        open={Boolean(feedbackClaimId)}
        onOpenChange={(open) => {
          if (!open) setFeedbackClaimId(null);
        }}
        title={isHi ? 'गलत निर्णय रिपोर्ट करें' : 'Report Wrong Verdict'}
        description={
          isHi
            ? 'आपकी प्रतिक्रिया हमारे एडमिन समीक्षा कतार में भेजी जाएगी।'
            : 'Your feedback will be queued for admin review.'
        }
      >
        <form onSubmit={(e) => void handleSubmitFeedback(e)} className="space-y-4">
          <div>
            <Label htmlFor="feedback-reason">{isHi ? 'कारण' : 'Reason'}</Label>
            <Select
              id="feedback-reason"
              value={feedbackReason}
              onChange={(e) => setFeedbackReason(e.target.value)}
            >
              <option value="INCORRECT_LABEL">{isHi ? 'गलत निर्णय लेबल' : 'Incorrect verdict label'}</option>
              <option value="MISSING_SOURCE">{isHi ? 'महत्वपूर्ण स्रोत गायब है' : 'Missing key source'}</option>
              <option value="MISINTERPRETED_CLAIM">{isHi ? 'दावे का गलत अर्थ' : 'Misinterpreted claim'}</option>
              <option value="OUTDATED_EVIDENCE">{isHi ? 'पुराना साक्ष्य' : 'Outdated evidence'}</option>
              <option value="OTHER">{isHi ? 'अन्य' : 'Other'}</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="feedback-details">{isHi ? 'विवरण (वैकल्पिक)' : 'Details (optional)'}</Label>
            <Textarea
              id="feedback-details"
              rows={3}
              value={feedbackDetails}
              onChange={(e) => setFeedbackDetails(e.target.value)}
              placeholder={isHi ? 'कृपया विवरण या सही स्रोत लिंक जोड़ें...' : 'Optional details or counter-source URL...'}
            />
          </div>
          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-1">
            <Button variant="outline" onClick={() => setFeedbackClaimId(null)}>
              {t('app.cancel')}
            </Button>
            <Button type="submit" disabled={submittingFeedback}>
              {submittingFeedback && <Loader2 className="w-4 h-4 animate-spin" />}
              {t('app.submit')}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
