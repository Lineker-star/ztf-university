import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { requireAdmin } from '@/lib/auth/admin';
import { isSameOrigin } from '@/lib/security';

/** Publish CMS changes to the public site immediately (clears the page cache). */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const session = await requireAdmin();
  if (session instanceof Response) return session;
  revalidatePath('/', 'layout');
  revalidateTag('chatbot', { expire: 0 }); // AI assistant knowledge
  return NextResponse.json({ success: true, at: new Date().toISOString() });
}
