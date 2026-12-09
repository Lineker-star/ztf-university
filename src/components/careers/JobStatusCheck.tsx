'use client';
import { useState } from 'react';
import { useLocale } from 'next-intl';
import { useL } from '@/lib/i18n/useL';
import { numberLocale } from '@/lib/cms/format';
import { Loader2, Search } from 'lucide-react';

const STATUS_TEXT: Record<string, { en: string; fr: string; color: string }> = {
  new: { en: 'Received — waiting for review', fr: 'Reçue — en attente d’examen', color: 'bg-yellow-100 text-yellow-800' },
  reviewing: { en: 'Under review by the Rectorate', fr: 'En cours d’examen par le Rectorat', color: 'bg-blue-100 text-blue-800' },
  shortlisted: { en: 'Shortlisted', fr: 'Présélectionnée', color: 'bg-indigo-100 text-indigo-800' },
  interview: { en: 'Interview stage', fr: 'Étape de l’entretien', color: 'bg-purple-100 text-purple-800' },
  hired: { en: 'Successful', fr: 'Retenue', color: 'bg-green-100 text-green-800' },
  rejected: { en: 'Not retained', fr: 'Non retenue', color: 'bg-red-100 text-red-800' },
};

/** "Check my application" box on the careers page (reference + email). */
export default function JobStatusCheck() {
  const L = useL();
  const locale = useLocale();
  const [reference, setReference] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ status: string; position_type: string; created_at: string } | null | 'none'>(null);
  const [error, setError] = useState('');

  async function check(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(''); setRes(null);
    try {
      const r = await fetch('/api/careers/status', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reference, email }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) setError(r.status === 400 ? L('Enter your reference (JOB-YYYY-XXXXXX) and the email you used.', 'Saisissez votre référence (JOB-AAAA-XXXXXX) et l’e-mail utilisé.') : (j.error || L('Please try again later.', 'Veuillez réessayer plus tard.')));
      else setRes(j.found ? j.application : 'none');
    } catch { setError(L('Please check your connection and try again.', 'Vérifiez votre connexion et réessayez.')); }
    finally { setBusy(false); }
  }

  const s = res && res !== 'none' ? STATUS_TEXT[res.status] : null;
  return (
    <div id="status" className="scroll-mt-24 rounded-2xl border border-gray-200 bg-white p-5 sm:p-6 shadow-sm">
      <h2 className="text-lg font-bold text-[#0A1628] font-heading">{L('Check my application', 'Suivre ma candidature')}</h2>
      <p className="mt-1 text-sm text-gray-600">{L('Already applied? Enter the reference you received and your email.', 'Déjà candidat ? Saisissez la référence reçue et votre e-mail.')}</p>
      <form onSubmit={check} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <label className="sr-only" htmlFor="job-ref">{L('Reference', 'Référence')}</label>
        <input id="job-ref" value={reference} onChange={e => setReference(e.target.value.toUpperCase())} placeholder="JOB-2026-XXXXXX" autoComplete="off"
          className="rounded-xl border border-gray-300 px-3.5 py-2.5 text-[15px] sm:text-sm uppercase focus:border-[#C9A84C] focus:outline-none focus:ring-2 focus:ring-[#C9A84C]/30" />
        <label className="sr-only" htmlFor="job-email">{L('Email', 'E-mail')}</label>
        <input id="job-email" type="email" inputMode="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder={L('Email', 'E-mail')}
          className="rounded-xl border border-gray-300 px-3.5 py-2.5 text-[15px] sm:text-sm focus:border-[#C9A84C] focus:outline-none focus:ring-2 focus:ring-[#C9A84C]/30" />
        <button type="submit" disabled={busy || !reference || !email}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0A1628] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#13233d] disabled:opacity-50">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Search className="w-4 h-4" aria-hidden="true" />}{L('Check', 'Vérifier')}
        </button>
      </form>
      <div aria-live="polite" className="mt-3 text-sm">
        {error && <p className="text-red-600">{error}</p>}
        {res === 'none' && <p className="text-gray-700">{L('No application matches this reference and email.', 'Aucune candidature ne correspond à cette référence et cet e-mail.')}</p>}
        {res && res !== 'none' && (
          <p className="flex flex-wrap items-center gap-2 text-gray-700">
            <span className={`rounded-full px-3 py-1 text-xs font-bold ${s?.color || 'bg-gray-100 text-gray-800'}`}>{s ? L(s.en, s.fr) : res.status}</span>
            <span>{res.position_type === 'full_time' ? L('Full-time lecturer', 'Enseignant permanent') : L('Part-time lecturer', 'Enseignant vacataire')}</span>
            <span className="text-gray-500">· {new Date(res.created_at).toLocaleDateString(numberLocale(locale))}</span>
          </p>
        )}
      </div>
    </div>
  );
}
