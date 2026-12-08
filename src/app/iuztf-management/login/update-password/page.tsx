'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Lock, Loader2, CheckCircle } from 'lucide-react';

/** Landing page for the password-reset email link (Supabase recovery session). */
export default function UpdatePasswordPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    (async () => {
      const { createClientClient } = await import('@/lib/supabase/client');
      const supabase = createClientClient();
      const code = new URLSearchParams(window.location.search).get('code');
      if (code) await supabase.auth.exchangeCodeForSession(code).catch(() => {});
      const { data } = await supabase.auth.getSession();
      if (data.session) setReady(true);
      else setError('This reset link is invalid or has expired. Please request a new one.');
    })();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 10) { setError('Use at least 10 characters.'); return; }
    if (password !== confirm) { setError('The passwords do not match.'); return; }
    setLoading(true); setError('');
    const { createClientClient } = await import('@/lib/supabase/client');
    const supabase = createClientClient();
    const { error: err } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (err) { setError(err.message); return; }
    await supabase.auth.signOut().catch(() => {});
    setDone(true);
    setTimeout(() => router.replace('/iuztf-management/login?reset=done'), 2500);
  };

  return (
    <main className="min-h-screen bg-[#0A1628] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Image src="/images/logo.png" alt="" width={70} height={70} className="object-contain mx-auto mb-4" priority />
          <h1 className="text-xl font-bold text-white font-heading">Set a new password</h1>
        </div>
        <div className="bg-[#0D1F3C] rounded-2xl border border-[#C9A84C]/25 shadow-2xl p-7 sm:p-8">
          {done ? (
            <div role="status" className="text-center text-green-300"><CheckCircle className="w-12 h-12 mx-auto mb-3" aria-hidden="true" />Password updated. Redirecting to sign in…</div>
          ) : ready ? (
            <form onSubmit={submit} className="space-y-4">
              {[{ id: 'pw', label: 'New password', v: password, set: setPassword }, { id: 'pw2', label: 'Confirm password', v: confirm, set: setConfirm }].map(f => (
                <div key={f.id}>
                  <label htmlFor={f.id} className="block text-xs font-semibold text-gray-300 mb-1.5 uppercase tracking-wider">{f.label}</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                    <input id={f.id} type="password" autoComplete="new-password" minLength={10} required value={f.v} onChange={e => f.set(e.target.value)}
                      className="w-full bg-[#0A1628] border border-white/15 rounded-xl pl-10 pr-4 py-3 text-white text-sm focus:border-[#C9A84C] outline-none" />
                  </div>
                </div>
              ))}
              {error && <p role="alert" className="text-red-400 text-sm">{error}</p>}
              <button type="submit" disabled={loading} className="w-full flex items-center justify-center gap-2 bg-[#C9A84C] text-[#0A1628] font-bold py-3 rounded-xl hover:bg-[#E8C96A] disabled:opacity-50">
                {loading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />} Update password
              </button>
            </form>
          ) : (
            <div className="text-center">
              {error ? <p role="alert" className="text-red-400 text-sm mb-4">{error}</p> : <Loader2 className="w-6 h-6 animate-spin text-[#C9A84C] mx-auto" aria-label="Loading" />}
              {error && <Link href="/iuztf-management/login/reset" className="text-[#C9A84C] text-sm hover:text-white">Request a new link</Link>}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
