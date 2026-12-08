'use client';
import { useEffect, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { Badge, Button, Card, EmptyState, MigrationNotice, PageHeader } from '@/components/admin/ui';

interface LogRow { id: number; actor_email: string | null; action: string; table_name: string; record_id: string | null; summary: string | null; created_at: string }

const TABLE_LABEL: Record<string, string> = {
  cms_programs: 'Programme', cms_institutes: 'Institute', cms_schools: 'School', cms_fields: 'Field', cms_faculty: 'Faculty',
  cms_blog_posts: 'Blog post', cms_gallery: 'Gallery', cms_hero_sections: 'Hero banner', cms_site_settings: 'Setting',
  cms_page_content: 'Page content', cms_announcements: 'Announcement', cms_social_links: 'Social link', cms_ads: 'Campaign',
  cms_partners: 'Partner', cms_research: 'Research', applications: 'Application', admin_users: 'Admin user', contact_messages: 'Message',
};
const TONE: Record<string, 'green' | 'blue' | 'red'> = { INSERT: 'green', UPDATE: 'blue', DELETE: 'red' };
const PAGE = 50;

export default function ActivityLogPage() {
  const [rows, setRows] = useState<LogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [table, setTable] = useState('');

  const load = async (p = 0) => {
    setLoading(true);
    const { createClientClient } = await import('@/lib/supabase/client');
    let q = createClientClient().from('admin_audit_log').select('*').order('created_at', { ascending: false }).range(p * PAGE, p * PAGE + PAGE);
    if (table) q = q.eq('table_name', table);
    const { data, error } = await q;
    setMissing(!!error);
    const list = (data || []) as LogRow[];
    setHasMore(list.length > PAGE);
    setRows(list.slice(0, PAGE));
    setPage(p);
    setLoading(false);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void load(0); }, [table]);

  return (
    <div className="max-w-5xl mx-auto">
      <PageHeader title="Activity Log" description="Every change made through the management portal: who changed what, and when."
        actions={<>
          <select aria-label="Filter by content type" value={table} onChange={e => setTable(e.target.value)} className="border border-gray-300 rounded-lg px-3 py-2 text-sm">
            <option value="">All content</option>
            {Object.entries(TABLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <Button variant="secondary" onClick={() => load(page)}><RefreshCw className="w-4 h-4" />Refresh</Button>
        </>} />
      {missing && <MigrationNotice what="The activity log" />}
      <Card className="overflow-hidden">
        {loading ? <div className="flex justify-center p-10"><Loader2 className="w-6 h-6 animate-spin text-[#C9A84C]" aria-label="Loading" /></div>
          : rows.length === 0 ? <EmptyState title="No activity recorded yet." /> : (
            <ul className="divide-y divide-gray-100">
              {rows.map(r => (
                <li key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="flex items-center gap-2 sm:w-56 flex-shrink-0">
                    <Badge tone={TONE[r.action] || 'blue'}>{r.action === 'INSERT' ? 'Created' : r.action === 'DELETE' ? 'Deleted' : 'Updated'}</Badge>
                    <span className="text-sm font-semibold text-[#0A1628]">{TABLE_LABEL[r.table_name] || r.table_name}</span>
                  </div>
                  <p className="flex-1 text-sm text-gray-700 truncate">{r.summary || r.record_id || '—'}</p>
                  <div className="text-xs text-gray-500 sm:text-right">
                    <p>{r.actor_email || 'system'}</p>
                    <time dateTime={r.created_at}>{new Date(r.created_at).toLocaleString()}</time>
                  </div>
                </li>
              ))}
            </ul>
          )}
      </Card>
      <div className="flex justify-between mt-4">
        <Button variant="secondary" disabled={page === 0} onClick={() => load(page - 1)}>Newer</Button>
        <Button variant="secondary" disabled={!hasMore} onClick={() => load(page + 1)}>Older</Button>
      </div>
    </div>
  );
}
