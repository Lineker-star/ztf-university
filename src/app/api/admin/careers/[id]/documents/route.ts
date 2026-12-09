import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/admin';
import { createAdminClient } from '@/lib/supabase/admin';
import { JOB_BUCKET, JOB_DOCS } from '@/lib/jobs';

/** Short-lived signed links (view + download) to a candidate's private documents. Admins only. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  if (session instanceof Response) return session;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });

  const db = createAdminClient();
  const { data: app, error } = await db.from('job_applications')
    .select('reference, full_name, id_card_path, cv_path, certificate_path, letter_path').eq('id', id).maybeSingle();
  if (error || !app) return NextResponse.json({ error: 'Application not found' }, { status: 404 });

  const safeName = String(app.full_name || 'candidate').normalize('NFKD').replace(/[^\w]+/g, '_').replace(/^_|_$/g, '').slice(0, 40);
  const docs = await Promise.all(JOB_DOCS.map(async d => {
    const path = (app as Record<string, string | null>)[d.column];
    if (!path) return null;
    const ext = path.split('.').pop();
    const fileName = `${app.reference}_${safeName}_${d.key}.${ext}`;
    const [view, download] = await Promise.all([
      db.storage.from(JOB_BUCKET).createSignedUrl(path, 60 * 15),
      db.storage.from(JOB_BUCKET).createSignedUrl(path, 60 * 15, { download: fileName }),
    ]);
    if (!view.data?.signedUrl) return null;
    return { key: d.key, label: d.en, url: view.data.signedUrl, download: download.data?.signedUrl || view.data.signedUrl, name: fileName, pdf: ext === 'pdf' };
  }));
  return NextResponse.json({ documents: docs.filter(Boolean) });
}
