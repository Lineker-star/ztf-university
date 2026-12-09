'use client';
import { useMemo, useState } from 'react';
import { Search, Plus, Pencil, Copy, Trash2, Percent, Check, X, AlertCircle, LayoutGrid, List } from 'lucide-react';
import { LEVEL_BADGE, findLevel, levelAdminLabel } from '@/lib/cms/levels';
import Modal from '@/components/ui/Modal';
import { ConfirmModal } from '@/components/admin/ConfirmModal';
import { showToast } from '@/components/admin/Toast';
import { Badge, Button, Card, EmptyState, SelectField, TextArea, TextField, Toggle, fmtXaf } from '@/components/admin/ui';
import type { AcademicData, FeeLine, ProgramRow } from './types';
import { parseFeeLines, toNum } from './types';

type Db = { from: (t: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any

const EMPTY: Omit<ProgramRow, 'id'> = {
  institute_id: null, school_id: null, field_id: null, name_en: '', name_fr: '', level: 'HND', level_code: 'hnd', duration_years: 2,
  entry_requirement_en: '', entry_requirement_fr: '', description_en: '', description_fr: '',
  tuition_fee_xaf: null, registration_fee_xaf: null, other_fees_json: [], fee_notes_en: '', fee_notes_fr: '',
  is_online: false, is_active: true, is_featured: false, display_order: 0,
};

/** Usual entry level for each qualification (editable afterwards). */
const DEFAULT_ENTRY: Record<string, [string, string]> = {
  hnd: ['GCE A/L or BACC', 'GCE A/L ou BACC'],
  btech: ['HND / BTS (or equivalent) in a related field', 'BTS / HND (ou équivalent) dans un domaine connexe'],
  mtech: ["BTech / Licence Pro or another bachelor's degree in a related field", 'Licence Pro / BTech ou une autre licence dans un domaine connexe'],
  mba: ["A bachelor's degree (BTech / Licence Pro or equivalent); professional experience is an advantage", 'Une licence (Licence Pro / BTech ou équivalent) ; une expérience professionnelle est un atout'],
};

function FeeCell({ value, onSave, label }: { value: number | null; onSave: (v: number | null) => Promise<boolean>; label: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const shown = draft ?? (value === null ? '' : String(value));
  const commit = async () => {
    if (draft === null) return;
    const next = toNum(draft);
    if (next === value) { setDraft(null); return; }
    setState('saving');
    const ok = await onSave(next);
    setState(ok ? 'saved' : 'error');
    if (ok) { setDraft(null); setTimeout(() => setState('idle'), 1500); }
  };
  return (
    <div className="relative">
      <input inputMode="numeric" aria-label={label} value={shown} placeholder="—"
        onChange={e => setDraft(e.target.value)} onBlur={commit}
        onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { setDraft(null); (e.target as HTMLInputElement).blur(); } }}
        className={`w-28 border rounded-lg px-2 py-1.5 text-sm text-right tabular-nums outline-none focus:border-[#C9A84C] ${state === 'error' ? 'border-red-400 bg-red-50' : value === null ? 'border-amber-300 bg-amber-50' : 'border-gray-200'}`} />
      {state === 'saved' && <Check className="w-3.5 h-3.5 text-green-600 absolute -right-4 top-1/2 -translate-y-1/2" aria-label="Saved" />}
      {state === 'error' && <AlertCircle className="w-3.5 h-3.5 text-red-600 absolute -right-4 top-1/2 -translate-y-1/2" aria-label="Error" />}
    </div>
  );
}

export default function ProgramsPanel({ data, db, reload, afterSave }: { data: AcademicData; db: Db; reload: () => Promise<void>; afterSave: () => void }) {
  const [q, setQ] = useState('');
  const [inst, setInst] = useState('');
  const [school, setSchool] = useState('');
  const [level, setLevel] = useState('');
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<(Omit<ProgramRow, 'id'> & { id?: string }) | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<ProgramRow | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [view, setView] = useState<'matrix' | 'list'>('matrix');

  const instName = (id: string | null) => data.institutes.find(i => i.id === id)?.code_en || '—';
  const schoolName = (id: string | null) => data.schools.find(s => s.id === id)?.name_en || '';
  const fieldName = (id: string | null) => data.fields.find(f => f.id === id)?.name_en || '';
  const levelOf = (p: ProgramRow) => findLevel(data.levels, p.level_code);
  const levelLabel = (p: ProgramRow) => { const l = levelOf(p); return l ? levelAdminLabel(l) : p.level || '—'; };
  const levelChip = (p: ProgramRow) => LEVEL_BADGE[levelOf(p)?.color || 'gray'] || LEVEL_BADGE.gray;
  const levelCounts = useMemo(() => Object.fromEntries(data.levels.map(l => [l.code, data.programs.filter(p => p.level_code === l.code).length])), [data.levels, data.programs]);

  const filtered = data.programs.filter(p =>
    (!inst || p.institute_id === inst) && (!school || p.school_id === school) && (!level || p.level_code === level) &&
    (!onlyMissing || p.tuition_fee_xaf === null) &&
    (!q || `${p.name_en} ${p.name_fr} ${fieldName(p.field_id)}`.toLowerCase().includes(q.toLowerCase())));

  const missing = data.programs.filter(p => p.tuition_fee_xaf === null && p.is_active !== false).length;
  const allSelected = filtered.length > 0 && filtered.every(p => selected.has(p.id));

  const saveFee = async (p: ProgramRow, key: 'tuition_fee_xaf' | 'registration_fee_xaf', v: number | null) => {
    const { error } = await db.from('cms_programs').update({ [key]: v, updated_at: new Date().toISOString() }).eq('id', p.id);
    if (error) { showToast(`Could not save: ${error.message}`, 'error'); return false; }
    p[key] = v; // optimistic local update
    afterSave();
    return true;
  };

  const toggle = async (p: ProgramRow, key: 'is_active' | 'is_online' | 'is_featured') => {
    const { error } = await db.from('cms_programs').update({ [key]: !p[key] }).eq('id', p.id);
    if (error) showToast(error.message, 'error'); else { await reload(); afterSave(); }
  };

  const save = async () => {
    if (!editing) return;
    if (!editing.name_en.trim()) { showToast('The programme name (English) is required.', 'error'); return; }
    if (!editing.institute_id) { showToast('Choose the institute this programme belongs to.', 'error'); return; }
    if (!editing.level_code) { showToast('Choose the level (HND/BTS, BTech/Licence Pro, MTech/Master Pro, MBA…).', 'error'); return; }
    const dup = data.programs.find(x => x.id !== editing.id && x.level_code === editing.level_code && x.institute_id === editing.institute_id
      && (x.school_id || null) === (editing.school_id || null) && x.name_en.trim().toLowerCase() === editing.name_en.trim().toLowerCase());
    if (dup) { showToast('This specialty already exists at that level. Edit the existing one instead.', 'error'); return; }
    setSaving(true);
    const fees = parseFeeLines(editing.other_fees_json).filter(f => f.label_en.trim() && f.amount > 0);
    const lv = findLevel(data.levels, editing.level_code);
    const row = { ...editing, level: lv?.short_en || editing.level, name_fr: editing.name_fr || editing.name_en, other_fees_json: fees, updated_at: new Date().toISOString() };
    if (!data.levelsReady) delete (row as Partial<ProgramRow>).level_code; // column added by migration 006
    const { id, ...rest } = row;
    const res = id ? await db.from('cms_programs').update(rest).eq('id', id) : await db.from('cms_programs').insert(rest);
    setSaving(false);
    if (res.error) { showToast(`Could not save: ${res.error.message}`, 'error'); return; }
    showToast(id ? 'Programme updated.' : 'Programme added.');
    setEditing(null);
    await reload(); afterSave();
  };

  const remove = async () => {
    if (!deleting) return;
    const { error } = await db.from('cms_programs').delete().eq('id', deleting.id);
    setDeleting(null);
    if (error) showToast(error.message, 'error'); else { showToast('Programme deleted.'); await reload(); afterSave(); }
  };

  const schoolsFor = (instituteId: string | null) => data.schools.filter(s => s.institute_id === instituteId);
  const fieldsFor = (instituteId: string | null, schoolId: string | null) =>
    data.fields.filter(f => (schoolId ? f.school_id === schoolId : f.institute_id === instituteId || schoolsFor(instituteId).some(s => s.id === f.school_id)));

  const e = editing;
  const set = (patch: Partial<ProgramRow>) => setEditing(cur => (cur ? { ...cur, ...patch } : cur));
  const feeLines = e ? parseFeeLines(e.other_fees_json) : [];
  const setFeeLines = (lines: FeeLine[]) => set({ other_fees_json: lines });

  return (
    <>
      {missing > 0 && (
        <div className="flex items-center gap-3 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-3 mb-4 text-sm">
          <AlertCircle className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
          <span className="flex-1"><strong>{missing}</strong> active programme{missing > 1 ? 's have' : ' has'} no tuition fee yet. The website shows “Contact admissions” for these.</span>
          <Button variant="secondary" onClick={() => setOnlyMissing(true)}>Show them</Button>
        </div>
      )}

      <Card className="p-4 mb-4">
        <div className="grid gap-3 md:grid-cols-5">
          <label className="relative md:col-span-2">
            <span className="sr-only">Search programmes</span>
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input value={q} onChange={ev => setQ(ev.target.value)} placeholder="Search programmes or fields…"
              className="w-full border border-gray-300 rounded-lg pl-9 pr-3 py-2 text-sm focus:border-[#C9A84C] outline-none" />
          </label>
          <select aria-label="Filter by institute" value={inst} onChange={ev => { setInst(ev.target.value); setSchool(''); }} className="border border-gray-300 rounded-lg px-3 py-2 text-sm">
            <option value="">All institutes</option>
            {data.institutes.map(i => <option key={i.id} value={i.id}>{i.code_en} — {i.name_en}</option>)}
          </select>
          <select aria-label="Filter by school" value={school} onChange={ev => setSchool(ev.target.value)} className="border border-gray-300 rounded-lg px-3 py-2 text-sm">
            <option value="">All schools</option>
            {(inst ? schoolsFor(inst) : data.schools).map(s => <option key={s.id} value={s.id}>{s.name_en}</option>)}
          </select>
          <select aria-label="Filter by level" value={level} onChange={ev => setLevel(ev.target.value)} className="border border-gray-300 rounded-lg px-3 py-2 text-sm">
            <option value="">All levels</option>
            {data.levels.map(l => <option key={l.code} value={l.code}>{levelAdminLabel(l)} ({levelCounts[l.code] || 0})</option>)}
          </select>
        </div>
        <div role="radiogroup" aria-label="Level" className="flex flex-wrap gap-1.5 mt-3">
          {[{ code: '', label: 'All levels', n: data.programs.length }, ...data.levels.filter(l => levelCounts[l.code] || l.is_active).map(l => ({ code: l.code, label: levelAdminLabel(l), n: levelCounts[l.code] || 0 }))].map(o => (
            <button key={o.code || 'all'} type="button" role="radio" aria-checked={level === o.code} onClick={() => setLevel(o.code)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${level === o.code ? 'bg-[#0A1628] text-white border-[#0A1628]' : 'bg-white text-gray-700 border-gray-200 hover:border-[#C9A84C]'}`}>
              {o.label} <span className="opacity-60">{o.n}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3 mt-3">
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={onlyMissing} onChange={ev => setOnlyMissing(ev.target.checked)} className="accent-[#C9A84C]" /> Only programmes without a tuition fee
          </label>
          <span className="text-sm text-gray-500 ml-auto">{filtered.length} of {data.programs.length} programmes · {selected.size} selected</span>
          <div className="inline-flex rounded-lg border border-gray-200 p-0.5" role="group" aria-label="View">
            <button type="button" onClick={() => setView('matrix')} aria-pressed={view === 'matrix'} className={`px-2.5 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1 ${view === 'matrix' ? 'bg-[#0A1628] text-white' : 'text-gray-600'}`}><LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />By specialty</button>
            <button type="button" onClick={() => setView('list')} aria-pressed={view === 'list'} className={`px-2.5 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1 ${view === 'list' ? 'bg-[#0A1628] text-white' : 'text-gray-600'}`}><List className="w-3.5 h-3.5" aria-hidden="true" />List</button>
          </div>
          <Button variant="secondary" onClick={() => setBulkOpen(true)} disabled={filtered.length === 0}><Percent className="w-4 h-4" aria-hidden="true" />Bulk adjust fees</Button>
          <Button variant="gold" onClick={() => setEditing({ ...EMPTY, institute_id: inst || data.institutes[0]?.id || null, school_id: school || null })}>
            <Plus className="w-4 h-4" aria-hidden="true" />Add programme
          </Button>
        </div>
      </Card>

      {view === 'matrix' ? (
        <SpecialtyMatrix data={data} rows={filtered} db={db} reload={reload} afterSave={afterSave} saveFee={saveFee}
          onEdit={p => setEditing({ ...p, other_fees_json: parseFeeLines(p.other_fees_json) })} />
      ) : (
      <Card className="overflow-hidden">
        {filtered.length === 0 ? <EmptyState title="No programmes match these filters." /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600 text-xs uppercase tracking-wide">
                <tr>
                  <th className="p-3 w-8"><input type="checkbox" aria-label="Select all shown" checked={allSelected} className="accent-[#C9A84C]"
                    onChange={() => setSelected(prev => { const n = new Set(prev); filtered.forEach(p => (allSelected ? n.delete(p.id) : n.add(p.id))); return n; })} /></th>
                  <th className="p-3 text-left">Programme / specialty</th>
                  <th className="p-3 text-left">Level</th>
                  <th className="p-3 text-right">Tuition / year (XAF)</th>
                  <th className="p-3 text-right">Registration (XAF)</th>
                  <th className="p-3 text-center">Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map(p => (
                  <tr key={p.id} className={p.is_active === false ? 'bg-gray-50/70 text-gray-500' : 'hover:bg-gray-50/50'}>
                    <td className="p-3"><input type="checkbox" aria-label={`Select ${p.name_en}`} checked={selected.has(p.id)} className="accent-[#C9A84C]"
                      onChange={() => setSelected(prev => { const n = new Set(prev); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n; })} /></td>
                    <td className="p-3 min-w-[240px]">
                      <p className="font-semibold text-[#0A1628]">{p.name_en}</p>
                      <p className="text-xs text-gray-500">{[instName(p.institute_id), schoolName(p.school_id), fieldName(p.field_id)].filter(Boolean).join(' › ')}</p>
                      {parseFeeLines(p.other_fees_json).length > 0 && <p className="text-xs text-[#7a6228] mt-0.5">+ {parseFeeLines(p.other_fees_json).length} other fee(s)</p>}
                    </td>
                    <td className="p-3 whitespace-nowrap"><span className={`text-xs font-bold px-2 py-0.5 rounded-full ${levelChip(p)}`}>{levelLabel(p)}</span>{p.duration_years ? <span className="text-xs text-gray-500 ml-1">{p.duration_years} yr</span> : null}</td>
                    <td className="p-3"><div className="flex justify-end"><FeeCell label={`Tuition for ${p.name_en}`} value={p.tuition_fee_xaf} onSave={v => saveFee(p, 'tuition_fee_xaf', v)} /></div></td>
                    <td className="p-3"><div className="flex justify-end"><FeeCell label={`Registration for ${p.name_en}`} value={p.registration_fee_xaf} onSave={v => saveFee(p, 'registration_fee_xaf', v)} /></div></td>
                    <td className="p-3">
                      <div className="flex flex-wrap justify-center gap-1">
                        <button type="button" onClick={() => toggle(p, 'is_active')} title="Show / hide on the website">
                          <Badge tone={p.is_active === false ? 'gray' : 'green'}>{p.is_active === false ? 'Hidden' : 'Live'}</Badge>
                        </button>
                        <button type="button" onClick={() => toggle(p, 'is_online')} title="Toggle online delivery">
                          <Badge tone={p.is_online ? 'blue' : 'gray'}>{p.is_online ? 'Online' : 'On campus'}</Badge>
                        </button>
                      </div>
                    </td>
                    <td className="p-3">
                      <div className="flex justify-end gap-1">
                        <button type="button" onClick={() => setEditing({ ...p, other_fees_json: parseFeeLines(p.other_fees_json) })} className="p-2 rounded-lg hover:bg-gray-100 text-gray-600" aria-label={`Edit ${p.name_en}`}><Pencil className="w-4 h-4" /></button>
                        <button type="button" onClick={() => { const { id: _id, ...rest } = p; void _id; setEditing({ ...rest, level_code: '', level: '', tuition_fee_xaf: null, registration_fee_xaf: null, other_fees_json: [] }); }} className="p-2 rounded-lg hover:bg-gray-100 text-gray-600" aria-label={`Add another level of ${p.name_en}`} title="Add the same specialty at another level"><Copy className="w-4 h-4" /></button>
                        <button type="button" onClick={() => setDeleting(p)} className="p-2 rounded-lg hover:bg-red-50 text-red-600" aria-label={`Delete ${p.name_en}`}><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      )}
      <p className="text-xs text-gray-500 mt-2">Tip: click a fee, type the new amount and press Enter — it saves instantly. Leave it empty to show “Contact admissions”.</p>

      <Modal isOpen={!!e} onClose={() => setEditing(null)} title={e?.id ? 'Edit programme' : 'Add programme'} size="xl">
        {e && (
          <div className="space-y-5">
            <div className="grid md:grid-cols-2 gap-4">
              <TextField label="Name (English) *" value={e.name_en} onChange={v => set({ name_en: v })} />
              <TextField label="Nom (Français)" value={e.name_fr} onChange={v => set({ name_fr: v })} />
            </div>
            <div className="grid md:grid-cols-3 gap-4">
              <SelectField label="Institute *" value={e.institute_id} onChange={v => set({ institute_id: v || null, school_id: null, field_id: null })}
                options={[{ value: '', label: 'Select…' }, ...data.institutes.map(i => ({ value: i.id, label: `${i.code_en} — ${i.name_en}` }))]} />
              <SelectField label="School (optional)" value={e.school_id} onChange={v => set({ school_id: v || null, field_id: null })}
                options={[{ value: '', label: '— None —' }, ...schoolsFor(e.institute_id).map(s => ({ value: s.id, label: s.name_en }))]} />
              <SelectField label="Field / domain (optional)" value={e.field_id} onChange={v => set({ field_id: v || null })}
                options={[{ value: '', label: '— None —' }, ...fieldsFor(e.institute_id, e.school_id).map(f => ({ value: f.id, label: f.name_en }))]} />
            </div>
            <div className="grid md:grid-cols-4 gap-4">
              <SelectField label="Level *" value={e.level_code || ''} hint="Manage levels in the Levels tab"
                onChange={v => { const l = findLevel(data.levels, v); set({ level_code: v || null, level: l?.short_en || '', duration_years: e.id ? e.duration_years : l?.default_duration_years ?? e.duration_years }); }}
                options={[{ value: '', label: 'Select…' }, ...data.levels.map(l => ({ value: l.code, label: `${levelAdminLabel(l)} — ${l.name_en}` }))]} />
              <TextField label="Duration (years)" type="number" min={0} step="0.5" value={e.duration_years} onChange={v => set({ duration_years: v === '' ? null : Number(v) })} />
              <TextField label="Display order" type="number" value={e.display_order} onChange={v => set({ display_order: Number(v) || 0 })} />
            </div>

            <fieldset className="border border-gray-200 rounded-xl p-4">
              <legend className="px-2 text-sm font-bold text-[#0A1628]">Fees</legend>
              <div className="grid md:grid-cols-2 gap-4">
                <TextField label="Tuition fee per year (XAF)" inputMode="numeric" value={e.tuition_fee_xaf} onChange={v => set({ tuition_fee_xaf: toNum(v) })} hint="Leave empty if not yet fixed" />
                <TextField label="Registration fee (XAF)" inputMode="numeric" value={e.registration_fee_xaf} onChange={v => set({ registration_fee_xaf: toNum(v) })} />
              </div>
              <div className="mt-4">
                <p className="text-xs font-semibold text-gray-700 mb-2">Other fees (uniform, practicals, insurance, exam…)</p>
                <div className="space-y-2">
                  {feeLines.map((f, i) => (
                    <div key={i} className="grid grid-cols-12 gap-2 items-center">
                      <input aria-label="Fee label (English)" value={f.label_en} placeholder="Label (EN)" onChange={ev => setFeeLines(feeLines.map((x, j) => j === i ? { ...x, label_en: ev.target.value } : x))} className="col-span-4 border border-gray-300 rounded-lg px-2 py-1.5 text-sm" />
                      <input aria-label="Fee label (French)" value={f.label_fr} placeholder="Libellé (FR)" onChange={ev => setFeeLines(feeLines.map((x, j) => j === i ? { ...x, label_fr: ev.target.value } : x))} className="col-span-4 border border-gray-300 rounded-lg px-2 py-1.5 text-sm" />
                      <input aria-label="Amount in XAF" inputMode="numeric" value={f.amount || ''} placeholder="Amount" onChange={ev => setFeeLines(feeLines.map((x, j) => j === i ? { ...x, amount: toNum(ev.target.value) ?? 0 } : x))} className="col-span-3 border border-gray-300 rounded-lg px-2 py-1.5 text-sm text-right" />
                      <button type="button" onClick={() => setFeeLines(feeLines.filter((_, j) => j !== i))} className="col-span-1 p-1.5 text-red-600 hover:bg-red-50 rounded-lg" aria-label="Remove fee"><X className="w-4 h-4" /></button>
                    </div>
                  ))}
                </div>
                <Button variant="ghost" className="mt-2" onClick={() => setFeeLines([...feeLines, { label_en: '', label_fr: '', amount: 0 }])}><Plus className="w-4 h-4" />Add a fee line</Button>
              </div>
              <div className="grid md:grid-cols-2 gap-4 mt-3">
                <TextArea label="Fee notes (English)" rows={2} value={e.fee_notes_en} onChange={v => set({ fee_notes_en: v })} hint="e.g. payable in 3 instalments" />
                <TextArea label="Notes sur les frais (Français)" rows={2} value={e.fee_notes_fr} onChange={v => set({ fee_notes_fr: v })} />
              </div>
            </fieldset>

            <div className="grid md:grid-cols-2 gap-4">
              <TextArea label="Entry requirements (English)" value={e.entry_requirement_en} onChange={v => set({ entry_requirement_en: v })} />
              <TextArea label="Conditions d'admission (Français)" value={e.entry_requirement_fr} onChange={v => set({ entry_requirement_fr: v })} />
              <TextArea label="Description (English)" value={e.description_en} onChange={v => set({ description_en: v })} />
              <TextArea label="Description (Français)" value={e.description_fr} onChange={v => set({ description_fr: v })} />
            </div>
            <div className="flex flex-wrap gap-6">
              <Toggle label="Visible on website" checked={e.is_active !== false} onChange={v => set({ is_active: v })} />
              <Toggle label="Available online" checked={!!e.is_online} onChange={v => set({ is_online: v })} />
              <Toggle label="Featured" checked={!!e.is_featured} onChange={v => set({ is_featured: v })} />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
              <Button variant="gold" onClick={save} loading={saving}>Save programme</Button>
            </div>
          </div>
        )}
      </Modal>

      <BulkAdjust open={bulkOpen} onClose={() => setBulkOpen(false)} targets={selected.size ? data.programs.filter(p => selected.has(p.id)) : filtered}
        scopeLabel={selected.size ? `${selected.size} selected programme(s)` : `all ${filtered.length} programme(s) currently shown`}
        db={db} done={async () => { setBulkOpen(false); setSelected(new Set()); await reload(); afterSave(); }} />

      <ConfirmModal open={!!deleting} title="Delete programme" message={`Delete “${deleting?.name_en}”? It will disappear from the website. To hide it temporarily, use the Live/Hidden switch instead.`}
        onConfirm={remove} onCancel={() => setDeleting(null)} />
    </>
  );
}

function BulkAdjust({ open, onClose, targets, scopeLabel, db, done }: {
  open: boolean; onClose: () => void; targets: ProgramRow[]; scopeLabel: string; db: Db; done: () => Promise<void>;
}) {
  const [field, setField] = useState<'tuition_fee_xaf' | 'registration_fee_xaf'>('tuition_fee_xaf');
  const [mode, setMode] = useState<'percent' | 'add' | 'set'>('percent');
  const [amount, setAmount] = useState('');
  const [round, setRound] = useState('500');
  const [busy, setBusy] = useState(false);

  const value = Number(amount.replace(/[\s,]/g, ''));
  const valid = amount.trim() !== '' && Number.isFinite(value);
  const step = Number(round) || 1;
  const calc = (cur: number | null): number | null => {
    if (!valid) return cur;
    if (mode === 'set') return Math.max(0, Math.round(value / step) * step);
    if (cur === null) return null; // never invent a fee where none is published
    const next = mode === 'percent' ? cur * (1 + value / 100) : cur + value;
    return Math.max(0, Math.round(next / step) * step);
  };
  const changes = targets.map(p => ({ p, before: p[field], after: calc(p[field]) })).filter(c => c.after !== c.before);

  const apply = async () => {
    setBusy(true);
    let failed = 0;
    const now = new Date().toISOString();
    for (let i = 0; i < changes.length; i += 10) {
      const batch = changes.slice(i, i + 10);
      const results = await Promise.all(batch.map(c => db.from('cms_programs').update({ [field]: c.after, updated_at: now }).eq('id', c.p.id)));
      failed += results.filter((r: { error: unknown }) => r.error).length;
    }
    setBusy(false);
    showToast(failed ? `${changes.length - failed} updated, ${failed} failed.` : `${changes.length} fee(s) updated.`, failed ? 'warning' : 'success');
    await done();
  };

  return (
    <Modal isOpen={open} onClose={onClose} title="Bulk adjust fees" size="lg">
      <div className="space-y-4">
        <p className="text-sm text-gray-600">Applies to <strong>{scopeLabel}</strong>. Tick rows in the table first to target specific programmes.</p>
        <div className="grid sm:grid-cols-2 gap-4">
          <SelectField label="Fee to change" value={field} onChange={v => setField(v as typeof field)}
            options={[{ value: 'tuition_fee_xaf', label: 'Tuition fee' }, { value: 'registration_fee_xaf', label: 'Registration fee' }]} />
          <SelectField label="Adjustment" value={mode} onChange={v => setMode(v as typeof mode)}
            options={[{ value: 'percent', label: 'Increase / decrease by %' }, { value: 'add', label: 'Add / subtract an amount' }, { value: 'set', label: 'Set the same amount for all' }]} />
          <TextField label={mode === 'percent' ? 'Percentage (use - to decrease)' : 'Amount in XAF (use - to subtract)'} value={amount} onChange={setAmount} inputMode="decimal" placeholder={mode === 'percent' ? 'e.g. 10 or -5' : 'e.g. 25000'} />
          <SelectField label="Round to nearest" value={round} onChange={setRound}
            options={[{ value: '1', label: 'No rounding' }, { value: '500', label: '500 XAF' }, { value: '1000', label: '1,000 XAF' }, { value: '5000', label: '5,000 XAF' }]} />
        </div>
        {mode !== 'set' && <p className="text-xs text-gray-500">Programmes without a fee are left unchanged.</p>}
        <div className="border border-gray-200 rounded-xl max-h-64 overflow-y-auto">
          {changes.length === 0 ? <p className="p-4 text-sm text-gray-500">{valid ? 'Nothing would change.' : 'Enter a value to preview the changes.'}</p> : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs text-gray-600 sticky top-0"><tr><th className="p-2 text-left">Programme</th><th className="p-2 text-right">Now</th><th className="p-2 text-right">New</th></tr></thead>
              <tbody className="divide-y divide-gray-100">
                {changes.map(c => (
                  <tr key={c.p.id}><td className="p-2">{c.p.name_en}</td><td className="p-2 text-right tabular-nums text-gray-500">{fmtXaf(c.before)}</td><td className="p-2 text-right tabular-nums font-semibold">{fmtXaf(c.after)}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="gold" onClick={apply} loading={busy} disabled={changes.length === 0}>Apply to {changes.length} programme(s)</Button>
        </div>
      </div>
    </Modal>
  );
}

/**
 * Matrix view: one row per specialty, one column per level (HND/BTS, BTech/Licence Pro,
 * MTech/Master Pro, MBA…). Each cell holds that level's tuition, or "+ Add" when the
 * specialty is not offered at that level.
 */
function SpecialtyMatrix({ data, rows, db, reload, afterSave, saveFee, onEdit }: {
  data: AcademicData; rows: ProgramRow[]; db: Db; reload: () => Promise<void>; afterSave: () => void;
  saveFee: (p: ProgramRow, key: 'tuition_fee_xaf' | 'registration_fee_xaf', v: number | null) => Promise<boolean>;
  onEdit: (p: ProgramRow) => void;
}) {
  const [adding, setAdding] = useState<string | null>(null);
  const [removing, setRemoving] = useState<ProgramRow | null>(null);
  const keyOf = (p: ProgramRow) => [p.institute_id, p.school_id || '', p.field_id || '', p.name_en.trim().toLowerCase()].join('|');

  // Columns: levels in use within the current rows, plus active higher-education levels for the institutes shown.
  const usedCodes = new Set(rows.map(p => p.level_code).filter(Boolean) as string[]);
  const columns = data.levels.filter(l => usedCodes.has(l.code) || (l.is_active && ['hnd', 'btech', 'mtech', 'mba'].includes(l.code) && rows.some(r => data.institutes.find(i => i.id === r.institute_id)?.kind !== 'vocational')));

  // Group every programme (not only filtered rows) so cells show all levels of a matching specialty.
  const groups = new Map<string, { key: string; first: ProgramRow; byLevel: Map<string, ProgramRow> }>();
  for (const p of rows) {
    const k = keyOf(p);
    if (!groups.has(k)) groups.set(k, { key: k, first: p, byLevel: new Map() });
  }
  for (const p of data.programs) {
    const g = groups.get(keyOf(p));
    if (g && p.level_code && !g.byLevel.has(p.level_code)) g.byLevel.set(p.level_code, p);
  }
  const byInstitute = data.institutes
    .map(i => ({ inst: i, items: [...groups.values()].filter(g => g.first.institute_id === i.id) }))
    .filter(x => x.items.length);
  const where = (p: ProgramRow) => [data.schools.find(s => s.id === p.school_id)?.name_en, data.fields.find(f => f.id === p.field_id)?.name_en].filter(Boolean).join(' › ');

  const addLevel = async (base: ProgramRow, code: string) => {
    if (!data.levelsReady) { showToast('Run the database update (migration 006) first.', 'error'); return; }
    const lv = findLevel(data.levels, code);
    setAdding(`${keyOf(base)}:${code}`);
    const { id: _id, ...rest } = base; void _id;
    const row = {
      ...rest, level_code: code, level: lv?.short_en || code, duration_years: lv?.default_duration_years ?? base.duration_years,
      tuition_fee_xaf: null, registration_fee_xaf: null, other_fees_json: [], fee_notes_en: '', fee_notes_fr: '',
      entry_requirement_en: DEFAULT_ENTRY[code]?.[0] ?? '', entry_requirement_fr: DEFAULT_ENTRY[code]?.[1] ?? '', is_featured: false, updated_at: new Date().toISOString(),
    };
    delete (row as Record<string, unknown>).created_at;
    const { error } = await db.from('cms_programs').insert(row);
    setAdding(null);
    if (error) showToast(`Could not add: ${error.message}`, 'error');
    else { showToast(`${base.name_en} — ${lv ? levelAdminLabel(lv) : code} added. Enter its fee.`); await reload(); afterSave(); }
  };

  const removeLevel = async () => {
    if (!removing) return;
    const { error } = await db.from('cms_programs').delete().eq('id', removing.id);
    setRemoving(null);
    if (error) showToast(error.message, 'error'); else { showToast('Level removed from this specialty.'); await reload(); afterSave(); }
  };

  if (!groups.size) return <Card><EmptyState title="No programmes match these filters." /></Card>;

  return (
    <div className="space-y-5">
      {byInstitute.map(({ inst, items }) => (
        <Card key={inst.id} className="overflow-hidden">
          <div className="px-4 py-3 bg-[#0A1628] text-white flex items-center justify-between">
            <p className="font-bold text-sm">{inst.code_en} — {inst.name_en}</p>
            <span className="text-xs text-white/70">{items.length} specialt{items.length > 1 ? 'ies' : 'y'}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600 text-xs uppercase tracking-wide">
                <tr>
                  <th className="p-3 text-left min-w-[220px]">Specialty</th>
                  {columns.map(l => (
                    <th key={l.code} className="p-3 text-center whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded-full normal-case text-[11px] font-bold ${LEVEL_BADGE[l.color] || LEVEL_BADGE.gray}`}>{levelAdminLabel(l)}</span>
                      <span className="block normal-case font-normal text-[10px] text-gray-400 mt-1">tuition / {l.fee_period === 'programme' ? 'programme' : 'year'} (XAF)</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {items.map(g => (
                  <tr key={g.key} className="hover:bg-gray-50/50">
                    <td className="p-3 align-top">
                      <p className="font-semibold text-[#0A1628]">{g.first.name_en}</p>
                      <p className="text-xs text-gray-500">{where(g.first) || '—'}</p>
                    </td>
                    {columns.map(l => {
                      const p = g.byLevel.get(l.code);
                      const busy = adding === `${g.key}:${l.code}`;
                      return (
                        <td key={l.code} className="p-2 align-top text-center">
                          {p ? (
                            <div className={`inline-flex flex-col items-center gap-1 ${p.is_active === false ? 'opacity-50' : ''}`}>
                              <FeeCell label={`${l.short_en} tuition for ${p.name_en}`} value={p.tuition_fee_xaf} onSave={v => saveFee(p, 'tuition_fee_xaf', v)} />
                              <div className="flex items-center gap-1 text-[11px] text-gray-500">
                                {p.duration_years ? <span>{p.duration_years} yr</span> : null}
                                {p.is_active === false && <span className="text-gray-600 font-semibold">hidden</span>}
                                <button type="button" onClick={() => onEdit(p)} className="p-1 rounded hover:bg-gray-100" aria-label={`Edit ${p.name_en} ${l.short_en}`} title="Edit details, registration & other fees"><Pencil className="w-3 h-3" /></button>
                                <button type="button" onClick={() => setRemoving(p)} className="p-1 rounded hover:bg-red-50 text-red-600" aria-label={`Remove ${l.short_en} from ${p.name_en}`} title="Remove this level"><X className="w-3 h-3" /></button>
                              </div>
                            </div>
                          ) : (
                            <button type="button" onClick={() => addLevel(g.first, l.code)} disabled={busy || !data.levelsReady}
                              className="text-xs font-semibold text-gray-400 hover:text-[#0A1628] border border-dashed border-gray-300 hover:border-[#C9A84C] rounded-lg px-3 py-1.5 disabled:opacity-40"
                              aria-label={`Offer ${g.first.name_en} at ${l.short_en} level`}>
                              {busy ? '…' : <><Plus className="w-3 h-3 inline -mt-0.5" aria-hidden="true" /> Add</>}
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ))}
      <p className="text-xs text-gray-500">Amber cells have no fee yet (the website shows “Contact us”). “+ Add” offers the specialty at that level; “×” removes that level only.</p>
      <ConfirmModal open={!!removing} title="Remove level"
        message={`Remove ${removing ? levelAdminLabel(findLevel(data.levels, removing.level_code) || { short_en: removing.level || '', short_fr: '' }) : ''} from “${removing?.name_en}”? Its fees for that level will be deleted. Other levels stay.`}
        onConfirm={removeLevel} onCancel={() => setRemoving(null)} />
    </div>
  );
}
