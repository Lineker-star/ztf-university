import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/admin';
import { createAdminClient } from '@/lib/supabase/admin';
import { emailLayout, detailRows, sendEmail } from '@/lib/email';
import { escapeHtml, escapeMultiline, isSameOrigin } from '@/lib/security';

const MESSAGES: Record<string, { subject: string; en: string; fr: string }> = {
  under_review: { subject: 'Your application is under review', en: 'Your application is now being reviewed by our admissions team.', fr: "Votre dossier est en cours d'examen par notre service des admissions." },
  accepted: { subject: 'Congratulations — you have been admitted', en: 'We are delighted to inform you that your application has been <strong>accepted</strong>. The admissions office will contact you with the next steps for registration.', fr: "Nous avons le plaisir de vous informer que votre candidature a été <strong>acceptée</strong>. Le service des admissions vous contactera pour les prochaines étapes d'inscription." },
  rejected: { subject: 'Update on your application', en: 'After careful review, we are unable to offer you admission at this time. Thank you for your interest in ZTF University Institute.', fr: "Après examen attentif, nous ne sommes pas en mesure de vous offrir une admission pour le moment. Merci de l'intérêt porté à l'Institut Universitaire ZTF." },
  waitlisted: { subject: 'Your application has been waitlisted', en: 'Your application has been placed on our waiting list. We will contact you as soon as a place becomes available.', fr: "Votre candidature a été placée sur liste d'attente. Nous vous contacterons dès qu'une place se libère." },
  enrolled: { subject: 'Welcome to ZTF University Institute', en: 'Your enrolment is confirmed. Welcome to the ZTF University family!', fr: "Votre inscription est confirmée. Bienvenue dans la famille de l'IU-ZTF !" },
};

/** Email the applicant about a status change (admins only). */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const session = await requireAdmin();
  if (session instanceof Response) return session;
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const status = String(body.status || '');
  const note = String(body.message || '').slice(0, 2000);
  const tpl = MESSAGES[status];
  if (!tpl) return NextResponse.json({ error: 'No email template for this status.' }, { status: 400 });

  const { data: app } = await createAdminClient().from('applications')
    .select('first_name, last_name, email, application_number, program_applied').eq('id', id).maybeSingle();
  if (!app?.email) return NextResponse.json({ error: 'Application not found' }, { status: 404 });

  const html = emailLayout(`
    <p>Dear ${escapeHtml(app.first_name)} ${escapeHtml(app.last_name)},</p>
    <p>${tpl.en}</p>
    <p style="color:#555"><em>${tpl.fr}</em></p>
    ${note ? `<p style="background:#f7f4ea;padding:12px;border-radius:8px">${escapeMultiline(note)}</p>` : ''}
    ${detailRows([['Application number', app.application_number], ['Programme', app.program_applied]])}
  `, 'You can check your status at any time on the Admission page of our website.');
  const result = await sendEmail({ to: app.email, subject: `${tpl.subject} — ${app.application_number}`, html });
  if (!result.sent) return NextResponse.json({ error: result.skipped ? 'Email is not configured (RESEND_API_KEY missing).' : result.error || 'Email failed' }, { status: 502 });
  return NextResponse.json({ success: true });
}
