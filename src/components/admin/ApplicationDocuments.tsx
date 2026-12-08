'use client';
import { useEffect, useState } from 'react';
import { FileText, Loader2, ExternalLink } from 'lucide-react';

interface Doc { key: string; label: string; url: string; name?: string }

/** Lists an applicant's uploaded files via short-lived signed URLs (private bucket). */
export default function ApplicationDocuments({ applicationId }: { applicationId: string }) {
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setDocs(null); setError('');
    fetch(`/api/admin/applications/${applicationId}/documents`, { cache: 'no-store' })
      .then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Failed'); return j.documents as Doc[]; })
      .then(d => { if (!cancelled) setDocs(d); })
      .catch(e => { if (!cancelled) { setError(e.message); setDocs([]); } });
    return () => { cancelled = true; };
  }, [applicationId]);

  return (
    <section>
      <h4 className="font-bold text-sm mb-3 uppercase tracking-wider text-gray-500">Documents</h4>
      {docs === null ? <Loader2 className="w-4 h-4 animate-spin text-[#C9A84C]" aria-label="Loading documents" />
        : docs.length === 0 ? <p className="text-sm text-gray-500">{error || 'No documents uploaded.'}</p> : (
          <ul className="space-y-2">
            {docs.map(d => (
              <li key={d.key}>
                <a href={d.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-sm text-[#0A1628] hover:text-[#A8893E] border border-gray-200 rounded-lg px-3 py-2">
                  <FileText className="w-4 h-4 text-[#A8893E]" aria-hidden="true" />
                  <span className="flex-1">{d.label}</span>
                  <ExternalLink className="w-3.5 h-3.5 text-gray-400" aria-hidden="true" />
                </a>
              </li>
            ))}
            <li className="text-xs text-gray-500">Links expire after 10 minutes for privacy.</li>
          </ul>
        )}
    </section>
  );
}
