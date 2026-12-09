'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { showToast } from '@/components/admin/Toast';
import { loadSettings, saveSettings } from '@/lib/admin/useTable';
import { JOB_STATUSES, positionLabel } from '@/lib/jobs';
import {
  Briefcase, Clock, Download, Eye, FileSpreadsheet, FileText, Loader2, RefreshCw, Search, Settings2, Trash2, X, ExternalLink, Mail, Phone, AlertTriangle,
} from 'lucide-react';

type JobApp = {
  id: string; reference: string; created_at: string; position_type: string; full_name: string; email: string; phone: string;
  whatsapp: string | null; gender: string | null; date_of_birth: string | null; nationality: string | null; city: string | null;
  country: string | null; address: string | null; highest_qualification: string; qualification_field: string | null;
  institution: string | null; domain_of_expertise: string; subjects: string | null; years_experience: number | null;
  teaching_experience: string | null; relevant_experience: string; publications: string | null; languages: string | null;
  availability: string | null; preferred_institute: string | null; expected_start: string | null; linkedin_url: string | null;
  other_info: string | null; letter_text: string | null; id_card_path: string | null; cv_path: string | null;
  certificate_path: string | null; letter_path: string | null; status: string; admin_notes: string | null;
  reviewed_at: string | null; completed_at: string | null; locale: string | null;
};
type Doc = { key: string; label: string; url: string; download: string; name: string; pdf: boolean };

const NOTIFY_STATUSES = new Set(['reviewing', 'shortlisted', 'interview', 'hired', 'rejected']);
const STATUS = Object.fromEntries(JOB_STATUSES.map(s => [s.key, s]));
const SETTING_KEYS = ['jobs_open', 'jobs_external_url', 'jobs_external_label', 'jobs_notify_email', 'jobs_intro_en', 'jobs_intro_fr'];
const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '');

/** All candidate fields, in the order they are exported and shown. */
const COLUMNS: [keyof JobApp | 'documents', string][] = [
  ['reference', 'Reference'], ['created_at', 'Submitted'], ['position_type', 'Position'], ['status', 'Status'],
  ['full_name', 'Full name'], ['email', 'Email'], ['phone', 'Phone'], ['whatsapp', 'WhatsApp'], ['gender', 'Gender'],
  ['date_of_birth', 'Date of birth'], ['nationality', 'Nationality'], ['city', 'City'], ['country', 'Country'],
  ['highest_qualification', 'Highest qualification'], ['qualification_field', 'Field of qualification'], ['institution', 'Awarding institution'],
  ['domain_of_expertise', 'Domain of expertise'], ['subjects', 'Courses can teach'], ['years_experience', 'Years of experience'],
  ['relevant_experience', 'Relevant experience'], ['teaching_experience', 'Teaching experience'], ['publications', 'Publications'],
  ['languages', 'Languages'], ['availability', 'Availability'], ['preferred_institute', 'Preferred institute'],
  ['expected_start', 'Available from'], ['linkedin_url', 'Online profile'], ['other_info', 'Other information'],
  ['letter_text', 'Letter to the Rector (text)'], ['documents', 'Documents uploaded'], ['admin_notes', 'Admin notes'],
];

function cell(a: JobApp, k: keyof JobApp | 'documents'): string {
  if (k === 'documents') return [a.id_card_path && 'ID card', a.cv_path && 'CV', a.certificate_path && 'Certificate', a.letter_path && 'Letter (scan)'].filter(Boolean).join(', ');
  if (k === 'position_type') return positionLabel(a.position_type);
  if (k === 'status') return STATUS[a.status]?.en || a.status;
  if (k === 'created_at') return fmtDate(a.created_at);
  const v = a[k];
  return v == null ? '' : String(v);
}

export default function CareersAdminPage() {
  const [apps, setApps] = useState<JobApp[]>([]);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [search, setSearch] = useState('');
  const [fStatus, setFStatus] = useState('all');
  const [fType, setFType] = useState('all');
  const [selected, setSelected] = useState<JobApp | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [showSettings, setShowSettings] = useState(false);
  const closeDetail = useCallback(() => setSelected(null), []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { createClientClient } = await import('@/lib/supabase/client');
      const { data, error } = await createClientClient().from('job_applications').select('*').order('created_at', { ascending: false });
      setMissing(Boolean(error && /does not exist|schema cache/i.test(error.message)));
      setApps((data as JobApp[]) || []);
    } finally { setLoading(false); }
  }, []);
  useEffect(() => {
    void load(); // eslint-disable-line react-hooks/set-state-in-effect
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);

  const filtered = useMemo(() => apps.filter(a => {
    if (fStatus !== 'all' && a.status !== fStatus) return false;
    if (fType !== 'all' && a.position_type !== fType) return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return [a.full_name, a.email, a.reference, a.domain_of_expertise, a.phone, a.subjects, a.highest_qualification]
      .some(v => (v || '').toLowerCase().includes(q));
  }), [apps, fStatus, fType, search]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: apps.length, part_time: 0, full_time: 0 };
    for (const a of apps) { c[a.status] = (c[a.status] || 0) + 1; c[a.position_type] = (c[a.position_type] || 0) + 1; }
    return c;
  }, [apps]);

  const exportList = () => (checked.size ? apps.filter(a => checked.has(a.id)) : filtered);
  const stamp = () => new Date().toISOString().slice(0, 10);

  async function exportExcel() {
    const XLSX = await import('xlsx');
    const rows = exportList().map((a, i) => ({ 'No.': i + 1, ...Object.fromEntries(COLUMNS.map(([k, label]) => [label, cell(a, k)])) }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{ wch: 5 }, ...COLUMNS.map(([k]) => ({ wch: ['relevant_experience', 'teaching_experience', 'letter_text', 'other_info', 'publications'].includes(k) ? 50 : 20 }))];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Lecturer applicants');
    XLSX.writeFile(wb, `ZTF_Lecturer_Applicants_${stamp()}.xlsx`);
  }

  function exportCsv() {
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const lines = [['No.', ...COLUMNS.map(c => c[1])].map(esc).join(','),
      ...exportList().map((a, i) => [String(i + 1), ...COLUMNS.map(([k]) => cell(a, k))].map(esc).join(','))];
    const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = Object.assign(document.createElement('a'), { href: url, download: `ZTF_Lecturer_Applicants_${stamp()}.csv` });
    link.click();
    URL.revokeObjectURL(url);
  }

  async function exportPdf() {
    const { default: jsPDF } = await import('jspdf');
    const { default: autoTable } = await import('jspdf-autotable');
    const list = exportList();
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    doc.setFillColor(10, 22, 40); doc.rect(0, 0, 297, 22, 'F');
    doc.setTextColor(201, 168, 76); doc.setFontSize(15); doc.setFont('helvetica', 'bold');
    doc.text('ZTF UNIVERSITY INSTITUTE — LECTURER APPLICANTS', 148, 10, { align: 'center' });
    doc.setFontSize(9); doc.setTextColor(255, 255, 255);
    doc.text(`Generated ${fmtDate(new Date().toISOString())} · ${list.length} applicant(s)`, 148, 17, { align: 'center' });
    autoTable(doc, {
      startY: 27,
      head: [['#', 'Reference', 'Name', 'Position', 'Qualification', 'Domain of expertise', 'Years', 'Phone', 'Email', 'Status', 'Date']],
      body: list.map((a, i) => [i + 1, a.reference, a.full_name, positionLabel(a.position_type), a.highest_qualification, a.domain_of_expertise,
        a.years_experience ?? '', a.phone, a.email, STATUS[a.status]?.en || a.status, fmtDate(a.created_at)]),
      headStyles: { fillColor: [10, 22, 40], textColor: [201, 168, 76], fontSize: 8 }, bodyStyles: { fontSize: 7 },
      alternateRowStyles: { fillColor: [245, 245, 245] }, margin: { left: 8, right: 8 },
    });
    doc.save(`ZTF_Lecturer_Applicants_${stamp()}.pdf`);
  }

  const allChecked = filtered.length > 0 && filtered.every(a => checked.has(a.id));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><Briefcase className="w-6 h-6 text-[#C9A84C]" />Careers — lecturer applications</h1>
          <p className="text-sm text-gray-500">Part-time and full-time lecturer candidates from the public Careers page.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setShowSettings(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium hover:bg-gray-50"><Settings2 className="w-4 h-4" />Settings</button>
          <button onClick={load} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium hover:bg-gray-50"><RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />Refresh</button>
        </div>
      </div>

      {missing && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">The job_applications table does not exist yet. Run migration 011 (supabase/migrations/011_job_applications.sql).</div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
        {[{ key: 'all', en: 'All', color: 'bg-gray-100 text-gray-800' }, ...JOB_STATUSES].map(s => (
          <button key={s.key} onClick={() => setFStatus(s.key)}
            className={`rounded-xl border p-3 text-left transition ${fStatus === s.key ? 'border-[#C9A84C] ring-2 ring-[#C9A84C]/30 bg-white' : 'border-gray-200 bg-white hover:border-gray-300'}`}>
            <span className="block text-2xl font-bold text-gray-900">{counts[s.key] || 0}</span>
            <span className={`inline-block mt-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${s.color}`}>{s.en}</span>
          </button>
        ))}
        <div className="rounded-xl border border-gray-200 bg-white p-3 col-span-2 sm:col-span-4 lg:col-span-1 text-xs text-gray-600 flex lg:flex-col justify-around gap-1">
          <span><Clock className="inline w-3.5 h-3.5" /> Part-time: <b>{counts.part_time}</b></span>
          <span><Briefcase className="inline w-3.5 h-3.5" /> Full-time: <b>{counts.full_time}</b></span>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-2 lg:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, email, reference, expertise…"
            className="w-full rounded-lg border border-gray-300 pl-9 pr-3 py-2 text-sm focus:border-[#C9A84C] focus:outline-none" />
        </div>
        <select value={fType} onChange={e => setFType(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm bg-white">
          <option value="all">All positions</option><option value="part_time">Part-time lecturer</option><option value="full_time">Full-time lecturer</option>
        </select>
        <div className="flex gap-2 flex-wrap">
          <button onClick={exportExcel} className="inline-flex items-center gap-1.5 rounded-lg bg-green-600 px-3 py-2 text-sm font-semibold text-white hover:bg-green-700"><FileSpreadsheet className="w-4 h-4" />Excel</button>
          <button onClick={exportCsv} className="inline-flex items-center gap-1.5 rounded-lg bg-gray-700 px-3 py-2 text-sm font-semibold text-white hover:bg-gray-800"><Download className="w-4 h-4" />CSV</button>
          <button onClick={exportPdf} className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white hover:bg-red-700"><FileText className="w-4 h-4" />PDF</button>
        </div>
      </div>
      <p className="text-xs text-gray-500 -mt-2">Exports {checked.size ? `the ${checked.size} selected applicant(s)` : `the ${filtered.length} applicant(s) shown`}, with every field of the form.</p>

      {loading && !apps.length ? (
        <div className="py-16 text-center text-gray-500"><Loader2 className="w-6 h-6 animate-spin mx-auto" /></div>
      ) : !filtered.length ? (
        <div className="py-16 text-center text-gray-500 rounded-xl border border-dashed border-gray-300 bg-white">No applications match.</div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto rounded-xl border border-gray-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
                <tr>
                  <th className="p-3 w-8"><input type="checkbox" checked={allChecked} onChange={() => setChecked(allChecked ? new Set() : new Set(filtered.map(a => a.id)))} aria-label="Select all" /></th>
                  <th className="p-3">Candidate</th><th className="p-3">Position</th><th className="p-3">Expertise</th>
                  <th className="p-3">Qualification</th><th className="p-3">Exp.</th><th className="p-3">Docs</th><th className="p-3">Status</th><th className="p-3">Date</th><th className="p-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map(a => (
                  <tr key={a.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => setSelected(a)}>
                    <td className="p-3" onClick={e => e.stopPropagation()}>
                      <input type="checkbox" checked={checked.has(a.id)} aria-label={`Select ${a.full_name}`}
                        onChange={() => setChecked(s => { const n = new Set(s); if (n.has(a.id)) n.delete(a.id); else n.add(a.id); return n; })} />
                    </td>
                    <td className="p-3"><span className="font-semibold text-gray-900 block">{a.full_name}{isSpam(a) && <SpamTag />}</span><span className="text-xs text-gray-500">{a.reference} · {a.email}</span></td>
                    <td className="p-3 whitespace-nowrap">{a.position_type === 'full_time' ? 'Full-time' : 'Part-time'}</td>
                    <td className="p-3 max-w-[14rem] truncate" title={a.domain_of_expertise}>{a.domain_of_expertise}</td>
                    <td className="p-3">{a.highest_qualification}</td>
                    <td className="p-3">{a.years_experience ?? '—'}</td>
                    <td className="p-3"><DocBadge a={a} /></td>
                    <td className="p-3"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS[a.status]?.color}`}>{STATUS[a.status]?.en || a.status}</span></td>
                    <td className="p-3 whitespace-nowrap text-gray-500">{fmtDate(a.created_at)}</td>
                    <td className="p-3"><Eye className="w-4 h-4 text-gray-400" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Mobile cards */}
          <ul className="md:hidden space-y-2">
            {filtered.map(a => (
              <li key={a.id}>
                <button onClick={() => setSelected(a)} className="w-full text-left rounded-xl border border-gray-200 bg-white p-4 active:bg-gray-50">
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0">
                      <span className="block font-semibold text-gray-900 truncate">{a.full_name}{isSpam(a) && <SpamTag />}</span>
                      <span className="block text-xs text-gray-500">{a.reference} · {fmtDate(a.created_at)}</span>
                    </span>
                    <span className={`flex-shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS[a.status]?.color}`}>{STATUS[a.status]?.en}</span>
                  </div>
                  <p className="mt-2 text-sm text-gray-700 line-clamp-1">{a.position_type === 'full_time' ? 'Full-time' : 'Part-time'} · {a.domain_of_expertise}</p>
                  <div className="mt-2"><DocBadge a={a} /></div>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {selected && <Detail app={selected} onClose={closeDetail} onSaved={load} />}
      {showSettings && <SettingsDialog onClose={() => setShowSettings(false)} />}
    </div>
  );
}

const isSpam = (a: JobApp) => (a.admin_notes || '').startsWith('Possible spam');
function SpamTag() {
  return <span className="ml-1.5 align-middle rounded bg-gray-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-gray-600" title="Flagged by the anti-spam check — open to review">possible spam</span>;
}

function DocBadge({ a }: { a: JobApp }) {
  const n = [a.id_card_path, a.cv_path, a.certificate_path, a.letter_path || (a.letter_text ? 'text' : null)].filter(Boolean).length;
  const incomplete = !a.completed_at;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${n >= 4 && !incomplete ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-700'}`}>
      {incomplete && <AlertTriangle className="w-3 h-3" />}{n}/4
    </span>
  );
}

function Row({ label, value, pre }: { label: string; value?: string | number | null; pre?: boolean }) {
  if (value == null || value === '') return null;
  return (
    <div className="py-2 border-b border-gray-100 last:border-0 sm:grid sm:grid-cols-3 sm:gap-3">
      <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</dt>
      <dd className={`sm:col-span-2 text-sm text-gray-900 ${pre ? 'whitespace-pre-wrap' : ''} break-words`}>{String(value)}</dd>
    </div>
  );
}

function Detail({ app, onClose, onSaved }: { app: JobApp; onClose: () => void; onSaved: () => Promise<void> }) {
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [status, setStatus] = useState(app.status);
  const [notes, setNotes] = useState(app.admin_notes || '');
  const [saving, setSaving] = useState(false);
  const [notify, setNotify] = useState(true);
  const [notifyMsg, setNotifyMsg] = useState('');
  const canNotify = status !== app.status && NOTIFY_STATUSES.has(status);

  useEffect(() => {
    let live = true;
    fetch(`/api/admin/careers/${app.id}/documents`).then(r => r.json()).then(j => { if (live) setDocs(j.documents || []); }).catch(() => live && setDocs([]));
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => { live = false; document.removeEventListener('keydown', onKey); };
  }, [app.id, onClose]);

  async function save() {
    setSaving(true);
    try {
      const { createClientClient } = await import('@/lib/supabase/client');
      const { error } = await createClientClient().from('job_applications')
        .update({ status, admin_notes: notes, reviewed_at: new Date().toISOString() }).eq('id', app.id);
      if (error) showToast(`Could not save: ${error.message}`, 'error');
      else {
        if (canNotify && notify) {
          const r = await fetch(`/api/admin/careers/${app.id}/notify`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status, message: notifyMsg }) });
          const j = await r.json().catch(() => ({}));
          showToast(r.ok ? 'Saved and the candidate was emailed.' : `Saved, but the email failed: ${j.error || 'unknown error'}`, r.ok ? 'success' : 'warning');
        } else showToast('Application updated.');
        await onSaved(); onClose();
      }
    } finally { setSaving(false); }
  }

  async function remove() {
    if (!window.confirm(`Delete the application of ${app.full_name} and its documents? This cannot be undone.`)) return;
    const { createClientClient } = await import('@/lib/supabase/client');
    const db = createClientClient();
    const paths = [app.id_card_path, app.cv_path, app.certificate_path, app.letter_path].filter(Boolean) as string[];
    if (paths.length) await db.storage.from('job-documents').remove(paths);
    const { error } = await db.from('job_applications').delete().eq('id', app.id);
    if (error) showToast(`Could not delete: ${error.message}`, 'error');
    else { showToast('Application deleted.'); await onSaved(); onClose(); }
  }

  function printLetter() {
    const w = window.open('', '_blank');
    if (!w) return;
    const esc = (s: string) => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!));
    w.document.write(`<!doctype html><title>${esc(app.reference)}</title><body style="font-family:Georgia,serif;max-width:700px;margin:40px auto;line-height:1.6">
      <p><b>${esc(app.full_name)}</b><br>${esc(app.email)} · ${esc(app.phone)}</p><p>${esc(fmtDate(app.created_at))}</p>
      <p>To the Rector, ZTF University Institute</p><div style="white-space:pre-wrap">${esc(app.letter_text || '')}</div></body>`);
    w.document.close(); w.print();
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose} role="dialog" aria-modal="true" aria-label={`Application of ${app.full_name}`}>
      <div className="h-full w-full max-w-2xl overflow-y-auto bg-white shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b bg-white p-4 sm:p-5">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-gray-900 truncate">{app.full_name}</h2>
            <p className="text-xs text-gray-500">{app.reference} · {positionLabel(app.position_type)} · {fmtDate(app.created_at)}</p>
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              <a href={`mailto:${app.email}`} className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-1 hover:bg-gray-200"><Mail className="w-3 h-3" />{app.email}</a>
              <a href={`tel:${app.phone}`} className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-1 hover:bg-gray-200"><Phone className="w-3 h-3" />{app.phone}</a>
              {(app.whatsapp || app.phone).replace(/\D/g, '').length >= 8 && (
                <a href={`https://wa.me/${(app.whatsapp || app.phone).replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-full bg-green-50 text-green-800 px-2.5 py-1 hover:bg-green-100">WhatsApp</a>
              )}
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100" aria-label="Close"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-4 sm:p-5 space-y-6">
          {!app.completed_at && (
            <p className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800">The candidate&apos;s upload did not finish: some documents may be missing.</p>
          )}
          <section>
            <h3 className="font-semibold text-gray-900 mb-2">Documents</h3>
            {docs === null ? <Loader2 className="w-5 h-5 animate-spin text-gray-400" /> : !docs.length ? (
              <p className="text-sm text-gray-500">No documents uploaded.</p>
            ) : (
              <ul className="grid sm:grid-cols-2 gap-2">
                {docs.map(d => (
                  <li key={d.key} className="rounded-lg border border-gray-200 p-3">
                    <span className="block text-sm font-medium text-gray-900">{d.label}</span>
                    <span className="block text-[11px] text-gray-500 truncate">{d.name}</span>
                    <span className="mt-2 flex gap-2">
                      <a href={d.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-md bg-[#0A1628] px-2.5 py-1.5 text-xs font-semibold text-white"><Eye className="w-3.5 h-3.5" />View</a>
                      <a href={d.download} className="inline-flex items-center gap-1 rounded-md border border-gray-300 px-2.5 py-1.5 text-xs font-semibold"><Download className="w-3.5 h-3.5" />Download</a>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {app.letter_text && (
            <section>
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-semibold text-gray-900">Letter to the Rector</h3>
                <button onClick={printLetter} className="text-xs font-semibold text-[#0A1628] underline">Print / save as PDF</button>
              </div>
              <div className="rounded-lg bg-[#FAF6EA] p-4 text-sm whitespace-pre-wrap font-serif leading-relaxed">{app.letter_text}</div>
            </section>
          )}

          <section>
            <h3 className="font-semibold text-gray-900 mb-1">Profile</h3>
            <dl>
              <Row label="Position" value={positionLabel(app.position_type)} />
              <Row label="Preferred institute" value={app.preferred_institute} />
              <Row label="Available from" value={app.expected_start} />
              <Row label="Highest qualification" value={app.highest_qualification} />
              <Row label="Field of qualification" value={app.qualification_field} />
              <Row label="Awarding institution" value={app.institution} />
              <Row label="Domain of expertise" value={app.domain_of_expertise} />
              <Row label="Courses can teach" value={app.subjects} pre />
              <Row label="Years of experience" value={app.years_experience} />
              <Row label="Relevant experience" value={app.relevant_experience} pre />
              <Row label="Teaching experience" value={app.teaching_experience} pre />
              <Row label="Publications" value={app.publications} pre />
              <Row label="Languages" value={app.languages} />
              <Row label="Availability" value={app.availability} />
              <Row label="Other information" value={app.other_info} pre />
            </dl>
            {app.linkedin_url && /^https?:\/\//.test(app.linkedin_url) && (
              <a href={app.linkedin_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm text-blue-700 underline">Online profile <ExternalLink className="w-3.5 h-3.5" /></a>
            )}
          </section>

          <section>
            <h3 className="font-semibold text-gray-900 mb-1">Personal details</h3>
            <dl>
              <Row label="WhatsApp" value={app.whatsapp} />
              <Row label="Gender" value={app.gender} />
              <Row label="Date of birth" value={app.date_of_birth} />
              <Row label="Nationality" value={app.nationality} />
              <Row label="City" value={app.city} />
              <Row label="Country" value={app.country} />
              <Row label="Form language" value={app.locale} />
            </dl>
          </section>

          <section className="rounded-xl bg-gray-50 p-4 space-y-3">
            <h3 className="font-semibold text-gray-900">Review</h3>
            <div className="flex flex-wrap gap-2">
              {JOB_STATUSES.map(s => (
                <button key={s.key} onClick={() => setStatus(s.key)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold border transition ${status === s.key ? `${s.color} border-transparent ring-2 ring-[#C9A84C]` : 'bg-white border-gray-300 text-gray-600'}`}>{s.en}</button>
              ))}
            </div>
            {canNotify && (
              <div className="rounded-lg border border-[#C9A84C]/40 bg-white p-3 space-y-2">
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input type="checkbox" checked={notify} onChange={e => setNotify(e.target.checked)} className="w-4 h-4 accent-[#C9A84C]" />
                  Email the candidate about this decision ({app.locale === 'fr' ? 'French first, then English' : 'English first, then French'})
                </label>
                {notify && (
                  <textarea value={notifyMsg} onChange={e => setNotifyMsg(e.target.value)} rows={3}
                    placeholder={status === 'interview' ? 'Interview date, time, place or video link…' : 'Optional personal message added to the email'}
                    className="w-full rounded-lg border border-gray-300 p-2.5 text-sm focus:border-[#C9A84C] focus:outline-none" />
                )}
              </div>
            )}
            <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={3} placeholder="Internal notes (not shown to the candidate)"
              className="w-full rounded-lg border border-gray-300 p-3 text-sm focus:border-[#C9A84C] focus:outline-none" />
            <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-between">
              <button onClick={remove} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50"><Trash2 className="w-4 h-4" />Delete</button>
              <button onClick={save} disabled={saving} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0A1628] px-5 py-2 text-sm font-semibold text-white disabled:opacity-60">
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}Save
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function SettingsDialog({ onClose }: { onClose: () => void }) {
  const [s, setS] = useState<Record<string, string> | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { loadSettings(SETTING_KEYS).then(setS).catch(() => setS({})); }, []);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setS(v => ({ ...v, [k]: e.target.value }));

  async function save() {
    if (!s) return;
    const url = (s.jobs_external_url || '').trim();
    if (url && !/^https:\/\/\S+\.\S+/.test(url)) { showToast('The external link must start with https://', 'error'); return; }
    setSaving(true);
    const error = await saveSettings(Object.fromEntries(SETTING_KEYS.map(k => [k, (s[k] ?? '').trim()])), 'careers');
    setSaving(false);
    if (error) showToast(`Could not save: ${error.message}`, 'error');
    else { showToast('Careers settings saved. The public page updates within a minute.'); onClose(); }
  }

  const input = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#C9A84C] focus:outline-none';
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4" onClick={onClose} role="dialog" aria-modal="true" aria-label="Careers settings">
      <div className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white p-5 shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold">Careers settings</h2>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100" aria-label="Close"><X className="w-5 h-5" /></button>
        </div>
        {!s ? <Loader2 className="w-5 h-5 animate-spin" /> : (
          <div className="space-y-4">
            <label className="flex items-center gap-3 text-sm font-medium">
              <input type="checkbox" checked={s.jobs_open !== 'false'} onChange={e => setS({ ...s, jobs_open: String(e.target.checked) })} className="w-4 h-4 accent-[#C9A84C]" />
              Accept applications on the website
            </label>
            <div>
              <label className="block text-sm font-semibold mb-1">External application portal (optional)</label>
              <input value={s.jobs_external_url || ''} onChange={set('jobs_external_url')} placeholder="https://forms.example.com/ztf-lecturers" className={input} />
              <p className="text-xs text-gray-500 mt-1">A link to a specialised platform (e.g. Google Forms, Typeform, an HR portal) where candidates fill extra forms and answer questions. Shown as a button on the Careers page and after submission. Leave empty to hide it.</p>
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">Button text (optional)</label>
              <input value={s.jobs_external_label || ''} onChange={set('jobs_external_label')} placeholder="Open the specialised application portal" className={input} />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">Notify these emails of new applications</label>
              <input value={s.jobs_notify_email || ''} onChange={set('jobs_notify_email')} placeholder="rector@… , hr@…" className={input} />
              <p className="text-xs text-gray-500 mt-1">Separate several addresses with commas. Empty = the default admin address.</p>
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">Introduction (English, optional)</label>
              <textarea rows={3} value={s.jobs_intro_en || ''} onChange={set('jobs_intro_en')} className={input} />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">Introduction (French, optional)</label>
              <textarea rows={3} value={s.jobs_intro_fr || ''} onChange={set('jobs_intro_fr')} className={input} />
              <p className="text-xs text-gray-500 mt-1">Other languages are translated automatically from the English text.</p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={onClose} className="rounded-lg border border-gray-300 px-4 py-2 text-sm">Cancel</button>
              <button onClick={save} disabled={saving} className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A1628] px-5 py-2 text-sm font-semibold text-white disabled:opacity-60">{saving && <Loader2 className="w-4 h-4 animate-spin" />}Save</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
