import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/admin';
import { createAdminClient } from '@/lib/supabase/admin';

const BUCKET = 'application-documents';
const DOCS = [
  { key: 'photo', column: 'photo_path', label: 'Passport photo' },
  { key: 'certificate', column: 'certificate_path', label: 'Certificate / diploma' },
  { key: 'id_document', column: 'id_document_path', label: 'Identity document' },
] as const;

/** Short-lived signed links to an applicant's private documents (admins only). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  if (session instanceof Response) return session;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });

  const db = createAdminClient();
  const { data: app, error } = await db.from('applications').select('photo_path, certificate_path, id_document_path').eq('id', id).maybeSingle();
  if (error || !app) return NextResponse.json({ error: 'Application not found' }, { status: 404 });

  const docs = await Promise.all(DOCS.map(async d => {
    const path = (app as Record<string, string | null>)[d.column];
    if (!path) return null;
    const { data } = await db.storage.from(BUCKET).createSignedUrl(path, 60 * 10);
    return data?.signedUrl ? { key: d.key, label: d.label, url: data.signedUrl, name: path.split('/').pop() } : null;
  }));
  return NextResponse.json({ documents: docs.filter(Boolean) });
}
