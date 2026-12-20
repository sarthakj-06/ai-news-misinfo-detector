import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line } from 'recharts';
import { ExternalLink, Trash2 } from 'lucide-react';
import { api } from '../lib/api';

export function AnalyticsPage() {
  const { t } = useTranslation();
  const { data } = useQuery({
    queryKey: ['analytics', 'overview'],
    queryFn: async () => {
      const res = await api.get<{
        data: {
          totals: { investigations: number; claims: number; sources: number };
          byLabel: Array<{ label: string; count: number }>;
          bySourceType: Array<{ sourceType: string; count: number }>;
          timeline: Array<{ date: string; count: number }>;
        };
      }>('/analytics/overview');
      return res.data.data;
    },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">{t('nav.analytics')}</h1>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-card border border-border rounded-xl p-5"><p className="text-xs text-muted-foreground">Investigations</p><p className="text-3xl font-bold">{data?.totals.investigations ?? 0}</p></div>
        <div className="bg-card border border-border rounded-xl p-5"><p className="text-xs text-muted-foreground">Claims</p><p className="text-3xl font-bold">{data?.totals.claims ?? 0}</p></div>
        <div className="bg-card border border-border rounded-xl p-5"><p className="text-xs text-muted-foreground">Sources</p><p className="text-3xl font-bold">{data?.totals.sources ?? 0}</p></div>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="bg-card border border-border rounded-xl p-5 space-y-3">
          <h2 className="font-semibold text-sm">Verdict distribution</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.byLabel ?? []}>
                <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" fill="#2563eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="bg-card border border-border rounded-xl p-5 space-y-3">
          <h2 className="font-semibold text-sm">Source types</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.bySourceType ?? []}>
                <XAxis dataKey="sourceType" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <h2 className="font-semibold text-sm">Recent activity</h2>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data?.timeline ?? []}>
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Line type="monotone" dataKey="count" stroke="#2563eb" strokeWidth={2} />
            </LineChart>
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
    queryFn: async () => {
      const res = await api.get<{
        data: Array<{
          domain: string;
          sourceType: string;
          count: number;
          retrievedCount: number;
          snippetOnlyCount: number;
          sampleUrl: string;
          lastSeenAt: string;
        }>;
      }>(`/sources?q=${encodeURIComponent(query)}`);
      return res.data.data;
    },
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
  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">{t('nav.settings')}</h1>
      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <h2 className="font-semibold text-sm">Interface language</h2>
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

  const toggleStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/admin/users/${id}/status`, { status }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin', 'users'] }),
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
                <td className="px-4 py-2.5">{j.status}</td>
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
