import { NextRequest, NextResponse } from 'next/server';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail, emailLayout, detailRows, ADMIN_NOTIFY_EMAIL } from '@/lib/email';
import { clientIp, escapeHtml, hashIp, isSameOrigin, rateLimit, singleLine } from '@/lib/security';
import { JOB_BUCKET, JOB_DOCS, JOB_EXT, jobApplicationSchema, jobFilesSchema, positionLabel } from '@/lib/jobs';

export const runtime = 'nodejs';

/*
 * Lecturer applications, in two steps so large scans never pass through the
 * serverless function (Vercel caps request bodies at ~4.5 MB):
 *   POST { data, files }        → validates, saves the application, returns
 *                                  one signed upload link per document;
 *   PUT  { id, ticket }          → after the browser uploaded the files,
 *                                  keeps the paths that exist and sends emails.
 */

const unavailable = () => NextResponse.json(
  { error: 'Online applications are temporarily unavailable. Please contact the university by email or phone.' }, { status: 503 });

function ticketFor(id: string) {
  return createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY || 'ztf').update(`job:${id}`).digest('base64url');
}

async function settings(db: ReturnType<typeof createAdminClient>) {
  const { data } = await db.from('cms_site_settings').select('key, value').in('key', ['jobs_open', 'jobs_notify_email']);
  return Object.fromEntries((data || []).map((r: { key: string; value: string | null }) => [r.key, r.value || '']));
}

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const ip = clientIp(req);
  if (!rateLimit(`jobs:${ip}`, 5, 60 * 60_000)) {
    return NextResponse.json({ error: 'Too many submissions from this device. Please try again later.' }, { status: 429 });
  }
  let body: { data?: unknown; files?: unknown; hp?: string; website?: string; elapsed?: number };
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Invalid submission' }, { status: 400 }); }
  // Anti-spam: a hidden field that people never see, and a minimum time on the form. Autofill can
  // fill hidden fields, so a hit only flags the application for the admin — a real candidate is never lost.
  const spamHints = [
    (body.hp || body.website) && 'hidden anti-spam field was filled',
    typeof body.elapsed === 'number' && body.elapsed < 4000 && 'form completed in under 4 seconds',
  ].filter(Boolean);

  const parsed = jobApplicationSchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Some required information is missing or invalid.', issues: parsed.error.issues.map(i => i.path.join('.')) }, { status: 400 });
  }
  const files = jobFilesSchema.safeParse(body.files || {});
  if (!files.success) return NextResponse.json({ error: 'Each document must be a PDF, JPG, PNG or WEBP file of at most 20 MB.' }, { status: 400 });
  const d = parsed.data;
  const f = files.data;
  for (const doc of JOB_DOCS) {
    if (doc.required && !f[doc.key]) return NextResponse.json({ error: `Missing document: ${doc.en}.`, issues: [doc.key] }, { status: 400 });
    if (doc.pdfOnly && f[doc.key] && f[doc.key]!.type !== 'application/pdf') return NextResponse.json({ error: 'The CV must be a PDF file.', issues: [doc.key] }, { status: 400 });
  }
  if (!f.letter && (d.letter_text || '').length < 100) {
    return NextResponse.json({ error: 'Please upload your letter to the Rector or write it in the form (at least 100 characters).', issues: ['letter_text'] }, { status: 400 });
  }

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return unavailable();
  const db = createAdminClient();
  const s = await settings(db);
  if (s.jobs_open === 'false') return NextResponse.json({ error: 'Applications are currently closed.' }, { status: 403 });

  const folder = `${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}`;
  const paths: Record<string, string> = {};
  for (const doc of JOB_DOCS) if (f[doc.key]) paths[doc.column] = `${folder}/${doc.key}.${JOB_EXT[f[doc.key]!.type]}`;

  const { data: row, error } = await db.from('job_applications').insert({
    ...d, ...paths, status: 'new', source_ip_hash: await hashIp(ip),
    admin_notes: spamHints.length ? `Possible spam: ${spamHints.join('; ')}.` : null,
  }).select('id, reference').single();
  if (error || !row) { console.error('careers: insert failed', error?.message); return unavailable(); }

  const uploads: Record<string, { path: string; token: string }> = {};
  for (const doc of JOB_DOCS) {
    const path = paths[doc.column];
    if (!path) continue;
    const { data, error: e } = await db.storage.from(JOB_BUCKET).createSignedUploadUrl(path);
    if (data?.token) uploads[doc.key] = { path, token: data.token };
    else console.error(`careers: signed upload ${doc.key} failed`, e?.message);
  }
  return NextResponse.json({ success: true, id: row.id, reference: row.reference, ticket: ticketFor(row.id), uploads });
}

export async function PUT(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  let body: { id?: string; ticket?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Invalid request' }, { status: 400 }); }
  const id = String(body.id || '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  const expected = Buffer.from(ticketFor(id));
  const given = Buffer.from(String(body.ticket || ''));
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return unavailable();

  const db = createAdminClient();
  const { data: app } = await db.from('job_applications').select('*').eq('id', id).maybeSingle();
  if (!app) return NextResponse.json({ error: 'Application not found' }, { status: 404 });
  if (app.completed_at) return NextResponse.json({ success: true, reference: app.reference });

  // Keep only the documents that really arrived in storage.
  const folder = String(app.cv_path || app.id_card_path || app.certificate_path || app.letter_path || '').split('/').slice(0, 2).join('/');
  const present = new Set<string>();
  if (folder) {
    const { data: list } = await db.storage.from(JOB_BUCKET).list(folder);
    for (const o of list || []) present.add(`${folder}/${o.name}`);
  }
  const update: Record<string, string | null> = { completed_at: new Date().toISOString() };
  const missing: string[] = [];
  for (const doc of JOB_DOCS) {
    const p = app[doc.column] as string | null;
    if (p && !present.has(p)) { update[doc.column] = null; missing.push(doc.en); }
  }
  await db.from('job_applications').update(update).eq('id', id);

  const s = await settings(db);
  const notify = (s.jobs_notify_email || '').split(/[,;\s]+/).filter(e => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
  const site = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.ztfuniversity.com';
  const position = positionLabel(app.position_type);
  const fr = app.locale === 'fr';
  await Promise.all([
    sendEmail({
      to: app.email,
      subject: singleLine(fr ? `Candidature reçue — ${app.reference} | ZTF University Institute` : `Application received — ${app.reference} | ZTF University Institute`),
      html: emailLayout(fr ? `
        <h2 style="color:#0A1628;margin-top:0">Cher/Chère ${escapeHtml(app.full_name)},</h2>
        <p>Merci pour votre candidature au poste d'<strong>${app.position_type === 'full_time' ? 'enseignant permanent' : 'enseignant vacataire'}</strong> à ZTF University Institute. Votre dossier a été transmis au Rectorat.</p>
        ${detailRows([['Référence', app.reference], ['Domaine', app.domain_of_expertise]])}
        <p>Nous contacterons les candidats retenus pour la suite du processus. Vous pouvez suivre votre candidature avec votre référence et votre e-mail :</p>
        <p style="text-align:center;margin:24px 0"><a href="${site}/fr/careers#status" style="background:#C9A84C;color:#0A1628;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:bold">Suivre ma candidature</a></p>` : `
        <h2 style="color:#0A1628;margin-top:0">Dear ${escapeHtml(app.full_name)},</h2>
        <p>Thank you for applying for a <strong>${position.toLowerCase()}</strong> position at ZTF University Institute. Your application has been forwarded to the Office of the Rector.</p>
        ${detailRows([['Reference', app.reference], ['Domain of expertise', app.domain_of_expertise]])}
        <p>Shortlisted candidates will be contacted for the next steps. You can follow your application with your reference and email:</p>
        <p style="text-align:center;margin:24px 0"><a href="${site}/en/careers#status" style="background:#C9A84C;color:#0A1628;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:bold">Check my application</a></p>`),
    }),
    sendEmail({
      to: notify.length ? notify : ADMIN_NOTIFY_EMAIL,
      replyTo: app.email,
      subject: singleLine(`New ${position.toLowerCase()} application ${app.reference} — ${app.full_name}`),
      html: emailLayout(`<h2 style="color:#0A1628;margin-top:0">New lecturer application</h2>${detailRows([
        ['Reference', app.reference], ['Position', position], ['Name', app.full_name], ['Email', app.email], ['Phone', app.phone],
        ['Highest qualification', app.highest_qualification], ['Domain of expertise', app.domain_of_expertise],
        ['Years of experience', app.years_experience ?? ''], ['Missing documents', missing.join(', ') || 'None'],
      ])}<p style="text-align:center;margin:24px 0"><a href="${site}" style="color:#C9A84C">ZTF University</a></p>`, 'Review it in the IU-ZTF Management Portal → Careers.'),
    }),
  ]);
  return NextResponse.json({ success: true, reference: app.reference, missing });
}
