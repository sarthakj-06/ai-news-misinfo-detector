import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { PlusCircle, Trash2, ArrowRight } from 'lucide-react';
import { api } from '../lib/api';
import { StatusBadge } from '../components/Badges';

interface InvestigationItem {
  id: string;
  title: string | null;
  inputType: string;
  status: string;
  createdAt: string;
  completedAt: string | null;
}

export function OverviewPage() {
  const { t } = useTranslation();
  const { data: listData } = useQuery({
    queryKey: ['investigations', 'recent'],
    queryFn: async () => {
      const res = await api.get<{ data: InvestigationItem[] }>('/investigations?limit=6');
      return res.data.data;
    },
  });
  const { data: stats } = useQuery({
    queryKey: ['analytics', 'overview'],
    queryFn: async () => {
      const res = await api.get<{ data: { totals: { investigations: number; claims: number; sources: number } } }>('/analytics/overview');
      return res.data.data.totals;
    },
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
  const navigate = useNavigate();
  const [inputType, setInputType] = useState<'URL' | 'TEXT' | 'CLAIM' | 'CLAIM_BATCH'>('TEXT');
  const [rawInput, setRawInput] = useState('');
  const [inputUrl, setInputUrl] = useState('');
  const [topic, setTopic] = useState('');
  const [contextNote, setContextNote] = useState('');
  const [reportLanguage, setReportLanguage] = useState<'en' | 'hi'>(
    i18n.language?.startsWith('hi') ? 'hi' : 'en',
  );
  const [busy, setBusy] = useState(false);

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
      toast.success('Investigation queued');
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
        <p className="text-sm text-muted-foreground">Submit an article URL, pasted text, or factual claim for evidence analysis.</p>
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
              {inputType === 'CLAIM' ? 'Claim text' : inputType === 'CLAIM_BATCH' ? 'Claims (one per line)' : 'Article text'}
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
          disabled={busy}
          className="px-5 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-60"
        >
          {busy ? t('app.loading') : t('app.submit')}
        </button>
      </form>
    </div>
  );
}

export function InvestigationsListPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');

  const { data = [], isLoading } = useQuery({
    queryKey: ['investigations', statusFilter],
    queryFn: async () => {
      const qs = statusFilter ? `?status=${statusFilter}` : '';
      const res = await api.get<{ data: InvestigationItem[] }>(`/investigations${qs}`);
      return res.data.data;
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => api.delete(`/investigations/${id}`),
    onSuccess: () => {
      toast.success('Deleted');
      void queryClient.invalidateQueries({ queryKey: ['investigations'] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight">{t('nav.investigations')}</h1>
        <div className="flex gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-border bg-card text-sm"
          >
            <option value="">All statuses</option>
            {['QUEUED', 'PROCESSING', 'COMPLETED', 'PARTIAL', 'FAILED', 'CANCELLED'].map((s) => (
              <option key={s} value={s}>{t(`investigation.status.${s}`, s)}</option>
            ))}
          </select>
          <Link to="/app/new" className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium">
            {t('nav.newInvestigation')}
          </Link>
        </div>
      </div>

      <div className="bg-card border border-border rounded-xl divide-y divide-border overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">{t('app.loading')}</div>
        ) : data.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">No investigations found.</div>
        ) : (
          data.map((inv) => (
            <div key={inv.id} className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-muted/40">
              <Link to={`/app/investigations/${inv.id}`} className="min-w-0 flex-1">
                <p className="text-sm font-medium truncate">{inv.title || `Investigation ${inv.id.slice(0, 8)}`}</p>
                <p className="text-xs text-muted-foreground">
                  {t(`investigation.inputType.${inv.inputType}`, inv.inputType)} · {new Date(inv.createdAt).toLocaleString()}
                </p>
              </Link>
              <StatusBadge status={inv.status} />
              <button
                type="button"
                onClick={() => deleteMut.mutate(inv.id)}
                className="p-1.5 rounded text-muted-foreground hover:text-red-600 hover:bg-red-50"
                title={t('app.delete')}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
