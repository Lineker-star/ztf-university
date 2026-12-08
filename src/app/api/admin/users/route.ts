import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/auth/admin';
import { createAdminClient } from '@/lib/supabase/admin';
import { isSameOrigin } from '@/lib/security';

const schema = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(10).max(128),
  permissions: z.array(z.string().max(40)).max(40).default([]),
});

/** Create a sub-admin: Supabase Auth account + admin_users row. Super admins only. */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const session = await requireAdmin();
  if (session instanceof Response) return session;
  if (session.role !== 'super_admin') return NextResponse.json({ error: 'Only a super admin can add users.' }, { status: 403 });

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Enter a name, a valid email and a password of at least 10 characters.' }, { status: 400 });
  const { full_name, email, password, permissions } = parsed.data;
  const db = createAdminClient();

  const { data: existing } = await db.from('admin_users').select('id').ilike('email', email).maybeSingle();
  if (existing) return NextResponse.json({ error: 'This email already has portal access.' }, { status: 409 });

  const { error: authError } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name } });
  if (authError && !/already|registered|exists/i.test(authError.message)) {
    return NextResponse.json({ error: authError.message }, { status: 400 });
  }
  const { error } = await db.from('admin_users').insert({ full_name, email, role: 'sub_admin', permissions, is_active: true, created_by: session.email });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({
    success: true,
    existingAccount: !!authError,
    note: authError ? 'This email already had an account; its existing password was kept. Use “Forgot password” to reset it.' : undefined,
  });
}
