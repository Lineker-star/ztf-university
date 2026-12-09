'use client';
import { useState, useEffect, useCallback, createContext, useContext } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, usePathname } from 'next/navigation';
import {
  Menu, X, LogOut, ChevronRight, LayoutDashboard, Home, Settings, ImageIcon, Info, Building2, Users, FlaskConical,
  ClipboardList, Images, FileText, PlaySquare, Megaphone, Mail, ShieldCheck, Share2, BadgeDollarSign, Handshake,
  History, Rocket, Briefcase, ExternalLink, Loader2, Scale, Languages, LayoutList, Bot, type LucideIcon,
} from 'lucide-react';
import { ToastContainer, showToast } from '@/components/admin/Toast';
import { publishSite } from '@/lib/admin/publish';

type NavItem = { label: string; href: string; icon: LucideIcon; badge?: 'pendingApps' | 'unreadMessages' | 'newJobs'; superOnly?: boolean };
type NavGroup = { title: string; items: NavItem[] };

const B = '/iuztf-management';
const NAV: NavGroup[] = [
  { title: 'Overview', items: [{ label: 'Dashboard', href: B, icon: LayoutDashboard }] },
  {
    title: 'Admissions', items: [
      { label: 'Applications', href: `${B}/admissions`, icon: ClipboardList, badge: 'pendingApps' },
      { label: 'Careers (lecturers)', href: `${B}/careers`, icon: Briefcase, badge: 'newJobs' },
      { label: 'Messages', href: `${B}/contact`, icon: Mail, badge: 'unreadMessages' },
    ],
  },
  {
    title: 'Academics', items: [
      { label: 'Structure & Fees', href: `${B}/academics`, icon: Building2 },
      { label: 'Faculty & Staff', href: `${B}/faculty`, icon: Users },
      { label: 'Research', href: `${B}/research`, icon: FlaskConical },
    ],
  },
  {
    title: 'Website', items: [
      { label: 'Home Page', href: `${B}/home`, icon: Home },
      { label: 'Hero Banners', href: `${B}/hero`, icon: ImageIcon },
      { label: 'About Page', href: `${B}/about`, icon: Info },
      { label: 'Page Content', href: `${B}/page-content`, icon: LayoutList },
      { label: 'Blog & News', href: `${B}/blog`, icon: FileText },
      { label: 'Gallery', href: `${B}/gallery`, icon: Images },
      { label: 'Media Library', href: `${B}/media`, icon: PlaySquare },
    ],
  },
  {
    title: 'Promotion', items: [
      { label: 'Publicity & Ads', href: `${B}/publicity`, icon: BadgeDollarSign },
      { label: 'Announcements', href: `${B}/announcements`, icon: Megaphone },
      { label: 'Social Media', href: `${B}/social`, icon: Share2 },
      { label: 'Partners', href: `${B}/partners`, icon: Handshake },
      { label: 'AI Assistant & App', href: `${B}/assistant`, icon: Bot },
    ],
  },
  {
    title: 'System', items: [
      { label: 'Site Settings', href: `${B}/settings`, icon: Settings },
      { label: 'Site Text & Translations', href: `${B}/translations`, icon: Languages },
      { label: 'Legal Pages', href: `${B}/legal`, icon: Scale },
      { label: 'Admin Users', href: `${B}/users`, icon: ShieldCheck, superOnly: true },
      { label: 'Activity Log', href: `${B}/activity`, icon: History },
    ],
  },
];

export interface AdminInfo { email: string; role: string; fullName: string }
const AdminContext = createContext<AdminInfo | null>(null);
/** Current admin (email / role) for pages that need it. */
export const useAdmin = () => useContext(AdminContext);

const PUBLIC_PATHS = [`${B}/login`, `${B}/login/reset`, `${B}/login/update-password`];

export default function AdminLayoutClient({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [admin, setAdmin] = useState<AdminInfo | null>(null);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [pendingApps, setPendingApps] = useState(0);
  const [newJobs, setNewJobs] = useState(0);
  const [publishing, setPublishing] = useState(false);
  const pathname = usePathname() || B;
  const router = useRouter();
  const isPublic = PUBLIC_PATHS.includes(pathname);

  const loadBadges = useCallback(async () => {
    try {
      const { createClientClient } = await import('@/lib/supabase/client');
      const supabase = createClientClient();
      const [msgs, apps, jobs] = await Promise.all([
        supabase.from('contact_messages').select('id', { count: 'exact', head: true }).eq('is_read', false),
        supabase.from('applications').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
        supabase.from('job_applications').select('id', { count: 'exact', head: true }).eq('status', 'new'),
      ]);
      setUnreadMessages(msgs.count ?? 0);
      setPendingApps(apps.count ?? 0);
      setNewJobs(jobs.count ?? 0);
    } catch { /* tables may not exist yet */ }
  }, []);

  // Server-verified session (the proxy already blocks non-admins; this fetches role/name).
  useEffect(() => {
    if (isPublic) return;
    let cancelled = false;
    fetch('/api/admin/session', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(j => {
        if (cancelled) return;
        if (!j?.admin) { router.replace(`${B}/login`); return; }
        setAdmin({ email: j.admin.email, role: j.admin.role, fullName: j.admin.fullName });
        loadBadges();
      })
      .catch(() => { if (!cancelled) router.replace(`${B}/login`); });
    return () => { cancelled = true; };
  }, [isPublic, router, loadBadges]);

  // Live badge updates.
  useEffect(() => {
    if (isPublic || !admin) return;
    let cleanup: (() => void) | undefined;
    (async () => {
      const { createClientClient } = await import('@/lib/supabase/client');
      const supabase = createClientClient();
      const channel = supabase
        .channel('admin_badges')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'contact_messages' }, loadBadges)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'applications' }, loadBadges)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'job_applications' }, loadBadges)
        .subscribe();
      cleanup = () => { supabase.removeChannel(channel); };
    })();
    return () => cleanup?.();
  }, [isPublic, admin, loadBadges]);

  // Close the mobile sidebar after navigating (adjusting state during render, as React recommends).
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) { setLastPath(pathname); setSidebarOpen(false); }

  const handleLogout = async () => {
    try {
      const { createClientClient } = await import('@/lib/supabase/client');
      await createClientClient().auth.signOut();
    } catch { /* ignore */ }
    router.replace(`${B}/login`);
    router.refresh();
  };

  const handlePublish = async () => {
    setPublishing(true);
    const ok = await publishSite();
    setPublishing(false);
    showToast(ok ? 'Changes are now live on the website.' : 'Could not publish — please try again.', ok ? 'success' : 'error');
  };

  if (isPublic) return <>{children}<ToastContainer /></>;

  const badges = { unreadMessages, pendingApps, newJobs };
  const isSuper = admin?.role === 'super_admin';
  const current = NAV.flatMap(g => g.items).filter(i => i.href === pathname || (i.href !== B && pathname.startsWith(i.href)))
    .sort((a, b) => b.href.length - a.href.length)[0];

  return (
    <AdminContext.Provider value={admin}>
      <div className="min-h-screen bg-gray-100 flex">
        {sidebarOpen && <button type="button" aria-label="Close menu" className="fixed inset-0 bg-black/50 z-30 lg:hidden" onClick={() => setSidebarOpen(false)} />}

        <aside aria-label="Admin navigation" className={`fixed top-0 left-0 h-full w-64 bg-[#0A1628] z-40 flex flex-col transition-transform duration-300
          ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0 lg:sticky lg:top-0 lg:h-screen`}>
          <div className="p-5 border-b border-white/10 flex items-center gap-3">
            <Image src="/images/logo.png" alt="" width={40} height={40} className="object-contain flex-shrink-0" />
            <div>
              <div className="text-white font-bold text-sm font-heading leading-tight">ZTF University</div>
              <div className="text-[#C9A84C] text-xs">Management Portal</div>
            </div>
            <button type="button" onClick={() => setSidebarOpen(false)} className="ml-auto lg:hidden text-gray-400 hover:text-white" aria-label="Close menu">
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto py-3">
            {NAV.map(group => (
              <div key={group.title} className="mb-1">
                <p className="px-5 pt-3 pb-1 text-gray-500 text-[10px] font-bold uppercase tracking-widest">{group.title}</p>
                {group.items.filter(i => !i.superOnly || isSuper).map(item => {
                  const active = current?.href === item.href;
                  const count = item.badge ? badges[item.badge] : 0;
                  const Icon = item.icon;
                  return (
                    <Link key={item.href} href={item.href} aria-current={active ? 'page' : undefined}
                      className={`flex items-center gap-3 px-3 py-2 mx-2 rounded-lg text-sm font-medium transition ${active ? 'bg-[#C9A84C] text-[#0A1628] font-bold' : 'text-gray-300 hover:bg-white/10 hover:text-white'}`}>
                      <Icon className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
                      <span className="flex-1">{item.label}</span>
                      {count > 0 && (
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center leading-none ${active ? 'bg-[#0A1628] text-[#C9A84C]' : 'bg-red-500 text-white'}`}>
                          {count > 99 ? '99+' : count}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="p-4 border-t border-white/10">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-8 h-8 bg-[#C9A84C] rounded-full flex items-center justify-center text-[#0A1628] font-bold text-sm">
                {(admin?.fullName || admin?.email || 'A').charAt(0).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-white text-xs font-semibold truncate">{admin?.fullName || admin?.email || '…'}</p>
                <p className="text-gray-400 text-xs capitalize">{(admin?.role || 'admin').replace('_', ' ')}</p>
              </div>
            </div>
            <button type="button" onClick={handleLogout}
              className="w-full flex items-center gap-2 text-gray-300 hover:text-white text-sm px-2 py-2 rounded-lg hover:bg-white/10 transition">
              <LogOut className="w-4 h-4" aria-hidden="true" /> Sign out
            </button>
          </div>
        </aside>

        <div className="flex-1 flex flex-col min-w-0">
          <header className="bg-white border-b border-gray-200 px-4 sm:px-6 py-3 flex items-center gap-3 sticky top-0 z-20">
            <button type="button" onClick={() => setSidebarOpen(true)} className="lg:hidden p-2 rounded-lg hover:bg-gray-100 text-gray-600" aria-label="Open menu">
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:flex items-center gap-1 text-sm text-gray-500">
              <span>Portal</span>
              {current && current.href !== B && (<><ChevronRight className="w-3 h-3" aria-hidden="true" /><span className="text-[#0A1628] font-semibold">{current.label}</span></>)}
            </div>
            <div className="ml-auto flex items-center gap-2 sm:gap-3">
              {(unreadMessages + pendingApps + newJobs) > 0 && (
                <span className="hidden md:flex items-center gap-1.5 bg-red-50 border border-red-100 text-red-600 text-xs font-bold px-2.5 py-1 rounded-full">
                  <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse" /> {unreadMessages + pendingApps + newJobs} pending
                </span>
              )}
              <button type="button" onClick={handlePublish} disabled={publishing}
                title="Make all saved changes visible on the website immediately"
                className="inline-flex items-center gap-1.5 bg-[#0A1628] text-white text-xs sm:text-sm font-semibold px-3 py-2 rounded-lg hover:bg-[#162845] disabled:opacity-60">
                {publishing ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Rocket className="w-4 h-4" aria-hidden="true" />}
                <span className="hidden sm:inline">Publish changes</span>
              </button>
              <a href="/en" target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs sm:text-sm text-gray-600 hover:text-[#A8893E] px-2 py-2">
                <ExternalLink className="w-4 h-4" aria-hidden="true" /><span className="hidden sm:inline">View site</span>
              </a>
            </div>
          </header>
          <main className="flex-1 overflow-auto p-4 sm:p-6 lg:p-8">{children}</main>
        </div>
      </div>
      <ToastContainer />
    </AdminContext.Provider>
  );
}
