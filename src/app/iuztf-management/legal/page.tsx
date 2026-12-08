'use client';
import { useEffect, useState } from 'react';
import { Loader2, ExternalLink } from 'lucide-react';
import { showToast } from '@/components/admin/Toast';
import { Button, Card, PageHeader, TextArea } from '@/components/admin/ui';
import { publishSite } from '@/lib/admin/publish';

type Kind = 'privacy' | 'terms';
interface Body { content_en: string; content_fr: string; updated_at?: string }

/** Edit the Privacy Policy and Terms pages (stored in cms_page_content, section "body"). */
export default function LegalPagesAdmin() {
  const [kind, setKind] = useState<Kind>('privacy');
  const [body, setBody] = useState<Body>({ content_en: '', content_fr: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const { createClientClient } = await import('@/lib/supabase/client');
      const { data } = await createClientClient().from('cms_page_content').select('data').eq('page', kind).eq('section', 'body').maybeSingle();
      const d = (data?.data || {}) as Partial<Body>;
      setBody({ content_en: d.content_en || '', content_fr: d.content_fr || '', updated_at: d.updated_at });
      setLoading(false);
    })();
  }, [kind]);

  const save = async () => {
    setSaving(true);
    const { createClientClient } = await import('@/lib/supabase/client');
    const now = new Date().toISOString();
    const { error } = await createClientClient().from('cms_page_content')
      .upsert({ page: kind, section: 'body', data: { ...body, updated_at: now }, updated_at: now }, { onConflict: 'page,section' });
    setSaving(false);
    if (error) { showToast(`Could not save: ${error.message}`, 'error'); return; }
    showToast('Page saved.');
    void publishSite();
  };

  return (
    <div className="max-w-5xl mx-auto">
      <PageHeader title="Legal pages" description="Privacy Policy and Terms & Conditions. Leave a language empty to use the built-in default text. Basic HTML is allowed (<h2>, <p>, <ul>, <li>, <strong>, <a>). Write {email} to insert the main contact email."
        actions={<a href={`/en/${kind}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-[#A8893E] font-semibold px-3 py-2"><ExternalLink className="w-4 h-4" />View page</a>} />
      <div role="tablist" className="flex gap-2 mb-4">
        {(['privacy', 'terms'] as Kind[]).map(k => (
          <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => setKind(k)}
            className={`px-4 py-2 rounded-lg text-sm font-semibold ${kind === k ? 'bg-[#0A1628] text-white' : 'bg-white border border-gray-300 text-gray-700'}`}>
            {k === 'privacy' ? 'Privacy Policy' : 'Terms & Conditions'}
          </button>
        ))}
      </div>
      <Card className="p-6 space-y-4">
        {loading ? <Loader2 className="w-6 h-6 animate-spin text-[#C9A84C] mx-auto" aria-label="Loading" /> : (
          <>
            <TextArea label="English" rows={14} value={body.content_en} onChange={v => setBody(b => ({ ...b, content_en: v }))} />
            <TextArea label="Français" rows={14} value={body.content_fr} onChange={v => setBody(b => ({ ...b, content_fr: v }))} />
            <div className="flex items-center justify-between">
              <p className="text-xs text-gray-500">{body.updated_at ? `Last saved ${new Date(body.updated_at).toLocaleString()}` : 'Currently showing the default text.'}</p>
              <Button variant="gold" onClick={save} loading={saving}>Save</Button>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
