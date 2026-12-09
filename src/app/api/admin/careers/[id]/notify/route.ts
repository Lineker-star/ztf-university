import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/admin';
import { createAdminClient } from '@/lib/supabase/admin';
import { emailLayout, detailRows, sendEmail } from '@/lib/email';
import { escapeHtml, escapeMultiline, isSameOrigin, singleLine } from '@/lib/security';
import { positionLabel } from '@/lib/jobs';

/** Status emails to lecturer candidates; English and French, French first for French-speaking candidates. */
const MESSAGES: Record<string, { subject: [string, string]; en: string; fr: string }> = {
  reviewing: {
    subject: ['Your application is under review', 'Votre candidature est en cours d’examen'],
    en: 'Your application is now being reviewed by the Office of the Rector.',
    fr: 'Votre candidature est en cours d’examen par le Rectorat.',
  },
  shortlisted: {
    subject: ['You have been shortlisted', 'Vous êtes présélectionné(e)'],
    en: 'We are pleased to inform you that your application has been <strong>shortlisted</strong>. We will contact you shortly about the next step.',
    fr: 'Nous avons le plaisir de vous informer que votre candidature a été <strong>présélectionnée</strong>. Nous vous contacterons prochainement pour la suite.',
  },
  interview: {
    subject: ['Invitation to an interview', 'Invitation à un entretien'],
    en: 'You are invited to an <strong>interview</strong> (or a teaching demonstration). The details are given below or will be sent to you separately.',
    fr: 'Vous êtes invité(e) à un <strong>entretien</strong> (ou une leçon test). Les détails figurent ci-dessous ou vous seront communiqués séparément.',
  },
  hired: {
    subject: ['Congratulations — your application was successful', 'Félicitations — votre candidature est retenue'],
    en: 'We are delighted to inform you that your application has been <strong>successful</strong>. The administration will contact you about your contract and start date. Welcome to ZTF University!',
    fr: 'Nous avons le plaisir de vous informer que votre candidature a été <strong>retenue</strong>. L’administration vous contactera au sujet de votre contrat et de votre date de prise de fonction. Bienvenue à l’Université ZTF !',
  },
  rejected: {
    subject: ['Update on your application', 'Suite donnée à votre candidature'],
    en: 'After careful review, we are unable to offer you a position at this time. Thank you for your interest in ZTF University; we will keep your profile in mind for future openings.',
    fr: 'Après examen attentif, nous ne sommes pas en mesure de vous proposer un poste pour le moment. Merci de l’intérêt porté à l’Université ZTF ; nous garderons votre profil pour de futures opportunités.',
  },
};

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const session = await requireAdmin();
  if (session instanceof Response) return session;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  const status = String(body.status || '');
  const note = String(body.message || '').slice(0, 3000);
  const tpl = MESSAGES[status];
  if (!tpl) return NextResponse.json({ error: 'No email template for this status.' }, { status: 400 });

  const { data: app } = await createAdminClient().from('job_applications')
    .select('full_name, email, reference, position_type, domain_of_expertise, locale').eq('id', id).maybeSingle();
  if (!app?.email) return NextResponse.json({ error: 'Application not found' }, { status: 404 });

  const fr = app.locale === 'fr';
  const first = fr ? tpl.fr : tpl.en;
  const second = fr ? tpl.en : tpl.fr;
  const html = emailLayout(`
    <p>${fr ? 'Cher/Chère' : 'Dear'} ${escapeHtml(app.full_name)},</p>
    <p>${first}</p>
    <p style="color:#555"><em>${second}</em></p>
    ${note ? `<p style="background:#f7f4ea;padding:12px;border-radius:8px">${escapeMultiline(note)}</p>` : ''}
    ${detailRows([[fr ? 'Référence' : 'Reference', app.reference], [fr ? 'Poste' : 'Position', positionLabel(app.position_type)], [fr ? 'Domaine' : 'Domain', app.domain_of_expertise]])}
  `, fr ? 'Office du Recteur — Université ZTF' : 'Office of the Rector — ZTF University');
  const subject = singleLine(`${tpl.subject[fr ? 1 : 0]} — ${app.reference}`);
  const result = await sendEmail({ to: app.email, subject, html });
  if (!result.sent) return NextResponse.json({ error: result.skipped ? 'Email is not configured on the server.' : result.error || 'Email failed' }, { status: 502 });
  return NextResponse.json({ success: true });
}
