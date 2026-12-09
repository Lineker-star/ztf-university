'use client';
import { createContext, useContext, useEffect, useId, useRef, useState } from 'react';
import { useLocale } from 'next-intl';
import { useL } from '@/lib/i18n/useL';
import { JOB_MAX_FILE, QUALIFICATIONS, type JobDocKey } from '@/lib/jobs';
import { fileType, prepareFile, uploadSigned } from '@/lib/upload';
import { AlertCircle, CheckCircle, Clock, Briefcase, ExternalLink, FileUp, Loader2, PenLine, Upload, X } from 'lucide-react';

type Form = Record<string, string>;

const INITIAL: Form = {
  position_type: '', full_name: '', email: '', phone: '', whatsapp: '', gender: '', date_of_birth: '', nationality: '',
  city: '', country: '', address: '', highest_qualification: '', qualification_field: '', institution: '',
  domain_of_expertise: '', subjects: '', years_experience: '', teaching_experience: '', relevant_experience: '',
  publications: '', languages: '', availability: '', preferred_institute: '', expected_start: '', linkedin_url: '',
  other_info: '', letter_text: '',
};

const DOC_LABELS: Record<JobDocKey, { en: string; fr: string; hint: { en: string; fr: string } }> = {
  id_card: { en: 'ID card (scan)', fr: "Carte d'identité (scan)", hint: { en: 'National ID card or passport — PDF or image', fr: "Carte nationale d'identité ou passeport — PDF ou image" } },
  cv: { en: 'Updated CV (PDF)', fr: 'CV à jour (PDF)', hint: { en: 'PDF only', fr: 'PDF uniquement' } },
  certificate: { en: 'Highest academic certificate (scan)', fr: 'Diplôme le plus élevé (scan)', hint: { en: 'PDF or image', fr: 'PDF ou image' } },
  letter: { en: 'Application letter to the Rector (scan)', fr: 'Lettre de candidature au Recteur (scan)', hint: { en: 'PDF or image', fr: 'PDF ou image' } },
};
// Values match QUALIFICATIONS in src/lib/jobs.ts; labels live here so the phrase script translates them.
const QUAL_LABELS = [
  { value: 'PhD / Doctorate', en: 'PhD / Doctorate', fr: 'Doctorat / PhD' },
  { value: 'Master', en: "Master's degree", fr: 'Master' },
  { value: 'Engineer', en: 'Engineering degree', fr: "Diplôme d'ingénieur" },
  { value: 'Bachelor', en: "Bachelor's degree", fr: 'Licence' },
  { value: 'Professional certification', en: 'Professional certification', fr: 'Certification professionnelle' },
  { value: 'Other', en: 'Other', fr: 'Autre' },
] satisfies { value: (typeof QUALIFICATIONS)[number]['value']; en: string; fr: string }[];
const AVAILABILITY = [
  { en: 'Weekdays', fr: 'En semaine' },
  { en: 'Evenings', fr: 'Le soir' },
  { en: 'Weekends', fr: 'Le week-end' },
  { en: 'Full-time availability', fr: 'Disponibilité à temps plein' },
];

const DRAFT_KEY = 'ztf-careers-draft';
const PDF_ACCEPT = 'application/pdf,.pdf';
const ANY_ACCEPT = 'application/pdf,.pdf,image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';

/** Only known text fields from a saved draft (never trust its shape). */
function pickKnown(d: Partial<Form>): Partial<Form> {
  const out: Partial<Form> = {};
  for (const k of Object.keys(INITIAL)) if (typeof d?.[k] === 'string') out[k] = (d[k] as string).slice(0, 8000);
  return out;
}

const input = 'w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-[15px] sm:text-sm text-gray-900 placeholder:text-gray-400 focus:border-[#C9A84C] focus:outline-none focus:ring-2 focus:ring-[#C9A84C]/30 transition';

export default function CareersForm({ institutes, externalUrl, externalLabel }: {
  institutes: { value: string; label: string }[]; externalUrl: string; externalLabel: string;
}) {
  const L = useL();
  const locale = useLocale();
  const uid = useId();
  const [form, setForm] = useState<Form>(INITIAL);
  const [files, setFiles] = useState<Partial<Record<JobDocKey, File>>>({});
  const [letterMode, setLetterMode] = useState<'write' | 'upload'>('write');
  const [availability, setAvailability] = useState<string[]>([]);
  const [agree, setAgree] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<'idle' | 'sending' | 'uploading' | 'done' | 'error'>('idle');
  const [progress, setProgress] = useState('');
  const [message, setMessage] = useState('');
  const [result, setResult] = useState<{ reference: string; missing: string[] } | null>(null);
  const honeypot = useRef<HTMLInputElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const [hasDraft, setHasDraft] = useState(false);
  const clearDraft = () => {
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
    setForm(INITIAL); setAvailability([]); setFiles({}); setErrors({}); setAgree(false); setHasDraft(false);
  };
  const startedAt = useRef(0);
  const restored = useRef(false);

  // After hydration: restore the saved draft, then apply ?position= from the position cards.
  useEffect(() => {
    startedAt.current = Date.now();
    let draft: Record<string, unknown> = {};
    try { draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || '{}') || {}; } catch { /* ignore */ }
    const p = new URLSearchParams(window.location.search).get('position');
    const position = p === 'part_time' || p === 'full_time' ? p : undefined;
    const known = pickKnown(draft as Partial<Form>);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once after hydration
    setForm(f => ({ ...f, ...known, ...(position ? { position_type: position } : {}) }));
    const av = draft._availability;
    if (Array.isArray(av)) setAvailability(av.filter((x): x is string => typeof x === 'string').slice(0, 10));
    if (Object.values(known).some(v => v)) setHasDraft(true);
    restored.current = true;
  }, []);

  // Keep a draft of the typed answers (not the files) so nothing is lost on reload or a failed send.
  useEffect(() => {
    if (!restored.current || status === 'done') return;
    const t = setTimeout(() => {
      try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...form, _availability: availability })); } catch { /* storage full or blocked */ }
    }, 500);
    return () => clearTimeout(t);
  }, [form, availability, status]);

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setForm(f => ({ ...f, [k]: e.target.value }));
    if (errors[k]) setErrors(v => omit(v, k));
  };

  const required = L('This field is required.', 'Ce champ est obligatoire.');
  const [preparing, setPreparing] = useState<JobDocKey | null>(null);
  const pickFile = (key: JobDocKey) => async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    const type = fileType(picked);
    let err = '';
    let file: File | null = null;
    if (type === 'heic') err = L('iPhone HEIC photos are not supported. Please choose a JPG or PDF (or set the camera to "Most compatible").', 'Les photos HEIC d’iPhone ne sont pas acceptées. Choisissez un JPG ou un PDF (ou réglez l’appareil photo sur « Le plus compatible »).');
    else if (!type) err = L('Please choose a PDF, JPG, PNG or WEBP file.', 'Choisissez un fichier PDF, JPG, PNG ou WEBP.');
    else if (key === 'cv' && type !== 'application/pdf') err = L('The CV must be a PDF file.', 'Le CV doit être un fichier PDF.');
    else {
      setPreparing(key);
      file = await prepareFile(picked, type);
      setPreparing(null);
      if (file.size > JOB_MAX_FILE) { err = L('The file is larger than 10 MB. Please scan it at a lower resolution.', 'Le fichier dépasse 10 Mo. Numérisez-le avec une résolution plus faible.'); file = null; }
    }
    setErrors(v => (err ? { ...v, [key]: err } : omit(v, key)));
    if (file) setFiles(f => ({ ...f, [key]: file }));
  };

  function validate(): Record<string, string> {
    const e: Record<string, string> = {};
    if (!form.position_type) e.position_type = L('Choose the position you are applying for.', 'Choisissez le poste visé.');
    if (form.full_name.trim().length < 3) e.full_name = required;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) e.email = L('Enter a valid email address.', 'Saisissez une adresse e-mail valide.');
    if (form.phone.replace(/\D/g, '').length < 6) e.phone = L('Enter a valid phone number.', 'Saisissez un numéro de téléphone valide.');
    if (!form.highest_qualification) e.highest_qualification = required;
    if (form.domain_of_expertise.trim().length < 2) e.domain_of_expertise = required;
    if (form.relevant_experience.trim().length < 20) e.relevant_experience = L('Describe your relevant experience (at least 20 characters).', 'Décrivez votre expérience pertinente (au moins 20 caractères).');
    if (form.linkedin_url && !/^https?:\/\/\S+\.\S+/.test(form.linkedin_url)) e.linkedin_url = L('Enter a full link starting with https://', 'Saisissez un lien complet commençant par https://');
    // Recomputed from scratch each time: earlier messages never block a corrected form.
    const upload = L('Please upload this document.', 'Veuillez téléverser ce document.');
    for (const k of ['id_card', 'cv', 'certificate'] as const) if (!files[k]) e[k] = errors[k] || upload;
    if (letterMode === 'upload' && !files.letter) e.letter = errors.letter || L('Please upload your letter or choose to write it.', 'Téléversez votre lettre ou choisissez de la rédiger.');
    if (letterMode === 'write' && form.letter_text.trim().length < 100) e.letter_text = L('Write your letter to the Rector (at least 100 characters).', 'Rédigez votre lettre au Recteur (au moins 100 caractères).');
    if (!agree) e.agree = L('Please confirm that the information is accurate.', 'Veuillez confirmer l’exactitude des informations.');
    return e;
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      setMessage(L('Please correct the highlighted fields.', 'Veuillez corriger les champs signalés.'));
      setStatus('error');
      const order = ['position_type', 'full_name', 'email', 'phone', 'highest_qualification', 'domain_of_expertise', 'linkedin_url', 'relevant_experience', 'id_card', 'cv', 'certificate', 'letter_text', 'letter', 'agree'];
      const first = order.find(k => e[k]) || Object.keys(e)[0];
      const el = document.getElementById(`${uid}-${first}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) setTimeout(() => el.focus({ preventScroll: true }), 400);
      return;
    }
    setStatus('sending'); setMessage('');
    const docs = { ...files };
    if (letterMode === 'write') delete docs.letter;
    try {
      const data = {
        ...form,
        years_experience: form.years_experience === '' ? null : Number(form.years_experience),
        availability: [...availability, form.availability].filter(Boolean).join(', '),
        letter_text: letterMode === 'write' ? form.letter_text : '',
        locale,
      };
      const r = await fetch('/api/careers', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data, hp: honeypot.current?.value || '', elapsed: Date.now() - startedAt.current,
          files: Object.fromEntries(Object.entries(docs).map(([k, f]) => [k, { type: f!.type, size: f!.size }])),
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || L('Submission failed. Please try again.', 'Échec de l’envoi. Veuillez réessayer.'));
      if (!j.id) { setResult({ reference: j.reference, missing: [] }); setStatus('done'); return; }

      setStatus('uploading');
      await uploadSigned('job-documents', j.uploads, docs, (n, total) => setProgress(`${n}/${total}`));
      const done = await fetch('/api/careers', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: j.id, ticket: j.ticket }) });
      const dj = await done.json().catch(() => ({}));
      setResult({ reference: j.reference, missing: dj.missing || [] });
      setStatus('done');
      try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
      setTimeout(() => document.getElementById('apply')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    } catch (err) {
      setStatus('error');
      setMessage(err instanceof Error ? err.message : L('Submission failed. Please try again.', 'Échec de l’envoi. Veuillez réessayer.'));
    }
  }

  if (status === 'done' && result) {
    return (
      <div ref={topRef} className="mt-6 rounded-2xl border border-green-200 bg-green-50 p-6 sm:p-8 text-center">
        <CheckCircle className="w-12 h-12 mx-auto text-green-600" aria-hidden="true" />
        <h3 className="mt-3 text-xl font-bold text-[#0A1628] font-heading">{L('Application submitted', 'Candidature envoyée')}</h3>
        <p className="mt-2 text-gray-700">{L('Thank you. Your application has been forwarded to the Office of the Rector. Keep your reference:', 'Merci. Votre candidature a été transmise au Rectorat. Conservez votre référence :')}</p>
        <p className="mt-3 text-2xl font-bold text-[#C9A84C] font-heading tracking-wide">{result.reference}</p>
        {result.missing.length > 0 && (
          <p className="mt-4 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
            {L('Some documents could not be uploaded. Please send them by email, quoting your reference:', 'Certains documents n’ont pas pu être téléversés. Envoyez-les par e-mail en indiquant votre référence :')} {result.missing.join(', ')}
          </p>
        )}
        {externalUrl && (
          <div className="mt-6">
            <p className="text-sm text-gray-700">{L('Next step: complete the additional forms and recruitment questions on our specialised portal.', 'Étape suivante : remplissez les formulaires complémentaires et répondez aux questions de recrutement sur notre portail spécialisé.')}</p>
            <a href={externalUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[#0A1628] px-5 py-3 text-sm font-bold text-[#C9A84C] hover:bg-[#13233d]">
              {externalLabel} <ExternalLink className="w-4 h-4" aria-hidden="true" />
            </a>
          </div>
        )}
      </div>
    );
  }

  const busy = status === 'sending' || status === 'uploading';
  const err = (k: string) => <ErrorText msg={errors[k]} />;
  const cls = (k: string) => `${input} ${errors[k] ? 'border-red-400 ring-1 ring-red-200' : ''}`;

  return (
    <Ctx.Provider value={{ uid, errors }}>
    <form onSubmit={submit} noValidate className="mt-6 space-y-5 sm:space-y-6">
      <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, overflow: 'hidden' }}>
        <input ref={honeypot} type="text" name="ztf_hp_note" tabIndex={-1} autoComplete="off" defaultValue="" />
      </div>

      {hasDraft && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50 px-4 py-2.5 text-sm text-blue-900">
          <span>{L('Your previous answers were restored on this device. Please choose your documents again.', 'Vos réponses précédentes ont été restaurées sur cet appareil. Veuillez choisir à nouveau vos documents.')}</span>
          <button type="button" onClick={clearDraft} className="font-semibold underline underline-offset-2">{L('Start over', 'Recommencer')}</button>
        </div>
      )}
      <Section n={1} title={L('Position', 'Poste')}>
        <div className="sm:col-span-2" id={`${uid}-position_type`} role="radiogroup" aria-label={L('Position', 'Poste')}>
          <div className="grid gap-3 sm:grid-cols-2">
            {([['part_time', L('Part-time lecturer', 'Enseignant vacataire'), Clock], ['full_time', L('Full-time lecturer', 'Enseignant permanent'), Briefcase]] as const).map(([v, label, Icon]) => (
              <label key={v} className={`flex items-center gap-3 rounded-xl border-2 p-4 cursor-pointer transition ${form.position_type === v ? 'border-[#C9A84C] bg-[#FAF6EA]' : 'border-gray-200 hover:border-gray-300'}`}>
                <input type="radio" name="position_type" value={v} checked={form.position_type === v} onChange={set('position_type')} className="accent-[#C9A84C] w-4 h-4" />
                <Icon className="w-5 h-5 text-[#0A1628]" aria-hidden="true" />
                <span className="font-semibold text-[#0A1628]">{label}</span>
              </label>
            ))}
          </div>
          {err('position_type')}
        </div>
        <Field k="preferred_institute" label={L('Preferred institute', 'Institut souhaité')}>
          <select id={`${uid}-preferred_institute`} value={form.preferred_institute} onChange={set('preferred_institute')} className={cls('preferred_institute')}>
            <option value="">{L('Any institute', 'Indifférent')}</option>
            {institutes.map(i => <option key={i.value} value={i.value}>{i.label}</option>)}
          </select>
        </Field>
        <Field k="expected_start" label={L('Available from', 'Disponible à partir de')}>
          <input id={`${uid}-expected_start`} type="month" value={form.expected_start} onChange={set('expected_start')} className={cls('expected_start')} />
        </Field>
      </Section>

      <Section n={2} title={L('Personal information', 'Informations personnelles')}>
        <Field k="full_name" label={L('Full name', 'Nom complet')} req wide>
          <input id={`${uid}-full_name`} value={form.full_name} onChange={set('full_name')} autoComplete="name" className={cls('full_name')} />
        </Field>
        <Field k="email" label={L('Email', 'E-mail')} req>
          <input id={`${uid}-email`} type="email" inputMode="email" autoComplete="email" value={form.email} onChange={set('email')} className={cls('email')} />
        </Field>
        <Field k="phone" label={L('Phone', 'Téléphone')} req>
          <input id={`${uid}-phone`} type="tel" inputMode="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} placeholder="+237 6XX XXX XXX" className={cls('phone')} />
        </Field>
        <Field k="whatsapp" label="WhatsApp">
          <input id={`${uid}-whatsapp`} type="tel" inputMode="tel" value={form.whatsapp} onChange={set('whatsapp')} className={cls('whatsapp')} />
        </Field>
        <Field k="gender" label={L('Gender', 'Sexe')}>
          <select id={`${uid}-gender`} value={form.gender} onChange={set('gender')} className={cls('gender')}>
            <option value="">—</option>
            <option value="male">{L('Male', 'Masculin')}</option>
            <option value="female">{L('Female', 'Féminin')}</option>
          </select>
        </Field>
        <Field k="date_of_birth" label={L('Date of birth', 'Date de naissance')}>
          <input id={`${uid}-date_of_birth`} type="date" value={form.date_of_birth} onChange={set('date_of_birth')} className={cls('date_of_birth')} />
        </Field>
        <Field k="nationality" label={L('Nationality', 'Nationalité')}>
          <input id={`${uid}-nationality`} value={form.nationality} onChange={set('nationality')} className={cls('nationality')} />
        </Field>
        <Field k="city" label={L('City', 'Ville')}>
          <input id={`${uid}-city`} value={form.city} onChange={set('city')} autoComplete="address-level2" className={cls('city')} />
        </Field>
        <Field k="country" label={L('Country', 'Pays')}>
          <input id={`${uid}-country`} value={form.country} onChange={set('country')} autoComplete="country-name" className={cls('country')} />
        </Field>
      </Section>

      <Section n={3} title={L('Qualifications and expertise', 'Diplômes et expertise')}>
        <Field k="highest_qualification" label={L('Highest qualification', 'Diplôme le plus élevé')} req>
          <select id={`${uid}-highest_qualification`} value={form.highest_qualification} onChange={set('highest_qualification')} className={cls('highest_qualification')}>
            <option value="">{L('Select…', 'Sélectionnez…')}</option>
            {QUAL_LABELS.map(q => <option key={q.value} value={q.value}>{L(q.en, q.fr)}</option>)}
          </select>
        </Field>
        <Field k="qualification_field" label={L('Field of the qualification', 'Spécialité du diplôme')}>
          <input id={`${uid}-qualification_field`} value={form.qualification_field} onChange={set('qualification_field')} placeholder={L('e.g. Computer Science', 'ex. Informatique')} className={cls('qualification_field')} />
        </Field>
        <Field k="institution" label={L('Awarding institution', 'Établissement de délivrance')} wide>
          <input id={`${uid}-institution`} value={form.institution} onChange={set('institution')} className={cls('institution')} />
        </Field>
        <Field k="domain_of_expertise" label={L('Domain of expertise', 'Domaine d’expertise')} req wide>
          <input id={`${uid}-domain_of_expertise`} value={form.domain_of_expertise} onChange={set('domain_of_expertise')} placeholder={L('e.g. Software engineering, Accounting, Nursing', 'ex. Génie logiciel, Comptabilité, Soins infirmiers')} className={cls('domain_of_expertise')} />
        </Field>
        <Field k="subjects" label={L('Courses you can teach', 'Matières que vous pouvez enseigner')} wide>
          <textarea id={`${uid}-subjects`} rows={2} value={form.subjects} onChange={set('subjects')} className={cls('subjects')} />
        </Field>
        <Field k="languages" label={L('Teaching languages', 'Langues d’enseignement')}>
          <input id={`${uid}-languages`} value={form.languages} onChange={set('languages')} placeholder={L('e.g. English, French', 'ex. Anglais, Français')} className={cls('languages')} />
        </Field>
        <Field k="linkedin_url" label={L('LinkedIn or online profile', 'LinkedIn ou profil en ligne')}>
          <input id={`${uid}-linkedin_url`} type="url" inputMode="url" value={form.linkedin_url} onChange={set('linkedin_url')} placeholder="https://" className={cls('linkedin_url')} />
        </Field>
      </Section>

      <Section n={4} title={L('Experience', 'Expérience')}>
        <Field k="years_experience" label={L('Years of relevant experience', 'Années d’expérience pertinente')}>
          <input id={`${uid}-years_experience`} type="number" min={0} max={70} inputMode="numeric" value={form.years_experience} onChange={set('years_experience')} className={cls('years_experience')} />
        </Field>
        <div />
        <Field k="relevant_experience" label={L('Relevant working experience', 'Expérience professionnelle pertinente')} req wide>
          <textarea id={`${uid}-relevant_experience`} rows={4} value={form.relevant_experience} onChange={set('relevant_experience')} placeholder={L('Positions held, employers, periods and main responsibilities', 'Postes occupés, employeurs, périodes et principales responsabilités')} className={cls('relevant_experience')} />
        </Field>
        <Field k="teaching_experience" label={L('Teaching experience', 'Expérience d’enseignement')} wide>
          <textarea id={`${uid}-teaching_experience`} rows={3} value={form.teaching_experience} onChange={set('teaching_experience')} placeholder={L('Institutions, courses taught and levels', 'Établissements, cours dispensés et niveaux')} className={cls('teaching_experience')} />
        </Field>
        <Field k="publications" label={L('Publications and research (optional)', 'Publications et recherche (facultatif)')} wide>
          <textarea id={`${uid}-publications`} rows={2} value={form.publications} onChange={set('publications')} className={cls('publications')} />
        </Field>
        <div className="sm:col-span-2">
          <span className="block text-sm font-semibold text-gray-700 mb-1.5">{L('Availability', 'Disponibilité')}</span>
          <div className="flex flex-wrap gap-2">
            {AVAILABILITY.map(a => {
              const on = availability.includes(a.en);
              return (
                <button key={a.en} type="button" aria-pressed={on} onClick={() => setAvailability(v => on ? v.filter(x => x !== a.en) : [...v, a.en])}
                  className={`rounded-full border px-3.5 py-1.5 text-sm transition ${on ? 'border-[#C9A84C] bg-[#C9A84C]/15 text-[#0A1628] font-semibold' : 'border-gray-300 text-gray-600 hover:border-gray-400'}`}>
                  {L(a.en, a.fr)}
                </button>
              );
            })}
          </div>
          <input aria-label={L('Other availability details', 'Autres précisions sur la disponibilité')} value={form.availability} onChange={set('availability')} placeholder={L('Other details (optional)', 'Autres précisions (facultatif)')} className={`${input} mt-2`} />
        </div>
        <Field k="other_info" label={L('Any other important information', 'Autres informations importantes')} wide>
          <textarea id={`${uid}-other_info`} rows={3} value={form.other_info} onChange={set('other_info')} className={cls('other_info')} />
        </Field>
      </Section>

      <Section n={5} title={L('Documents', 'Documents')}>
        {(['id_card', 'cv', 'certificate'] as const).map(k => (
          <FilePick key={k} id={`${uid}-${k}`} label={L(DOC_LABELS[k].en, DOC_LABELS[k].fr)} hint={L(DOC_LABELS[k].hint.en, DOC_LABELS[k].hint.fr)} required
            file={files[k]} accept={k === 'cv' ? PDF_ACCEPT : ANY_ACCEPT}
            busy={preparing === k} onPick={pickFile(k)} onClear={() => setFiles(v => omit(v, k))} error={err(k)} chooseLabel={L('Choose a file', 'Choisir un fichier')} removeLabel={L('Remove', 'Retirer')} />
        ))}
      </Section>

      <Section n={6} title={L('Letter to the Rector', 'Lettre au Recteur')}>
        <div className="sm:col-span-2">
          <p className="text-sm text-gray-600">{L('Address your application letter to the Rector of ZTF University. You can write it here or upload a signed scan.', "Adressez votre lettre de candidature au Recteur de l'Université ZTF. Vous pouvez la rédiger ici ou téléverser un scan signé.")}</p>
          <div className="mt-3 inline-flex rounded-xl bg-gray-100 p-1" role="tablist">
            {([['write', L('Write the letter', 'Rédiger la lettre'), PenLine], ['upload', L('Upload a scan', 'Téléverser un scan'), FileUp]] as const).map(([m, label, Icon]) => (
              <button key={m} type="button" role="tab" aria-selected={letterMode === m} onClick={() => setLetterMode(m)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 sm:px-4 py-2 text-sm font-semibold transition ${letterMode === m ? 'bg-white text-[#0A1628] shadow' : 'text-gray-500'}`}>
                <Icon className="w-4 h-4" aria-hidden="true" />{label}
              </button>
            ))}
          </div>
        </div>
        {letterMode === 'write' ? (
          <Field k="letter_text" label={L('Your letter', 'Votre lettre')} req wide>
            <textarea id={`${uid}-letter_text`} rows={9} value={form.letter_text} onChange={set('letter_text')}
              placeholder={L('To the Rector of ZTF University Institute,\n\nI have the honour to apply for the position of…', "À Monsieur le Recteur de l'Institut Universitaire ZTF,\n\nJ'ai l'honneur de solliciter le poste de…")} className={`${cls('letter_text')} font-serif leading-relaxed`} />
            <p className="mt-1 text-xs text-gray-400 text-right">{form.letter_text.trim().length} / 8000</p>
          </Field>
        ) : (
          <FilePick id={`${uid}-letter`} label={L(DOC_LABELS.letter.en, DOC_LABELS.letter.fr)} hint={L(DOC_LABELS.letter.hint.en, DOC_LABELS.letter.hint.fr)} required
            file={files.letter} accept={ANY_ACCEPT} busy={preparing === 'letter'} onPick={pickFile('letter')}
            onClear={() => setFiles(v => omit(v, 'letter'))} error={err('letter')} chooseLabel={L('Choose a file', 'Choisir un fichier')} removeLabel={L('Remove', 'Retirer')} />
        )}
      </Section>

      <div className="rounded-2xl bg-[#F7F5EF] p-4 sm:p-5">
        <label id={`${uid}-agree`} className="flex items-start gap-3 text-sm text-gray-700 cursor-pointer">
          <input type="checkbox" checked={agree} onChange={e => { setAgree(e.target.checked); if (errors.agree) setErrors(v => omit(v, 'agree')); }} className="mt-0.5 w-4 h-4 accent-[#C9A84C]" />
          <span>{L('I certify that the information and documents provided are accurate, and I agree that ZTF University processes them for recruitment purposes.', "Je certifie l'exactitude des informations et documents fournis et j'accepte que l'Université ZTF les traite à des fins de recrutement.")}</span>
        </label>
        {err('agree')}
      </div>

      {status === 'error' && message && (
        <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 flex gap-2" role="alert"><AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />{message}</p>
      )}

      <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <button type="submit" disabled={busy}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#C9A84C] px-8 py-3.5 text-base font-bold text-[#0A1628] hover:bg-[#E8C97A] disabled:opacity-60 transition">
          {busy ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : <Upload className="w-5 h-5" aria-hidden="true" />}
          {status === 'sending' ? L('Sending…', 'Envoi…') : status === 'uploading' ? `${L('Uploading documents', 'Envoi des documents')} ${progress}` : L('Submit my application', 'Envoyer ma candidature')}
        </button>
        {externalUrl && (
          <a href={externalUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2 text-sm font-semibold text-[#0A1628] underline underline-offset-4 hover:text-[#C9A84C]">
            {externalLabel} <ExternalLink className="w-4 h-4" aria-hidden="true" />
          </a>
        )}
      </div>
    </form>
    </Ctx.Provider>
  );
}

function omit<T extends object>(o: T, k: string): T {
  const c = { ...o } as Record<string, unknown>;
  delete c[k];
  return c as T;
}

const Ctx = createContext<{ uid: string; errors: Record<string, string> }>({ uid: '', errors: {} });

function ErrorText({ msg }: { msg?: string }) {
  return msg ? <p className="mt-1 text-xs text-red-600 flex gap-1 items-start" role="alert"><AlertCircle className="w-3.5 h-3.5 mt-px flex-shrink-0" aria-hidden="true" />{msg}</p> : null;
}

function Field({ k, label, req, children, wide }: { k: string; label: string; req?: boolean; children: React.ReactNode; wide?: boolean }) {
  const { uid, errors } = useContext(Ctx);
  return (
    <div className={wide ? 'sm:col-span-2' : ''}>
      <label htmlFor={`${uid}-${k}`} className="block text-sm font-semibold text-gray-700 mb-1.5">{label}{req && <span className="text-red-500" aria-hidden="true"> *</span>}</label>
      {children}
      <ErrorText msg={errors[k]} />
    </div>
  );
}

function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <fieldset className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-6 shadow-sm min-w-0">
      <legend className="px-2 -ml-2 flex items-center gap-2 text-base sm:text-lg font-bold text-[#0A1628] font-heading">
        <span className="w-7 h-7 rounded-full bg-[#0A1628] text-[#C9A84C] text-xs flex items-center justify-center">{n}</span>{title}
      </legend>
      <div className="mt-2 grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

function FilePick({ id, label, hint, required, file, accept, onPick, onClear, error, chooseLabel, removeLabel, busy }: {
  id: string; label: string; hint: string; required?: boolean; file?: File; accept: string; busy?: boolean;
  onPick: (e: React.ChangeEvent<HTMLInputElement>) => void; onClear: () => void; error: React.ReactNode; chooseLabel: string; removeLabel: string;
}) {
  return (
    <div className="sm:col-span-2" id={id}>
      <span className="block text-sm font-semibold text-gray-700 mb-1.5">{label}{required && <span className="text-red-500" aria-hidden="true"> *</span>}</span>
      {file ? (
        <div className="flex items-center gap-3 rounded-xl border border-green-200 bg-green-50 p-3">
          <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-gray-800">{file.name}</span>
            <span className="block text-xs text-gray-500">{(file.size / 1024 / 1024).toFixed(2)} MB</span>
          </span>
          <button type="button" onClick={onClear} className="p-2 rounded-lg text-gray-500 hover:bg-white hover:text-red-600" aria-label={`${removeLabel}: ${file.name}`}><X className="w-4 h-4" /></button>
        </div>
      ) : (
        <label className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 rounded-xl border-2 border-dashed border-gray-300 p-4 cursor-pointer hover:border-[#C9A84C] hover:bg-[#FAF6EA] transition">
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#0A1628]">{busy ? <Loader2 className="w-4 h-4 text-[#C9A84C] animate-spin" aria-hidden="true" /> : <Upload className="w-4 h-4 text-[#C9A84C]" aria-hidden="true" />}{chooseLabel}</span>
          <span className="text-xs text-gray-500">{hint} · 10 MB max</span>
          <input type="file" accept={accept} onChange={onPick} disabled={busy} className="sr-only" />
        </label>
      )}
      {error}
    </div>
  );
}
