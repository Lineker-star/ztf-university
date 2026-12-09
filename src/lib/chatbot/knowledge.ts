/**
 * Builds the knowledge document the AI assistant answers from.
 *
 * Everything comes from the live CMS (same data the public pages render), so
 * whatever the admin edits — programmes, levels, fees, contact details, page
 * text, news, the assistant's own Q&A list — is what the assistant knows.
 *
 * The output is deterministic for a given database state (stable ordering, no
 * timestamps), which keeps the prompt-cache prefix stable between visitors.
 */
import { unstable_cache } from 'next/cache';
import en from '@/messages/en.json';
import {
  getAcademicStructureRaw as getAcademicStructure, getBlogPostsRaw as getBlogPosts, getFacultyRaw as getFaculty, getPageDataRaw as getPageData, getPhones, getResearchRaw as getResearch, getSettingsRaw as getSettings,
} from '@/lib/cms';
import { createPublicClient } from '@/lib/supabase/public';
import { buildTree } from '@/lib/cms/academic';
import { findLevel } from '@/lib/cms/levels';

export interface ChatbotConfig {
  enabled: boolean;
  name: string;
  welcome_en: string;
  welcome_fr: string;
  model: string;
}

const nf = new Intl.NumberFormat('en-US');
const money = (n: number | null | undefined) => (n == null ? 'not published (contact admissions)' : `${nf.format(n)} FCFA`);
const clean = (s: unknown) => String(s ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

/** Public routes the assistant can point visitors to ({locale} is replaced). */
export const SITE_MAP: { path: string; what: string }[] = [
  { path: '/{locale}', what: 'Home page: overview, quick links, latest news' },
  { path: '/{locale}/about', what: 'About the university: history, founder Prof. Zacharias Tanee Fomum, mission, vision, values' },
  { path: '/{locale}/schools', what: 'Institutes, schools, fields/domains and the full fees tables by level (tab "Programmes & Fees")' },
  { path: '/{locale}/schools/programs', what: 'Search every specialty; filter by level (HND/BTS, BTech/Licence Pro, MTech/Master Pro, MBA, vocational), institute, online/on-campus' },
  { path: '/{locale}/schools/programs?level=hnd', what: 'Only HND / BTS programmes' },
  { path: '/{locale}/schools/programs?level=btech', what: 'Only BTech / Licence Pro programmes' },
  { path: '/{locale}/schools/programs?level=mtech', what: 'Only MTech / Master Pro programmes' },
  { path: '/{locale}/schools/programs?level=mba', what: 'Only MBA programmes' },
  { path: '/{locale}/admission', what: 'Admission requirements, steps, documents, deadlines, check application status' },
  { path: '/{locale}/admission/apply', what: 'Online application form (choose institute, specialty and level)' },
  { path: '/{locale}/faculty', what: 'Faculty & staff' },
  { path: '/{locale}/research', what: 'Research areas, projects and publications' },
  { path: '/{locale}/careers', what: 'Careers / jobs: apply online to teach as a part-time or full-time lecturer (form + documents + letter to the Rector)' },
  { path: '/{locale}/careers#apply', what: 'The lecturer application form itself' },
  { path: '/{locale}/careers#status', what: 'Check the status of a lecturer application (reference + email)' },
  { path: '/{locale}/blog', what: 'News and blog articles' },
  { path: '/{locale}/gallery', what: 'Photo gallery of campus life' },
  { path: '/{locale}/media', what: 'Videos and media' },
  { path: '/{locale}/contact', what: 'Contact form, phone numbers, email, WhatsApp, map and office hours' },
  { path: '/{locale}/privacy', what: 'Privacy policy' },
  { path: '/{locale}/terms', what: 'Terms of use' },
];

function flattenMessages(obj: unknown, prefix = '', out: string[] = []): string[] {
  if (typeof obj === 'string') { if (obj.length > 25) out.push(`${prefix}: ${obj}`); return out; }
  if (obj && typeof obj === 'object') for (const [k, v] of Object.entries(obj)) flattenMessages(v, prefix ? `${prefix}.${k}` : k, out);
  return out;
}

async function loadExtra(): Promise<{ qa: { q: string; a: string; c: string }[]; translations: string[] }> {
  const supabase = createPublicClient();
  if (!supabase) return { qa: [], translations: [] };
  const [qa, tr] = await Promise.all([
    supabase.from('chatbot_knowledge').select('question, answer, category, display_order').eq('is_active', true).order('display_order').order('question'),
    supabase.from('site_translations').select('key, value').eq('locale', 'en').order('key'),
  ]);
  return {
    qa: (qa.data || []).map(r => ({ q: clean(r.question), a: String(r.answer || '').trim(), c: clean(r.category) })),
    translations: (tr.data || []).filter(r => String(r.value).length > 25).map(r => `${r.key}: ${clean(r.value)}`),
  };
}

async function build(): Promise<{ text: string; compact: string; config: ChatbotConfig }> {
  const [settings, academic, extra, posts, faculty, research, about] = await Promise.all([
    getSettings(), getAcademicStructure(), loadExtra(), getBlogPosts(), getFaculty(), getResearch(), getPageData('about'),
  ]);
  const s = (k: string) => clean(settings[k]);
  const L: string[] = [];

  L.push('# ZTF University Institute — official knowledge base');
  L.push(`Name: ${s('site_name_en')} (French: ${s('site_name_fr')}). ${s('site_short_en')}.`);
  if (s('site_tagline_en')) L.push(`Motto/tagline: ${s('site_tagline_en')}`);
  if (s('site_description_en')) L.push(`Description: ${s('site_description_en')}`);
  L.push('');
  L.push('## Contact');
  L.push(`Address: ${s('address_en')}`);
  L.push(`Phone: ${getPhones(settings).join(' / ')}`);
  L.push(`Email: ${[s('email_main'), s('email_secondary')].filter(Boolean).join(' / ')}`);
  if (s('whatsapp_number')) L.push(`WhatsApp: +${s('whatsapp_number').replace(/^\+/, '')}`);
  if (s('office_hours_en')) L.push(`Office hours: ${s('office_hours_en')}`);
  const socials = ['facebook', 'instagram', 'youtube', 'tiktok', 'twitter', 'linkedin'].map(k => s(`${k}_url`) && `${k}: ${s(`${k}_url`)}`).filter(Boolean);
  if (socials.length) L.push(`Social media: ${socials.join(' · ')}`);
  L.push('');
  L.push('## Admissions & general fees');
  L.push(`Academic year: ${s('academic_year') || 'see admissions page'}. Admissions currently ${settings.admissions_open === 'false' ? 'CLOSED' : 'OPEN'}.`);
  if (s('application_deadline')) L.push(`Application deadline: ${s('application_deadline')}`);
  if (Number(settings.preregistration_fee)) L.push(`Pre-registration fee: ${money(Number(settings.preregistration_fee))}`);
  if (Number(settings.registration_fee)) L.push(`Registration fee: ${money(Number(settings.registration_fee))}`);
  if (s('fees_note_en')) L.push(`Fees note: ${s('fees_note_en')}`);
  L.push('');

  L.push('## Qualification levels');
  for (const lv of academic.levels) {
    L.push(`- ${lv.short_en} (French name: ${lv.short_fr}) = ${lv.name_en} / ${lv.name_fr}. ${clean(lv.description_en)} Typical duration: ${lv.default_duration_years ?? '—'} year(s). Fees are per ${lv.fee_period}.`);
  }
  L.push('Naming rule: in English and every language except French say HND, BTech, MTech; in French say BTS, Licence Pro, Master Pro. ZTF does NOT offer "BSc" or "MSc" degrees — the bachelor is the BTech (Licence Pro) and the master is the MTech (Master Pro) or MBA.');
  L.push('');

  L.push('## Institutes, schools, specialties, levels and tuition');
  L.push('Format: specialty — level: tuition (duration) [extra fees] {entry requirement}. Only specialties/levels listed here exist; if a level is not listed for a specialty it is not offered.');
  for (const inst of buildTree(academic)) {
    L.push(`### ${inst.code_en} — ${inst.name_en} (French: ${inst.code_fr} — ${inst.name_fr}) [${inst.kind.replace('_', ' ')}]`);
    if (inst.description_en) L.push(clean(inst.description_en));
    const line = (p: (typeof inst.programs)[number]) => {
      const lv = findLevel(academic.levels, p.level_code);
      const parts = [`- ${p.name_en}${p.name_fr && p.name_fr !== p.name_en ? ` (FR: ${p.name_fr})` : ''} — ${lv ? `${lv.short_en}/${lv.short_fr}` : p.level || 'level n/a'}: ${money(p.tuition_fee_xaf)}${p.tuition_fee_xaf != null ? (lv?.fee_period === 'programme' || inst.kind === 'vocational' ? ' for the programme' : ' per year') : ''}`];
      if (p.duration_years) parts.push(`(${p.duration_years} yr)`);
      if (p.registration_fee_xaf) parts.push(`[registration ${money(p.registration_fee_xaf)}]`);
      if (p.other_fees.length) parts.push(`[${p.other_fees.map(o => `${o.label_en} ${money(o.amount)}`).join('; ')}]`);
      if (p.fee_notes_en) parts.push(`[note: ${clean(p.fee_notes_en)}]`);
      if (p.is_online) parts.push('[available online]');
      if (p.entry_requirement_en) parts.push(`{${clean(p.entry_requirement_en)}}`);
      if (p.description_en) parts.push(`— ${clean(p.description_en).slice(0, 300)}`);
      return parts.join(' ');
    };
    for (const sc of inst.schools) {
      L.push(`#### ${sc.name_en} (FR: ${sc.name_fr})`);
      if (sc.description_en) L.push(clean(sc.description_en));
      if (sc.fields.length) L.push(`Fields/domains: ${sc.fields.map(f => f.name_en).join(', ')}`);
      sc.programs.forEach(p => L.push(line(p)));
    }
    for (const f of inst.fields) {
      L.push(`#### Field: ${f.name_en} (FR: ${f.name_fr})`);
      f.programs.forEach(p => L.push(line(p)));
    }
    const shown = new Set([...inst.schools.flatMap(x => x.programs), ...inst.fields.flatMap(x => x.programs)].map(p => p.id));
    inst.programs.filter(p => !shown.has(p.id)).forEach(p => L.push(line(p)));
  }
  L.push('');

  L.push('## Careers — jobs for lecturers');
  L.push(`ZTF University recruits PART-TIME lecturers (teach some courses each semester alongside another job, paid per teaching hour) and FULL-TIME lecturers (permanent teaching staff: teaching, student and project supervision, research). Applications are currently ${settings.jobs_open === 'false' ? 'CLOSED' : 'OPEN'}.`);
  L.push('How to apply: go to /{locale}/careers, choose the position (part-time or full-time), fill in the online form and upload the documents. There is no application fee.');
  L.push('Form contents: personal details and contacts; highest qualification, its field and awarding institution; domain of expertise; courses they can teach; years of relevant experience; relevant working experience (required); teaching experience; publications/research; teaching languages; availability (weekdays, evenings, weekends, full-time); preferred institute; date available; LinkedIn/online profile; any other important information.');
  L.push('Required documents (PDF, JPG, PNG or WEBP, max 20 MB each; large photos are reduced automatically; iPhone HEIC photos are not accepted): 1) scan of the national ID card or passport, 2) updated CV in PDF, 3) scan of the highest academic certificate, 4) an application letter addressed to the Rector of ZTF University — either upload a signed scan or write the letter directly in the form.');
  L.push('After submitting: the candidate gets a reference number (JOB-YYYY-XXXXXX) on screen and by email; the Office of the Rector reviews applications; shortlisted candidates are invited to an interview or a teaching demonstration and are informed of the decision by email or phone. Candidates can check their status at any time at /{locale}/careers#status with their reference and email.');
  if (/^https?:\/\//.test(s('jobs_external_url'))) L.push(`Specialised application portal (extra forms and recruitment questions): ${s('jobs_external_url')} — the Careers page has a button that opens it.`);
  L.push('');

  if (extra.qa.length) {
    L.push('## Official answers written by the university (highest priority)');
    for (const r of extra.qa) L.push(`Q: ${r.q}\nA: ${r.a}`);
    L.push('');
  }

  const aboutText = Object.entries(about).map(([k, v]) => `${k}: ${clean(JSON.stringify(v)).slice(0, 1500)}`);
  if (aboutText.length) { L.push('## About page content'); L.push(...aboutText); L.push(''); }

  L.push('## Website text (English)');
  L.push(...flattenMessages(en).filter(l => !/^(errors|toast|common|phrases)\./.test(l)));
  if (extra.translations.length) L.push(...extra.translations);
  L.push('');

  if (faculty.length) {
    L.push('## Faculty & staff');
    faculty.slice(0, 60).forEach(f => L.push(`- ${[f.title, clean(f.full_name)].filter(Boolean).join(' ')}${f.role ? `, ${clean(f.role)}` : ''}${f.department ? ` (${clean(f.department)})` : ''}${f.specializations.length ? ` — ${f.specializations.join(', ')}` : ''}`));
    L.push('');
  }
  if (research.length) {
    L.push('## Research publications');
    research.slice(0, 30).forEach(r => L.push(`- ${clean(r.title_en)}${r.authors ? ` — ${clean(r.authors)}` : ''}${r.date ? ` (${r.date.slice(0, 10)})` : ''}`));
    L.push('');
  }
  if (posts.length) {
    L.push('## Latest news articles (link: /{locale}/blog/<slug>)');
    posts.slice(0, 15).forEach(p => L.push(`- ${clean(p.title_en)} (slug: ${p.slug}${p.published_at ? `, ${String(p.published_at).slice(0, 10)}` : ''}): ${clean(p.excerpt_en).slice(0, 240)}`));
    L.push('');
  }

  L.push('## Website pages (use these for navigation help; replace {locale} with the visitor\'s language code)');
  SITE_MAP.forEach(p => L.push(`- ${p.path} — ${p.what}`));
  L.push('Mobile app: the site installs as an app — tap "Get the app" on the home page or in the Menu tab. It updates automatically.');

  const config: ChatbotConfig = {
    enabled: settings.chatbot_enabled !== 'false',
    name: s('chatbot_name') || 'ZTF Assistant',
    welcome_en: s('chatbot_welcome_en') || 'Hello! Ask me about programmes, fees, admission, careers or how to use this site.',
    welcome_fr: s('chatbot_welcome_fr') || 'Bonjour ! Posez-moi vos questions sur les filières, les frais, l’admission, les carrières ou le site.',
    model: s('chatbot_model') || 'claude-opus-5-5',
  };
  const text = L.join('\n');
  return { text, compact: compactKnowledge(text), config };
}

/**
 * Short version (about a quarter of the size) for providers with small limits
 * (free tiers, small models): keeps levels, every specialty with its level and
 * fee, contacts, admissions, the official Q&A and the site map; drops long
 * descriptions, page text, faculty, research and news.
 */
export function compactKnowledge(text: string): string {
  const DROP = /^## (About page content|Website text|Faculty & staff|Research publications|Latest news)/;
  return text
    .split(/\n(?=## )/)
    .filter(section => !DROP.test(section))
    .map(section => section.split('\n').map(line => {
      if (line.startsWith('- ')) {
        // "- name — level: fee (duration) [...] {entry} — description" → drop the description, shorten the entry text
        const parts = line.split(' — ');
        const kept = parts.length > 2 ? parts.slice(0, 2).join(' — ') : line;
        return kept.replace(/\{([^}]{0,120})[^}]*\}/, '{$1}');
      }
      if (line.startsWith('Q: ') || line.startsWith('A: ') || line.startsWith('#')) return line;
      return line.length > 300 ? `${line.slice(0, 300)}…` : line;
    }).join('\n'))
    .join('\n');
}

/** Cached for 5 minutes and invalidated by the admin "Publish" (tag "cms"). */
export const getChatKnowledge = unstable_cache(build, ['chatbot-knowledge-v3'], { revalidate: 300, tags: ['cms', 'chatbot'] });
