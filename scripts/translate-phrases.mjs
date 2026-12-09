#!/usr/bin/env node
/**
 * Collects every inline phrase written as L('English', 'Français') (and the
 * { en: '…', fr: '…' } constant pairs shown through L) from the public site,
 * then writes the `phrases` namespace of src/messages/<locale>.json:
 *   en / fr  → the texts from the code
 *   others   → existing translations are kept; new phrases are machine
 *              translated (Google), protecting names such as BTech, HND, ZTF.
 * Admins can correct any phrase in Admin → Site Text & Translations.
 *
 *   node scripts/translate-phrases.mjs            # add/translate new phrases
 *   node scripts/translate-phrases.mjs --retranslate   # redo all machine translations
 */
import fs from 'node:fs';
import path from 'node:path';

import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIRS = ['src/app/[locale]', 'src/components'];
const OTHER = { es: 'es', de: 'de', pt: 'pt', zh: 'zh-CN', ar: 'ar', ko: 'ko', nl: 'nl', ru: 'ru' };
const retranslate = process.argv.includes('--retranslate');

function phraseKey(en) {
  let h = 0x811c9dc5;
  for (let i = 0; i < en.length; i++) { h ^= en.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return `p_${(h >>> 0).toString(36)}`;
}

const BS = String.fromCharCode(92);
const S = `'(?:[^'${BS}${BS}${BS}n]|${BS}${BS}.)*'|"(?:[^"${BS}${BS}${BS}n]|${BS}${BS}.)*"`;
const unq = lit => {
  const q = lit[0];
  const body = lit.slice(1, -1);
  let out = '';
  for (let i = 0; i < body.length; i++) {
    if (body[i] === BS && i + 1 < body.length) {
      const c = body[++i];
      out += c === 'n' ? '\n' : c === 't' ? '\t' : c;
    } else out += body[i];
  }
  void q;
  return out;
};
const RULES = [
  new RegExp(`\\b(?:L|f)\\(\\s*(${S})\\s*,\\s*(${S})\\s*\\)`, 'g'),
  new RegExp(`\\ben:\\s*(${S})\\s*,\\s*fr:\\s*(${S})`, 'g'),
  new RegExp(`\\[\\s*'[a-z_]+'\\s*,\\s*(${S})\\s*,\\s*(${S})\\s*,\\s*'[^']*'\\s*\\]`, 'g'),
  // [English, French] tuples such as the chat suggestions (English must contain a space).
  new RegExp(`\\[\\s*('[A-Z][^'\\n]* [^'\\n]*')\\s*,\\s*(${S})\\s*\\]`, 'g'),
];

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(e.name)) out.push(p);
  }
  return out;
}

const pairs = new Map(); // key → { en, fr }
for (const d of DIRS) {
  for (const file of walk(path.join(ROOT, d))) {
    const src = fs.readFileSync(file, 'utf8');
    if (!/\bL\(/.test(src) && !/const f = L;/.test(src)) continue;
    for (const re of RULES) {
      for (const m of src.matchAll(re)) {
        const en = unq(m[1]); const fr = unq(m[2]);
        if (!/[A-Za-z]{2}/.test(en)) continue;
        pairs.set(phraseKey(en), { en, fr });
      }
    }
  }
}
console.log(`${pairs.size} phrases found`);

// ── Protect names / placeholders before machine translation ───────────────
const PROTECTED = ['ZTF University Institute', 'Zacharias Tanee Fomum', 'ZTF University', 'IU-ZTF', 'ZTF', 'Licence Pro', 'Master Pro',
  'BTech', 'MTech', 'HND', 'BTS', 'MBA', 'GCE', 'FCFA', 'XAF', 'WhatsApp', 'Facebook', 'YouTube', 'TikTok', 'Instagram', 'LinkedIn',
  'World Conquest Science', 'WCS', 'HIACOMST', 'HILEPMAH', 'HIHS', 'IFPDD', 'IFPSH', 'SHP', 'Bertoua', 'Koumé', '.apk', 'Android', 'iPhone', 'iOS', 'PDF']
  .sort((a, b) => b.length - a.length);
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PROT_RE = new RegExp(`(\\{\\w+\\}|https?://\\S+|[\\w.+-]+@[\\w-]+\\.[\\w.]+|${PROTECTED.map(esc).join('|')})`, 'g');
const protect = t => { const tok = []; return { text: t.replace(PROT_RE, m => { tok.push(m); return `ZQX${tok.length - 1}`; }), tok }; };
const unprotect = (t, tok) => t.replace(/ZQX\s?(\d+)/g, (m, i) => tok[+i] ?? m);

async function google(texts, tl) {
  const out = new Array(texts.length).fill(null);
  let i = 0;
  while (i < texts.length) {
    const idx = []; let size = 0;
    while (i < texts.length && idx.length < 60 && size + texts[i].length < 4000) { idx.push(i); size += texts[i].length + 1; i++; }
    if (!idx.length) { idx.push(i); i++; }
    const prot = idx.map(k => protect(texts[k].replace(/\n/g, ' ⏎ ')));
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&dt=t&tl=${tl}`, {
          method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
          body: `q=${encodeURIComponent(prot.map(p => p.text).join('\n'))}`,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const j = await res.json();
        const lines = j[0].map(x => x[0]).join('').split('\n');
        if (lines.length !== idx.length) {
          // misaligned batch: fall back to one request per text
          for (let n = 0; n < idx.length; n++) out[idx[n]] = (await google([texts[idx[n]]], tl))[0];
        } else idx.forEach((k, n) => { out[k] = unprotect(lines[n], prot[n].tok).replace(/\s?⏎\s?/g, '\n').trim(); });
        break;
      } catch (e) {
        if (attempt === 2) console.warn(`  ${tl}: batch failed (${e.message})`);
        await new Promise(r => setTimeout(r, 1500 * (attempt + 1)));
      }
    }
  }
  return out;
}

const msgPath = l => path.join(ROOT, 'src/messages', `${l}.json`);
const readMsgs = l => JSON.parse(fs.readFileSync(msgPath(l), 'utf8'));
const writeMsgs = (l, m) => fs.writeFileSync(msgPath(l), JSON.stringify(m, null, 2) + '\n');
const sorted = obj => Object.fromEntries(Object.entries(obj).sort(([a], [b]) => a.localeCompare(b)));

/** Exact translations for ambiguous short phrases (university context). */
const G = (es, de, pt, zh, ar, ko, nl, ru) => ({ es, de, pt, zh, ar, ko, nl, ru });
const GLOSSARY = {
  Programme: G('Programa', 'Studiengang', 'Programa', '课程', 'البرنامج', '프로그램', 'Opleiding', 'Программа'),
  Programmes: G('Programas', 'Studiengänge', 'Programas', '课程', 'البرامج', '프로그램', 'Opleidingen', 'Программы'),
  programmes: G('programas', 'Studiengänge', 'programas', '课程', 'البرامج', '프로그램', 'opleidingen', 'программы'),
  'programme(s)': G('programa(s)', 'Studiengang/-gänge', 'programa(s)', '课程', 'برنامج (برامج)', '프로그램', 'opleiding(en)', 'программа(ы)'),
  Fees: G('Tasas', 'Studiengebühren', 'Propinas', '学费', 'الرسوم', '학비', 'Collegegeld', 'Стоимость обучения'),
  'Fee / year': G('Tasa / año', 'Gebühr / Jahr', 'Propina / ano', '学费/年', 'الرسوم / سنة', '학비 / 년', 'Collegegeld / jaar', 'Стоимость / год'),
  'Fee ↑': G('Tasa ↑', 'Gebühr ↑', 'Propina ↑', '学费 ↑', 'الرسوم ↑', '학비 ↑', 'Collegegeld ↑', 'Стоимость ↑'),
  'Fee ↓': G('Tasa ↓', 'Gebühr ↓', 'Propina ↓', '学费 ↓', 'الرسوم ↓', '학비 ↓', 'Collegegeld ↓', 'Стоимость ↓'),
  Admissions: G('Admisiones', 'Zulassung', 'Admissões', '招生', 'القبول', '입학', 'Toelating', 'Приём'),
  Admission: G('Admisión', 'Zulassung', 'Admissão', '招生', 'القبول', '입학', 'Toelating', 'Поступление'),
  'contact admissions': G('contacte con admisiones', 'Zulassungsstelle kontaktieren', 'contacte as admissões', '联系招生办', 'تواصل مع مكتب القبول', '입학처에 문의', 'neem contact op met toelating', 'свяжитесь с приёмной комиссией'),
  'Specialty, school, field…': G('Especialidad, escuela, área…', 'Fachrichtung, Schule, Bereich…', 'Especialidade, escola, área…', '专业、学校、领域…', 'التخصص، المدرسة، المجال…', '전공, 학교, 분야…', 'Specialisatie, school, vakgebied…', 'Специальность, школа, направление…'),
  'Programme Selection': G('Selección de programa', 'Wahl des Studiengangs', 'Seleção de programa', '课程选择', 'اختيار البرنامج', '프로그램 선택', 'Opleidingskeuze', 'Выбор программы'),
};
/** Substring fixes applied to phrases about programmes / fees / admission. */
const FIXES = {
  zh: [['节目', '课程'], ['程序', '课程'], ['入场费', '招生'], ['入场', '招生']],
  de: [['Eintritt', 'Zulassung'], ['Spezialitäten', 'Fachrichtungen'], ['Spezialität', 'Fachrichtung']],
  ru: [['Сборы', 'Стоимость'], ['сборы', 'стоимость'], ['Комиссия', 'Стоимость'], ['вход', 'поступление'], ['поля', 'направления']],
  ko: [['입장', '입학']],
  es: [['entrada', 'admisión']],
  pt: [['entrada', 'admissão']],
  nl: [['toegang', 'toelating']],
};

const keys = [...pairs.keys()];
for (const l of ['en', 'fr']) {
  const m = readMsgs(l);
  m.phrases = sorted(Object.fromEntries(keys.map(k => [k, pairs.get(k)[l]])));
  writeMsgs(l, m);
}
for (const [l, tl] of Object.entries(OTHER)) {
  const m = readMsgs(l);
  const prev = m.phrases || {};
  const todo = keys.filter(k => retranslate || !prev[k]);
  const translated = todo.length ? await google(todo.map(k => pairs.get(k).en), tl) : [];
  const next = {};
  for (const k of keys) next[k] = prev[k] && !retranslate ? prev[k] : null;
  todo.forEach((k, n) => { next[k] = translated[n]; });
  for (const k of keys) if (!next[k]) delete next[k];
  // Context fixes for short phrases machine translation gets wrong.
  for (const k of keys) {
    const en = pairs.get(k).en;
    if (GLOSSARY[en]?.[l]) next[k] = GLOSSARY[en][l];
    else if (next[k] && FIXES[l] && /programme|fee|admission/i.test(en)) for (const [a, b] of FIXES[l]) next[k] = next[k].split(a).join(b);
  }
  m.phrases = sorted(next);
  writeMsgs(l, m);
  console.log(`${l}: ${todo.length} translated, ${Object.keys(next).length}/${keys.length} total`);
}
