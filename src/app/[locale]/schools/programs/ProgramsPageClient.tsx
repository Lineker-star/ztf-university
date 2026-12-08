'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Clock, ArrowRight, Search, X } from 'lucide-react';

export interface ProgramCard {
  id: string;
  name_en: string;
  name_fr: string;
  level: string;
  duration: number | null;
  tuition: number | null;
  online: boolean;
  instituteKey: string;
  instituteCode: string;
  kind: 'higher_institute' | 'standalone_school' | 'vocational';
  school: string;
  field: string;
}

const levelBadge = (level: string) => {
  const l = level.toLowerCase();
  if (l.includes('msc') || l.includes('master')) return 'bg-purple-100 text-purple-800';
  if (l.includes('bsc') || l.includes('licence') || l.includes('bachelor')) return 'bg-blue-100 text-blue-800';
  if (l.includes('hnd') || l.includes('bts')) return 'bg-green-100 text-green-800';
  if (l.includes('vocational') || l.includes('certificate')) return 'bg-orange-100 text-orange-800';
  return 'bg-amber-100 text-amber-800';
};

export default function ProgramsPageClient({
  locale, programs, institutes, initialInstitute, initialMode, initialQuery,
}: {
  locale: string;
  programs: ProgramCard[];
  institutes: { key: string; label: string }[];
  initialInstitute: string;
  initialMode: 'all' | 'online' | 'campus';
  initialQuery: string;
}) {
  const fr = locale === 'fr';
  const [inst, setInst] = useState(institutes.some(i => i.key === initialInstitute) ? initialInstitute : 'all');
  const [mode, setMode] = useState(initialMode);
  const [level, setLevel] = useState('all');
  const [search, setSearch] = useState(initialQuery);
  const [sort, setSort] = useState<'default' | 'fee-asc' | 'fee-desc' | 'name'>('default');

  const levels = useMemo(() => Array.from(new Set(programs.map(p => p.level).filter(Boolean))).sort(), [programs]);
  const nf = new Intl.NumberFormat(fr ? 'fr-FR' : 'en-US');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = programs.filter(p => {
      if (inst !== 'all' && p.instituteKey !== inst) return false;
      if (mode === 'online' && !p.online) return false;
      if (mode === 'campus' && p.online) return false;
      if (level !== 'all' && p.level !== level) return false;
      if (q) return [p.name_en, p.name_fr, p.school, p.field].some(s => s.toLowerCase().includes(q));
      return true;
    });
    const fee = (p: ProgramCard) => p.tuition ?? Number.MAX_SAFE_INTEGER;
    if (sort === 'fee-asc') list.sort((a, b) => fee(a) - fee(b));
    if (sort === 'fee-desc') list.sort((a, b) => (b.tuition ?? -1) - (a.tuition ?? -1));
    if (sort === 'name') list.sort((a, b) => (fr ? a.name_fr : a.name_en).localeCompare(fr ? b.name_fr : b.name_en));
    return list;
  }, [programs, inst, mode, level, search, sort, fr]);

  const hasFilters = inst !== 'all' || mode !== 'all' || level !== 'all' || search;
  const selectCls = 'w-full border border-gray-300 rounded-xl px-3 py-2.5 text-sm bg-white focus:border-[#C9A84C] focus:ring-2 focus:ring-[#C9A84C]/30 outline-none';

  return (
    <>
      <nav aria-label={fr ? "Fil d'Ariane" : 'Breadcrumb'} className="bg-white border-b border-gray-100">
        <ol className="max-w-7xl mx-auto px-4 py-3 flex items-center gap-2 text-sm text-gray-600">
          <li><Link href={`/${locale}`} className="hover:text-[#8a6d27] transition">{fr ? 'Accueil' : 'Home'}</Link></li>
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
          <li><Link href={`/${locale}/schools`} className="hover:text-[#8a6d27] transition">{fr ? 'Écoles & Instituts' : 'Schools & Institutes'}</Link></li>
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
          <li aria-current="page" className="text-[#0A1628] font-semibold">{fr ? 'Programmes' : 'Programmes'}</li>
        </ol>
      </nav>

      <section className="py-10 sm:py-12 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <form role="search" onSubmit={e => e.preventDefault()}
            className="bg-white rounded-2xl p-4 sm:p-5 border border-gray-200 shadow-sm mb-6 grid gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="lg:col-span-2">
              <label htmlFor="prog-search" className="text-xs font-bold text-gray-600 uppercase block mb-1.5">{fr ? 'Rechercher' : 'Search'}</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" aria-hidden="true" />
                <input id="prog-search" value={search} onChange={e => setSearch(e.target.value)} type="search"
                  placeholder={fr ? 'Programme, école, filière…' : 'Programme, school, field…'} className={`${selectCls} pl-9`} />
              </div>
            </div>
            <div>
              <label htmlFor="prog-inst" className="text-xs font-bold text-gray-600 uppercase block mb-1.5">{fr ? 'Institut' : 'Institute'}</label>
              <select id="prog-inst" value={inst} onChange={e => setInst(e.target.value)} className={selectCls}>
                <option value="all">{fr ? 'Tous' : 'All'}</option>
                {institutes.map(i => <option key={i.key} value={i.key}>{i.label}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="prog-level" className="text-xs font-bold text-gray-600 uppercase block mb-1.5">{fr ? 'Diplôme' : 'Award'}</label>
              <select id="prog-level" value={level} onChange={e => setLevel(e.target.value)} className={selectCls}>
                <option value="all">{fr ? 'Tous' : 'All'}</option>
                {levels.map(l => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="prog-mode" className="text-xs font-bold text-gray-600 uppercase block mb-1.5">Mode</label>
                <select id="prog-mode" value={mode} onChange={e => setMode(e.target.value as typeof mode)} className={selectCls}>
                  <option value="all">{fr ? 'Tous' : 'All'}</option>
                  <option value="campus">{fr ? 'Présentiel' : 'On campus'}</option>
                  <option value="online">{fr ? 'En ligne' : 'Online'}</option>
                </select>
              </div>
              <div>
                <label htmlFor="prog-sort" className="text-xs font-bold text-gray-600 uppercase block mb-1.5">{fr ? 'Trier' : 'Sort'}</label>
                <select id="prog-sort" value={sort} onChange={e => setSort(e.target.value as typeof sort)} className={selectCls}>
                  <option value="default">{fr ? 'Défaut' : 'Default'}</option>
                  <option value="name">A–Z</option>
                  <option value="fee-asc">{fr ? 'Frais ↑' : 'Fee ↑'}</option>
                  <option value="fee-desc">{fr ? 'Frais ↓' : 'Fee ↓'}</option>
                </select>
              </div>
            </div>
          </form>

          <div className="flex items-center justify-between mb-5 gap-3">
            <p className="text-gray-700 text-sm" aria-live="polite">
              <strong>{filtered.length}</strong> {fr ? 'programme(s) trouvé(s)' : 'programme(s) found'}
            </p>
            {hasFilters && (
              <button type="button" onClick={() => { setInst('all'); setMode('all'); setLevel('all'); setSearch(''); }}
                className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-[#0A1628]">
                <X className="w-4 h-4" aria-hidden="true" /> {fr ? 'Réinitialiser' : 'Clear filters'}
              </button>
            )}
          </div>

          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map(p => (
              <li key={p.id} className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all flex flex-col">
                <div className="flex flex-wrap items-center gap-1.5 mb-2">
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#0A1628] text-white">{p.instituteCode}</span>
                  {p.level && <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${levelBadge(p.level)}`}>{p.level}</span>}
                  {p.online && <span className="text-[11px] bg-blue-50 text-blue-800 font-bold px-2 py-0.5 rounded-full">{fr ? 'En ligne' : 'Online'}</span>}
                </div>
                <h2 className="font-bold text-[#0A1628] font-heading text-base mb-1 leading-snug">{fr ? p.name_fr : p.name_en}</h2>
                <p className="text-[#8a6d27] text-xs font-semibold mb-3">{p.field || p.school}</p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-600 mb-4">
                  {p.duration && (
                    <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      {p.duration} {fr ? (p.duration > 1 ? 'ans' : 'an') : (p.duration > 1 ? 'years' : 'year')}
                    </span>
                  )}
                  <span className="font-bold text-[#0A1628]">
                    {p.tuition !== null ? `${nf.format(p.tuition)} FCFA${p.kind === 'vocational' ? '' : fr ? ' / an' : ' / yr'}` : (fr ? 'Frais : nous contacter' : 'Fees: contact us')}
                  </span>
                </div>
                <Link href={`/${locale}/admission/apply?program=${encodeURIComponent(p.name_en)}#apply-form`}
                  className="mt-auto w-full inline-flex items-center justify-center gap-2 bg-[#0A1628] text-white font-semibold py-2.5 rounded-xl hover:bg-[#C9A84C] hover:text-[#0A1628] transition text-sm">
                  {fr ? 'Postuler' : 'Apply Now'} <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  <span className="sr-only">: {fr ? p.name_fr : p.name_en}</span>
                </Link>
              </li>
            ))}
          </ul>

          {filtered.length === 0 && (
            <div className="text-center py-16 text-gray-600">
              <p className="text-lg font-semibold mb-2">{fr ? 'Aucun programme trouvé' : 'No programmes found'}</p>
              <p className="text-sm">{fr ? 'Essayez de modifier vos filtres.' : 'Try adjusting your filters.'}</p>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
