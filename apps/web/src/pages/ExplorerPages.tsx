import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
} from 'recharts';
import { ExternalLink, Trash2, Activity, CheckCircle2, FileText, Globe, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { LabelBadge, StatusBadge } from '../components/Badges';

const VERDICT_COLORS: Record<string, string> = {
  SUPPORTED: '#10b981',
  CONTRADICTED: '#ef4444',
  PARTIALLY_SUPPORTED: '#f59e0b',
  DISPUTED: '#8b5cf6',
  INSUFFICIENT_EVIDENCE: '#64748b',
  NOT_VERIFIABLE: '#71717a',
};

export function AnalyticsPage() {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['analytics', 'overview'],
    queryFn: async () => (await api.get<{
      data: {
        totals: {
          investigations: number;
          completed: number;
          completionRate: number;
          claims: number;
          avgClaimsPerInvestigation: number;
          sources: number;
        };
        byLabel: Array<{ label: string; count: number }>;
        bySourceType: Array<{ sourceType: string; count: number }>;
        byRelationship: Array<{ relationship: string; count: number }>;
        avgStrengthComponents: Array<{ metric: string; score: number }>;
        topDomains: Array<{ domain: string; sourceType: string; count: number }>;
        timeline: Array<{ date: string; count: number }>;
      };
    }>('/analytics/overview')).data.data,
  });

  if (isLoading) return <div className="p-8 text-sm text-muted-foreground">{t('app.loading')}</div>;
  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 text-sm flex items-center justify-between">
        <span>{t('app.error')}</span>
        <button onClick={() => void refetch()} className="underline">{t('app.retry')}</button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('nav.analytics')}</h1>
          <p className="text-xs text-muted-foreground">
            {isHi ? 'आपकी जांच, साक्ष्य गुणवत्ता और स्रोतों का लाइव विश्लेषण' : 'Live intelligence across your investigations, verdicts, and retrieved sources'}
          </p>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: isHi ? 'कुल जांच' : 'Investigations',
            value: data?.totals.investigations ?? 0,
            sub: `${data?.totals.completed ?? 0} ${isHi ? 'पूर्ण' : 'completed'}`,
            icon: Activity,
          },
          {
            label: isHi ? 'सफलता दर' : 'Completion Rate',
            value: `${data?.totals.completionRate ?? 0}%`,
            sub: isHi ? 'पूर्ण पाइपलाइन' : 'Pipeline success',
            icon: CheckCircle2,
          },
          {
            label: isHi ? 'निकाले गए दावे' : 'Claims Analyzed',
            value: data?.totals.claims ?? 0,
            sub: `${data?.totals.avgClaimsPerInvestigation ?? 0} ${isHi ? 'औसत / जांच' : 'avg / check'}`,
            icon: FileText,
          },
          {
            label: isHi ? 'सत्यापित स्रोत' : 'Evidence Sources',
            value: data?.totals.sources ?? 0,
            sub: `${data?.topDomains.length ?? 0} ${isHi ? 'प्रमुख डोमेन' : 'top domains'}`,
            icon: Globe,
          },
        ].map(({ label, value, sub, icon: Icon }) => (
          <div key={label} className="bg-card border border-border rounded-xl p-5 card-interactive">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-medium">{label}</span>
              <Icon className="w-4 h-4 text-primary" />
            </div>
            <p className="text-3xl font-bold mt-2 tracking-tight">{value}</p>
            <p className="text-[11px] text-muted-foreground mt-1">{sub}</p>
          </div>
        ))}
      </div>

      {/* Charts Row 1 */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-card border border-border rounded-xl p-5 space-y-3 card-interactive">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-sm">{isHi ? 'निर्णय वितरण' : 'Verdict Distribution'}</h2>
            <span className="text-[11px] text-muted-foreground">{data?.byLabel.reduce((s, x) => s + x.count, 0) ?? 0} total</span>
          </div>
          {(data?.byLabel.length ?? 0) === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-muted-foreground">No assessed claims yet.</div>
          ) : (
            <div className="h-64 grid sm:grid-cols-2 items-center gap-2">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data?.byLabel ?? []} dataKey="count" nameKey="label" innerRadius={48} outerRadius={80} paddingAngle={3}>
                    {(data?.byLabel ?? []).map((entry) => (
                      <Cell key={entry.label} fill={VERDICT_COLORS[entry.label] ?? '#4f46e5'} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-1.5 text-xs">
                {(data?.byLabel ?? []).map((entry) => (
                  <div key={entry.label} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 truncate">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: VERDICT_COLORS[entry.label] ?? '#4f46e5' }} />
                      <span className="truncate">{entry.label.replace(/_/g, ' ')}</span>
                    </span>
                    <span className="font-semibold">{entry.count}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="bg-card border border-border rounded-xl p-5 space-y-3 card-interactive">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-sm flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-primary" />
              {isHi ? 'औसत साक्ष्य शक्ति प्रोफ़ाइल' : 'Average Evidence Strength Profile'}
            </h2>
          </div>
          {(data?.avgStrengthComponents.length ?? 0) === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-muted-foreground">No strength metrics yet.</div>
          ) : (
            <div className="space-y-4 pt-3">
              {(data?.avgStrengthComponents ?? []).map((c) => (
                <div key={c.metric} className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium">{c.metric}</span>
                    <span className="font-semibold text-primary">{c.score}%</span>
                  </div>
                  <div className="h-2.5 bg-muted rounded-full overflow-hidden">
                    <div className="h-full bg-primary rounded-full transition-all duration-500" style={{ width: `${c.score}%` }} />
                  </div>
                </div>
              ))}
              {(data?.byRelationship.length ?? 0) > 0 && (
                <div className="pt-3 border-t border-border flex flex-wrap gap-2 text-[11px]">
                  {(data?.byRelationship ?? []).map((r) => (
                    <span key={r.relationship} className="px-2.5 py-1 rounded-full bg-muted font-medium">
                      {r.relationship}: {r.count}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-card border border-border rounded-xl p-5 space-y-3 card-interactive">
          <h2 className="font-semibold text-sm">{isHi ? 'स्रोत श्रेणियाँ' : 'Source Types Retrieved'}</h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.bySourceType ?? []}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="sourceType" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" fill="#4f46e5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-5 space-y-3 card-interactive">
          <h2 className="font-semibold text-sm">{isHi ? 'शीर्ष उद्धृत डोमेन' : 'Top Cited Domains'}</h2>
          {(data?.topDomains.length ?? 0) === 0 ? (
            <div className="h-60 flex items-center justify-center text-xs text-muted-foreground">No domains retrieved yet.</div>
          ) : (
            <div className="space-y-2.5">
              {(data?.topDomains ?? []).map((d, idx) => (
                <div key={d.domain} className="flex items-center justify-between text-xs border border-border rounded-lg px-3 py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[11px] font-mono text-muted-foreground w-4">#{idx + 1}</span>
                    <span className="font-medium truncate">{d.domain}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="px-2 py-0.5 rounded bg-muted text-[10px]">{d.sourceType}</span>
                    <span className="font-bold">{d.count}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Activity Timeline */}
      <div className="bg-card border border-border rounded-xl p-5 space-y-3 card-interactive">
        <h2 className="font-semibold text-sm">{isHi ? 'जांच गतिविधि (पिछले 14 दिन)' : 'Investigation Activity (Last 14 Days)'}</h2>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data?.timeline ?? []}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Area type="monotone" dataKey="count" stroke="#4f46e5" fill="#4f46e5" fillOpacity={0.15} strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

export function SourceExplorerPage() {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const { data = [] } = useQuery({
    queryKey: ['sources', query],
    queryFn: async () => (await api.get<{
      data: Array<{
        domain: string;
        sourceType: string;
        count: number;
        retrievedCount: number;
        snippetOnlyCount: number;
        sampleUrl: string;
        lastSeenAt: string;
      }>;
    }>(`/sources?q=${encodeURIComponent(query)}`)).data.data,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight">{t('nav.sourceExplorer')}</h1>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter by domain..."
          className="px-3 py-2 rounded-lg border border-border bg-card text-sm w-64"
        />
      </div>

      <div className="bg-card border border-border rounded-xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Domain</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Citations</th>
              <th className="px-4 py-3">Retrieved / Snippet</th>
              <th className="px-4 py-3">Last seen</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {data.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">No sources retrieved yet.</td></tr>
            ) : (
              data.map((s) => (
                <tr key={s.domain} className="hover:bg-muted/30">
                  <td className="px-4 py-3 font-medium">
                    <a href={s.sampleUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline inline-flex items-center gap-1">
                      {s.domain} <ExternalLink className="w-3 h-3" />
                    </a>
                  </td>
                  <td className="px-4 py-3 text-xs">{s.sourceType}</td>
                  <td className="px-4 py-3">{s.count}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{s.retrievedCount} / {s.snippetOnlyCount}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(s.lastSeenAt).toLocaleDateString()}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ComparePage() {
  const { i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  const [idA, setIdA] = useState('');
  const [idB, setIdB] = useState('');

  const { data: list = [] } = useQuery({
    queryKey: ['investigations', 'compare-list'],
    queryFn: async () => (await api.get<{ data: Array<{ id: string; title: string | null; status: string }> }>('/investigations?limit=50')).data.data,
  });

  const { data: repA } = useQuery({
    queryKey: ['report', idA],
    enabled: Boolean(idA),
    queryFn: async () => (await api.get<{ data: { title: string | null; summary: { claimCount: number; evidenceCount: number }; claims: Array<{ id: string; originalText: string; assessment: { label: string } | null }> } }>(`/investigations/${idA}/report`)).data.data,
  });
  const { data: repB } = useQuery({
    queryKey: ['report', idB],
    enabled: Boolean(idB),
    queryFn: async () => (await api.get<{ data: { title: string | null; summary: { claimCount: number; evidenceCount: number }; claims: Array<{ id: string; originalText: string; assessment: { label: string } | null }> } }>(`/investigations/${idB}/report`)).data.data,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{isHi ? 'दो लेखों की तुलना करें' : 'Compare Two Articles'}</h1>
        <p className="text-sm text-muted-foreground">
          {isHi ? 'अपनी किन्हीं दो रिपोर्टों को साथ-साथ देखें।' : 'Select two of your reports to compare claims, verdicts, and source counts side by side.'}
        </p>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <select value={idA} onChange={(e) => setIdA(e.target.value)} className="px-3 py-2 rounded-lg border border-border bg-card text-sm">
          <option value="">{isHi ? 'पहली रिपोर्ट चुनें' : 'Select Report A'}</option>
          {list.map((i) => <option key={i.id} value={i.id}>{i.title || i.id.slice(0, 10)} ({i.status})</option>)}
        </select>
        <select value={idB} onChange={(e) => setIdB(e.target.value)} className="px-3 py-2 rounded-lg border border-border bg-card text-sm">
          <option value="">{isHi ? 'दूसरी रिपोर्ट चुनें' : 'Select Report B'}</option>
          {list.map((i) => <option key={i.id} value={i.id}>{i.title || i.id.slice(0, 10)} ({i.status})</option>)}
        </select>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {[{ label: 'Report A', data: repA }, { label: 'Report B', data: repB }].map(({ label, data }) => (
          <div key={label} className="bg-card border border-border rounded-xl p-5 space-y-3">
            <h2 className="font-semibold text-sm">{data?.title || label}</h2>
            {!data ? (
              <p className="text-xs text-muted-foreground">{isHi ? 'ऊपर से रिपोर्ट चुनें।' : 'Choose a report above.'}</p>
            ) : (
              <>
                <p className="text-xs text-muted-foreground">
                  {data.summary.claimCount} claims · {data.summary.evidenceCount} sources
                </p>
                <div className="space-y-2">
                  {data.claims.map((c) => (
                    <div key={c.id} className="border border-border rounded-lg p-3 text-xs space-y-1.5">
                      <p className="font-medium">{c.originalText}</p>
                      {c.assessment && <LabelBadge label={c.assessment.label} />}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function LibraryPage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [name, setName] = useState('');

  const { data: collections = [] } = useQuery({
    queryKey: ['collections'],
    queryFn: async () => (await api.get<{ data: Array<{ id: string; name: string; items: Array<{ investigation: { id: string; title: string | null; status: string } }> }> }>('/library/collections')).data.data,
  });
  const { data: bookmarks = [] } = useQuery({
    queryKey: ['bookmarks'],
    queryFn: async () => (await api.get<{ data: Array<{ id: string; targetType: string; targetId: string; createdAt: string }> }>('/library/bookmarks')).data.data,
  });

  const createCol = useMutation({
    mutationFn: () => api.post('/library/collections', { name }),
    onSuccess: () => {
      setName('');
      toast.success('Collection created');
      void qc.invalidateQueries({ queryKey: ['collections'] });
    },
  });

  const delBm = useMutation({
    mutationFn: (id: string) => api.delete(`/library/bookmarks/${id}`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['bookmarks'] }),
  });

  const onCreate = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) createCol.mutate();
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">{t('nav.library')}</h1>

      <form onSubmit={onCreate} className="flex gap-2 max-w-md">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="New collection name..."
          className="flex-1 px-3 py-2 rounded-lg border border-border bg-card text-sm"
        />
        <button type="submit" className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium">Create</button>
      </form>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="bg-card border border-border rounded-xl p-5 space-y-3">
          <h2 className="font-semibold text-sm">Collections ({collections.length})</h2>
          {collections.length === 0 ? (
            <p className="text-sm text-muted-foreground">No collections yet.</p>
          ) : (
            collections.map((c) => (
              <div key={c.id} className="border border-border rounded-lg p-3 space-y-1">
                <p className="font-medium text-sm">{c.name}</p>
                <p className="text-xs text-muted-foreground">{c.items.length} item(s)</p>
              </div>
            ))
          )}
        </div>

        <div className="bg-card border border-border rounded-xl p-5 space-y-3">
          <h2 className="font-semibold text-sm">Bookmarks ({bookmarks.length})</h2>
          {bookmarks.length === 0 ? (
            <p className="text-sm text-muted-foreground">No bookmarks yet.</p>
          ) : (
            bookmarks.map((b) => (
              <div key={b.id} className="flex items-center justify-between border border-border rounded-lg p-3 text-sm">
                <Link to={b.targetType === 'INVESTIGATION' ? `/app/investigations/${b.targetId}` : '/app'} className="text-primary hover:underline">
                  {b.targetType} · {b.targetId.slice(0, 10)}
                </Link>
                <button onClick={() => delBm.mutate(b.id)} className="text-muted-foreground hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function SettingsPage() {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  const navigate = useNavigate();
  const { user, refreshUser, logout } = useAuth();
  const [name, setName] = useState(user?.name ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [deletePassword, setDeletePassword] = useState('');

  const { data: usage } = useQuery({
    queryKey: ['usage'],
    queryFn: async () => (await api.get<{
      data: {
        investigationsToday: number;
        dailyInvestigationLimit: number;
        chatMessagesToday: number;
        dailyChatLimit: number;
      };
    }>('/auth/usage')).data.data,
  });

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.patch('/auth/profile', { name });
      await refreshUser();
      toast.success(isHi ? 'प्रोफ़ाइल अपडेट हो गई' : 'Profile updated');
    } catch {
      toast.error('Failed to update profile');
    }
  };

  const changePwd = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/auth/change-password', { currentPassword, newPassword });
      toast.success(isHi ? 'पासवर्ड बदला गया — कृपया पुनः साइन इन करें' : 'Password changed — please sign in again');
      await logout();
      navigate('/auth/signin');
    } catch (err) {
      const maybe = err as { response?: { data?: { error?: { message?: string } } } };
      toast.error(maybe.response?.data?.error?.message ?? 'Failed to change password');
    }
  };

  const deleteAcct = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.delete('/auth/account', { data: { password: deletePassword } });
      toast.success(isHi ? 'खाता हटाया गया' : 'Account deleted');
      await logout();
      navigate('/');
    } catch (err) {
      const maybe = err as { response?: { data?: { error?: { message?: string } } } };
      toast.error(maybe.response?.data?.error?.message ?? 'Could not delete account');
    }
  };

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">{t('nav.settings')}</h1>

      {usage && (
        <div className="bg-card border border-border rounded-xl p-5 space-y-3">
          <h2 className="font-semibold text-sm">{isHi ? 'दैनिक उपयोग सीमाएँ' : 'Daily Usage Limits'}</h2>
          <div className="space-y-2 text-xs">
            <div>
              <div className="flex justify-between mb-1">
                <span>{isHi ? 'जांच (आज)' : 'Investigations today'}</span>
                <span>{usage.investigationsToday} / {usage.dailyInvestigationLimit}</span>
              </div>
              <div className="h-2 bg-muted rounded-full overflow-hidden">
                <div className="h-full bg-primary" style={{ width: `${Math.min(100, (usage.investigationsToday / usage.dailyInvestigationLimit) * 100)}%` }} />
              </div>
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <span>{isHi ? 'चैट संदेश (आज)' : 'Chat messages today'}</span>
                <span>{usage.chatMessagesToday} / {usage.dailyChatLimit}</span>
              </div>
              <div className="h-2 bg-muted rounded-full overflow-hidden">
                <div className="h-full bg-emerald-600" style={{ width: `${Math.min(100, (usage.chatMessagesToday / usage.dailyChatLimit) * 100)}%` }} />
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <h2 className="font-semibold text-sm">{isHi ? 'भाषा' : 'Interface language'}</h2>
        <div className="flex gap-2">
          {(['en', 'hi'] as const).map((lng) => (
            <button
              key={lng}
              onClick={() => void i18n.changeLanguage(lng)}
              className={`px-4 py-2 rounded-lg text-sm border ${i18n.language?.startsWith(lng) ? 'bg-primary text-primary-foreground border-primary' : 'border-border'}`}
            >
              {lng === 'en' ? 'English' : 'हिन्दी (Hindi)'}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={(e) => void saveProfile(e)} className="bg-card border border-border rounded-xl p-5 space-y-3">
        <h2 className="font-semibold text-sm">{isHi ? 'प्रोफ़ाइल नाम बदलें' : 'Update Profile'}</h2>
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm"
        />
        <button type="submit" className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium">{t('app.save')}</button>
      </form>

      <form onSubmit={(e) => void changePwd(e)} className="bg-card border border-border rounded-xl p-5 space-y-3">
        <h2 className="font-semibold text-sm">{t('auth.changePassword')}</h2>
        <input
          type="password"
          required
          placeholder={t('auth.currentPassword')}
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm"
        />
        <input
          type="password"
          required
          minLength={8}
          placeholder={t('auth.newPassword')}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm"
        />
        <button type="submit" className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium">{t('auth.changePassword')}</button>
      </form>

      <form onSubmit={(e) => void deleteAcct(e)} className="bg-red-50 border border-red-200 rounded-xl p-5 space-y-3">
        <h2 className="font-semibold text-sm text-red-800">{isHi ? 'खाता हटाएं' : 'Delete Account'}</h2>
        <p className="text-xs text-red-700">{isHi ? 'यह आपके सभी सत्र और साझा लिंक रद्द कर देगा।' : 'This revokes all sessions and share links and hides your public reports.'}</p>
        <input
          type="password"
          required
          placeholder={isHi ? 'पुष्टि के लिए पासवर्ड दर्ज करें' : 'Confirm your password'}
          value={deletePassword}
          onChange={(e) => setDeletePassword(e.target.value)}
          className="w-full px-3 py-2 rounded-lg border border-red-200 bg-white text-sm"
        />
        <button type="submit" className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-medium hover:bg-red-700">{isHi ? 'स्थायी रूप से खाता हटाएं' : 'Delete Account'}</button>
      </form>
    </div>
  );
}

export function AdminPage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data: overview } = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: async () => (await api.get<{ data: Record<string, number> }>('/admin/overview')).data.data,
  });
  const { data: users = [] } = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: async () => (await api.get<{ data: Array<{ id: string; email: string; name: string; status: string; investigationCount: number; roles: string[] }> }>('/admin/users')).data.data,
  });
  const { data: jobs = [] } = useQuery({
    queryKey: ['admin', 'jobs'],
    queryFn: async () => (await api.get<{ data: Array<{ id: string; investigationId: string; status: string; stage: string; errorMessage: string | null }> }>('/admin/jobs')).data.data,
  });
  const { data: feedback = [] } = useQuery({
    queryKey: ['admin', 'feedback'],
    queryFn: async () => (await api.get<{ data: Array<{ id: string; reason: string; details: string | null; status: string; investigationId: string; claimId: string; user: { email: string }; createdAt: string }> }>('/admin/feedback')).data.data,
  });

  const toggleStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/admin/users/${id}/status`, { status }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin', 'users'] }),
  });

  const reviewFeedback = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/admin/feedback/${id}`, { status }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin', 'feedback'] }),
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">{t('nav.admin')}</h1>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {Object.entries(overview ?? {}).map(([k, v]) => (
          <div key={k} className="bg-card border border-border rounded-xl p-4">
            <p className="text-[11px] uppercase text-muted-foreground">{k}</p>
            <p className="text-2xl font-bold">{v}</p>
          </div>
        ))}
      </div>

      {/* Wrong Verdict Feedback Review Queue */}
      <div className="bg-card border border-border rounded-xl overflow-x-auto">
        <div className="px-4 py-3 border-b border-border font-semibold text-sm">Verdict Feedback Queue ({feedback.length})</div>
        <table className="w-full text-xs">
          <tbody className="divide-y divide-border">
            {feedback.length === 0 ? (
              <tr><td className="px-4 py-4 text-muted-foreground">No reported verdicts yet.</td></tr>
            ) : (
              feedback.map((f) => (
                <tr key={f.id}>
                  <td className="px-4 py-3 font-medium">{f.reason}<div className="text-muted-foreground font-normal">{f.details || '-'}</div></td>
                  <td className="px-4 py-3">{f.user.email}</td>
                  <td className="px-4 py-3">{f.status}</td>
                  <td className="px-4 py-3 text-right space-x-1">
                    <button onClick={() => reviewFeedback.mutate({ id: f.id, status: 'REVIEWED' })} className="px-2 py-1 rounded border border-border hover:bg-muted">Mark Reviewed</button>
                    <button onClick={() => reviewFeedback.mutate({ id: f.id, status: 'DISMISSED' })} className="px-2 py-1 rounded border border-border hover:bg-muted">Dismiss</button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="bg-card border border-border rounded-xl overflow-x-auto">
        <div className="px-4 py-3 border-b border-border font-semibold text-sm">Users</div>
        <table className="w-full text-sm">
          <tbody className="divide-y divide-border">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-3 font-medium">{u.name}<div className="text-xs text-muted-foreground">{u.email}</div></td>
                <td className="px-4 py-3 text-xs">{u.roles.join(', ')}</td>
                <td className="px-4 py-3 text-xs">{u.investigationCount} inv.</td>
                <td className="px-4 py-3 text-xs">{u.status}</td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() => toggleStatus.mutate({ id: u.id, status: u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' })}
                    className="px-2.5 py-1 rounded border border-border text-xs hover:bg-muted"
                  >
                    {u.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="bg-card border border-border rounded-xl overflow-x-auto">
        <div className="px-4 py-3 border-b border-border font-semibold text-sm">Recent Jobs</div>
        <table className="w-full text-xs">
          <tbody className="divide-y divide-border">
            {jobs.map((j) => (
              <tr key={j.id}>
                <td className="px-4 py-2.5 font-mono">{j.investigationId.slice(0, 10)}</td>
                <td className="px-4 py-2.5"><StatusBadge status={j.status} /></td>
                <td className="px-4 py-2.5">{j.stage}</td>
                <td className="px-4 py-2.5 text-red-600 truncate max-w-xs">{j.errorMessage ?? '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
