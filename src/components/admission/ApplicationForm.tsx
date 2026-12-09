'use client';
import { numberLocale } from '@/lib/cms/format';
import { useL } from '@/lib/i18n/useL';
import { useState, useMemo, useId, Suspense } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocale } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { applicationSchema, STEP_FIELDS, type ApplicationFormData } from '@/types/application';
import { motion } from 'framer-motion';
import { CheckCircle, Upload, Printer, Home, Search, AlertCircle, Loader2 } from 'lucide-react';
import { fileType, prepareFile, uploadSigned } from '@/lib/upload';
import Link from 'next/link';

export interface CatalogProgram {
  id: string;
  name_en: string;
  name_fr: string;
  level: string;
  level_fr?: string;
  tuition: number | null;
  school_en: string;
  school_fr: string;
}
export interface CatalogGroup {
  id: string;
  label_en: string;
  label_fr: string;
  programs: CatalogProgram[];
}

const STEPS = [
  { key: 'personal', en: 'Personal', fr: 'Identité' },
  { key: 'contact', en: 'Contact', fr: 'Contact' },
  { key: 'academic', en: 'Academic', fr: 'Parcours' },
  { key: 'program', en: 'Programme', fr: 'Programme' },
  { key: 'emergency', en: 'Emergency', fr: 'Urgence' },
  { key: 'review', en: 'Review', fr: 'Révision' },
] as const;

const MAX_FILE = 5 * 1024 * 1024;

function FormField({ id, label, error, required, children }: {
  id: string; label: string; error?: string; required?: boolean; children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-gray-700 mb-1.5">
        {label}{required && <span className="text-red-500" aria-hidden="true"> *</span>}
      </label>
      {children}
      {error && <p id={`${id}-error`} role="alert" className="text-red-600 text-xs mt-1">{error}</p>}
    </div>
  );
}

const ic = (hasError: boolean) =>
  `w-full border ${hasError ? 'border-red-400 bg-red-50/40' : 'border-gray-300'} rounded-xl px-4 py-3 text-sm text-gray-900 bg-white focus:border-[#C9A84C] focus:ring-2 focus:ring-[#C9A84C]/30 outline-none transition`;

function ApplicationFormInner({ catalog, academicYear, admissionsOpen, contactPhone }: Props) {
  const locale = useLocale();
  const isFr = locale === 'fr';
  const L = useL();
  const uid = useId();
  const fid = (name: string) => `${uid}-${name}`;
  const searchParams = useSearchParams();
  const f = L;

  // Pre-select from ?program=…&school=… (links from the programmes page)
  const preset = useMemo(() => {
    const wanted = (searchParams?.get('program') || '').toLowerCase();
    if (!wanted) return { group: '', program: '' };
    for (const g of catalog) {
      const p = g.programs.find(x => x.name_en.toLowerCase() === wanted || x.id === wanted);
      if (p) return { group: g.id, program: p.id };
    }
    return { group: '', program: '' };
  }, [catalog, searchParams]);

  const [step, setStep] = useState(0);
  const [groupId, setGroupId] = useState(preset.group);
  const [programId, setProgramId] = useState(preset.program);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [result, setResult] = useState<{ number: string; name: string; program: string; school: string; email: string } | null>(null);
  const [files, setFiles] = useState<Record<'photo' | 'certificate' | 'id_document', File | null>>({ photo: null, certificate: null, id_document: null });
  const [fileError, setFileError] = useState('');

  const group = catalog.find(g => g.id === groupId);
  const program = group?.programs.find(p => p.id === programId);

  const { register, handleSubmit, watch, trigger, setValue, formState: { errors } } = useForm({
    resolver: zodResolver(applicationSchema),
    defaultValues: {
      study_mode: 'on-campus' as const,
      academic_year: academicYear,
      program_applied: program?.name_en || '',
      school_applied: group?.label_en || '',
      program_id: program?.id || '',
      city: 'Bertoua',
      country: 'Cameroon',
      nationality: 'Cameroonian',
    },
  });

  const chooseGroup = (id: string) => {
    setGroupId(id);
    setProgramId('');
    const g = catalog.find(x => x.id === id);
    setValue('school_applied', g?.label_en || '', { shouldValidate: step === 3 });
    setValue('program_applied', '', { shouldValidate: false });
    setValue('program_id', '');
  };
  const chooseProgram = (id: string) => {
    setProgramId(id);
    const p = group?.programs.find(x => x.id === id);
    setValue('program_applied', p ? `${p.name_en}${p.level ? ` (${p.level})` : ''}` : '', { shouldValidate: step === 3 });
    setValue('program_id', p && /^[0-9a-f-]{36}$/i.test(p.id) ? p.id : '');
  };

  const pickFile = async (key: keyof typeof files, picked: File | null) => {
    setFileError('');
    if (!picked) { setFiles(prev => ({ ...prev, [key]: null })); return; }
    const type = fileType(picked);
    if (type === 'heic') { setFileError(f('iPhone HEIC photos are not supported. Please choose a JPG or PDF.', 'Les photos HEIC d’iPhone ne sont pas acceptées. Choisissez un JPG ou un PDF.')); return; }
    if (!type || (key === 'photo' && type === 'application/pdf')) { setFileError(f('Please choose a JPG, PNG, WEBP or PDF file.', 'Choisissez un fichier JPG, PNG, WEBP ou PDF.')); return; }
    const file = await prepareFile(picked, type);
    if (file.size > MAX_FILE) { setFileError(f('Each file must be 5 MB or smaller.', 'Chaque fichier doit faire 5 Mo maximum.')); return; }
    setFiles(prev => ({ ...prev, [key]: file }));
  };

  const nextStep = async () => {
    const valid = await trigger((STEP_FIELDS[step] || []) as Parameters<typeof trigger>[0]);
    if (valid) { setStep(s => s + 1); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  };

  const onSubmit = async (data: ApplicationFormData) => {
    setIsSubmitting(true);
    setSubmitError('');
    try {
      const declared = Object.fromEntries((Object.keys(files) as (keyof typeof files)[])
        .filter(k => files[k]).map(k => [k, { type: files[k]!.type, size: files[k]!.size }]));
      const res = await fetch('/api/applications', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data, files: declared, website: (document.getElementById(fid('website')) as HTMLInputElement | null)?.value || '' }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'error');
      // Documents go straight to private storage (no request-size limit).
      if (Object.keys(declared).length) await uploadSigned('application-documents', json.uploads, files);

      setResult({
        number: json.application_number,
        name: `${data.first_name} ${data.last_name}`,
        program: data.program_applied,
        school: data.school_applied,
        email: data.email,
      });
      setStep(STEPS.length);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const msg = err instanceof Error && err.message !== 'error' ? err.message : '';
      setSubmitError(msg || f('Submission failed. Please check your connection and try again.',
        'Erreur lors de la soumission. Vérifiez votre connexion et réessayez.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!admissionsOpen) {
    return (
      <div className="text-center p-8 bg-white rounded-2xl border border-gray-200 shadow-sm">
        <AlertCircle className="w-12 h-12 text-[#C9A84C] mx-auto mb-4" aria-hidden="true" />
        <h2 className="text-2xl font-bold text-[#0A1628] font-heading mb-2">{f('Applications are currently closed', 'Les candidatures sont actuellement fermées')}</h2>
        <p className="text-gray-600">{f('Please check back soon or contact the admissions office', 'Revenez bientôt ou contactez le service des admissions')}{contactPhone ? `: ${contactPhone}` : '.'}</p>
      </div>
    );
  }

  // ─── SUCCESS SCREEN ─────────────────────────────────────────
  if (step === STEPS.length && result) {
    return (
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
        className="text-center p-8 sm:p-12 bg-white rounded-3xl border-2 border-green-200 shadow-xl" role="status">
        <CheckCircle className="w-20 h-20 text-green-500 mx-auto mb-5" aria-hidden="true" />
        <h2 className="text-2xl sm:text-3xl font-bold text-[#0A1628] font-heading mb-3">
          {f('Application Submitted Successfully!', 'Candidature Soumise avec Succès !')}
        </h2>
        <p className="text-gray-600 mb-4">{f('Your Application Number', 'Numéro de Candidature')}:</p>
        <div className="text-3xl sm:text-4xl font-bold text-[#A8893E] font-heading mb-6 bg-[#C9A84C]/10 rounded-2xl py-4 px-6 inline-block break-all">
          {result.number}
        </div>
        <div className="bg-gray-50 rounded-2xl p-5 mb-6 text-left max-w-md mx-auto text-sm text-gray-700 space-y-1">
          <p><strong>{f('Name', 'Nom')}:</strong> {result.name}</p>
          <p><strong>Programme:</strong> {result.program}</p>
          <p><strong>{f('Institute / School', 'Institut / École')}:</strong> {result.school}</p>
          <p><strong>{f('Academic Year', 'Année')}:</strong> {academicYear}</p>
        </div>
        <p className="text-gray-600 text-sm mb-6">
          {f('A confirmation email will be sent to', 'Un email de confirmation sera envoyé à')}{' '}
          <strong className="text-[#0A1628]">{result.email}</strong>. {f('Keep your application number safe.', 'Conservez votre numéro de candidature.')}
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center print:hidden">
          <a href={`/${locale}/admission#status`}
            className="inline-flex items-center justify-center gap-2 bg-[#0A1628] text-white font-bold px-6 py-3 rounded-xl hover:bg-[#162845] transition text-sm">
            <Search className="w-4 h-4" aria-hidden="true" /> {f('Check Application Status', 'Vérifier le Statut')}
          </a>
          <button type="button" onClick={() => window.print()}
            className="inline-flex items-center justify-center gap-2 border border-[#0A1628] text-[#0A1628] font-bold px-6 py-3 rounded-xl hover:bg-gray-50 transition text-sm">
            <Printer className="w-4 h-4" aria-hidden="true" /> {f('Print Confirmation', 'Imprimer la Confirmation')}
          </button>
          <Link href={`/${locale}`}
            className="inline-flex items-center justify-center gap-2 bg-gray-100 text-gray-700 font-bold px-6 py-3 rounded-xl hover:bg-gray-200 transition text-sm">
            <Home className="w-4 h-4" aria-hidden="true" /> {f('Return to Home', "Retour à l'Accueil")}
          </Link>
        </div>
      </motion.div>
    );
  }

  const watchFirst = watch('first_name');
  const watchLast = watch('last_name');
  const watchEmail = watch('email');
  const aria = (name: keyof ApplicationFormData) => ({
    id: fid(name),
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `${fid(name)}-error` : undefined,
  });

  return (
    <div>
      {/* Progress */}
      <ol className="flex items-center justify-between mb-8 gap-1" aria-label={f('Application steps', 'Étapes de la candidature')}>
        {STEPS.map((s, i) => (
          <li key={s.key} className="flex flex-col items-center flex-1 min-w-0" aria-current={i === step ? 'step' : undefined}>
            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all
              ${i < step ? 'bg-green-600 text-white' : i === step ? 'bg-[#C9A84C] text-[#0A1628] ring-4 ring-[#C9A84C]/20' : 'bg-gray-200 text-gray-600'}`}>
              {i < step ? '✓' : i + 1}
            </div>
            <span className="text-[10px] sm:text-xs mt-1 text-center text-gray-600 truncate w-full">{L(s.en, s.fr)}</span>
          </li>
        ))}
      </ol>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="bg-white rounded-2xl shadow-lg border border-gray-100 p-5 sm:p-8">
        {/* Honeypot (hidden from people and screen readers) */}
        <div className="absolute -left-[9999px]" aria-hidden="true">
          <label htmlFor={fid('website')}>Website</label>
          <input id={fid('website')} name="website" tabIndex={-1} autoComplete="off" />
        </div>

        {step === 0 && (
          <fieldset className="space-y-4">
            <legend className="text-xl font-bold text-[#0A1628] font-heading mb-4">{f('Personal Information', 'Informations Personnelles')}</legend>
            <div className="grid sm:grid-cols-2 gap-4">
              <FormField id={fid('first_name')} required label={f('First Name', 'Prénom')} error={errors.first_name?.message}>
                <input {...register('first_name')} {...aria('first_name')} autoComplete="given-name" className={ic(!!errors.first_name)} />
              </FormField>
              <FormField id={fid('last_name')} required label={f('Last Name', 'Nom')} error={errors.last_name?.message}>
                <input {...register('last_name')} {...aria('last_name')} autoComplete="family-name" className={ic(!!errors.last_name)} />
              </FormField>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <FormField id={fid('date_of_birth')} required label={f('Date of Birth', 'Date de Naissance')} error={errors.date_of_birth?.message}>
                <input {...register('date_of_birth')} {...aria('date_of_birth')} type="date" autoComplete="bday" className={ic(!!errors.date_of_birth)} />
              </FormField>
              <FormField id={fid('gender')} required label={f('Gender', 'Sexe')} error={errors.gender?.message}>
                <select {...register('gender')} {...aria('gender')} className={ic(!!errors.gender)}>
                  <option value="">{f('Select', 'Choisir')}</option>
                  <option value="male">{f('Male', 'Masculin')}</option>
                  <option value="female">{f('Female', 'Féminin')}</option>
                  <option value="other">{f('Other', 'Autre')}</option>
                </select>
              </FormField>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <FormField id={fid('nationality')} required label={f('Nationality', 'Nationalité')} error={errors.nationality?.message}>
                <input {...register('nationality')} {...aria('nationality')} className={ic(!!errors.nationality)} />
              </FormField>
              <FormField id={fid('national_id')} label={f('National ID / Passport No. (optional)', 'N° CNI / Passeport (optionnel)')}>
                <input {...register('national_id')} id={fid('national_id')} className={ic(false)} />
              </FormField>
            </div>
          </fieldset>
        )}

        {step === 1 && (
          <fieldset className="space-y-4">
            <legend className="text-xl font-bold text-[#0A1628] font-heading mb-4">{f('Contact Information', 'Informations de Contact')}</legend>
            <FormField id={fid('email')} required label={f('Email Address', 'Adresse Email')} error={errors.email?.message}>
              <input {...register('email')} {...aria('email')} type="email" autoComplete="email" inputMode="email" className={ic(!!errors.email)} placeholder="you@example.com" />
            </FormField>
            <div className="grid sm:grid-cols-2 gap-4">
              <FormField id={fid('phone')} required label={f('Phone Number', 'Numéro de Téléphone')} error={errors.phone?.message}>
                <input {...register('phone')} {...aria('phone')} type="tel" autoComplete="tel" inputMode="tel" className={ic(!!errors.phone)} placeholder="+237 6XX XXX XXX" />
              </FormField>
              <FormField id={fid('whatsapp')} label={f('WhatsApp (optional)', 'WhatsApp (optionnel)')}>
                <input {...register('whatsapp')} id={fid('whatsapp')} type="tel" inputMode="tel" className={ic(false)} placeholder="+237 6XX XXX XXX" />
              </FormField>
            </div>
            <FormField id={fid('address')} required label={f('Home Address', 'Adresse Domicile')} error={errors.address?.message}>
              <input {...register('address')} {...aria('address')} autoComplete="street-address" className={ic(!!errors.address)} />
            </FormField>
            <div className="grid sm:grid-cols-2 gap-4">
              <FormField id={fid('city')} label={f('City', 'Ville')}>
                <input {...register('city')} id={fid('city')} autoComplete="address-level2" className={ic(false)} />
              </FormField>
              <FormField id={fid('country')} label={f('Country', 'Pays')}>
                <input {...register('country')} id={fid('country')} autoComplete="country-name" className={ic(false)} />
              </FormField>
            </div>
          </fieldset>
        )}

        {step === 2 && (
          <fieldset className="space-y-4">
            <legend className="text-xl font-bold text-[#0A1628] font-heading mb-4">{f('Academic Background & Documents', 'Parcours Académique & Documents')}</legend>
            <FormField id={fid('previous_school')} required label={f('Previous School', 'École Précédente')} error={errors.previous_school?.message}>
              <input {...register('previous_school')} {...aria('previous_school')} className={ic(!!errors.previous_school)} />
            </FormField>
            <FormField id={fid('highest_qualification')} required label={f('Highest Qualification', 'Diplôme le Plus Élevé')} error={errors.highest_qualification?.message}>
              <input {...register('highest_qualification')} {...aria('highest_qualification')} className={ic(!!errors.highest_qualification)} placeholder={f('e.g. GCE A Level, Baccalauréat C', 'ex. Baccalauréat C, GCE A Level')} />
            </FormField>
            <FormField id={fid('gpa')} label={f('GPA / Grade Average (optional)', 'Moyenne Générale (optionnel)')}>
              <input {...register('gpa')} id={fid('gpa')} className={ic(false)} placeholder="14.5/20" />
            </FormField>
            <div className="space-y-3 pt-2">
              <p className="text-sm font-bold text-gray-700">{f('Supporting Documents (recommended)', 'Pièces Justificatives (recommandées)')}</p>
              <p className="text-xs text-gray-600">{f('JPG, PNG, WEBP or PDF — max 5 MB each (large photos are reduced automatically). Documents are stored privately and only visible to the admissions office.', 'JPG, PNG, WEBP ou PDF — 5 Mo max (les photos volumineuses sont réduites automatiquement). Les documents sont stockés de manière privée, visibles uniquement par le service des admissions.')}</p>
              {([
                ['photo', 'Passport Photo', "Photo d'identité", 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp'],
                ['certificate', 'Academic Certificate / Transcript', 'Diplôme / Relevé de notes', 'application/pdf,.pdf,image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp'],
                ['id_document', 'National ID or Passport', 'CNI ou Passeport', 'application/pdf,.pdf,image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp'],
              ] as const).map(([key, en, fr, accept]) => (
                <div key={key} className="border-2 border-dashed border-gray-300 rounded-xl p-4 hover:border-[#C9A84C] focus-within:border-[#C9A84C] transition">
                  <label htmlFor={fid(`file-${key}`)} className="flex flex-col items-center gap-2 cursor-pointer text-center">
                    <Upload className="w-6 h-6 text-gray-500" aria-hidden="true" />
                    <span className="text-sm font-semibold text-gray-700">{L(en, fr)}</span>
                    {files[key] ? <span className="text-xs text-green-700 font-semibold">✓ {files[key]?.name}</span>
                      : <span className="text-xs text-gray-500">{f('Tap to choose a file', 'Touchez pour choisir un fichier')}</span>}
                  </label>
                  <input id={fid(`file-${key}`)} type="file" accept={accept} className="sr-only"
                    onChange={e => { const file = e.target.files?.[0] || null; e.target.value = ''; void pickFile(key, file); }} />
                </div>
              ))}
              {fileError && <p role="alert" className="text-red-600 text-xs">{fileError}</p>}
            </div>
          </fieldset>
        )}

        {step === 3 && (
          <fieldset className="space-y-4">
            <legend className="text-xl font-bold text-[#0A1628] font-heading mb-4">{f('Programme Selection', 'Choix du Programme')}</legend>
            <FormField id={fid('group')} required label={f('Institute / School', 'Institut / École')} error={errors.school_applied?.message}>
              <select id={fid('group')} value={groupId} onChange={e => chooseGroup(e.target.value)} className={ic(!!errors.school_applied)}
                aria-invalid={errors.school_applied ? true : undefined}>
                <option value="">{f('Select an institute', 'Choisir un institut')}</option>
                {catalog.map(g => <option key={g.id} value={g.id}>{isFr ? g.label_fr : g.label_en}</option>)}
              </select>
            </FormField>
            <FormField id={fid('program')} required label={f('Programme / Specialty', 'Programme / Spécialité')} error={errors.program_applied?.message}>
              <select id={fid('program')} value={programId} onChange={e => chooseProgram(e.target.value)} disabled={!group}
                className={`${ic(!!errors.program_applied)} disabled:bg-gray-100`} aria-invalid={errors.program_applied ? true : undefined}>
                <option value="">{group ? f('Select a programme', 'Choisir un programme') : f('Choose an institute first', "Choisissez d'abord un institut")}</option>
                {group?.programs.map(p => (
                  <option key={p.id} value={p.id}>{isFr ? p.name_fr : p.name_en}{p.level ? ` — ${isFr ? p.level_fr || p.level : p.level}` : ''}</option>
                ))}
              </select>
            </FormField>
            {program && (
              <div className="rounded-xl bg-[#C9A84C]/10 border border-[#C9A84C]/30 p-4 text-sm text-[#0A1628]">
                <p className="font-semibold">{isFr ? program.school_fr : program.school_en}</p>
                <p className="mt-1">
                  {f('Annual tuition', 'Frais de scolarité annuels')}:{' '}
                  <strong>{program.tuition ? `${new Intl.NumberFormat(numberLocale(locale)).format(program.tuition)} FCFA` : f('contact admissions', 'contactez les admissions')}</strong>
                </p>
              </div>
            )}
            <div className="grid sm:grid-cols-2 gap-4">
              <FormField id={fid('study_mode')} label={f('Study Mode', "Mode d'Étude")} error={errors.study_mode?.message}>
                <select {...register('study_mode')} id={fid('study_mode')} className={ic(!!errors.study_mode)}>
                  <option value="on-campus">{f('On Campus', 'Présentiel')}</option>
                  <option value="online">{f('Online', 'En Ligne')}</option>
                  <option value="hybrid">{f('Hybrid', 'Hybride')}</option>
                </select>
              </FormField>
              <FormField id={fid('academic_year')} label={f('Academic Year', 'Année Académique')}>
                <input {...register('academic_year')} id={fid('academic_year')} readOnly className={`${ic(false)} bg-gray-50`} />
              </FormField>
            </div>
          </fieldset>
        )}

        {step === 4 && (
          <fieldset className="space-y-4">
            <legend className="text-xl font-bold text-[#0A1628] font-heading mb-4">{f('Emergency Contact', "Contact d'Urgence")}</legend>
            <FormField id={fid('emergency_name')} required label={f('Full Name', 'Nom Complet')} error={errors.emergency_name?.message}>
              <input {...register('emergency_name')} {...aria('emergency_name')} className={ic(!!errors.emergency_name)} />
            </FormField>
            <FormField id={fid('emergency_phone')} required label={f('Phone', 'Téléphone')} error={errors.emergency_phone?.message}>
              <input {...register('emergency_phone')} {...aria('emergency_phone')} type="tel" inputMode="tel" className={ic(!!errors.emergency_phone)} />
            </FormField>
            <FormField id={fid('emergency_relation')} required label={f('Relationship', 'Lien de Parenté')} error={errors.emergency_relation?.message}>
              <input {...register('emergency_relation')} {...aria('emergency_relation')} className={ic(!!errors.emergency_relation)} placeholder={f('e.g. Mother', 'ex. Mère')} />
            </FormField>
          </fieldset>
        )}

        {step === 5 && (
          <fieldset className="space-y-4">
            <legend className="text-xl font-bold text-[#0A1628] font-heading mb-4">{f('Review & Submit', 'Révision & Soumission')}</legend>
            <dl className="bg-gray-50 rounded-2xl p-5 text-sm text-gray-700 grid grid-cols-[auto,1fr] gap-x-4 gap-y-1.5">
              <dt className="font-semibold">{f('Name', 'Nom')}</dt><dd>{watchFirst} {watchLast}</dd>
              <dt className="font-semibold">Email</dt><dd className="break-all">{watchEmail}</dd>
              <dt className="font-semibold">Programme</dt><dd>{program ? (isFr ? program.name_fr : program.name_en) : '—'}</dd>
              <dt className="font-semibold">{f('Institute', 'Institut')}</dt><dd>{group ? (isFr ? group.label_fr : group.label_en) : '—'}</dd>
              <dt className="font-semibold">{f('Documents', 'Documents')}</dt>
              <dd>{Object.values(files).filter(Boolean).length} / 3</dd>
            </dl>
            <div className="space-y-3">
              <label className="flex gap-3 items-start cursor-pointer">
                <input type="checkbox" {...register('agreed_to_terms')} className="mt-1 accent-[#C9A84C] w-4 h-4" />
                <span className="text-sm text-gray-700">
                  {f('I agree to the', "J'accepte les")}{' '}
                  <Link href={`/${locale}/terms`} target="_blank" className="underline text-[#0A1628]">{f('Terms and Conditions', 'Conditions Générales')}</Link>
                </span>
              </label>
              {errors.agreed_to_terms && <p role="alert" className="text-red-600 text-xs">{errors.agreed_to_terms.message}</p>}
              <label className="flex gap-3 items-start cursor-pointer">
                <input type="checkbox" {...register('agreed_to_privacy')} className="mt-1 accent-[#C9A84C] w-4 h-4" />
                <span className="text-sm text-gray-700">
                  {f('I agree to the', "J'accepte la")}{' '}
                  <Link href={`/${locale}/privacy`} target="_blank" className="underline text-[#0A1628]">{f('Privacy Policy', 'Politique de Confidentialité')}</Link>
                </span>
              </label>
              {errors.agreed_to_privacy && <p role="alert" className="text-red-600 text-xs">{errors.agreed_to_privacy.message}</p>}
            </div>
          </fieldset>
        )}

        {submitError && (
          <div role="alert" className="mt-4 p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm flex gap-2">
            <AlertCircle className="w-5 h-5 flex-shrink-0" aria-hidden="true" /> {submitError}
          </div>
        )}

        <div className="flex justify-between mt-8 pt-5 border-t border-gray-100 gap-3">
          {step > 0 && (
            <button type="button" onClick={() => setStep(s => s - 1)}
              className="px-5 py-3 border border-gray-300 rounded-xl text-gray-700 hover:bg-gray-50 transition font-semibold text-sm">
              ← {f('Back', 'Retour')}
            </button>
          )}
          {step < STEPS.length - 1 ? (
            <button type="button" onClick={nextStep}
              className="ml-auto px-8 py-3 bg-[#0A1628] text-white font-bold rounded-xl hover:bg-[#162845] transition text-sm">
              {f('Next Step', 'Étape Suivante')} →
            </button>
          ) : (
            <button type="submit" disabled={isSubmitting}
              className="ml-auto inline-flex items-center gap-2 px-8 sm:px-10 py-3 bg-[#C9A84C] text-[#0A1628] font-bold rounded-xl hover:bg-[#E8C96A] transition disabled:opacity-60 text-sm">
              {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              {isSubmitting ? f('Submitting…', 'Envoi…') : f('Submit Application', 'Soumettre la Candidature')}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

interface Props {
  catalog: CatalogGroup[];
  academicYear: string;
  admissionsOpen: boolean;
  contactPhone?: string;
}

export default function ApplicationForm(props: Props) {
  return (
    <Suspense fallback={<div className="animate-pulse bg-gray-100 rounded-2xl h-96" />}>
      <ApplicationFormInner {...props} />
    </Suspense>
  );
}
