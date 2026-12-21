import { useState, useEffect, type FormEvent, type ChangeEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { PlusCircle, Trash2, ArrowRight, RotateCcw, Upload, Search, AlertTriangle } from 'lucide-react';
import { api } from '../lib/api';
import { StatusBadge } from '../components/Badges';

interface InvestigationItem {
  id: string;
  title: string | null;
  inputType: string;
  status: string;
  isPublic?: boolean;
  createdAt: string;
  completedAt: string | null;
}

interface DuplicateMatch {
  id: string;
  title: string | null;
  status: string;
  createdAt: string;
  isOwn: boolean;
  isPublic: boolean;
}

export function OverviewPage() {
  const { t } = useTranslation();
  const { data: listData } = useQuery({
    queryKey: ['investigations', 'recent'],
    queryFn: async () => (await api.get<{ data: InvestigationItem[] }>('/investigations?limit=6')).data.data,
  });
  const { data: stats } = useQuery({
    queryKey: ['analytics', 'overview-totals'],
    queryFn: async () => (await api.get<{ data: { totals: { investigations: number; claims: number; sources: number } } }>('/analytics/overview')).data.data.totals,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('nav.overview')}</h1>
          <p className="text-sm text-muted-foreground">{t('app.tagline')}</p>
        </div>
        <Link
          to="/app/new"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90"
        >
          <PlusCircle className="w-4 h-4" />
          {t('nav.newInvestigation')}
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: t('nav.investigations'), value: stats?.investigations ?? 0 },
          { label: 'Claims analyzed', value: stats?.claims ?? 0 },
          { label: 'Evidence sources', value: stats?.sources ?? 0 },
        ].map((card) => (
          <div key={card.label} className="bg-card border border-border rounded-xl p-5">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">{card.label}</p>
            <p className="text-3xl font-bold mt-1">{card.value}</p>
          </div>
        ))}
      </div>

      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-border flex items-center justify-between">
          <h2 className="font-semibold text-sm">Recent investigations</h2>
          <Link to="/app/investigations" className="text-xs text-primary hover:underline inline-flex items-center gap-1">
            View all <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
        <div className="divide-y divide-border">
          {(listData ?? []).length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              No investigations yet. <Link to="/app/new" className="text-primary underline">Start your first one.</Link>
            </div>
          ) : (
            (listData ?? []).map((inv) => (
              <Link
                key={inv.id}
                to={`/app/investigations/${inv.id}`}
                className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-muted/50 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{inv.title || `Investigation ${inv.id.slice(0, 8)}`}</p>
                  <p className="text-xs text-muted-foreground">
                    {t(`investigation.inputType.${inv.inputType}`, inv.inputType)} · {new Date(inv.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <StatusBadge status={inv.status} />
              </Link>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function NewInvestigationPage() {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  const navigate = useNavigate();
  const [inputType, setInputType] = useState<'URL' | 'TEXT' | 'CLAIM' | 'CLAIM_BATCH'>('TEXT');
  const [rawInput, setRawInput] = useState('');
  const [inputUrl, setInputUrl] = useState('');
  const [topic, setTopic] = useState('');
  const [contextNote, setContextNote] = useState('');
  const [reportLanguage, setReportLanguage] = useState<'en' | 'hi'>(isHi ? 'hi' : 'en');
  const [busy, setBusy] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [duplicates, setDuplicates] = useState<DuplicateMatch[]>([]);

  // Debounced "Already checked" detection (matches only own reports or opt-in public reports)
  useEffect(() => {
    const val = inputType === 'URL' ? inputUrl.trim() : rawInput.trim();
    if (val.length < 15) {
      setDuplicates([]);
      return;
    }
    const timer = setTimeout(() => {
      api
        .post<{ data: DuplicateMatch[] }>('/investigations/check-duplicate', {
          inputType,
          rawInput: val,
          ...(inputType === 'URL' && val.startsWith('http') ? { inputUrl: val } : {}),
        })
        .then((res) => setDuplicates(res.data.data))
        .catch(() => setDuplicates([]));
    }, 700);
    return () => clearTimeout(timer);
  }, [inputType, rawInput, inputUrl]);

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp', 'application/pdf'].includes(file.type)) {
      toast.error(isHi ? 'केवल PNG, JPEG, WEBP या PDF अपलोड करें' : 'Only PNG, JPEG, WEBP, or PDF files are allowed');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error(isHi ? 'फ़ाइल 5 MB से छोटी होनी चाहिए' : 'File must be under 5 MB');
      return;
    }
    setExtracting(true);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });
      const res = await api.post<{ data: { text: string; method: string } }>('/upload/extract-text', {
        mimeType: file.type,
        base64Data,
        languageHint: reportLanguage,
      });
      setInputType('TEXT');
      setRawInput(res.data.data.text);
      toast.success(isHi ? 'पाठ निकाला गया — अब जांच से पहले संपादित करें।' : 'Text extracted! Review/edit below before submitting.');
    } catch (err) {
      const maybe = err as { response?: { data?: { error?: { message?: string } } } };
      toast.error(maybe.response?.data?.error?.message ?? (isHi ? 'पाठ निकालने में विफल' : 'Text extraction failed'));
    } finally {
      setExtracting(false);
      e.target.value = '';
    }
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        inputType,
        rawInput: inputType === 'URL' ? inputUrl : rawInput,
        ...(inputType === 'URL' ? { inputUrl } : {}),
        reportLanguage,
        ...(topic.trim() ? { topic: topic.trim() } : {}),
        ...(contextNote.trim() ? { contextNote: contextNote.trim() } : {}),
      };
      const res = await api.post<{ data: { investigationId: string } }>('/investigations', payload);
      toast.success(isHi ? 'जांच कतार में जोड़ दी गई' : 'Investigation queued');
      navigate(`/app/investigations/${res.data.data.investigationId}`);
    } catch (err) {
      const maybe = err as { response?: { data?: { error?: { message?: string } } } };
      toast.error(maybe.response?.data?.error?.message ?? 'Failed to create investigation');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t('investigation.new')}</h1>
        <p className="text-sm text-muted-foreground">
          {isHi
            ? 'लेख URL, पाठ, दावा, या स्क्रीनशॉट/PDF अपलोड करें।'
            : 'Submit an article URL, pasted text, claim, or upload a screenshot/PDF (EN & HI).'}
        </p>
      </div>

      <form onSubmit={(e) => void onSubmit(e)} className="bg-card border border-border rounded-xl p-6 space-y-5">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(['URL', 'TEXT', 'CLAIM', 'CLAIM_BATCH'] as const).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setInputType(type)}
              className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${
                inputType === type
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background text-foreground border-border hover:bg-muted'
              }`}
            >
              {t(`investigation.inputType.${type}`, type)}
            </button>
          ))}
        </div>

        {/* Screenshot / PDF OCR Upload */}
        <div className="border border-dashed border-border rounded-lg p-3 flex flex-wrap items-center justify-between gap-3 bg-muted/30 text-xs">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Upload className="w-4 h-4 shrink-0" />
            <span>
              {extracting
                ? isHi ? 'पाठ निकाला जा रहा है...' : 'Extracting text...'
                : isHi ? 'स्क्रीनशॉट (PNG/JPG/WEBP) या PDF अपलोड करें (अधिकतम 5 MB)' : 'Upload screenshot (PNG/JPG/WEBP) or PDF (max 5 MB) to extract EN/HI text'}
            </span>
          </div>
          <label className="px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted cursor-pointer font-medium">
            {extracting ? '...' : isHi ? 'फ़ाइल चुनें' : 'Choose file'}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              className="hidden"
              disabled={extracting}
              onChange={(e) => void handleFileUpload(e)}
            />
          </label>
        </div>

        {duplicates.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-lg p-3 text-xs space-y-1.5">
            <p className="font-semibold flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              {isHi ? 'यह पहले जांचा जा चुका है!' : 'Already checked before!'}
            </p>
            {duplicates.map((d) => (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {new Date(d.createdAt).toLocaleDateString()} · {d.isOwn ? (isHi ? 'आपकी रिपोर्ट' : 'Your report') : (isHi ? 'सार्वजनिक रिपोर्ट' : 'Public report')}
                </span>
                <Link
                  to={d.isOwn ? `/app/investigations/${d.id}` : `/public/${d.id}`}
                  className="underline font-medium"
                >
                  {isHi ? 'पुरानी रिपोर्ट देखें' : 'View existing report'}
                </Link>
              </div>
            ))}
            <p className="text-[11px] opacity-80">
              {isHi ? 'आप नीचे सबमिट करके पुनः जांच भी कर सकते हैं।' : 'You can still click Submit below to run a fresh re-check.'}
            </p>
          </div>
        )}

        {inputType === 'URL' ? (
          <div className="space-y-1">
            <label className="text-sm font-medium">Article URL</label>
            <input
              type="url"
              required
              placeholder="https://example.com/article"
              value={inputUrl}
              onChange={(e) => setInputUrl(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm"
            />
          </div>
        ) : (
          <div className="space-y-1">
            <label className="text-sm font-medium">
              {inputType === 'CLAIM' ? 'Claim text' : inputType === 'CLAIM_BATCH' ? 'Claims (one per line)' : 'Article text (editable)'}
            </label>
            <textarea
              required
              rows={6}
              placeholder="Paste the factual claim or article excerpt to investigate..."
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm"
            />
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-sm font-medium">Report language</label>
            <select
              value={reportLanguage}
              onChange={(e) => setReportLanguage(e.target.value as 'en' | 'hi')}
              className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm"
            >
              <option value="en">English (EN)</option>
              <option value="hi">Hindi (HI)</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium">Topic (optional)</label>
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Health, Economy, Politics..."
              className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-sm font-medium">Context note (optional)</label>
          <input
            value={contextNote}
            onChange={(e) => setContextNote(e.target.value)}
            placeholder="Any date, location, or scope hint..."
            className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={busy || extracting}
          className="px-5 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-60"
        >
          {busy ? t('app.loading') : t('app.submit')}
        </button>
      </form>
    </div>
  );
}

export function InvestigationsListPage() {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  const { data = [], isLoading, error, refetch } = useQuery({
    queryKey: ['investigations', statusFilter, search],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      const qs = params.toString();
      const res = await api.get<{ data: InvestigationItem[] }>(`/investigations${qs ? `?${qs}` : ''}`);
      return res.data.data;
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => api.delete(`/investigations/${id}`),
    onSuccess: () => {
      toast.success(isHi ? 'हटाया गया' : 'Deleted');
      void queryClient.invalidateQueries({ queryKey: ['investigations'] });
    },
  });

  const rerunMut = useMutation({
    mutationFn: (id: string) => api.post<{ data: { investigationId: string } }>(`/investigations/${id}/rerun`),
    onSuccess: (res) => {
      toast.success(isHi ? 'पुनः जांच शुरू हो गई' : 'Re-run queued');
      navigate(`/app/investigations/${res.data.data.investigationId}`);
    },
    onError: () => toast.error(isHi ? 'पुनः जांच विफल' : 'Re-run failed'),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight">{t('nav.investigations')}</h1>
        <div className="flex flex-wrap gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isHi ? 'खोजें...' : 'Search history...'}
              className="pl-8 pr-3 py-2 rounded-lg border border-border bg-card text-sm w-48 sm:w-56"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-border bg-card text-sm"
          >
            <option value="">{isHi ? 'सभी स्थितियाँ' : 'All statuses'}</option>
            {['QUEUED', 'PROCESSING', 'COMPLETED', 'PARTIAL', 'FAILED', 'CANCELLED'].map((s) => (
              <option key={s} value={s}>{t(`investigation.status.${s}`, s)}</option>
            ))}
          </select>
          <Link to="/app/new" className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium">
            {t('nav.newInvestigation')}
          </Link>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 text-sm flex items-center justify-between">
          <span>{t('app.error')}</span>
          <button onClick={() => void refetch()} className="underline font-medium">{t('app.retry')}</button>
        </div>
      )}

      <div className="bg-card border border-border rounded-xl divide-y divide-border overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">{t('app.loading')}</div>
        ) : data.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            {isHi ? 'कोई जांच नहीं मिली।' : 'No investigations found.'}
          </div>
        ) : (
          data.map((inv) => (
            <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-muted/40">
              <Link to={`/app/investigations/${inv.id}`} className="min-w-0 flex-1">
                <p className="text-sm font-medium truncate">
                  {inv.title || `Investigation ${inv.id.slice(0, 8)}`}
                  {inv.isPublic && (
                    <span className="ml-2 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                      PUBLIC
                    </span>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t(`investigation.inputType.${inv.inputType}`, inv.inputType)} · {new Date(inv.createdAt).toLocaleString()}
                </p>
              </Link>
              <StatusBadge status={inv.status} />
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => rerunMut.mutate(inv.id)}
                  className="p-1.5 rounded text-muted-foreground hover:text-primary hover:bg-muted"
                  title={isHi ? 'पुनः जांच करें' : 'Re-run'}
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => deleteMut.mutate(inv.id)}
                  className="p-1.5 rounded text-muted-foreground hover:text-red-600 hover:bg-red-50"
                  title={t('app.delete')}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
