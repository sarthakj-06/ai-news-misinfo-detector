import { useState, type FormEvent } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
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
} from 'lucide-react';
import { api } from '../lib/api';
import { LabelBadge, RelationshipBadge, StatusBadge, StrengthBadge } from '../components/Badges';
import { downloadVerdictCard } from '../lib/verdictCard';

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
      evidence: Array<{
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
      }>;
    }>;
  }>;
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
  const [feedbackClaimId, setFeedbackClaimId] = useState<string | null>(null);
  const [feedbackReason, setFeedbackReason] = useState('INCORRECT_LABEL');
  const [feedbackDetails, setFeedbackDetails] = useState('');

  const { data: inv, isLoading, error, refetch } = useQuery({
    queryKey: ['investigation', id],
    queryFn: async () => (await api.get<{ data: InvestigationDetail }>(`/investigations/${id}`)).data.data,
    refetchInterval: (query) => {
      const s = query.state.data?.status;
      return s === 'QUEUED' || s === 'PROCESSING' ? 3000 : false;
    },
  });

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
    } catch {
      toast.error('Failed to export report');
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
      toast.success(isHi ? 'साझा लिंक बन गया और कॉपी हो गया!' : 'Share link created & copied!');
    } catch {
      toast.error('Failed to create share link');
    }
  };

  const handleTogglePublic = async () => {
    if (!inv) return;
    try {
      const next = !inv.isPublic;
      await api.patch(`/investigations/${id}/visibility`, { isPublic: next });
      toast.success(next ? (isHi ? 'रिपोर्ट सार्वजनिक की गई' : 'Listed on Trending (Public)') : (isHi ? 'रिपोर्ट निजी की गई' : 'Report set to Private'));
      void queryClient.invalidateQueries({ queryKey: ['investigation', id] });
    } catch {
      toast.error('Failed to update visibility');
    }
  };

  const handleRerun = async () => {
    try {
      const res = await api.post<{ data: { investigationId: string } }>(`/investigations/${id}/rerun`);
      toast.success(isHi ? 'पुनः जांच शुरू' : 'Re-run queued');
      navigate(`/app/investigations/${res.data.data.investigationId}`);
    } catch {
      toast.error('Re-run failed');
    }
  };

  const handleSubmitFeedback = async (e: FormEvent) => {
    e.preventDefault();
    if (!feedbackClaimId) return;
    try {
      await api.post(`/investigations/${id}/claims/${feedbackClaimId}/report-verdict`, {
        reason: feedbackReason,
        details: feedbackDetails.trim() || undefined,
      });
      toast.success(isHi ? 'समीक्षा के लिए भेजा गया' : 'Submitted for admin review');
      setFeedbackClaimId(null);
      setFeedbackDetails('');
    } catch {
      toast.error('Failed to submit feedback');
    }
  };

  const handleBookmark = async () => {
    try {
      await api.post('/library/bookmarks', { targetType: 'INVESTIGATION', targetId: id });
      toast.success(isHi ? 'पुस्तकालय में सहेजा गया' : 'Saved to Research Library');
    } catch {
      toast.error('Could not bookmark');
    }
  };

  const handleCancel = async () => {
    await api.post(`/investigations/${id}/cancel`);
    toast.success('Cancellation requested');
    void queryClient.invalidateQueries({ queryKey: ['investigation', id] });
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
      toast.error('Assistant request failed');
    } finally {
      setAsking(false);
    }
  };

  if (isLoading) return <div className="p-8 text-sm text-muted-foreground">{t('app.loading')}</div>;
  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 text-sm flex items-center justify-between">
        <span>{t('app.error')}</span>
        <button onClick={() => void refetch()} className="underline">{t('app.retry')}</button>
      </div>
    );
  }
  if (!inv) return <div className="p-8 text-sm text-muted-foreground">Investigation not found.</div>;

  const latestJob = inv.jobs[0];
  const stageIdx = latestJob ? Math.max(0, STAGES.indexOf(latestJob.stage)) : 0;
  const pct = Math.round(((stageIdx + 1) / STAGES.length) * 100);

  return (
    <div className="space-y-6">
      <Link to="/app/investigations" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="w-3.5 h-3.5" /> {t('app.back')}
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="flex items-center gap-2 flex-wrap">
            <StatusBadge status={inv.status} />
            <span className="text-xs text-muted-foreground">{t(`investigation.inputType.${inv.inputType}`, inv.inputType)} · {inv.reportLanguage.toUpperCase()}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">{inv.title || `Investigation ${inv.id.slice(0, 8)}`}</h1>
          {inv.inputUrl && (
            <a href={inv.inputUrl} target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline inline-flex items-center gap-1">
              {inv.inputUrl} <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {(inv.status === 'QUEUED' || inv.status === 'PROCESSING') && (
            <button onClick={() => void handleCancel()} className="px-3 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-medium hover:bg-red-50">
              {t('app.cancel')}
            </button>
          )}
          <button onClick={() => void handleRerun()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-medium hover:bg-muted">
            <RotateCcw className="w-3.5 h-3.5" /> {isHi ? 'पुनः जांच' : 'Re-run'}
          </button>
          <button onClick={() => void handleTogglePublic()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-medium hover:bg-muted">
            {inv.isPublic ? <Globe className="w-3.5 h-3.5 text-emerald-600" /> : <Lock className="w-3.5 h-3.5" />}
            {inv.isPublic ? (isHi ? 'सार्वजनिक' : 'Public') : (isHi ? 'निजी' : 'Private')}
          </button>
          <button onClick={() => void handleBookmark()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-medium hover:bg-muted">
            <Bookmark className="w-3.5 h-3.5" /> {isHi ? 'सहेजें' : 'Save'}
          </button>
          <button onClick={() => void handleDownloadMd()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-medium hover:bg-muted">
            <Download className="w-3.5 h-3.5" /> Markdown
          </button>
          <button onClick={() => void handleShare()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90">
            <Share2 className="w-3.5 h-3.5" /> {t('app.share')}
          </button>
        </div>
      </div>

      {shareUrl && (
        <div className="bg-accent/50 border border-border rounded-lg p-3 text-xs flex flex-wrap items-center justify-between gap-2">
          <span>Public read-only link: <a href={shareUrl} target="_blank" rel="noreferrer" className="text-primary underline">{shareUrl}</a></span>
        </div>
      )}

      {(inv.status === 'QUEUED' || inv.status === 'PROCESSING') && latestJob && (
        <div className="bg-card border border-border rounded-xl p-5 space-y-2">
          <div className="flex justify-between text-xs font-medium">
            <span>{t(`investigation.stage.${latestJob.stage}`, latestJob.stage)}</span>
            <span>{pct}%</span>
          </div>
          <div className="h-2 bg-muted rounded-full overflow-hidden">
            <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}

      {inv.status === 'FAILED' && latestJob?.errorMessage && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 text-sm">
          {latestJob.errorMessage}
        </div>
      )}

      {inv.status === 'COMPLETED' && (
        <div className="bg-card border border-border rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
          <div>
            <p className="font-semibold">{isHi ? 'विश्लेषण रिपोर्ट' : 'Analysis Report'}</p>
            <p className="text-xs text-muted-foreground">
              {inv.claims.length} {isHi ? 'सत्यापन योग्य दावे निकाले और जांचे गए।' : `verifiable claim${inv.claims.length === 1 ? '' : 's'} extracted and checked against retrieved sources.`}
            </p>
          </div>
          <span className="text-xs text-muted-foreground">{t('methodology.stance')}</span>
        </div>
      )}

      {inv.status === 'COMPLETED' && inv.claims.length === 0 && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-5 text-sm space-y-2">
          <p className="font-semibold">No verifiable factual claims were found</p>
          <p className="text-xs">
            This usually happens if the URL blocked automated reading (or was JS-rendered), or if the input contained only opinions/questions. Try copying the article text and submitting it via{' '}
            <Link to="/app/new" className="underline font-medium">New Investigation → Paste text</Link>.
          </p>
        </div>
      )}

      <div className="space-y-4">
        {inv.claims.map((claim) => {
          const assessment = claim.assessments[0];
          const comp = assessment?.strengthComponents ?? {};
          const datedSources = (assessment?.evidence ?? [])
            .filter((ev) => ev.evidenceSource.publishedAt)
            .sort((a, b) => new Date(a.evidenceSource.publishedAt!).getTime() - new Date(b.evidenceSource.publishedAt!).getTime());

          return (
            <section key={claim.id} className="bg-card border border-border rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 flex-1 min-w-0">
                  <p className="text-xs font-medium text-muted-foreground">Claim {claim.ordinal} · {claim.category}</p>
                  <p className="font-medium text-foreground">{claim.originalText}</p>
                </div>
                {assessment && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <LabelBadge label={assessment.label} />
                    <StrengthBadge strength={assessment.evidenceStrength} />
                  </div>
                )}
              </div>

              {assessment && (
                <>
                  <p className="text-sm text-foreground/90 leading-relaxed">{assessment.summary}</p>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        downloadVerdictCard({
                          claimText: claim.originalText,
                          label: assessment.label,
                          strength: assessment.evidenceStrength,
                          date: new Date(inv.completedAt ?? inv.createdAt).toLocaleDateString(),
                          reportUrl: `${window.location.origin}/app/investigations/${inv.id}`,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-border text-[11px] font-medium hover:bg-muted"
                    >
                      <ImageIcon className="w-3 h-3" /> {isHi ? 'निर्णय कार्ड (PNG)' : 'Verdict Card (PNG)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setFeedbackClaimId(claim.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-border text-[11px] font-medium text-amber-700 hover:bg-amber-50"
                    >
                      <Flag className="w-3 h-3" /> {isHi ? 'गलत निर्णय रिपोर्ट करें' : 'Report wrong verdict'}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                    {(['source_quality', 'corroboration', 'recency', 'directness'] as const).map((k) => {
                      const val = Math.round(Number(comp[k] ?? 0) * 100);
                      return (
                        <div key={k} className="space-y-1">
                          <div className="flex justify-between text-[11px] text-muted-foreground">
                            <span className="capitalize">{k.replace('_', ' ')}</span>
                            <span>{val}%</span>
                          </div>
                          <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                            <div className="h-full bg-primary/80" style={{ width: `${val}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {datedSources.length > 0 && (
                    <div className="text-xs space-y-1.5 bg-muted/30 border border-border rounded-lg p-3">
                      <p className="font-semibold flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" /> {isHi ? 'स्रोत समयरेखा' : 'Source Timeline'}
                      </p>
                      <ol className="space-y-1 border-l-2 border-primary/30 pl-3 ml-1">
                        {datedSources.map((ev) => (
                          <li key={ev.id} className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {new Date(ev.evidenceSource.publishedAt!).toISOString().slice(0, 10)}
                            </span>
                            <a href={ev.evidenceSource.url} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                              {ev.evidenceSource.publisherDomain}
                            </a>
                            <RelationshipBadge relationship={ev.relationship} />
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {Array.isArray(assessment.reasoning) && assessment.reasoning.length > 0 && (
                    <div className="text-xs space-y-1">
                      <p className="font-semibold text-foreground">Reasoning</p>
                      <ul className="list-disc list-inside text-muted-foreground space-y-0.5">
                        {assessment.reasoning.map((r, i) => <li key={i}>{r}</li>)}
                      </ul>
                    </div>
                  )}

                  {Array.isArray(assessment.limitations) && assessment.limitations.length > 0 && (
                    <div className="text-xs space-y-1">
                      <p className="font-semibold text-amber-700">Limitations</p>
                      <ul className="list-disc list-inside text-muted-foreground space-y-0.5">
                        {assessment.limitations.map((l, i) => <li key={i}>{l}</li>)}
                      </ul>
                    </div>
                  )}

                  {assessment.evidence.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-border">
                      <p className="text-xs font-semibold">Evidence ({assessment.evidence.length})</p>
                      <div className="grid gap-2">
                        {assessment.evidence.map((ev) => (
                          <div key={ev.id} className="border border-border rounded-lg p-3 text-xs space-y-1.5 bg-background/50">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <a href={ev.evidenceSource.url} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline inline-flex items-center gap-1">
                                {ev.evidenceSource.title || ev.evidenceSource.publisherDomain}
                                <ExternalLink className="w-3 h-3" />
                              </a>
                              <div className="flex items-center gap-1.5">
                                <RelationshipBadge relationship={ev.relationship} />
                                <span className="px-1.5 py-0.5 rounded bg-muted text-muted-foreground">{ev.evidenceSource.sourceType}</span>
                              </div>
                            </div>
                            <p className="text-muted-foreground line-clamp-3">{ev.excerpt}</p>
                            <p className="text-[11px] text-muted-foreground/80">{ev.relevanceNote}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>
          );
        })}
      </div>

      {/* Report wrong verdict modal */}
      {feedbackClaimId && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={(e) => void handleSubmitFeedback(e)} className="bg-card border border-border rounded-xl p-6 w-full max-w-md space-y-4 shadow-xl">
            <h2 className="font-bold text-base">{isHi ? 'गलत निर्णय रिपोर्ट करें' : 'Report Wrong Verdict'}</h2>
            <select
              value={feedbackReason}
              onChange={(e) => setFeedbackReason(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm"
            >
              <option value="INCORRECT_LABEL">Incorrect verdict label</option>
              <option value="MISSING_SOURCE">Missing key source</option>
              <option value="MISINTERPRETED_CLAIM">Misinterpreted claim</option>
              <option value="OUTDATED_EVIDENCE">Outdated evidence</option>
              <option value="OTHER">Other</option>
            </select>
            <textarea
              rows={3}
              value={feedbackDetails}
              onChange={(e) => setFeedbackDetails(e.target.value)}
              placeholder={isHi ? 'कृपया विवरण या सही स्रोत जोड़ें...' : 'Optional details or counter-source URL...'}
              className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setFeedbackClaimId(null)} className="px-3 py-1.5 rounded border border-border text-xs">{t('app.cancel')}</button>
              <button type="submit" className="px-4 py-1.5 rounded bg-primary text-primary-foreground text-xs font-medium">{t('app.submit')}</button>
            </div>
          </form>
        </div>
      )}

      {inv.claims.length > 0 && (
        <section className="bg-card border border-border rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold text-sm">{isHi ? 'इस रिपोर्ट के साक्ष्यों के बारे में पूछें' : 'Ask about the evidence in this report'}</h2>
              <p className="text-[11px] text-muted-foreground">
                {isHi
                  ? 'यह बॉक्स केवल ऊपर दिए गए स्रोतों से उत्तर देता है। नया वेब खोज चलाने के लिए "नया दावा जांचें" या फ्लोटिंग सहायक का उपयोग करें।'
                  : 'Answers strictly from the retrieved sources above. Want to run a new live web search?'}
              </p>
            </div>
            <Link to="/app/new" className="text-xs text-primary font-medium hover:underline">
              {isHi ? 'नया वेब खोज शुरू करें →' : 'Start new web check →'}
            </Link>
          </div>
          <div className="space-y-3">
            {qaHistory.map((item, i) => (
              <div key={i} className="space-y-1 text-sm">
                <p className="font-medium">Q: {item.q}</p>
                <p className="text-muted-foreground bg-muted/40 p-3 rounded-lg">{item.a}</p>
              </div>
            ))}
          </div>
          <form onSubmit={(e) => void handleAsk(e)} className="flex gap-2">
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={isHi ? 'इन स्रोतों से संबंधित प्रश्न पूछें...' : 'Ask a follow-up question grounded in these sources...'}
              className="flex-1 px-3 py-2 rounded-lg border border-border bg-background text-sm"
            />
            <button
              type="submit"
              disabled={asking}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-60"
            >
              <Send className="w-3.5 h-3.5" /> Ask
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
