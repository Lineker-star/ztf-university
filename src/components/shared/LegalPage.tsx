import { getL } from '@/lib/i18n/getL';
import CmsHero from '@/components/shared/CmsHero';
import { getPageData, getSettings } from '@/lib/cms';
import { sanitizeRichText } from '@/lib/sanitize';

type Kind = 'privacy' | 'terms';

const DEFAULTS: Record<Kind, { en: string; fr: string }> = {
  privacy: {
    en: `<h2>Who we are</h2><p>This website is operated by ZTF University Institute, Bertoua, Cameroon. This policy explains what personal data we collect through the website and how we use it.</p>
<h2>What we collect</h2><ul><li><strong>Admission applications:</strong> identity and contact details, academic background, the programme you choose and the documents you upload (photo, certificates, identity document).</li><li><strong>Contact messages:</strong> your name, email, optional phone number and your message.</li><li><strong>Technical data:</strong> essential cookies and basic server logs needed to run and secure the site.</li></ul>
<h2>How we use it</h2><p>We use your data only to process your application or answer your message, to communicate with you about admission, and to keep the website secure. We do not sell your data.</p>
<h2>Storage and security</h2><p>Data is stored with our hosting and database providers. Uploaded admission documents are kept in private storage that only authorised admissions staff can access.</p>
<h2>How long we keep it</h2><p>Application records are kept for as long as needed for admission and academic records. Contact messages are kept for as long as needed to handle your request.</p>
<h2>Your rights</h2><p>You may ask to access, correct or delete your personal data by contacting us at {email}.</p>`,
    fr: `<h2>Qui sommes-nous</h2><p>Ce site est exploité par l'Institut Universitaire ZTF, Bertoua, Cameroun. Cette politique explique quelles données personnelles nous collectons via le site et comment nous les utilisons.</p>
<h2>Données collectées</h2><ul><li><strong>Candidatures :</strong> identité et coordonnées, parcours académique, programme choisi et documents téléversés (photo, diplômes, pièce d'identité).</li><li><strong>Messages de contact :</strong> nom, e-mail, téléphone facultatif et votre message.</li><li><strong>Données techniques :</strong> cookies essentiels et journaux serveur nécessaires au fonctionnement et à la sécurité du site.</li></ul>
<h2>Utilisation</h2><p>Nous utilisons vos données uniquement pour traiter votre candidature ou répondre à votre message, communiquer avec vous au sujet de l'admission et sécuriser le site. Nous ne vendons pas vos données.</p>
<h2>Stockage et sécurité</h2><p>Les données sont stockées chez nos prestataires d'hébergement et de base de données. Les documents de candidature sont conservés dans un espace privé accessible uniquement au personnel autorisé.</p>
<h2>Durée de conservation</h2><p>Les dossiers de candidature sont conservés aussi longtemps que nécessaire pour l'admission et les dossiers académiques. Les messages sont conservés le temps de traiter votre demande.</p>
<h2>Vos droits</h2><p>Vous pouvez demander l'accès, la rectification ou la suppression de vos données en nous écrivant à {email}.</p>`,
  },
  terms: {
    en: `<h2>Use of this website</h2><p>By using this website you agree to these terms. The content is provided for general information about ZTF University Institute and its programmes.</p>
<h2>Accuracy of information</h2><p>We work to keep programme, fee and admission information accurate, but it may change. The official figures are those confirmed by the Admissions Office at the time of registration.</p>
<h2>Applications</h2><p>Submitting an online application does not guarantee admission. You confirm that the information and documents you submit are true and complete. Pre-registration fees are non-refundable unless stated otherwise.</p>
<h2>Intellectual property</h2><p>Logos, text and images on this site belong to ZTF University Institute or their respective owners and may not be reused without permission.</p>
<h2>External links</h2><p>We are not responsible for the content of external websites linked from this site.</p>
<h2>Contact</h2><p>Questions about these terms can be sent to {email}.</p>`,
    fr: `<h2>Utilisation du site</h2><p>En utilisant ce site, vous acceptez les présentes conditions. Le contenu est fourni à titre d'information générale sur l'Institut Universitaire ZTF et ses programmes.</p>
<h2>Exactitude des informations</h2><p>Nous nous efforçons de maintenir à jour les informations sur les programmes, les frais et l'admission, mais elles peuvent évoluer. Les montants officiels sont ceux confirmés par le Service des admissions au moment de l'inscription.</p>
<h2>Candidatures</h2><p>L'envoi d'une candidature en ligne ne garantit pas l'admission. Vous certifiez que les informations et documents transmis sont exacts et complets. Les frais de préinscription ne sont pas remboursables sauf mention contraire.</p>
<h2>Propriété intellectuelle</h2><p>Les logos, textes et images de ce site appartiennent à l'Institut Universitaire ZTF ou à leurs propriétaires respectifs et ne peuvent être réutilisés sans autorisation.</p>
<h2>Liens externes</h2><p>Nous ne sommes pas responsables du contenu des sites externes liés depuis ce site.</p>
<h2>Contact</h2><p>Pour toute question sur ces conditions, écrivez à {email}.</p>`,
  },
};

/** Privacy / Terms page. Text is editable in Admin → Settings → Legal pages. */
export default async function LegalPage({ kind, locale }: { kind: Kind; locale: string }) {
  const fr = locale === 'fr';
  const L = await getL(locale);
  const [data, settings] = await Promise.all([getPageData(kind), getSettings()]);
  const body = data.body as Record<string, string> | undefined;
  const custom = body ? ((fr ? body.content_fr : body.content_en) || body.content_en || '') : '';
  const email = settings.email_main || 'info@ztfuniversity.com';
  const html = sanitizeRichText((custom || (fr ? DEFAULTS[kind].fr : DEFAULTS[kind].en)).replace(/\{email\}/g, email));
  const title = kind === 'privacy' ? (L('Privacy Policy', 'Politique de confidentialité')) : (L('Terms & Conditions', "Conditions d'utilisation"));
  const updated = body?.updated_at;

  return (
    <>
      <CmsHero pageKey={kind} locale={locale} fallbackTitle={title} fallbackImage="/images/campus1.png" />
      <article className="py-12 sm:py-16 bg-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          {updated && <p className="text-sm text-gray-500 mb-6">{L('Last updated:', 'Dernière mise à jour :')} {new Date(updated).toLocaleDateString(locale)}</p>}
          <div className="prose-cms" dangerouslySetInnerHTML={{ __html: html }} />
        </div>
      </article>
    </>
  );
}
