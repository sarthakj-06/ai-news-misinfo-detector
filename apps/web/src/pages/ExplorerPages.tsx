import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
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
import {
  ExternalLink,
  Trash2,
  Activity,
  CheckCircle2,
  FileText,
  Globe,
  ShieldCheck,
  BookMarked,
  GitCompare,
  Sun,
  Moon,
  Monitor,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useTheme } from '../lib/theme';
import { LabelBadge, StatusBadge } from '../components/Badges';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Label,
  ListSkeleton,
  Modal,
  Select,
  StatsSkeleton,
  notify,
} from '../components/ui';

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
    queryFn: async () =>
      (
        await api.get<{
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
        }>('/analytics/overview')
      ).data.data,
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{t('nav.analytics')}</h1>
        <StatsSkeleton count={4} />
        <ListSkeleton rows={4} />
      </div>
    );
  }
  if (error) return <ErrorState onRetry={() => void refetch()} />;

  return (
    <div className="space-y-6 min-w-0">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">{t('nav.analytics')}</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          {isHi
            ? 'आपकी जांच, साक्ष्य गुणवत्ता और स्रोतों का लाइव विश्लेषण'
            : 'Live intelligence across your investigations, verdicts, and retrieved sources'}
        </p>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
          <Card key={label} className="p-5 card-interactive">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-semibold uppercase tracking-wide">{label}</span>
              <Icon className="w-4 h-4 text-primary shrink-0" />
            </div>
            <p className="text-3xl font-bold mt-2 tracking-tight tabular-nums text-foreground">{value}</p>
            <p className="text-xs text-muted-foreground mt-1">{sub}</p>
          </Card>
        ))}
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-base text-foreground">{isHi ? 'निर्णय वितरण' : 'Verdict Distribution'}</h2>
            <span className="text-xs text-muted-foreground tabular-nums">
              {data?.byLabel.reduce((s, x) => s + x.count, 0) ?? 0} total
            </span>
          </div>
          {(data?.byLabel.length ?? 0) === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-muted-foreground">
              {isHi ? 'अभी कोई मूल्यांकित दावा नहीं है।' : 'No assessed claims yet.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-3">
              <div className="h-56 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={data?.byLabel ?? []} dataKey="count" nameKey="label" innerRadius={46} outerRadius={78} paddingAngle={3}>
                      {(data?.byLabel ?? []).map((entry) => (
                        <Cell key={entry.label} fill={VERDICT_COLORS[entry.label] ?? '#4f46e5'} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2 text-xs">
                {(data?.byLabel ?? []).map((entry) => (
                  <div key={entry.label} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: VERDICT_COLORS[entry.label] ?? '#4f46e5' }} />
                      <span className="truncate text-foreground">{entry.label.replace(/_/g, ' ')}</span>
                    </span>
                    <span className="font-semibold tabular-nums text-foreground">{entry.count}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        <Card className="p-5 space-y-3 min-w-0">
          <h2 className="font-semibold text-base flex items-center gap-2 text-foreground">
            <ShieldCheck className="w-4 h-4 text-primary" />
            {isHi ? 'औसत साक्ष्य शक्ति प्रोफ़ाइल' : 'Average Evidence Strength Profile'}
          </h2>
          {(data?.avgStrengthComponents.length ?? 0) === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-muted-foreground">
              {isHi ? 'अभी कोई शक्ति मेट्रिक्स नहीं है।' : 'No strength metrics yet.'}
            </div>
          ) : (
            <div className="space-y-4 pt-2">
              {(data?.avgStrengthComponents ?? []).map((c) => (
                <div key={c.metric} className="space-y-1.5">
                  <div className="flex justify-between text-sm sm:text-xs">
                    <span className="font-medium text-foreground">{c.metric}</span>
                    <span className="font-semibold text-primary tabular-nums">{c.score}%</span>
                  </div>
                  <div className="h-2.5 bg-muted rounded-full overflow-hidden">
                    <div className="h-full bg-primary rounded-full transition-all duration-500" style={{ width: `${c.score}%` }} />
                  </div>
                </div>
              ))}
              {(data?.byRelationship.length ?? 0) > 0 && (
                <div className="pt-3 border-t border-border flex flex-wrap gap-2">
                  {(data?.byRelationship ?? []).map((r) => (
                    <Badge key={r.relationship} tone="neutral">
                      {r.relationship}: {r.count}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          )}
        </Card>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 space-y-3 min-w-0">
          <h2 className="font-semibold text-base text-foreground">{isHi ? 'स्रोत श्रेणियाँ' : 'Source Types Retrieved'}</h2>
          <div className="h-60 w-full min-w-0">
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
        </Card>

        <Card className="p-5 space-y-3 min-w-0">
          <h2 className="font-semibold text-base text-foreground">{isHi ? 'शीर्ष उद्धृत डोमेन' : 'Top Cited Domains'}</h2>
          {(data?.topDomains.length ?? 0) === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-muted-foreground">
              {isHi ? 'अभी कोई डोमेन नहीं मिला।' : 'No domains retrieved yet.'}
            </div>
          ) : (
            <div className="space-y-2">
              {(data?.topDomains ?? []).map((d, idx) => (
                <div key={d.domain} className="flex items-center justify-between gap-2 text-sm sm:text-xs border border-border rounded-lg px-3 py-2.5 bg-background/50">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-muted-foreground w-5 shrink-0">#{idx + 1}</span>
                    <span className="font-medium truncate text-foreground">{d.domain}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge tone="neutral">{d.sourceType}</Badge>
                    <span className="font-bold tabular-nums text-foreground">{d.count}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Activity Timeline */}
      <Card className="p-5 space-y-3 min-w-0">
        <h2 className="font-semibold text-base text-foreground">
          {isHi ? 'जांच गतिविधि (पिछले 14 दिन)' : 'Investigation Activity (Last 14 Days)'}
        </h2>
        <div className="h-56 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data?.timeline ?? []}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Area type="monotone" dataKey="count" stroke="#4f46e5" fill="#4f46e5" fillOpacity={0.16} strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}

export function SourceExplorerPage() {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  const [query, setQuery] = useState('');
  const { data = [], isLoading, error, refetch } = useQuery({
    queryKey: ['sources', query],
    queryFn: async () =>
      (
        await api.get<{
          data: Array<{
            domain: string;
            sourceType: string;
            count: number;
            retrievedCount: number;
            snippetOnlyCount: number;
            sampleUrl: string;
            lastSeenAt: string;
          }>;
        }>(`/sources?q=${encodeURIComponent(query)}`)
      ).data.data,
  });

  return (
    <div className="space-y-6 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
          {t('nav.sourceExplorer')}
        </h1>
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={isHi ? 'डोमेन द्वारा फ़िल्टर करें...' : 'Filter by domain...'}
          className="sm:w-64"
        />
      </div>

      {error && <ErrorState onRetry={() => void refetch()} />}

      {isLoading ? (
        <ListSkeleton rows={6} />
      ) : data.length === 0 ? (
        <EmptyState
          icon={Globe}
          title={isHi ? 'अभी कोई स्रोत नहीं मिला' : 'No sources retrieved yet'}
          description={
            isHi
              ? 'जैसे ही आप जांच चलाएंगे, आपके स्रोतों के डोमेन यहाँ दिखाई देंगे।'
              : 'Run an investigation to populate your retrieved source domains here.'
          }
        />
      ) : (
        <>
          {/* Mobile Stacked Cards */}
          <div className="grid gap-3 md:hidden">
            {data.map((s) => (
              <Card key={s.domain} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <a
                    href={s.sampleUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-base font-semibold text-primary hover:underline inline-flex items-center gap-1.5 break-all min-w-0"
                  >
                    <span>{s.domain}</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </a>
                  <Badge tone="neutral">{s.sourceType}</Badge>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs pt-2 border-t border-border">
                  <div>
                    <p className="text-muted-foreground">{isHi ? 'उद्धरण' : 'Citations'}</p>
                    <p className="font-semibold text-foreground text-sm tabular-nums">{s.count}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">{isHi ? 'प्राप्त / अंश' : 'Full / Snippet'}</p>
                    <p className="font-semibold text-foreground text-sm tabular-nums">
                      {s.retrievedCount} / {s.snippetOnlyCount}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">{isHi ? 'अंतिम देखा' : 'Last seen'}</p>
                    <p className="font-medium text-foreground text-sm">{new Date(s.lastSeenAt).toLocaleDateString()}</p>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          {/* Desktop Table */}
          <Card className="hidden md:block overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold">{isHi ? 'डोमेन' : 'Domain'}</th>
                  <th className="px-4 py-3 font-semibold">{isHi ? 'प्रकार' : 'Type'}</th>
                  <th className="px-4 py-3 font-semibold">{isHi ? 'उद्धरण' : 'Citations'}</th>
                  <th className="px-4 py-3 font-semibold">{isHi ? 'प्राप्त / अंश' : 'Retrieved / Snippet'}</th>
                  <th className="px-4 py-3 font-semibold">{isHi ? 'अंतिम देखा' : 'Last seen'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.map((s) => (
                  <tr key={s.domain} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3.5 font-medium">
                      <a href={s.sampleUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline inline-flex items-center gap-1">
                        {s.domain} <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </td>
                    <td className="px-4 py-3.5"><Badge tone="neutral">{s.sourceType}</Badge></td>
                    <td className="px-4 py-3.5 tabular-nums font-medium">{s.count}</td>
                    <td className="px-4 py-3.5 text-muted-foreground tabular-nums">{s.retrievedCount} / {s.snippetOnlyCount}</td>
                    <td className="px-4 py-3.5 text-muted-foreground">{new Date(s.lastSeenAt).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}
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
    queryFn: async () =>
      (await api.get<{ data: Array<{ id: string; title: string | null; status: string }> }>('/investigations?limit=50')).data.data,
  });

  const { data: repA } = useQuery({
    queryKey: ['report', idA],
    enabled: Boolean(idA),
    queryFn: async () =>
      (
        await api.get<{
          data: {
            title: string | null;
            summary: { claimCount: number; evidenceCount: number; labelBreakdown: Record<string, number> };
            claims: Array<{
              id: string;
              originalText: string;
              assessment: { label: string; evidenceStrength: string } | null;
              evidence: Array<{ publisherDomain: string }>;
            }>;
          };
        }>(`/investigations/${idA}/report`)
      ).data.data,
  });
  const { data: repB } = useQuery({
    queryKey: ['report', idB],
    enabled: Boolean(idB),
    queryFn: async () =>
      (
        await api.get<{
          data: {
            title: string | null;
            summary: { claimCount: number; evidenceCount: number; labelBreakdown: Record<string, number> };
            claims: Array<{
              id: string;
              originalText: string;
              assessment: { label: string; evidenceStrength: string } | null;
              evidence: Array<{ publisherDomain: string }>;
            }>;
          };
        }>(`/investigations/${idB}/report`)
      ).data.data,
  });

  const domainsA = new Set((repA?.claims ?? []).flatMap((c) => c.evidence.map((e) => e.publisherDomain)));
  const domainsB = new Set((repB?.claims ?? []).flatMap((c) => c.evidence.map((e) => e.publisherDomain)));
  const sharedDomains = repA && repB ? [...domainsA].filter((d) => domainsB.has(d)) : [];

  return (
    <div className="space-y-6 min-w-0">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
          {isHi ? 'दो लेखों की तुलना करें' : 'Compare Two Articles'}
        </h1>
        <p className="text-sm sm:text-base text-muted-foreground mt-0.5">
          {isHi
            ? 'अपनी किन्हीं दो रिपोर्टों को साथ-साथ देखें।'
            : 'Select two of your reports to compare claims, verdicts, and source counts side by side.'}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <Label htmlFor="compare-a">{isHi ? 'रिपोर्ट A' : 'Report A'}</Label>
          <Select id="compare-a" value={idA} onChange={(e) => setIdA(e.target.value)}>
            <option value="">{isHi ? 'पहली रिपोर्ट चुनें' : 'Select Report A'}</option>
            {list.map((i) => (
              <option key={i.id} value={i.id}>
                {i.title || i.id.slice(0, 10)} ({i.status})
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="compare-b">{isHi ? 'रिपोर्ट B' : 'Report B'}</Label>
          <Select id="compare-b" value={idB} onChange={(e) => setIdB(e.target.value)}>
            <option value="">{isHi ? 'दूसरी रिपोर्ट चुनें' : 'Select Report B'}</option>
            {list.map((i) => (
              <option key={i.id} value={i.id}>
                {i.title || i.id.slice(0, 10)} ({i.status})
              </option>
            ))}
          </Select>
        </div>
      </div>

      {repA && repB && (
        <Card className="p-4 sm:p-5 space-y-2 bg-accent/25">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {isHi ? 'साझा स्रोत तुलना' : 'Source Overlap Summary'}
          </p>
          <p className="text-sm text-foreground">
            {isHi
              ? `${sharedDomains.length} साझा डोमेन · रिपोर्ट A: ${domainsA.size} अद्वितीय · रिपोर्ट B: ${domainsB.size} अद्वितीय`
              : `${sharedDomains.length} shared domain${sharedDomains.length === 1 ? '' : 's'} · Report A: ${domainsA.size} unique · Report B: ${domainsB.size} unique`}
          </p>
          {sharedDomains.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {sharedDomains.map((d) => (
                <Badge key={d} tone="primary">{d}</Badge>
              ))}
            </div>
          )}
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {[
          { label: isHi ? 'रिपोर्ट A' : 'Report A', data: repA },
          { label: isHi ? 'रिपोर्ट B' : 'Report B', data: repB },
        ].map(({ label, data }) => (
          <Card key={label} className="p-5 space-y-4">
            <h2 className="font-semibold text-base text-foreground break-words">{data?.title || label}</h2>
            {!data ? (
              <EmptyState
                icon={GitCompare}
                title={isHi ? 'रिपोर्ट चुनें' : 'No report selected'}
                description={isHi ? 'ऊपर ड्रॉपडाउन से एक रिपोर्ट चुनें।' : 'Choose a report from the dropdown above.'}
                className="p-6"
              />
            ) : (
              <>
                <p className="text-sm sm:text-xs text-muted-foreground">
                  {data.summary.claimCount} {isHi ? 'दावे' : 'claims'} · {data.summary.evidenceCount}{' '}
                  {isHi ? 'स्रोत' : 'sources'}
                </p>
                <div className="space-y-2.5">
                  {data.claims.map((c) => (
                    <div key={c.id} className="border border-border rounded-xl p-3.5 text-sm space-y-2 bg-background/50">
                      <p className="font-medium text-foreground leading-snug break-words">{c.originalText}</p>
                      {c.assessment && <LabelBadge label={c.assessment.label} />}
                    </div>
                  ))}
                </div>
              </>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}

export function LibraryPage() {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  const qc = useQueryClient();
  const [name, setName] = useState('');

  const {
    data: collections = [],
    isLoading: colLoading,
    error: colError,
    refetch: refetchCol,
  } = useQuery({
    queryKey: ['collections'],
    queryFn: async () =>
      (
        await api.get<{
          data: Array<{ id: string; name: string; items: Array<{ investigation: { id: string; title: string | null; status: string } }> }>;
        }>('/library/collections')
      ).data.data,
  });

  const {
    data: bookmarks = [],
    isLoading: bmLoading,
    error: bmError,
    refetch: refetchBm,
  } = useQuery({
    queryKey: ['bookmarks'],
    queryFn: async () =>
      (await api.get<{ data: Array<{ id: string; targetType: string; targetId: string; createdAt: string }> }>('/library/bookmarks'))
        .data.data,
  });

  const createCol = useMutation({
    mutationFn: () => api.post('/library/collections', { name }),
    onSuccess: () => {
      setName('');
      notify.success(isHi ? 'संग्रह बन गया' : 'Collection created');
      void qc.invalidateQueries({ queryKey: ['collections'] });
    },
    onError: () => notify.error(isHi ? 'संग्रह बनाने में विफल' : 'Failed to create collection'),
  });

  const delBm = useMutation({
    mutationFn: (id: string) => api.delete(`/library/bookmarks/${id}`),
    onSuccess: () => {
      notify.success(isHi ? 'बुकमार्क हटाया गया' : 'Bookmark removed');
      void qc.invalidateQueries({ queryKey: ['bookmarks'] });
    },
    onError: () => notify.error(isHi ? 'बुकमार्क हटाने में विफल' : 'Failed to remove bookmark'),
  });

  const onCreate = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) createCol.mutate();
  };

  return (
    <div className="space-y-6 min-w-0">
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">{t('nav.library')}</h1>

      <form onSubmit={onCreate} className="flex flex-col sm:flex-row gap-2 max-w-md">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={isHi ? 'नए संग्रह का नाम...' : 'New collection name...'}
          className="flex-1"
        />
        <Button type="submit" disabled={!name.trim() || createCol.isPending}>
          {isHi ? 'बनाएं' : 'Create'}
        </Button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="p-5 space-y-3">
          <h2 className="font-semibold text-base text-foreground">
            {isHi ? `संग्रह (${collections.length})` : `Collections (${collections.length})`}
          </h2>
          {colLoading ? (
            <ListSkeleton rows={3} />
          ) : colError ? (
            <ErrorState onRetry={() => void refetchCol()} />
          ) : collections.length === 0 ? (
            <EmptyState
              icon={BookMarked}
              title={isHi ? 'अभी कोई संग्रह नहीं है' : 'No collections yet'}
              className="p-6"
            />
          ) : (
            <div className="space-y-2.5">
              {collections.map((c) => (
                <div key={c.id} className="border border-border rounded-xl p-3.5 bg-background/50 space-y-1">
                  <p className="font-semibold text-sm text-foreground break-words">{c.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {c.items.length} {isHi ? 'आइटम' : 'item(s)'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5 space-y-3">
          <h2 className="font-semibold text-base text-foreground">
            {isHi ? `बुकमार्क (${bookmarks.length})` : `Bookmarks (${bookmarks.length})`}
          </h2>
          {bmLoading ? (
            <ListSkeleton rows={3} />
          ) : bmError ? (
            <ErrorState onRetry={() => void refetchBm()} />
          ) : bookmarks.length === 0 ? (
            <EmptyState
              icon={BookMarked}
              title={isHi ? 'अभी कोई बुकमार्क नहीं है' : 'No bookmarks yet'}
              className="p-6"
            />
          ) : (
            <div className="space-y-2.5">
              {bookmarks.map((b) => (
                <div key={b.id} className="flex items-center justify-between gap-2 border border-border rounded-xl p-3.5 bg-background/50 text-sm">
                  <Link
                    to={b.targetType === 'INVESTIGATION' ? `/app/investigations/${b.targetId}` : '/app'}
                    className="text-primary font-medium hover:underline truncate"
                  >
                    {b.targetType} · {b.targetId.slice(0, 10)}
                  </Link>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => delBm.mutate(b.id)}
                    aria-label={t('app.delete')}
                    className="hover:text-destructive hover:bg-contradicted-bg shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

export function SettingsPage() {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  const navigate = useNavigate();
  const { user, refreshUser, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const [name, setName] = useState(user?.name ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  const { data: usage } = useQuery({
    queryKey: ['usage'],
    queryFn: async () =>
      (
        await api.get<{
          data: {
            investigationsToday: number;
            dailyInvestigationLimit: number;
            chatMessagesToday: number;
            dailyChatLimit: number;
          };
        }>('/auth/usage')
      ).data.data,
  });

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.patch('/auth/profile', { name });
      await refreshUser();
      notify.success(isHi ? 'प्रोफ़ाइल अपडेट हो गई' : 'Profile updated');
    } catch {
      notify.error(isHi ? 'प्रोफ़ाइल अपडेट विफल' : 'Failed to update profile');
    }
  };

  const changePwd = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/auth/change-password', { currentPassword, newPassword });
      notify.success(isHi ? 'पासवर्ड बदला गया — कृपया पुनः साइन इन करें' : 'Password changed — please sign in again');
      await logout();
      navigate('/auth/signin');
    } catch (err) {
      const maybe = err as { response?: { data?: { error?: { message?: string } } } };
      notify.error(maybe.response?.data?.error?.message ?? (isHi ? 'पासवर्ड बदलने में विफल' : 'Failed to change password'));
    }
  };

  const deleteAcct = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.delete('/auth/account', { data: { password: deletePassword } });
      notify.success(isHi ? 'खाता हटाया गया' : 'Account deleted');
      await logout();
      navigate('/');
    } catch (err) {
      const maybe = err as { response?: { data?: { error?: { message?: string } } } };
      notify.error(maybe.response?.data?.error?.message ?? (isHi ? 'खाता हटाने में विफल' : 'Could not delete account'));
    }
  };

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">{t('nav.settings')}</h1>

      {usage && (
        <Card className="p-5 space-y-4">
          <h2 className="font-semibold text-base text-foreground">{isHi ? 'दैनिक उपयोग सीमाएँ' : 'Daily Usage Limits'}</h2>
          <div className="space-y-3 text-sm sm:text-xs">
            <div>
              <div className="flex justify-between mb-1.5">
                <span className="text-muted-foreground">{isHi ? 'जांच (आज)' : 'Investigations today'}</span>
                <span className="font-semibold tabular-nums">
                  {usage.investigationsToday} / {usage.dailyInvestigationLimit}
                </span>
              </div>
              <div className="h-2 bg-muted rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full"
                  style={{ width: `${Math.min(100, (usage.investigationsToday / usage.dailyInvestigationLimit) * 100)}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex justify-between mb-1.5">
                <span className="text-muted-foreground">{isHi ? 'चैट संदेश (आज)' : 'Chat messages today'}</span>
                <span className="font-semibold tabular-nums">
                  {usage.chatMessagesToday} / {usage.dailyChatLimit}
                </span>
              </div>
              <div className="h-2 bg-muted rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-600 dark:bg-emerald-400 rounded-full"
                  style={{ width: `${Math.min(100, (usage.chatMessagesToday / usage.dailyChatLimit) * 100)}%` }}
                />
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Theme Selector */}
      <Card className="p-5 space-y-3">
        <h2 className="font-semibold text-base text-foreground">{isHi ? 'थीम' : 'Appearance'}</h2>
        <div className="grid grid-cols-3 gap-2">
          {[
            { id: 'light' as const, label: isHi ? 'लाइट' : 'Light', icon: Sun },
            { id: 'dark' as const, label: isHi ? 'डार्क' : 'Dark', icon: Moon },
            { id: 'system' as const, label: isHi ? 'सिस्टम' : 'System', icon: Monitor },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTheme(id)}
              className={`flex items-center justify-center gap-2 min-h-[44px] px-3 rounded-lg border text-sm font-medium transition-colors ${
                theme === id
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background text-foreground border-border hover:bg-muted'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </Card>

      {/* Language Selector */}
      <Card className="p-5 space-y-3">
        <h2 className="font-semibold text-base text-foreground">{isHi ? 'भाषा' : 'Interface language'}</h2>
        <div className="grid grid-cols-2 gap-2">
          {(['en', 'hi'] as const).map((lng) => (
            <button
              key={lng}
              type="button"
              onClick={() => void i18n.changeLanguage(lng)}
              className={`min-h-[44px] px-4 rounded-lg text-sm font-medium border transition-colors ${
                i18n.language?.startsWith(lng)
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background text-foreground border-border hover:bg-muted'
              }`}
            >
              {lng === 'en' ? 'English' : 'हिन्दी (Hindi)'}
            </button>
          ))}
        </div>
      </Card>

      <Card className="p-5">
        <form onSubmit={(e) => void saveProfile(e)} className="space-y-4">
          <h2 className="font-semibold text-base text-foreground">{isHi ? 'प्रोफ़ाइल नाम बदलें' : 'Update Profile'}</h2>
          <div>
            <Label htmlFor="settings-name">{t('auth.name')}</Label>
            <Input id="settings-name" required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <Button type="submit">{t('app.save')}</Button>
        </form>
      </Card>

      <Card className="p-5">
        <form onSubmit={(e) => void changePwd(e)} className="space-y-4">
          <h2 className="font-semibold text-base text-foreground">{t('auth.changePassword')}</h2>
          <div>
            <Label htmlFor="settings-cur-pwd">{t('auth.currentPassword')}</Label>
            <Input
              id="settings-cur-pwd"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="settings-new-pwd">{t('auth.newPassword')}</Label>
            <Input
              id="settings-new-pwd"
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          <Button type="submit">{t('auth.changePassword')}</Button>
        </form>
      </Card>

      <div className="tone-contradicted border rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-semibold text-base">{isHi ? 'खाता हटाएं' : 'Delete Account'}</h2>
          <p className="text-sm opacity-90 mt-1">
            {isHi
              ? 'यह आपके सभी सत्र और साझा लिंक रद्द कर देगा और सार्वजनिक रिपोर्ट छुपा देगा।'
              : 'This revokes all sessions and share links and hides your public reports.'}
          </p>
        </div>
        <Button variant="destructive" onClick={() => setDeleteModalOpen(true)} className="shrink-0">
          {isHi ? 'खाता हटाएं' : 'Delete Account'}
        </Button>
      </div>

      <Modal
        open={deleteModalOpen}
        onOpenChange={(o) => {
          setDeleteModalOpen(o);
          if (!o) setDeletePassword('');
        }}
        title={isHi ? 'खाता हटाने की पुष्टि करें' : 'Confirm Account Deletion'}
        description={
          isHi
            ? 'यह क्रिया पूर्ववत नहीं की जा सकती। कृपया जारी रखने के लिए अपना पासवर्ड दर्ज करें।'
            : 'This action cannot be undone. Enter your password to confirm.'
        }
      >
        <form onSubmit={(e) => void deleteAcct(e)} className="space-y-4">
          <div>
            <Label htmlFor="settings-del-pwd">{isHi ? 'पासवर्ड' : 'Password'}</Label>
            <Input
              id="settings-del-pwd"
              type="password"
              required
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
            />
          </div>
          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteModalOpen(false)}>
              {t('app.cancel')}
            </Button>
            <Button type="submit" variant="destructive">
              {isHi ? 'स्थायी रूप से खाता हटाएं' : 'Delete Permanently'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function AdminPage() {
  const { t, i18n } = useTranslation();
  const isHi = i18n.language?.startsWith('hi');
  const qc = useQueryClient();

  const { data: overview, isLoading: ovLoading, error: ovError, refetch: refetchOv } = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: async () => (await api.get<{ data: Record<string, number> }>('/admin/overview')).data.data,
  });
  const { data: users = [], isLoading: usersLoading, error: usersError, refetch: refetchUsers } = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: async () =>
      (
        await api.get<{
          data: Array<{ id: string; email: string; name: string; status: string; investigationCount: number; roles: string[] }>;
        }>('/admin/users')
      ).data.data,
  });
  const { data: jobs = [], isLoading: jobsLoading, error: jobsError, refetch: refetchJobs } = useQuery({
    queryKey: ['admin', 'jobs'],
    queryFn: async () =>
      (
        await api.get<{
          data: Array<{ id: string; investigationId: string; status: string; stage: string; errorMessage: string | null }>;
        }>('/admin/jobs')
      ).data.data,
  });
  const { data: feedback = [], isLoading: fbLoading, error: fbError, refetch: refetchFb } = useQuery({
    queryKey: ['admin', 'feedback'],
    queryFn: async () =>
      (
        await api.get<{
          data: Array<{
            id: string;
            reason: string;
            details: string | null;
            status: string;
            investigationId: string;
            claimId: string;
            user: { email: string };
            createdAt: string;
          }>;
        }>('/admin/feedback')
      ).data.data,
  });

  const toggleStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/admin/users/${id}/status`, { status }),
    onSuccess: () => {
      notify.success(isHi ? 'उपयोगकर्ता स्थिति अपडेट हुई' : 'User status updated');
      void qc.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: () => notify.error(isHi ? 'अपडेट विफल' : 'Failed to update user'),
  });

  const reviewFeedback = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/admin/feedback/${id}`, { status }),
    onSuccess: () => {
      notify.success(isHi ? 'समीक्षा अपडेट हुई' : 'Feedback updated');
      void qc.invalidateQueries({ queryKey: ['admin', 'feedback'] });
    },
    onError: () => notify.error(isHi ? 'अपडेट विफल' : 'Failed to update feedback'),
  });

  return (
    <div className="space-y-6 min-w-0">
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">{t('nav.admin')}</h1>

      {ovLoading ? (
        <StatsSkeleton count={4} />
      ) : ovError ? (
        <ErrorState onRetry={() => void refetchOv()} />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {Object.entries(overview ?? {}).map(([k, v]) => (
            <Card key={k} className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground truncate">{k}</p>
              <p className="text-2xl font-bold mt-1 tabular-nums text-foreground">{v}</p>
            </Card>
          ))}
        </div>
      )}

      {/* Wrong Verdict Feedback Review Queue */}
      <Card className="overflow-hidden">
        <div className="px-4 py-3.5 border-b border-border font-semibold text-base text-foreground">
          {isHi ? `निर्णय फीडबैक कतार (${feedback.length})` : `Verdict Feedback Queue (${feedback.length})`}
        </div>
        {fbLoading ? (
          <ListSkeleton rows={3} />
        ) : fbError ? (
          <div className="p-4"><ErrorState onRetry={() => void refetchFb()} /></div>
        ) : feedback.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground text-center">
            {isHi ? 'अभी कोई रिपोर्ट किया गया निर्णय नहीं है।' : 'No reported verdicts yet.'}
          </p>
        ) : (
          <>
            {/* Mobile cards */}
            <div className="divide-y divide-border md:hidden">
              {feedback.map((f) => (
                <div key={f.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-sm text-foreground">{f.reason}</p>
                    <Badge tone={f.status === 'REVIEWED' ? 'supported' : f.status === 'DISMISSED' ? 'neutral' : 'partial'}>
                      {f.status}
                    </Badge>
                  </div>
                  {f.details && <p className="text-sm text-muted-foreground break-words">{f.details}</p>}
                  <p className="text-xs text-muted-foreground">{f.user.email}</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button variant="outline" size="sm" onClick={() => reviewFeedback.mutate({ id: f.id, status: 'REVIEWED' })}>
                      {isHi ? 'समीक्षित' : 'Mark Reviewed'}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => reviewFeedback.mutate({ id: f.id, status: 'DISMISSED' })}>
                      {isHi ? 'खारिज' : 'Dismiss'}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
            {/* Desktop table */}
            <table className="hidden md:table w-full text-sm">
              <tbody className="divide-y divide-border">
                {feedback.map((f) => (
                  <tr key={f.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3 font-medium">
                      {f.reason}
                      <div className="text-xs text-muted-foreground font-normal">{f.details || '-'}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">{f.user.email}</td>
                    <td className="px-4 py-3">
                      <Badge tone={f.status === 'REVIEWED' ? 'supported' : f.status === 'DISMISSED' ? 'neutral' : 'partial'}>
                        {f.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      <Button variant="outline" size="sm" onClick={() => reviewFeedback.mutate({ id: f.id, status: 'REVIEWED' })}>
                        Mark Reviewed
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => reviewFeedback.mutate({ id: f.id, status: 'DISMISSED' })}>
                        Dismiss
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </Card>

      {/* Users */}
      <Card className="overflow-hidden">
        <div className="px-4 py-3.5 border-b border-border font-semibold text-base text-foreground">
          {isHi ? `उपयोगकर्ता (${users.length})` : `Users (${users.length})`}
        </div>
        {usersLoading ? (
          <ListSkeleton rows={4} />
        ) : usersError ? (
          <div className="p-4"><ErrorState onRetry={() => void refetchUsers()} /></div>
        ) : (
          <>
            <div className="divide-y divide-border md:hidden">
              {users.map((u) => (
                <div key={u.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-foreground truncate">{u.name}</p>
                      <p className="text-xs text-muted-foreground truncate">{u.email}</p>
                    </div>
                    <Badge tone={u.status === 'ACTIVE' ? 'supported' : 'contradicted'}>{u.status}</Badge>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>{u.roles.join(', ')} · {u.investigationCount} inv.</span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => toggleStatus.mutate({ id: u.id, status: u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' })}
                    >
                      {u.status === 'ACTIVE' ? (isHi ? 'निलंबित करें' : 'Suspend') : (isHi ? 'सक्रिय करें' : 'Activate')}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
            <table className="hidden md:table w-full text-sm">
              <tbody className="divide-y divide-border">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3 font-medium">
                      {u.name}
                      <div className="text-xs text-muted-foreground font-normal">{u.email}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">{u.roles.join(', ')}</td>
                    <td className="px-4 py-3 text-xs tabular-nums">{u.investigationCount} inv.</td>
                    <td className="px-4 py-3">
                      <Badge tone={u.status === 'ACTIVE' ? 'supported' : 'contradicted'}>{u.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => toggleStatus.mutate({ id: u.id, status: u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' })}
                      >
                        {u.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </Card>

      {/* Recent Jobs */}
      <Card className="overflow-hidden">
        <div className="px-4 py-3.5 border-b border-border font-semibold text-base text-foreground">
          {isHi ? `हाल के कार्य (${jobs.length})` : `Recent Jobs (${jobs.length})`}
        </div>
        {jobsLoading ? (
          <ListSkeleton rows={4} />
        ) : jobsError ? (
          <div className="p-4"><ErrorState onRetry={() => void refetchJobs()} /></div>
        ) : (
          <>
            <div className="divide-y divide-border md:hidden">
              {jobs.map((j) => (
                <div key={j.id} className="p-4 space-y-1.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-foreground">{j.investigationId.slice(0, 10)}</span>
                    <StatusBadge status={j.status} />
                  </div>
                  <p className="text-xs text-muted-foreground">{j.stage}</p>
                  {j.errorMessage && <p className="text-xs text-destructive break-words">{j.errorMessage}</p>}
                </div>
              ))}
            </div>
            <table className="hidden md:table w-full text-xs">
              <tbody className="divide-y divide-border">
                {jobs.map((j) => (
                  <tr key={j.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3 font-mono">{j.investigationId.slice(0, 10)}</td>
                    <td className="px-4 py-3"><StatusBadge status={j.status} /></td>
                    <td className="px-4 py-3">{j.stage}</td>
                    <td className="px-4 py-3 text-destructive truncate max-w-xs">{j.errorMessage ?? '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </Card>
    </div>
  );
}
