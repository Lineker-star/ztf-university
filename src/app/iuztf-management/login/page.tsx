'use client';
import { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import { Eye, EyeOff, Lock, Mail, ShieldAlert, Loader2, LogIn } from 'lucide-react';

const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const STORAGE_KEY = 'mgmt_portal_attempts';

function readAttempts(): { count: number; since: number } {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '') || { count: 0, since: 0 }; } catch { return { count: 0, since: 0 }; }
}

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lockedFor, setLockedFor] = useState(0);

  useEffect(() => {
    if (params.get('error') === 'not_authorized') setError('This account is not authorised to access the management portal.');
    if (params.get('reset') === 'done') setError('');
  }, [params]);

  useEffect(() => {
    const check = () => {
      const { count, since } = readAttempts();
      if (count >= MAX_ATTEMPTS && Date.now() - since < LOCKOUT_MS) setLockedFor(Math.ceil((LOCKOUT_MS - (Date.now() - since)) / 60000));
      else { setLockedFor(0); if (count >= MAX_ATTEMPTS) localStorage.removeItem(STORAGE_KEY); }
    };
    check();
    const t = setInterval(check, 30000);
    return () => clearInterval(t);
  }, []);

  const fail = (msg: string) => {
    const { count, since } = readAttempts();
    const next = { count: count + 1, since: since || Date.now() };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    if (next.count >= MAX_ATTEMPTS) setLockedFor(15);
    setError(next.count >= MAX_ATTEMPTS ? 'Too many failed attempts. Try again in 15 minutes.' : msg);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockedFor) return;
    if (!email.includes('@') || !password) { setError('Enter your email and password.'); return; }
    setLoading(true);
    setError('');
    try {
      const { createClientClient } = await import('@/lib/supabase/client');
      const supabase = createClientClient();
      const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (authError) { fail('Invalid email or password.'); return; }
      // Server-side check: the account must be an active admin.
      const res = await fetch('/api/admin/session', { method: 'POST' });
      if (!res.ok) {
        await supabase.auth.signOut().catch(() => {});
        const j = await res.json().catch(() => ({}));
        fail(j.error || 'This account is not authorised to access the management portal.');
        return;
      }
      localStorage.removeItem(STORAGE_KEY);
      router.replace('/iuztf-management');
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      {lockedFor > 0 && (
        <div role="alert" className="flex gap-3 bg-red-500/10 border border-red-500/30 rounded-xl p-3 text-red-300 text-sm">
          <ShieldAlert className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
          Too many failed attempts. Try again in {lockedFor} minute{lockedFor > 1 ? 's' : ''}.
        </div>
      )}
      <div>
        <label htmlFor="email" className="block text-xs font-semibold text-gray-300 mb-1.5 uppercase tracking-wider">Email</label>
        <div className="relative">
          <Mail className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input id="email" type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)}
            className="w-full bg-[#0A1628] border border-white/15 rounded-xl pl-10 pr-4 py-3 text-white text-sm placeholder-gray-500 focus:border-[#C9A84C] outline-none"
            placeholder="you@ztfuniversity.com" />
        </div>
      </div>
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label htmlFor="password" className="block text-xs font-semibold text-gray-300 uppercase tracking-wider">Password</label>
          <Link href="/iuztf-management/login/reset" className="text-xs text-[#C9A84C] hover:text-white">Forgot password?</Link>
        </div>
        <div className="relative">
          <Lock className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input id="password" type={show ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)}
            className="w-full bg-[#0A1628] border border-white/15 rounded-xl pl-10 pr-11 py-3 text-white text-sm placeholder-gray-500 focus:border-[#C9A84C] outline-none"
            placeholder="••••••••" />
          <button type="button" onClick={() => setShow(s => !s)} aria-label={show ? 'Hide password' : 'Show password'}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-gray-400 hover:text-white">
            {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>
      {error && <p role="alert" className="text-red-400 text-sm">{error}</p>}
      <button type="submit" disabled={loading || lockedFor > 0}
        className="w-full flex items-center justify-center gap-2 bg-[#C9A84C] text-[#0A1628] font-bold py-3 rounded-xl hover:bg-[#E8C96A] transition disabled:opacity-50">
        {loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <LogIn className="w-4 h-4" aria-hidden="true" />}
        {loading ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  );
}

export default function ManagementLoginPage() {
  return (
    <main className="min-h-screen bg-[#0A1628] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Image src="/images/logo.png" alt="" width={72} height={72} className="object-contain mx-auto mb-4" priority />
          <h1 className="text-xl font-bold text-white font-heading">ZTF University Institute</h1>
          <p className="text-[#C9A84C] text-sm font-semibold mt-1 tracking-wide">Management Portal</p>
        </div>
        <div className="bg-[#0D1F3C] rounded-2xl border border-[#C9A84C]/25 shadow-2xl p-7 sm:p-8">
          <Suspense fallback={null}><LoginForm /></Suspense>
        </div>
        <p className="text-center text-gray-500 text-xs mt-6">Authorised personnel only. All access is logged.</p>
      </div>
    </main>
  );
}
