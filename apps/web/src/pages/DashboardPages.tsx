import { useState, useEffect, type FormEvent, type ChangeEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  PlusCircle,
  Trash2,
  ArrowRight,
  RotateCcw,
  Upload,
  Search,
  AlertTriangle,
  FileSearch,
  FileText,
  Globe,
  Loader2,
  Link as LinkIcon,
  MessageSquareText,
  ListChecks,
} from 'lucide-react';
import { api } from '../lib/api';
import { StatusBadge } from '../components/Badges';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Label,
  ListSkeleton,
  Select,
  StatsSkeleton,
  Textarea,
  buttonVariants,
  notify,
} from '../components/ui';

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
  const { t, i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');

  const {
    data: listData,
    isLoading: listLoading,
    error: listError,
    refetch: refetchList,
  } = useQuery({
    queryKey: ['investigations', 'recent'],
    queryFn: async () => (await api.get<{ data: InvestigationItem[] }>('/investigations?limit=6')).data.data,
  });

  const {
    data: stats,
    isLoading: statsLoading,
    error: statsError,
    refetch: refetchStats,
  } = useQuery({
    queryKey: ['analytics', 'overview-totals'],
    queryFn: async () =>
      (await api.get<{ data: { totals: { investigations: number; claims: number; sources: number } } }>('/analytics/overview'))
        .data.data.totals,
  });

  const kpis = [
    { label: t('nav.investigations'), value: stats?.investigations ?? 0, icon: FileSearch },
    { label: isHi ? 'विश्लेषित दावे' : 'Claims analyzed', value: stats?.claims ?? 0, icon: FileText },
    { label: isHi ? 'साक्ष्य स्रोत' : 'Evidence sources', value: stats?.sources ?? 0, icon: Globe },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">{t('nav.overview')}</h1>
          <p className="text-sm sm:text-base text-muted-foreground mt-0.5">{t('app.tagline')}</p>
        </div>
        <Link to="/app/new" className={buttonVariants({ variant: 'primary', size: 'md' })}>
          <PlusCircle className="w-4 h-4" />
          {t('nav.newInvestigation')}
        </Link>
      </div>

      {statsLoading ? (
        <StatsSkeleton count={3} />
      ) : statsError ? (
        <ErrorState onRetry={() => void refetchStats()} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {kpis.map(({ label, value, icon: Icon }) => (
            <Card key={label} className="p-5 flex items-start justify-between gap-3 card-interactive">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
                <p className="text-3xl font-bold tracking-tight text-foreground mt-1.5 tabular-nums">{value}</p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-accent text-primary flex items-center justify-center shrink-0">
                <Icon className="w-5 h-5" />
              </div>
            </Card>
          ))}
        </div>
      )}

      <Card className="overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-border flex items-center justify-between gap-2">
          <h2 className="font-semibold text-base text-foreground">
            {isHi ? 'हाल की जांच' : 'Recent investigations'}
          </h2>
          <Link
            to="/app/investigations"
            className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline min-h-[36px]"
          >
            {isHi ? 'सभी देखें' : 'View all'} <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {listLoading ? (
          <ListSkeleton rows={4} />
        ) : listError ? (
          <div className="p-4">
            <ErrorState onRetry={() => void refetchList()} />
          </div>
        ) : (listData ?? []).length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={FileSearch}
              title={isHi ? 'अभी कोई जांच नहीं है' : 'No investigations yet'}
              description={
                isHi
                  ? 'किसी समाचार लिंक, दावे या स्क्रीनशॉट की पहली जांच शुरू करें।'
                  : 'Submit an article URL, claim, or screenshot to generate your first evidence-backed report.'
              }
              action={
                <Link to="/app/new" className={buttonVariants({ variant: 'primary' })}>
                  <PlusCircle className="w-4 h-4" />
                  {isHi ? 'पहली जांच शुरू करें' : 'Start your first check'}
                </Link>
              }
            />
          </div>
        ) : (
          <div className="divide-y divide-border">
            {(listData ?? []).map((inv) => (
              <Link
                key={inv.id}
                to={`/app/investigations/${inv.id}`}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 sm:px-5 py-4 hover:bg-muted/50 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-base sm:text-sm font-semibold text-foreground break-words line-clamp-2 sm:truncate">
                    {inv.title || `${isHi ? 'जांच' : 'Investigation'} ${inv.id.slice(0, 8)}`}
                  </p>
                  <p className="text-sm sm:text-xs text-muted-foreground mt-0.5">
                    {t(`investigation.inputType.${inv.inputType}`, inv.inputType)} ·{' '}
                    {new Date(inv.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="shrink-0">
                  <StatusBadge status={inv.status} />
                </div>
              </Link>
            ))}
          </div>
        )}
      </Card>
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
      notify.error(isHi ? 'केवल PNG, JPEG, WEBP या PDF अपलोड करें' : 'Only PNG, JPEG, WEBP, or PDF files are allowed');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      notify.error(isHi ? 'फ़ाइल 5 MB से छोटी होनी चाहिए' : 'File must be under 5 MB');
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
      notify.success(isHi ? 'पाठ निकाला गया — अब जांच से पहले संपादित करें।' : 'Text extracted! Review or edit below before submitting.');
    } catch (err) {
      const maybe = err as { response?: { data?: { error?: { message?: string } } } };
      notify.error(maybe.response?.data?.error?.message ?? (isHi ? 'पाठ निकालने में विफल' : 'Text extraction failed'));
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
      notify.success(isHi ? 'जांच कतार में जोड़ दी गई' : 'Investigation queued');
      navigate(`/app/investigations/${res.data.data.investigationId}`);
    } catch (err) {
      const maybe = err as { response?: { data?: { error?: { message?: string } } } };
      notify.error(
        maybe.response?.data?.error?.message ??
          (isHi ? 'जांच शुरू करने में विफल' : 'Failed to create investigation'),
      );
    } finally {
      setBusy(false);
    }
  };

  const typeOptions = [
    { id: 'URL' as const, icon: LinkIcon },
    { id: 'TEXT' as const, icon: FileText },
    { id: 'CLAIM' as const, icon: MessageSquareText },
    { id: 'CLAIM_BATCH' as const, icon: ListChecks },
  ];

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
          {t('investigation.new')}
        </h1>
        <p className="text-sm sm:text-base text-muted-foreground mt-1">
          {isHi
            ? 'लेख URL, पाठ, दावा, या स्क्रीनशॉट/PDF अपलोड करें।'
            : 'Submit an article URL, pasted text, claim, or upload a screenshot or PDF (EN & HI).'}
        </p>
      </div>

      <Card className="p-4 sm:p-6">
        <form onSubmit={(e) => void onSubmit(e)} className="space-y-5">
          {/* Input Type Selector */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="radiogroup" aria-label={isHi ? 'इनपुट प्रकार' : 'Input type'}>
            {typeOptions.map(({ id, icon: Icon }) => {
              const selected = inputType === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setInputType(id)}
                  className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 min-h-[52px] sm:min-h-[44px] px-3 py-2 rounded-lg text-sm sm:text-xs font-medium border transition-colors ${
                    selected
                      ? 'bg-primary text-primary-foreground border-primary shadow-sm'
                      : 'bg-background text-foreground border-border hover:bg-muted'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="text-center leading-tight">{t(`investigation.inputType.${id}`, id)}</span>
                </button>
              );
            })}
          </div>

          {/* Screenshot / PDF OCR Upload */}
          <div className="border-2 border-dashed border-border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-muted/30">
            <div className="flex items-start gap-2.5 text-sm sm:text-xs text-muted-foreground">
              <Upload className="w-4 h-4 shrink-0 mt-0.5 text-primary" />
              <span>
                {extracting
                  ? isHi ? 'पाठ निकाला जा रहा है...' : 'Extracting text...'
                  : isHi
                    ? 'स्क्रीनशॉट (PNG/JPG/WEBP) या PDF अपलोड करें (अधिकतम 5 MB)'
                    : 'Upload screenshot (PNG/JPG/WEBP) or PDF (max 5 MB) to extract EN/HI text'}
              </span>
            </div>
            <label
              className={buttonVariants({
                variant: 'outline',
                size: 'sm',
                className: `cursor-pointer shrink-0 ${extracting ? 'opacity-60 pointer-events-none' : ''}`,
              })}
            >
              {extracting && <Loader2 className="w-4 h-4 animate-spin" />}
              {extracting ? (isHi ? 'प्रतीक्षा...' : 'Working...') : isHi ? 'फ़ाइल चुनें' : 'Choose file'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,application/pdf"
                className="sr-only"
                disabled={extracting}
                onChange={(e) => void handleFileUpload(e)}
              />
            </label>
          </div>

          {/* Already Checked Alert */}
          {duplicates.length > 0 && (
            <div className="tone-partial border rounded-xl p-4 text-sm space-y-2">
              <p className="font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                {isHi ? 'यह पहले जांचा जा चुका है!' : 'Already checked before!'}
              </p>
              {duplicates.map((d) => (
                <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 text-sm sm:text-xs">
                  <span>
                    {new Date(d.createdAt).toLocaleDateString()} ·{' '}
                    {d.isOwn
                      ? isHi ? 'आपकी रिपोर्ट' : 'Your report'
                      : isHi ? 'सार्वजनिक रिपोर्ट' : 'Public report'}
                  </span>
                  <Link
                    to={d.isOwn ? `/app/investigations/${d.id}` : `/public/${d.id}`}
                    className="underline font-semibold min-h-[36px] inline-flex items-center"
                  >
                    {isHi ? 'पुरानी रिपोर्ट देखें' : 'View existing report'}
                  </Link>
                </div>
              ))}
              <p className="text-xs opacity-90">
                {isHi
                  ? 'आप नीचे सबमिट करके पुनः जांच भी कर सकते हैं।'
                  : 'You can still submit below to run a fresh re-check.'}
              </p>
            </div>
          )}

          {/* Main Input */}
          {inputType === 'URL' ? (
            <div>
              <Label htmlFor="new-url">{isHi ? 'लेख का URL' : 'Article URL'}</Label>
              <Input
                id="new-url"
                type="url"
                required
                placeholder="https://example.com/article"
                value={inputUrl}
                onChange={(e) => setInputUrl(e.target.value)}
              />
            </div>
          ) : (
            <div>
              <Label htmlFor="new-raw">
                {inputType === 'CLAIM'
                  ? isHi ? 'दावे का पाठ' : 'Claim text'
                  : inputType === 'CLAIM_BATCH'
                    ? isHi ? 'दावे (प्रति पंक्ति एक)' : 'Claims (one per line)'
                    : isHi ? 'लेख का पाठ (संपादन योग्य)' : 'Article text (editable)'}
              </Label>
              <Textarea
                id="new-raw"
                required
                rows={6}
                placeholder={
                  isHi
                    ? 'जांचने के लिए तथ्य-आधारित दावा या लेख यहाँ चिपकाएं...'
                    : 'Paste the factual claim or article excerpt to investigate...'
                }
                value={rawInput}
                onChange={(e) => setRawInput(e.target.value)}
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="new-lang">{isHi ? 'रिपोर्ट की भाषा' : 'Report language'}</Label>
              <Select
                id="new-lang"
                value={reportLanguage}
                onChange={(e) => setReportLanguage(e.target.value as 'en' | 'hi')}
              >
                <option value="en">English (EN)</option>
                <option value="hi">हिन्दी (HI)</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="new-topic">{isHi ? 'विषय (वैकल्पिक)' : 'Topic (optional)'}</Label>
              <Input
                id="new-topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder={isHi ? 'स्वास्थ्य, अर्थव्यवस्था, राजनीति...' : 'Health, Economy, Politics...'}
              />
            </div>
          </div>

          <div>
            <Label htmlFor="new-context">{isHi ? 'संदर्भ टिप्पणी (वैकल्पिक)' : 'Context note (optional)'}</Label>
            <Input
              id="new-context"
              value={contextNote}
              onChange={(e) => setContextNote(e.target.value)}
              placeholder={isHi ? 'कोई तारीख, स्थान या संदर्भ संकेत...' : 'Any date, location, or scope hint...'}
            />
          </div>

          <div className="pt-1 flex flex-col sm:flex-row gap-3">
            <Button type="submit" size="lg" disabled={busy || extracting} className="w-full sm:w-auto">
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {busy ? t('app.loading') : t('app.submit')}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

export function InvestigationsListPage() {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState(params.get('q') ?? '');

  useEffect(() => {
    const q = params.get('q');
    if (q !== null) setSearch(q);
  }, [params]);

  const { data = [], isLoading, error, refetch } = useQuery({
    queryKey: ['investigations', statusFilter, search],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (statusFilter) qs.set('status', statusFilter);
      if (search.trim()) qs.set('search', search.trim());
      const s = qs.toString();
      const res = await api.get<{ data: InvestigationItem[] }>(`/investigations${s ? `?${s}` : ''}`);
      return res.data.data;
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => api.delete(`/investigations/${id}`),
    onSuccess: () => {
      notify.success(isHi ? 'हटाया गया' : 'Deleted');
      void queryClient.invalidateQueries({ queryKey: ['investigations'] });
    },
    onError: () => notify.error(isHi ? 'हटाने में विफल' : 'Failed to delete'),
  });

  const rerunMut = useMutation({
    mutationFn: (id: string) => api.post<{ data: { investigationId: string } }>(`/investigations/${id}/rerun`),
    onSuccess: (res) => {
      notify.success(isHi ? 'पुनः जांच शुरू हो गई' : 'Re-run queued');
      navigate(`/app/investigations/${res.data.data.investigationId}`);
    },
    onError: () => notify.error(isHi ? 'पुनः जांच विफल' : 'Re-run failed'),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
          {t('nav.investigations')}
        </h1>
        <Link to="/app/new" className={buttonVariants({ variant: 'primary' })}>
          <PlusCircle className="w-4 h-4" />
          {t('nav.newInvestigation')}
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isHi ? 'इतिहास खोजें...' : 'Search history...'}
            className="pl-9"
          />
        </div>
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label={isHi ? 'स्थिति फ़िल्टर' : 'Filter by status'}
          className="sm:w-48"
        >
          <option value="">{isHi ? 'सभी स्थितियाँ' : 'All statuses'}</option>
          {['QUEUED', 'PROCESSING', 'COMPLETED', 'PARTIAL', 'FAILED', 'CANCELLED'].map((s) => (
            <option key={s} value={s}>
              {t(`investigation.status.${s}`, s)}
            </option>
          ))}
        </Select>
      </div>

      {error && <ErrorState onRetry={() => void refetch()} />}

      {isLoading ? (
        <ListSkeleton rows={6} />
      ) : data.length === 0 ? (
        <EmptyState
          icon={FileSearch}
          title={isHi ? 'कोई जांच नहीं मिली' : 'No investigations found'}
          description={
            search || statusFilter
              ? isHi ? 'फ़िल्टर बदलकर पुनः प्रयास करें।' : 'Try clearing or adjusting your search filter.'
              : isHi ? 'अपनी पहली तथ्य-जांच शुरू करें।' : 'Start your first fact-check to build your history.'
          }
          action={
            <Link to="/app/new" className={buttonVariants({ variant: 'primary' })}>
              {t('nav.newInvestigation')}
            </Link>
          }
        />
      ) : (
        <Card className="divide-y divide-border overflow-hidden">
          {data.map((inv) => (
            <div
              key={inv.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-5 py-4 hover:bg-muted/40 transition-colors"
            >
              <Link to={`/app/investigations/${inv.id}`} className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-base sm:text-sm font-semibold text-foreground break-words">
                    {inv.title || `${isHi ? 'जांच' : 'Investigation'} ${inv.id.slice(0, 8)}`}
                  </p>
                  {inv.isPublic && <Badge tone="supported">PUBLIC</Badge>}
                </div>
                <p className="text-sm sm:text-xs text-muted-foreground">
                  {t(`investigation.inputType.${inv.inputType}`, inv.inputType)} ·{' '}
                  {new Date(inv.createdAt).toLocaleString()}
                </p>
              </Link>

              <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                <StatusBadge status={inv.status} />
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => rerunMut.mutate(inv.id)}
                    aria-label={isHi ? 'पुनः जांच करें' : 'Re-run'}
                    title={isHi ? 'पुनः जांच करें' : 'Re-run'}
                  >
                    <RotateCcw className="w-4 h-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => deleteMut.mutate(inv.id)}
                    aria-label={t('app.delete')}
                    title={t('app.delete')}
                    className="hover:text-destructive hover:bg-contradicted-bg"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
