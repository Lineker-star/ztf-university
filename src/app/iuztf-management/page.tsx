'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ClipboardList, Mail, Clock, CheckCircle, AlertTriangle, GraduationCap, BadgeDollarSign, Share2, FileText,
  Building2, Plus, ArrowRight, Loader2, Users,
} from 'lucide-react';
import { Card } from '@/components/admin/ui';
import { useAdmin } from './AdminLayoutClient';

interface AppRow { id: string; application_number: string; first_name: string; last_name: string; program_applied: string; status: string; created_at: string }
interface MsgRow { id: string; name: string; subject: string | null; is_read: boolean; created_at: string }
interface Data {
  apps: AppRow[]; byStatus: Record<string, number>; last7: number; unread: number; messages: MsgRow[];
  programmes: number; missingFees: number; runningAds: number; social: number; posts: number; faculty: number; newJobs: number; appsTable: boolean;
}

const STATUS = [
  { key: 'pending', label: 'Pending', cls: 'bg-yellow-100 text-yellow-800' },
  { key: 'under_review', label: 'Under review', cls: 'bg-blue-100 text-blue-800' },
  { key: 'accepted', label: 'Accepted', cls: 'bg-green-100 text-green-800' },
  { key: 'waitlisted', label: 'Waitlisted', cls: 'bg-orange-100 text-orange-800' },
  { key: 'rejected', label: 'Rejected', cls: 'bg-red-100 text-red-800' },
  { key: 'enrolled', label: 'Enrolled', cls: 'bg-purple-100 text-purple-800' },
];

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };
const ago = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 60) return `${m} min ago`; const h = Math.round(m / 60); if (h < 24) return `${h} h ago`; return `${Math.round(h / 24)} d ago`;
};

export default function AdminDashboard() {
  const admin = useAdmin();
  const [d, setD] = useState<Data | null>(null);

  useEffect(() => {
    (async () => {
      const { createClientClient } = await import('@/lib/supabase/client');
      const db = createClientClient();
      const now = new Date().toISOString();
      const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
      const count = (r: { count: number | null }) => r.count ?? 0;
      const [recent, statuses, week, unread, msgs, progs, missing, ads, social, posts, faculty, jobs] = await Promise.all([
        db.from('applications').select('id, application_number, first_name, last_name, program_applied, status, created_at').order('created_at', { ascending: false }).limit(6),
        db.from('applications').select('status'),
        db.from('applications').select('id', { count: 'exact', head: true }).gte('created_at', weekAgo),
        db.from('contact_messages').select('id', { count: 'exact', head: true }).eq('is_read', false),
        db.from('contact_messages').select('id, name, subject, is_read, created_at').order('created_at', { ascending: false }).limit(5),
        db.from('cms_programs').select('id', { count: 'exact', head: true }),
        db.from('cms_programs').select('id', { count: 'exact', head: true }).is('tuition_fee_xaf', null).neq('is_active', false),
        db.from('cms_ads').select('id, starts_at, ends_at').eq('is_active', true),
        db.from('cms_social_links').select('id', { count: 'exact', head: true }).eq('is_active', true),
        db.from('cms_blog_posts').select('id', { count: 'exact', head: true }).eq('is_published', true),
        db.from('cms_faculty').select('id', { count: 'exact', head: true }).eq('is_active', true),
        db.from('job_applications').select('id', { count: 'exact', head: true }).eq('status', 'new'),
      ]);
      const byStatus: Record<string, number> = {};
      ((statuses.data || []) as { status: string }[]).forEach(a => { byStatus[a.status] = (byStatus[a.status] || 0) + 1; });
      const runningAds = ((ads.data || []) as { starts_at: string | null; ends_at: string | null }[])
        .filter(a => (!a.starts_at || a.starts_at <= now) && (!a.ends_at || a.ends_at >= now)).length;
      setD({
        apps: (recent.data || []) as AppRow[], byStatus, last7: count(week), unread: count(unread), messages: (msgs.data || []) as MsgRow[],
        programmes: count(progs), missingFees: count(missing), runningAds, social: count(social), posts: count(posts), faculty: count(faculty), newJobs: count(jobs),
        appsTable: !recent.error,
      });
    })();
  }, []);

  if (!d) return <div className="flex justify-center py-24"><Loader2 className="w-8 h-8 animate-spin text-[#C9A84C]" aria-label="Loading dashboard" /></div>;

  const total = Object.values(d.byStatus).reduce((a, b) => a + b, 0);
  const tiles = [
    { label: 'Applications', value: total, sub: `${d.last7} in the last 7 days`, icon: ClipboardList, href: '/iuztf-management/admissions' },
    { label: 'Awaiting decision', value: (d.byStatus.pending || 0) + (d.byStatus.under_review || 0), sub: 'pending + under review', icon: Clock, href: '/iuztf-management/admissions' },
    { label: 'Accepted / enrolled', value: (d.byStatus.accepted || 0) + (d.byStatus.enrolled || 0), sub: 'this cycle', icon: CheckCircle, href: '/iuztf-management/admissions' },
    { label: 'Unread messages', value: d.unread, sub: 'from the contact form', icon: Mail, href: '/iuztf-management/contact' },
  ];
  const tasks = [
    !d.appsTable && { text: 'Run the database update (supabase/RUN_IN_SQL_EDITOR.sql) so online applications can be stored.', href: '/iuztf-management/academics', tone: 'red' },
    d.missingFees > 0 && { text: `${d.missingFees} programme(s) have no tuition fee yet.`, href: '/iuztf-management/academics', tone: 'amber' },
    d.unread > 0 && { text: `${d.unread} unread message(s) waiting for a reply.`, href: '/iuztf-management/contact', tone: 'amber' },
    (d.byStatus.pending || 0) > 0 && { text: `${d.byStatus.pending} new application(s) to review.`, href: '/iuztf-management/admissions', tone: 'amber' },
    d.newJobs > 0 && { text: `${d.newJobs} new lecturer application(s) to review.`, href: '/iuztf-management/careers', tone: 'amber' },
    d.social === 0 && { text: 'No social media links are shown on the site.', href: '/iuztf-management/social', tone: 'amber' },
  ].filter(Boolean) as { text: string; href: string; tone: string }[];

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0A1628] font-heading">{greeting()}{admin?.fullName ? `, ${admin.fullName.split(' ')[0]}` : ''}</h1>
          <p className="text-gray-600 text-sm">Here is what is happening on the ZTF University website.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/iuztf-management/blog/new" className="inline-flex items-center gap-1.5 bg-white border border-gray-300 text-sm font-semibold px-3 py-2 rounded-lg hover:bg-gray-50"><Plus className="w-4 h-4" />News post</Link>
          <Link href="/iuztf-management/publicity" className="inline-flex items-center gap-1.5 bg-white border border-gray-300 text-sm font-semibold px-3 py-2 rounded-lg hover:bg-gray-50"><Plus className="w-4 h-4" />Campaign</Link>
          <Link href="/iuztf-management/academics" className="inline-flex items-center gap-1.5 bg-[#C9A84C] text-[#0A1628] text-sm font-bold px-3 py-2 rounded-lg hover:bg-[#E8C96A]"><BadgeDollarSign className="w-4 h-4" />Update fees</Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {tiles.map(t => {
          const Icon = t.icon;
          return (
            <Link key={t.label} href={t.href} className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 hover:shadow-md transition group">
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-bold uppercase tracking-wide text-gray-500">{t.label}</p>
                <Icon className="w-5 h-5 text-[#A8893E]" aria-hidden="true" />
              </div>
              <p className="text-3xl font-bold text-[#0A1628] tabular-nums">{t.value.toLocaleString()}</p>
              <p className="text-xs text-gray-500 mt-1">{t.sub}</p>
            </Link>
          );
        })}
      </div>

      {tasks.length > 0 && (
        <Card className="p-5">
          <h2 className="font-bold text-[#0A1628] mb-3 flex items-center gap-2"><AlertTriangle className="w-4 h-4 text-amber-600" aria-hidden="true" />Needs attention</h2>
          <ul className="space-y-2">
            {tasks.map(t => (
              <li key={t.text}>
                <Link href={t.href} className={`flex items-center gap-3 text-sm rounded-lg px-3 py-2 border ${t.tone === 'red' ? 'bg-red-50 border-red-100 text-red-900' : 'bg-amber-50 border-amber-100 text-amber-900'} hover:opacity-90`}>
                  <span className="flex-1">{t.text}</span><ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
            <h2 className="font-bold text-[#0A1628]">Latest applications</h2>
            <Link href="/iuztf-management/admissions" className="text-sm text-[#A8893E] font-semibold hover:underline">View all</Link>
          </div>
          {d.apps.length === 0 ? <p className="p-6 text-sm text-gray-500">No applications yet.</p> : (
            <ul className="divide-y divide-gray-100">
              {d.apps.map(a => {
                const st = STATUS.find(s => s.key === a.status) || STATUS[0];
                return (
                  <li key={a.id} className="flex items-center gap-3 px-5 py-3">
                    <div className="w-9 h-9 rounded-full bg-[#0A1628] text-[#C9A84C] flex items-center justify-center text-sm font-bold flex-shrink-0">{a.first_name.charAt(0)}{a.last_name.charAt(0)}</div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-[#0A1628] truncate">{a.first_name} {a.last_name} <span className="text-gray-400 font-normal">· {a.application_number}</span></p>
                      <p className="text-xs text-gray-500 truncate">{a.program_applied}</p>
                    </div>
                    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${st.cls}`}>{st.label}</span>
                    <span className="text-xs text-gray-400 hidden sm:block w-16 text-right">{ago(a.created_at)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="font-bold text-[#0A1628] mb-3">Applications by status</h2>
          <ul className="space-y-2">
            {STATUS.map(s => (
              <li key={s.key} className="flex items-center justify-between text-sm">
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${s.cls}`}>{s.label}</span>
                <span className="font-semibold text-[#0A1628] tabular-nums">{d.byStatus[s.key] || 0}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
            <h2 className="font-bold text-[#0A1628]">Recent messages</h2>
            <Link href="/iuztf-management/contact" className="text-sm text-[#A8893E] font-semibold hover:underline">Open inbox</Link>
          </div>
          {d.messages.length === 0 ? <p className="p-6 text-sm text-gray-500">No messages yet.</p> : (
            <ul className="divide-y divide-gray-100">
              {d.messages.map(m => (
                <li key={m.id} className="flex items-center gap-3 px-5 py-3">
                  <span className={`w-2 h-2 rounded-full flex-shrink-0 ${m.is_read ? 'bg-gray-200' : 'bg-red-500'}`} aria-label={m.is_read ? 'Read' : 'Unread'} />
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm truncate ${m.is_read ? 'text-gray-700' : 'font-semibold text-[#0A1628]'}`}>{m.name}</p>
                    <p className="text-xs text-gray-500 truncate">{m.subject || '(no subject)'}</p>
                  </div>
                  <span className="text-xs text-gray-400">{ago(m.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="font-bold text-[#0A1628] mb-3">Website content</h2>
          <ul className="space-y-3 text-sm">
            {[
              { icon: Building2, label: 'Programmes', value: d.programmes, href: '/iuztf-management/academics' },
              { icon: Users, label: 'Faculty & staff', value: d.faculty, href: '/iuztf-management/faculty' },
              { icon: FileText, label: 'Published posts', value: d.posts, href: '/iuztf-management/blog' },
              { icon: BadgeDollarSign, label: 'Campaigns running', value: d.runningAds, href: '/iuztf-management/publicity' },
              { icon: Share2, label: 'Social links', value: d.social, href: '/iuztf-management/social' },
              { icon: GraduationCap, label: 'Missing fees', value: d.missingFees, href: '/iuztf-management/academics' },
            ].map(r => {
              const Icon = r.icon;
              return (
                <li key={r.label}>
                  <Link href={r.href} className="flex items-center gap-3 hover:text-[#A8893E]">
                    <Icon className="w-4 h-4 text-gray-400" aria-hidden="true" />
                    <span className="flex-1 text-gray-700">{r.label}</span>
                    <span className="font-semibold text-[#0A1628] tabular-nums">{r.value}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </div>
  );
}
