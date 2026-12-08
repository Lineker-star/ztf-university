import { NextRequest, NextResponse } from 'next/server';
import { applicationSchema } from '@/types/application';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail, emailLayout, detailRows, ADMIN_NOTIFY_EMAIL } from '@/lib/email';
import { clientIp, escapeHtml, hashIp, isSameOrigin, rateLimit, singleLine } from '@/lib/security';

export const runtime = 'nodejs';

const MAX_FILE = 5 * 1024 * 1024;
const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };

function unavailable() {
  return NextResponse.json(
    { error: 'Online applications are temporarily unavailable. Please contact the admissions office by phone or WhatsApp.' },
    { status: 503 },
  );
}

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const ip = clientIp(req);
  if (!rateLimit(`apply:${ip}`, 5, 60 * 60_000)) {
    return NextResponse.json({ error: 'Too many submissions from this device. Please try again later.' }, { status: 429 });
  }

  let form: FormData;
  try { form = await req.formData(); } catch { return NextResponse.json({ error: 'Invalid submission' }, { status: 400 }); }

  if (String(form.get('website') || '')) return NextResponse.json({ success: true, application_number: 'RECEIVED' });

  let raw: unknown;
  try { raw = JSON.parse(String(form.get('data') || '{}')); } catch { raw = null; }
  const parsed = applicationSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Some required information is missing or invalid.', issues: parsed.error.issues.map(i => i.path.join('.')) }, { status: 400 });
  }
  const d = parsed.data;

  // Validate documents before touching storage.
  const files: Record<string, File> = {};
  for (const key of ['photo', 'certificate', 'id_document'] as const) {
    const f = form.get(key);
    if (f instanceof File && f.size > 0) {
      if (f.size > MAX_FILE) return NextResponse.json({ error: `${key} is larger than 5 MB.` }, { status: 400 });
      if (!ALLOWED.has(f.type)) return NextResponse.json({ error: `${key} must be a JPG, PNG, WEBP or PDF file.` }, { status: 400 });
      files[key] = f;
    }
  }

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return unavailable();
  const admin = createAdminClient();

  // Upload documents to the PRIVATE bucket (admins view them via signed URLs).
  const folder = `${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}`;
  const paths: Record<string, string | null> = { photo: null, certificate: null, id_document: null };
  for (const [key, file] of Object.entries(files)) {
    const path = `${folder}/${key}.${EXT[file.type]}`;
    const { error } = await admin.storage.from('application-documents').upload(path, file, { contentType: file.type, upsert: false });
    if (!error) paths[key] = path;
    else console.error(`applications: upload ${key} failed`, error.message);
  }

  const programId = typeof (raw as Record<string, unknown>)?.program_id === 'string'
    && /^[0-9a-f-]{36}$/i.test((raw as Record<string, string>).program_id)
    ? (raw as Record<string, string>).program_id : null;

  const row = {
    first_name: d.first_name.trim(),
    last_name: d.last_name.trim(),
    date_of_birth: d.date_of_birth || null,
    gender: d.gender,
    nationality: d.nationality,
    national_id: d.national_id || null,
    email: d.email.trim().toLowerCase(),
    phone: d.phone,
    whatsapp: d.whatsapp || d.phone,
    address: d.address,
    city: d.city || null,
    country: d.country || null,
    previous_school: d.previous_school,
    highest_qualification: d.highest_qualification,
    gpa: d.gpa || null,
    program_id: programId,
    program_applied: d.program_applied,
    school_applied: d.school_applied,
    study_mode: d.study_mode,
    academic_year: d.academic_year,
    emergency_name: d.emergency_name,
    emergency_phone: d.emergency_phone,
    emergency_relation: d.emergency_relation,
    agreed_to_terms: true,
    agreed_to_privacy: true,
    status: 'pending',
    photo_path: paths.photo,
    certificate_path: paths.certificate,
    id_document_path: paths.id_document,
    source_ip_hash: await hashIp(ip),
  };

  const { data: app, error } = await admin.from('applications').insert(row).select('id, application_number').single();
  if (error || !app) {
    console.error('applications: insert failed', error?.message);
    return unavailable();
  }

  const fullName = `${row.first_name} ${row.last_name}`;
  const site = process.env.NEXT_PUBLIC_SITE_URL || 'https://ztfuniversity.com';
  await Promise.all([
    sendEmail({
      to: row.email,
      subject: singleLine(`Application received — ${app.application_number} | ZTF University Institute`),
      html: emailLayout(`
        <h2 style="color:#0A1628;margin-top:0">Dear ${escapeHtml(row.first_name)},</h2>
        <p>Thank you for applying to <strong>ZTF University Institute</strong>. Your application has been received and is being processed by our admissions team.</p>
        <div style="background:#f9f9f9;border-left:4px solid #C9A84C;padding:18px;margin:22px 0">
          <p style="margin:0;font-size:13px;color:#666"><strong>Your application number</strong></p>
          <p style="margin:8px 0 0;font-size:26px;color:#C9A84C;font-weight:bold;font-family:Georgia,serif">${escapeHtml(app.application_number)}</p>
        </div>
        ${detailRows([['Programme', row.program_applied], ['Institute / School', row.school_applied], ['Academic year', row.academic_year]])}
        <p><strong>Please keep this number.</strong> You will need it with your email address to check your status. Our team reviews applications within <strong>7–14 business days</strong>.</p>
        <p style="text-align:center;margin:28px 0"><a href="${site}/en/admission#status" style="background:#C9A84C;color:#0A1628;padding:12px 26px;border-radius:8px;text-decoration:none;font-weight:bold">Check application status</a></p>`),
    }),
    sendEmail({
      to: ADMIN_NOTIFY_EMAIL,
      replyTo: row.email,
      subject: singleLine(`New application ${app.application_number} — ${fullName}`),
      html: emailLayout(`<h2 style="color:#0A1628;margin-top:0">New application</h2>${detailRows([
        ['Number', app.application_number], ['Name', fullName], ['Email', row.email], ['Phone', row.phone],
        ['Programme', row.program_applied], ['Institute / School', row.school_applied], ['Mode', row.study_mode],
      ])}`, 'Review it in the IU-ZTF Management Portal → Admissions.'),
    }),
  ]);

  return NextResponse.json({ success: true, application_number: app.application_number });
}
