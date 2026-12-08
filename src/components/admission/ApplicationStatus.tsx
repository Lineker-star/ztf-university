'use client';
import { useState, useId } from 'react';
import { useLocale } from 'next-intl';
import { Search, Clock, Eye, CheckCircle, PauseCircle, XCircle, GraduationCap } from 'lucide-react';

type ApplicationResult = {
  application_number: string;
  status: string;
  first_name: string;
  last_name: string;
  program_applied: string;
  school_applied: string;
  created_at: string;
  reviewed_at: string | null;
};

const STATUS_CONFIG: Record<string, {
  icon: React.ComponentType<{ className?: string }>;
  bgColor: string;
  textColor: string;
  message_en: string;
  message_fr: string;
  label_en: string;
  label_fr: string;
}> = {
  pending: {
    icon: Clock,
    bgColor: 'bg-yellow-50 border-yellow-200',
    textColor: 'text-yellow-700',
    label_en: 'Pending',
    label_fr: 'En attente',
    message_en: 'Your application is being processed. Please allow 7–14 business days for review.',
    message_fr: 'Votre candidature est en cours de traitement. Veuillez prévoir 7 à 14 jours ouvrables pour l\'examen.',
  },
  under_review: {
    icon: Eye,
    bgColor: 'bg-blue-50 border-blue-200',
    textColor: 'text-blue-700',
    label_en: 'Under Review',
    label_fr: 'En cours d\'examen',
    message_en: 'Our admissions team is carefully reviewing your application.',
    message_fr: 'Notre équipe d\'admission examine attentivement votre candidature.',
  },
  accepted: {
    icon: CheckCircle,
    bgColor: 'bg-green-50 border-green-200',
    textColor: 'text-green-700',
    label_en: 'Accepted',
    label_fr: 'Accepté(e)',
    message_en: 'Congratulations! You have been accepted to ZTF University Institute. Please check your email for enrollment instructions.',
    message_fr: 'Félicitations! Vous avez été accepté(e) à l\'Institut Universitaire ZTF. Veuillez consulter votre email pour les instructions d\'inscription.',
  },
  waitlisted: {
    icon: PauseCircle,
    bgColor: 'bg-orange-50 border-orange-200',
    textColor: 'text-orange-700',
    label_en: 'Waitlisted',
    label_fr: 'Liste d\'attente',
    message_en: 'You have been placed on our waiting list. We will contact you if a position becomes available.',
    message_fr: 'Vous avez été placé(e) sur notre liste d\'attente. Nous vous contacterons si une place se libère.',
  },
  rejected: {
    icon: XCircle,
    bgColor: 'bg-red-50 border-red-200',
    textColor: 'text-red-700',
    label_en: 'Unsuccessful',
    label_fr: 'Non retenu(e)',
    message_en: 'Unfortunately your application was not successful this time. You are welcome to apply for the next academic year.',
    message_fr: 'Malheureusement, votre candidature n\'a pas été retenue cette fois. Vous êtes invité(e) à postuler pour la prochaine année académique.',
  },
  enrolled: {
    icon: GraduationCap,
    bgColor: 'bg-purple-50 border-purple-200',
    textColor: 'text-purple-700',
    label_en: 'Enrolled',
    label_fr: 'Inscrit(e)',
    message_en: 'You are officially enrolled at ZTF University Institute. Welcome to the ZTF family!',
    message_fr: 'Vous êtes officiellement inscrit(e) à l\'Institut Universitaire ZTF. Bienvenue dans la famille ZTF!',
  },
};

export default function ApplicationStatus() {
  const locale = useLocale();
  const isFr = locale === 'fr';
  const uid = useId();
  const [appNumber, setAppNumber] = useState('');
  const [email, setEmail] = useState('');
  const [result, setResult] = useState<ApplicationResult | null>(null);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const checkStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appNumber || !email) return;
    setLoading(true);
    setMessage('');
    setResult(null);
    try {
      const res = await fetch('/api/applications/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ application_number: appNumber.trim(), email: email.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setMessage(json.error || (isFr ? 'Service indisponible.' : 'Service unavailable.'));
      else if (json.found) setResult(json.application as ApplicationResult);
      else setMessage(isFr ? 'Aucune candidature trouvée avec ces informations.' : 'No application found with these details.');
    } catch {
      setMessage(isFr ? 'Erreur réseau. Réessayez.' : 'Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const statusCfg = result ? (STATUS_CONFIG[result.status] || STATUS_CONFIG.pending) : null;
  const inputCls = 'w-full border border-gray-300 rounded-xl px-4 py-3 text-sm bg-white focus:border-[#C9A84C] focus:ring-2 focus:ring-[#C9A84C]/30 outline-none';

  return (
    <section id="status" aria-labelledby={`${uid}-title`} className="bg-gray-50 rounded-2xl p-6 sm:p-8 border border-gray-100 scroll-mt-24">
      <h3 id={`${uid}-title`} className="text-xl font-bold text-[#0A1628] font-heading mb-5">
        {isFr ? 'Vérifier le Statut de ma Candidature' : 'Check Application Status'}
      </h3>

      <form onSubmit={checkStatus} className="space-y-3">
        <div>
          <label htmlFor={`${uid}-num`} className="block text-sm font-semibold text-gray-700 mb-1">
            {isFr ? 'Numéro de candidature' : 'Application number'}
          </label>
          <input id={`${uid}-num`} value={appNumber} onChange={e => setAppNumber(e.target.value.toUpperCase())}
            placeholder="ZTF-2026-01001" autoComplete="off" className={inputCls} />
        </div>
        <div>
          <label htmlFor={`${uid}-email`} className="block text-sm font-semibold text-gray-700 mb-1">
            {isFr ? 'Adresse email utilisée' : 'Email used to apply'}
          </label>
          <input id={`${uid}-email`} value={email} onChange={e => setEmail(e.target.value)} type="email" autoComplete="email" className={inputCls} />
        </div>
        <button type="submit" disabled={loading || !appNumber || !email}
          className="w-full flex items-center justify-center gap-2 bg-[#0A1628] text-white font-bold py-3 rounded-xl hover:bg-[#162845] transition disabled:opacity-50 text-sm">
          <Search className="w-4 h-4" aria-hidden="true" />
          {loading ? (isFr ? 'Vérification…' : 'Checking…') : (isFr ? 'Vérifier le Statut' : 'Check Status')}
        </button>
      </form>

      <div aria-live="polite">
        {message && (
          <p className="mt-4 text-sm text-red-700 text-center bg-red-50 rounded-xl py-3 px-3">{message}</p>
        )}

        {result && statusCfg && (
          <div className={`mt-5 rounded-2xl border-2 ${statusCfg.bgColor} overflow-hidden`}>
            <div className="p-5">
              <div className="flex items-center gap-3 mb-3">
                <statusCfg.icon className={`w-6 h-6 ${statusCfg.textColor}`} />
                <span className={`font-bold text-base ${statusCfg.textColor}`}>{isFr ? statusCfg.label_fr : statusCfg.label_en}</span>
              </div>
              <p className={`text-sm mb-4 ${statusCfg.textColor}`}>{isFr ? statusCfg.message_fr : statusCfg.message_en}</p>
              <div className="bg-white/70 rounded-xl p-4 space-y-1.5 text-sm text-gray-800">
                <p><strong>{isFr ? 'Candidat(e)' : 'Applicant'}:</strong> {result.first_name} {result.last_name}</p>
                <p><strong>{isFr ? 'Numéro' : 'Application #'}:</strong> {result.application_number}</p>
                <p><strong>Programme:</strong> {result.program_applied}</p>
                <p><strong>{isFr ? 'Institut / École' : 'Institute / School'}:</strong> {result.school_applied}</p>
                <p><strong>{isFr ? 'Soumis le' : 'Submitted'}:</strong> {new Date(result.created_at).toLocaleDateString(locale)}</p>
                {result.reviewed_at && (
                  <p><strong>{isFr ? 'Examiné le' : 'Reviewed'}:</strong> {new Date(result.reviewed_at).toLocaleDateString(locale)}</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}