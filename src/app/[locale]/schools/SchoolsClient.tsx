'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ArrowRight, GraduationCap, Wrench, Building2, Info } from 'lucide-react';
import type { InstituteTree } from '@/lib/cms/academic';
import { colorOf, KIND_LABEL } from '@/lib/cms/academic';
import type { Program } from '@/lib/cms/types';
import { type Level, findLevel, levelBadgeClass, levelFull, levelShort } from '@/lib/cms/levels';

type Tab = 'institutes' | 'schools' | 'fees' | 'vocational';

const fmt = (n: number | null, fr: boolean) =>
  n === null ? null : new Intl.NumberFormat(fr ? 'fr-FR' : 'en-US').format(n);

function FeeCell({ amount, fr }: { amount: number | null; fr: boolean }) {
  const v = fmt(amount, fr);
  return v
    ? <span className="font-bold text-[#8a6d27] whitespace-nowrap">{v} <span className="text-xs font-semibold">FCFA</span></span>
    : <span className="text-gray-500 text-xs italic">{fr ? 'Nous contacter' : 'Contact us'}</span>;
}

/** Sort specialties A–Z, then by level order, so the levels of one specialty sit together. */
function sortByLevel(programs: Program[], levels: Level[]) {
  const ord = (p: Program) => findLevel(levels, p.level_code)?.display_order ?? 99;
  return [...programs].sort((a, b) => a.display_order - b.display_order || a.name_en.localeCompare(b.name_en) || ord(a) - ord(b));
}

function ProgramTable({ programs, fr, locale, levels, showDuration = true }: { programs: Program[]; fr: boolean; locale: string; levels: Level[]; showDuration?: boolean }) {
  if (!programs.length) return null;
  const rows = sortByLevel(programs, levels);
  return (
    <div className="overflow-x-auto -mx-1">
      <table className="w-full text-sm min-w-[520px]">
        <caption className="sr-only">{fr ? 'Programmes et frais' : 'Programmes and fees'}</caption>
        <thead>
          <tr className="bg-gray-50 text-left">
            <th scope="col" className="p-2.5 text-xs font-bold text-gray-600 uppercase">{fr ? 'Spécialité' : 'Specialty'}</th>
            <th scope="col" className="p-2.5 text-xs font-bold text-gray-600 uppercase">{fr ? 'Diplôme' : 'Award'}</th>
            {showDuration && <th scope="col" className="p-2.5 text-xs font-bold text-gray-600 uppercase">{fr ? 'Durée' : 'Duration'}</th>}
            <th scope="col" className="p-2.5 text-xs font-bold text-gray-600 uppercase">{fr ? 'Niveau requis' : 'Entry level'}</th>
            <th scope="col" className="p-2.5 text-xs font-bold text-gray-600 uppercase text-right">{fr ? 'Frais / an' : 'Fee / year'}</th>
            <th scope="col" className="p-2.5"><span className="sr-only">{fr ? 'Postuler' : 'Apply'}</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {rows.map(p => (
            <tr key={p.id} className="hover:bg-[#C9A84C]/5">
              <th scope="row" className="p-2.5 text-[#0A1628] font-semibold text-left align-top">
                {fr ? p.name_fr : p.name_en}
                {p.is_online && <span className="ml-2 text-[10px] bg-blue-100 text-blue-800 font-bold px-1.5 py-0.5 rounded">{fr ? 'En ligne' : 'Online'}</span>}
                {p.other_fees.length > 0 && (
                  <span className="block text-[11px] font-normal text-gray-500 mt-0.5">
                    + {p.other_fees.map(o => `${fr ? o.label_fr || o.label_en : o.label_en}: ${fmt(o.amount, fr)}`).join(' · ')}
                  </span>
                )}
              </th>
              <td className="p-2.5 align-top whitespace-nowrap">
                {p.level_code || p.level ? (
                  <span title={levelFull(levels, p.level_code, locale, p.level)}
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${levelBadgeClass(findLevel(levels, p.level_code))}`}>
                    {levelShort(levels, p.level_code, locale, p.level)}
                  </span>
                ) : '—'}
              </td>
              {showDuration && <td className="p-2.5 text-gray-700 align-top whitespace-nowrap">{p.duration_years ? `${p.duration_years} ${fr ? (p.duration_years > 1 ? 'ans' : 'an') : (p.duration_years > 1 ? 'yrs' : 'yr')}` : '—'}</td>}
              <td className="p-2.5 text-gray-600 align-top text-xs">{(fr ? p.entry_requirement_fr : p.entry_requirement_en) || '—'}</td>
              <td className="p-2.5 text-right align-top">
                <FeeCell amount={p.tuition_fee_xaf} fr={fr} />
                {p.registration_fee_xaf ? <span className="block text-[11px] text-gray-500">{fr ? 'Inscription' : 'Registration'}: {fmt(p.registration_fee_xaf, fr)}</span> : null}
                {(fr ? p.fee_notes_fr : p.fee_notes_en) && <span className="block text-[11px] text-gray-500 max-w-[220px] ml-auto">{fr ? p.fee_notes_fr : p.fee_notes_en}</span>}
              </td>
              <td className="p-2.5 text-right align-top">
                <Link href={`/${locale}/admission/apply?program=${encodeURIComponent(p.id)}#apply-form`}
                  className="text-xs font-bold text-[#0A1628] underline decoration-[#C9A84C] underline-offset-2 hover:text-[#8a6d27] whitespace-nowrap">
                  {fr ? 'Postuler' : 'Apply'}
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Disclosure({ title, meta, children, defaultOpen = false, id }: {
  title: React.ReactNode; meta?: React.ReactNode; children: React.ReactNode; defaultOpen?: boolean; id: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
      <h4>
        <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-controls={`${id}-panel`}
          className="w-full flex items-center justify-between gap-3 p-4 text-left hover:bg-gray-50 transition">
          <span className="min-w-0">
            <span className="font-bold text-[#0A1628] text-sm sm:text-base">{title}</span>
            {meta && <span className="ml-2 text-xs text-gray-500">{meta}</span>}
          </span>
          <ChevronDown className={`w-5 h-5 text-[#A8893E] flex-shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
      </h4>
      <div id={`${id}-panel`} hidden={!open} className="px-4 pb-4 border-t border-gray-100 pt-3">
        {children}
      </div>
    </div>
  );
}

export default function SchoolsClient({ locale, tree, levels, preregistrationFee, feesNote }: {
  locale: string; tree: InstituteTree[]; levels: Level[]; preregistrationFee: number | null; feesNote: string;
}) {
  const fr = locale === 'fr';
  const [tab, setTab] = useState<Tab>('institutes');
  const [feeLevel, setFeeLevel] = useState('all');
  const usedLevels = levels.filter(l => tree.some(i => i.programs.some(p => p.level_code === l.code)));
  const byFeeLevel = (list: Program[]) => feeLevel === 'all' ? list : list.filter(p => p.level_code === feeLevel);
  const activeLevel = findLevel(levels, feeLevel);

  const academic = tree.filter(i => i.kind !== 'vocational');
  const vocational = tree.filter(i => i.kind === 'vocational');

  // Deep links: /schools#vocational, /schools#hiacomst, /schools#fees
  useEffect(() => {
    const apply = () => {
      const hash = window.location.hash.replace('#', '').toLowerCase();
      if (!hash) return;
      const inst = tree.find(i => i.code_en.toLowerCase() === hash);
      if (hash === 'vocational' || inst?.kind === 'vocational') setTab('vocational');
      else if (hash === 'fees') setTab('fees');
      else if (inst) setTab('schools');
      setTimeout(() => document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
    };
    apply();
    window.addEventListener('hashchange', apply);
    return () => window.removeEventListener('hashchange', apply);
  }, [tree]);

  const tabs: { key: Tab; en: string; fr: string; icon: typeof Building2 }[] = [
    { key: 'institutes', en: 'Institutes', fr: 'Instituts', icon: Building2 },
    { key: 'schools', en: 'Schools & Fields', fr: 'Écoles & Filières', icon: GraduationCap },
    { key: 'fees', en: 'Programmes & Fees', fr: 'Programmes & Frais', icon: Info },
    { key: 'vocational', en: 'Vocational Training', fr: 'Formation Professionnelle', icon: Wrench },
  ];

  return (
    <section className="py-10 sm:py-14 bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div role="tablist" aria-label={fr ? 'Sections' : 'Sections'} className="flex gap-2 mb-8 sm:mb-10 overflow-x-auto pb-2 sm:justify-center snap-x">
          {tabs.map(t => {
            const Icon = t.icon;
            const active = tab === t.key;
            return (
              <button key={t.key} role="tab" id={`tab-${t.key}`} aria-selected={active} aria-controls={`panel-${t.key}`}
                onClick={() => setTab(t.key)}
                className={`snap-start flex-shrink-0 inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl font-semibold transition text-sm border ${
                  active ? 'bg-[#0A1628] text-white border-[#0A1628] shadow' : 'bg-white text-gray-700 border-gray-200 hover:border-[#C9A84C]'
                }`}>
                <Icon className="w-4 h-4" aria-hidden="true" />
                {fr ? t.fr : t.en}
              </button>
            );
          })}
        </div>

        {/* ── Institutes ── */}
        {tab === 'institutes' && (
          <div role="tabpanel" id="panel-institutes" aria-labelledby="tab-institutes">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
              {academic.map(inst => {
                const c = colorOf(inst.color);
                return (
                  <article key={inst.id} className={`bg-white rounded-2xl border-2 ${c.border} p-5 sm:p-6 shadow-sm hover:shadow-lg transition-shadow flex flex-col`}>
                    <div className="flex items-start gap-4 mb-4">
                      <div className={`w-14 h-14 ${c.bg} rounded-2xl flex items-center justify-center flex-shrink-0 text-2xl`} aria-hidden="true">{inst.icon}</div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap gap-1.5 mb-1">
                          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#C9A84C] text-[#0A1628]">{fr ? inst.code_fr : inst.code_en}</span>
                          <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${c.chip}`}>{fr ? KIND_LABEL[inst.kind].fr : KIND_LABEL[inst.kind].en}</span>
                        </div>
                        <h2 className="font-bold text-[#0A1628] font-heading text-base sm:text-lg leading-snug">{fr ? inst.name_fr : inst.name_en}</h2>
                      </div>
                    </div>
                    {(fr ? inst.description_fr : inst.description_en) && (
                      <p className="text-gray-600 text-sm mb-4 leading-relaxed">{fr ? inst.description_fr : inst.description_en}</p>
                    )}
                    {inst.schools.length > 0 && (
                      <div className="mb-4">
                        <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">{fr ? 'Écoles rattachées' : 'Schools'}</p>
                        <ul className="space-y-1.5">
                          {inst.schools.map(s => (
                            <li key={s.id} className="flex items-start gap-2 text-sm text-gray-800">
                              <span aria-hidden="true">{s.icon}</span> {fr ? s.name_fr : s.name_en}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-gray-100">
                      <span className="text-xs text-gray-600">{inst.programs.length} {fr ? 'programme(s)' : 'programme(s)'}</span>
                      <button type="button" onClick={() => { setTab('schools'); setTimeout(() => document.getElementById(inst.code_en.toLowerCase())?.scrollIntoView({ behavior: 'smooth' }), 60); }}
                        className="inline-flex items-center gap-1 text-[#0A1628] font-bold text-sm hover:gap-2 transition-all">
                        {fr ? 'Écoles, filières & frais' : 'Schools, fields & fees'} <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
            {vocational.length > 0 && (
              <div className="mt-8 bg-[#0A1628] rounded-2xl p-6 sm:p-8 text-white flex flex-col md:flex-row gap-6 items-start md:items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold font-heading mb-1">{fr ? 'Formation Professionnelle' : 'Vocational Training'}</h2>
                  <p className="text-gray-300 text-sm">{vocational.map(v => fr ? v.name_fr : v.name_en).join(' · ')}</p>
                </div>
                <button type="button" onClick={() => setTab('vocational')}
                  className="inline-flex items-center gap-2 bg-[#C9A84C] text-[#0A1628] font-bold px-6 py-3 rounded-xl hover:bg-[#E8C96A] transition flex-shrink-0">
                  {fr ? 'Voir les spécialités & frais' : 'View specialties & fees'} <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* ── Schools & fields ── */}
        {tab === 'schools' && (
          <div role="tabpanel" id="panel-schools" aria-labelledby="tab-schools" className="space-y-10">
            {academic.map(inst => (
              <div key={inst.id} id={inst.code_en.toLowerCase()} className="scroll-mt-28">
                <div className="flex flex-wrap items-center gap-3 mb-4">
                  <span className="text-xs font-bold px-3 py-1 rounded-full bg-[#C9A84C] text-[#0A1628]">{fr ? inst.code_fr : inst.code_en}</span>
                  <h2 className="text-lg sm:text-xl font-bold text-[#0A1628] font-heading">{fr ? inst.name_fr : inst.name_en}</h2>
                </div>
                <div className="space-y-3">
                  {inst.schools.map(s => (
                    <Disclosure key={s.id} id={`school-${s.id}`} defaultOpen={inst.schools.length === 1}
                      title={<><span aria-hidden="true" className="mr-2">{s.icon}</span>{fr ? s.name_fr : s.name_en}</>}
                      meta={`${s.fields.length} ${fr ? 'filières' : 'fields'} · ${s.programs.length} ${fr ? 'programmes' : 'programmes'}`}>
                      {(fr ? s.description_fr : s.description_en) && <p className="text-sm text-gray-600 mb-3">{fr ? s.description_fr : s.description_en}</p>}
                      {s.fields.length > 0 && (
                        <>
                          <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">{fr ? 'Filières / Domaines' : 'Fields / Domains'}</p>
                          <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-1.5 mb-4">
                            {s.fields.map(fl => (
                              <li key={fl.id} className="flex gap-2 text-sm text-gray-700"><span className="text-[#A8893E] font-bold" aria-hidden="true">•</span>{fr ? fl.name_fr : fl.name_en}</li>
                            ))}
                          </ul>
                        </>
                      )}
                      {s.programs.length > 0 && (
                        <>
                          <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">{fr ? 'Programmes & frais' : 'Programmes & fees'}</p>
                          <ProgramTable programs={s.programs} fr={fr} locale={locale} levels={levels} />
                        </>
                      )}
                    </Disclosure>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ── All programmes & fees ── */}
        {tab === 'fees' && (
          <div role="tabpanel" id="panel-fees" aria-labelledby="tab-fees" className="space-y-6">
            <div className="bg-white border border-[#C9A84C]/40 rounded-2xl p-5 flex flex-col sm:flex-row gap-4 sm:items-center justify-between">
              <div className="text-sm text-gray-700 max-w-3xl">{feesNote}</div>
              {preregistrationFee && (
                <div className="flex-shrink-0 text-center bg-[#C9A84C]/10 rounded-xl px-5 py-3">
                  <p className="text-xs font-bold text-gray-600 uppercase">{fr ? 'Préinscription' : 'Pre-registration'}</p>
                  <p className="text-xl font-extrabold text-[#0A1628]">{fmt(preregistrationFee, fr)} FCFA</p>
                </div>
              )}
            </div>
            {usedLevels.length > 1 && (
              <div>
                <p id="fee-level-label" className="text-xs font-bold text-gray-600 uppercase tracking-wider mb-2">{fr ? 'Choisir le niveau' : 'Choose a level'}</p>
                <div role="radiogroup" aria-labelledby="fee-level-label" className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 snap-x">
                  {[{ code: 'all', label: fr ? 'Tous les niveaux' : 'All levels' }, ...usedLevels.map(l => ({ code: l.code, label: levelShort(levels, l.code, locale) }))].map(o => (
                    <button key={o.code} type="button" role="radio" aria-checked={feeLevel === o.code} onClick={() => setFeeLevel(o.code)}
                      className={`snap-start flex-shrink-0 px-4 py-2 rounded-full text-sm font-semibold border transition ${feeLevel === o.code ? 'bg-[#C9A84C] border-[#C9A84C] text-[#0A1628] shadow' : 'bg-white border-gray-200 text-gray-700 hover:border-[#C9A84C]'}`}>
                      {o.label}
                    </button>
                  ))}
                </div>
                {activeLevel && (
                  <p className="mt-3 text-sm text-gray-700 bg-white border border-gray-200 rounded-xl p-3">
                    <strong>{levelFull(levels, activeLevel.code, locale)}</strong>
                    {(fr ? activeLevel.description_fr : activeLevel.description_en) ? <> — {fr ? activeLevel.description_fr : activeLevel.description_en}</> : null}
                  </p>
                )}
              </div>
            )}
            {tree.map(inst => {
              const list = byFeeLevel(inst.programs);
              return list.length > 0 && (
                <Disclosure key={inst.id} id={`fees-${inst.id}`} defaultOpen
                  title={`${fr ? inst.code_fr : inst.code_en} — ${fr ? inst.name_fr : inst.name_en}`}
                  meta={`${list.length} ${fr ? 'programmes' : 'programmes'}`}>
                  <ProgramTable programs={list} fr={fr} locale={locale} levels={levels} showDuration={inst.kind !== 'vocational'} />
                </Disclosure>
              );
            })}
          </div>
        )}

        {/* ── Vocational ── */}
        {tab === 'vocational' && (
          <div role="tabpanel" id="panel-vocational" aria-labelledby="tab-vocational" className="space-y-10">
            {vocational.length === 0 && <p className="text-center text-gray-600">{fr ? 'Aucune formation pour le moment.' : 'No vocational programmes yet.'}</p>}
            {vocational.map(inst => {
              const c = colorOf(inst.color);
              return (
                <div key={inst.id} id={inst.code_en.toLowerCase()} className="scroll-mt-28">
                  <div className="flex items-center gap-4 mb-5">
                    <div className={`w-12 h-12 ${c.bg} rounded-xl flex items-center justify-center text-2xl`} aria-hidden="true">{inst.icon}</div>
                    <div>
                      <h2 className="text-xl font-bold text-[#0A1628] font-heading">{fr ? inst.code_fr : inst.code_en}</h2>
                      <p className="text-gray-600 text-sm">{fr ? inst.name_fr : inst.name_en}</p>
                    </div>
                  </div>
                  <div className="space-y-3">
                    {inst.fields.map(fl => (
                      <Disclosure key={fl.id} id={`vf-${fl.id}`} title={fr ? fl.name_fr : fl.name_en}
                        meta={`(${fl.programs.length} ${fr ? 'spécialités' : 'specialties'})`}>
                        <ProgramTable programs={fl.programs} fr={fr} locale={locale} levels={levels} showDuration={false} />
                      </Disclosure>
                    ))}
                    {inst.fields.length === 0 && inst.programs.length > 0 && (
                      <ProgramTable programs={inst.programs} fr={fr} locale={locale} levels={levels} showDuration={false} />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-12 text-center">
          <Link href={`/${locale}/schools/programs`}
            className="inline-flex items-center gap-2 bg-[#C9A84C] text-[#0A1628] font-bold px-8 py-3.5 rounded-xl hover:bg-[#E8C96A] transition shadow">
            {fr ? 'Rechercher un programme' : 'Search all programmes'} <ArrowRight className="w-5 h-5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
