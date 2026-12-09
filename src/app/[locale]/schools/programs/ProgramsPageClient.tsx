'use client';
import { numberLocale } from '@/lib/cms/format';
import { useL } from '@/lib/i18n/useL';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Clock, ArrowRight, Search, X, SlidersHorizontal } from 'lucide-react';
import { LEVEL_BADGE } from '@/lib/cms/levels';

/** One specialty at one level (one database row). */
export interface ProgramCard {
  id: string;
  name_en: string;
  name_fr: string;
  level: string;
  levelFull: string;
  levelCode: string;
  levelColor: string;
  levelOrder: number;
  perProgramme: boolean;
  groupKey: string;
  registration: number | null;
  duration: number | null;
  tuition: number | null;
  online: boolean;
  instituteKey: string;
  instituteCode: string;
  kind: 'higher_institute' | 'standalone_school' | 'vocational';
  school: string;
  field: string;
}

interface SpecialtyGroup { key: string; first: ProgramCard; offers: ProgramCard[] }

export default function ProgramsPageClient({
  locale, programs, institutes, levels, initialInstitute, initialMode, initialQuery, initialLevel,
}: {
  locale: string;
  programs: ProgramCard[];
  institutes: { key: string; label: string }[];
  levels: { code: string; label: string; full: string }[];
  initialInstitute: string;
  initialMode: 'all' | 'online' | 'campus';
  initialQuery: string;
  initialLevel: string;
}) {
  const fr = locale === 'fr';
  const L = useL();
  const [inst, setInst] = useState(institutes.some(i => i.key === initialInstitute) ? initialInstitute : 'all');
  const [mode, setMode] = useState(initialMode);
  const [level, setLevel] = useState(levels.some(l => l.code === initialLevel) ? initialLevel : 'all');
  const [search, setSearch] = useState(initialQuery);
  const [sort, setSort] = useState<'default' | 'fee-asc' | 'fee-desc' | 'name'>('default');
  const [showMore, setShowMore] = useState(false);
  const nf = new Intl.NumberFormat(numberLocale(locale));

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const offers = programs.filter(p => {
      if (inst !== 'all' && p.instituteKey !== inst) return false;
      if (mode === 'online' && !p.online) return false;
      if (mode === 'campus' && p.online) return false;
      if (level !== 'all' && p.levelCode !== level) return false;
      if (q) return [p.name_en, p.name_fr, p.school, p.field, p.level, p.levelFull].some(s => s.toLowerCase().includes(q));
      return true;
    });
    const map = new Map<string, SpecialtyGroup>();
    for (const p of offers) {
      const g = map.get(p.groupKey);
      if (g) g.offers.push(p); else map.set(p.groupKey, { key: p.groupKey, first: p, offers: [p] });
    }
    const list = [...map.values()];
    list.forEach(g => g.offers.sort((a, b) => a.levelOrder - b.levelOrder));
    const minFee = (g: SpecialtyGroup) => Math.min(...g.offers.map(o => o.tuition ?? Number.MAX_SAFE_INTEGER));
    const maxFee = (g: SpecialtyGroup) => Math.max(...g.offers.map(o => o.tuition ?? -1));
    const name = (g: SpecialtyGroup) => (fr ? g.first.name_fr : g.first.name_en);
    if (sort === 'fee-asc') list.sort((a, b) => minFee(a) - minFee(b));
    if (sort === 'fee-desc') list.sort((a, b) => maxFee(b) - maxFee(a));
    if (sort === 'name') list.sort((a, b) => name(a).localeCompare(name(b)));
    return list;
  }, [programs, inst, mode, level, search, sort, fr]);

  const hasFilters = inst !== 'all' || mode !== 'all' || level !== 'all' || search;
  const selectCls = 'w-full border border-gray-300 rounded-xl px-3 py-2.5 text-sm bg-white focus:border-[#C9A84C] focus:ring-2 focus:ring-[#C9A84C]/30 outline-none';
  const activeLevel = levels.find(l => l.code === level);
  const fee = (o: ProgramCard) => o.tuition !== null
    ? `${nf.format(o.tuition)} FCFA${o.perProgramme ? '' : L(' / yr', ' / an')}`
    : (L('Contact us', 'Nous contacter'));

  return (
    <>
      <nav aria-label={L('Breadcrumb', "Fil d'Ariane")} className="bg-white border-b border-gray-100 hidden sm:block">
        <ol className="max-w-7xl mx-auto px-4 py-3 flex items-center gap-2 text-sm text-gray-600">
          <li><Link href={`/${locale}`} className="hover:text-[#8a6d27] transition">{L('Home', 'Accueil')}</Link></li>
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
          <li><Link href={`/${locale}/schools`} className="hover:text-[#8a6d27] transition">{L('Schools & Institutes', 'Écoles & Instituts')}</Link></li>
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
          <li aria-current="page" className="text-[#0A1628] font-semibold">Programmes</li>
        </ol>
      </nav>

      <section className="py-5 sm:py-12 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Level chips — the main way to browse: HND/BTS, BTech/Licence Pro, MTech/Master Pro, MBA… */}
          {levels.length > 1 && (
            <div role="radiogroup" aria-label={L('Level', 'Niveau')} className="flex gap-2 overflow-x-auto no-scrollbar pb-2 mb-3 -mx-4 px-4 sm:mx-0 sm:px-0 snap-x">
              {[{ code: 'all', label: L('All levels', 'Tous les niveaux') }, ...levels].map(l => (
                <button key={l.code} type="button" role="radio" aria-checked={level === l.code} onClick={() => setLevel(l.code)}
                  className={`snap-start flex-shrink-0 px-4 py-2 rounded-full text-sm font-semibold border transition ${level === l.code ? 'bg-[#0A1628] border-[#0A1628] text-white shadow' : 'bg-white border-gray-200 text-gray-700 hover:border-[#C9A84C]'}`}>
                  {l.label}
                </button>
              ))}
            </div>
          )}
          {activeLevel && activeLevel.full !== activeLevel.label && (
            <p className="text-sm text-gray-600 mb-3"><strong className="text-[#0A1628]">{activeLevel.label}</strong> — {activeLevel.full}</p>
          )}

          <form role="search" onSubmit={e => e.preventDefault()}
            className="bg-white rounded-2xl p-3 sm:p-5 border border-gray-200 shadow-sm mb-5 grid gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2 flex gap-2 items-end">
              <div className="flex-1">
                <label htmlFor="prog-search" className="text-xs font-bold text-gray-600 uppercase block mb-1.5">{L('Search', 'Rechercher')}</label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" aria-hidden="true" />
                  <input id="prog-search" value={search} onChange={e => setSearch(e.target.value)} type="search"
                    placeholder={L('Specialty, school, field…', 'Spécialité, école, filière…')} className={`${selectCls} pl-9`} />
                </div>
              </div>
              <button type="button" onClick={() => setShowMore(v => !v)} aria-expanded={showMore} aria-controls="prog-more"
                className="sm:hidden flex-shrink-0 h-[42px] w-[42px] inline-flex items-center justify-center rounded-xl border border-gray-300 text-gray-700"
                aria-label={L('More filters', 'Plus de filtres')}>
                <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div id="prog-more" className={`${showMore ? 'grid' : 'hidden'} sm:grid sm:col-span-2 grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4`}>
              <div className="col-span-2 sm:col-span-1">
                <label htmlFor="prog-inst" className="text-xs font-bold text-gray-600 uppercase block mb-1.5">{L('Institute', 'Institut')}</label>
                <select id="prog-inst" value={inst} onChange={e => setInst(e.target.value)} className={selectCls}>
                  <option value="all">{L('All', 'Tous')}</option>
                  {institutes.map(i => <option key={i.key} value={i.key}>{i.label}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="prog-mode" className="text-xs font-bold text-gray-600 uppercase block mb-1.5">Mode</label>
                <select id="prog-mode" value={mode} onChange={e => setMode(e.target.value as typeof mode)} className={selectCls}>
                  <option value="all">{L('All', 'Tous')}</option>
                  <option value="campus">{L('On campus', 'Présentiel')}</option>
                  <option value="online">{L('Online', 'En ligne')}</option>
                </select>
              </div>
              <div>
                <label htmlFor="prog-sort" className="text-xs font-bold text-gray-600 uppercase block mb-1.5">{L('Sort', 'Trier')}</label>
                <select id="prog-sort" value={sort} onChange={e => setSort(e.target.value as typeof sort)} className={selectCls}>
                  <option value="default">{L('Default', 'Défaut')}</option>
                  <option value="name">A–Z</option>
                  <option value="fee-asc">{L('Fee ↑', 'Frais ↑')}</option>
                  <option value="fee-desc">{L('Fee ↓', 'Frais ↓')}</option>
                </select>
              </div>
            </div>
          </form>

          <div className="flex items-center justify-between mb-4 gap-3">
            <p className="text-gray-700 text-sm" aria-live="polite">
              <strong>{groups.length}</strong> {L('specialt(ies)', 'spécialité(s)')}
            </p>
            {hasFilters && (
              <button type="button" onClick={() => { setInst('all'); setMode('all'); setLevel('all'); setSearch(''); }}
                className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-[#0A1628]">
                <X className="w-4 h-4" aria-hidden="true" /> {L('Clear filters', 'Réinitialiser')}
              </button>
            )}
          </div>

          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {groups.map(({ key, first, offers }) => (
              <li key={key} className="min-w-0 bg-white rounded-2xl p-4 sm:p-5 border border-gray-200 shadow-sm hover:shadow-lg transition-shadow flex flex-col">
                <div className="flex flex-wrap items-center gap-1.5 mb-2">
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#0A1628] text-white">{first.instituteCode}</span>
                  {first.online && <span className="text-[11px] bg-blue-50 text-blue-800 font-bold px-2 py-0.5 rounded-full">{L('Online', 'En ligne')}</span>}
                </div>
                <h2 className="font-bold text-[#0A1628] font-heading text-base mb-0.5 leading-snug">{fr ? first.name_fr : first.name_en}</h2>
                <p className="text-[#8a6d27] text-xs font-semibold mb-3">{first.field || first.school}</p>
                <ul className="divide-y divide-gray-100 border border-gray-100 rounded-xl mb-1 mt-auto">
                  {offers.map(o => (
                    <li key={o.id} className="flex items-center gap-2 p-2.5">
                      <span title={o.levelFull} className={`text-[11px] font-bold px-2 py-0.5 rounded-full flex-shrink-0 ${LEVEL_BADGE[o.levelColor] || LEVEL_BADGE.gray}`}>{o.level || '—'}</span>
                      {o.duration ? (
                        <span className="text-xs text-gray-500 flex items-center gap-0.5 flex-shrink-0"><Clock className="w-3 h-3" aria-hidden="true" />
                          {o.duration} {o.duration > 1 ? L('yrs', 'ans') : L('yr', 'an')}
                        </span>
                      ) : null}
                      <span className={`ml-auto min-w-0 text-right ${o.tuition !== null ? 'text-sm whitespace-nowrap font-bold text-[#0A1628]' : 'text-xs leading-tight italic text-gray-500'}`}>{fee(o)}</span>
                      <Link href={`/${locale}/admission/apply?program=${encodeURIComponent(o.id)}#apply-form`}
                        className="flex-shrink-0 inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#0A1628] text-white hover:bg-[#C9A84C] hover:text-[#0A1628] transition"
                        aria-label={`${L('Apply', 'Postuler')}: ${fr ? o.name_fr : o.name_en} — ${o.level}`}>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>

          {groups.length === 0 && (
            <div className="text-center py-16 text-gray-600">
              <p className="text-lg font-semibold mb-2">{L('No programmes found', 'Aucun programme trouvé')}</p>
              <p className="text-sm">{L('Try adjusting your filters.', 'Essayez de modifier vos filtres.')}</p>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
