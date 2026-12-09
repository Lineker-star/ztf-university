'use client';
import { useL } from '@/lib/i18n/useL';
import { Fragment, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useLocale } from 'next-intl';
import { usePathname } from 'next/navigation';
import { Bot, Send, X, RotateCcw, Sparkles, Loader2 } from 'lucide-react';

type Msg = { role: 'user' | 'assistant'; content: string };
interface Config { enabled: boolean; name: string; welcome_en: string; welcome_fr: string; ai: boolean }

export const OPEN_CHAT_EVENT = 'ztf:open-chat';
/** Open the assistant from anywhere (optionally with a question). */
export function openChat(question?: string) {
  window.dispatchEvent(new CustomEvent(OPEN_CHAT_EVENT, { detail: { question } }));
}

const STORE = 'ztf-chat-v1';

const SUGGESTIONS: [string, string][] = [
  ['What programmes and levels do you offer?', 'Quelles filières et quels niveaux proposez-vous ?'],
  ['How much is the BTech in Software Engineering?', 'Combien coûte la Licence Pro en Génie Logiciel ?'],
  ['Help me choose a career path', 'Aidez-moi à choisir une orientation'],
  ['How do I apply?', 'Comment postuler ?'],
  ['How can I apply to teach at ZTF?', 'Comment postuler comme enseignant ?'],
];

/** Minimal, safe Markdown: paragraphs, bullet lists, **bold**, [links](/path|https://…). No raw HTML. */
function Rich({ text }: { text: string }) {
  const inline = (s: string, key: string) => {
    const out: React.ReactNode[] = [];
    const re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(((?:\/|https:\/\/|mailto:|tel:)[^)\s]*)\)/g;
    let last = 0; let m: RegExpExecArray | null; let i = 0;
    while ((m = re.exec(s))) {
      if (m.index > last) out.push(s.slice(last, m.index));
      if (m[1]) out.push(<strong key={`${key}b${i++}`}>{m[1]}</strong>);
      else if (m[3].startsWith('/')) out.push(<Link key={`${key}l${i++}`} href={m[3]} className="text-[#8a6d27] font-semibold underline underline-offset-2">{m[2]}</Link>);
      else out.push(<a key={`${key}a${i++}`} href={m[3]} target="_blank" rel="noopener noreferrer" className="text-[#8a6d27] font-semibold underline underline-offset-2">{m[2]}</a>);
      last = m.index + m[0].length;
    }
    if (last < s.length) out.push(s.slice(last));
    return out;
  };
  const blocks = text.split(/\n{2,}/);
  return (
    <>
      {blocks.map((b, bi) => {
        const lines = b.split('\n').filter(l => l.trim() !== '');
        if (lines.length && lines.every(l => /^\s*([-*•]|\d+\.)\s+/.test(l))) {
          return <ul key={bi} className="list-disc ps-5 space-y-1 my-1.5">{lines.map((l, li) => <li key={li}>{inline(l.replace(/^\s*([-*•]|\d+\.)\s+/, ''), `${bi}-${li}`)}</li>)}</ul>;
        }
        return (
          <p key={bi} className="my-1.5 first:mt-0 last:mb-0">
            {lines.map((l, li) => <Fragment key={li}>{li > 0 && <br />}{inline(l.replace(/^#{1,4}\s+/, ''), `${bi}-${li}`)}</Fragment>)}
          </p>
        );
      })}
    </>
  );
}

export default function ChatWidget() {
  const locale = useLocale();
  const pathname = usePathname();
  const fr = locale === 'fr';
  const L = useL();
  const [config, setConfig] = useState<Config | null>(null);
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const sendRef = useRef<(q: string) => void>(() => {});

  useEffect(() => {
    setMounted(true); // eslint-disable-line react-hooks/set-state-in-effect -- portal needs the client
    fetch('/api/chat').then(r => (r.ok ? r.json() : null)).then(c => c && setConfig(c)).catch(() => {});
    try { const saved = sessionStorage.getItem(STORE); if (saved) setMessages(JSON.parse(saved)); } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    try { sessionStorage.setItem(STORE, JSON.stringify(messages.slice(-24))); } catch { /* ignore */ }
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => inputRef.current?.focus(), 150);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    // lock background scroll on phones (full-screen sheet)
    const small = window.matchMedia('(max-width: 639px)').matches;
    if (small) document.body.style.overflow = 'hidden';
    return () => { clearTimeout(t); window.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open]);

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    const next: Msg[] = [...messages, { role: 'user', content: q.slice(0, 2000) }];
    setMessages([...next, { role: 'assistant', content: '' }]);
    setInput('');
    setBusy(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: next.filter(m => m.content).slice(-12), locale, page: pathname }),
      });
      if (!res.body) throw new Error('no body');
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let acc = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        acc += dec.decode(value, { stream: true });
        // \u001e = the server switched AI provider mid-answer: keep only the new text.
        const cut = acc.lastIndexOf('\u001e');
        if (cut >= 0) acc = acc.slice(cut + 1);
        setMessages([...next, { role: 'assistant', content: acc }]);
      }
      if (!acc) setMessages([...next, { role: 'assistant', content: L('Sorry, please try again in a moment.', 'Désolé, réessayez dans un instant.') }]);
    } catch {
      setMessages([...next, { role: 'assistant', content: L('Could not connect. Check your connection and try again.', 'Connexion impossible. Vérifiez votre réseau et réessayez.') }]);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => { sendRef.current = q => { void send(q); }; });
  // Open from elsewhere (home page, app menu) — optionally with a question.
  useEffect(() => {
    const onOpen = (e: Event) => {
      const q = (e as CustomEvent<{ question?: string }>).detail?.question;
      setOpen(true);
      if (q) setTimeout(() => sendRef.current(q), 50);
    };
    window.addEventListener(OPEN_CHAT_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_CHAT_EVENT, onOpen);
  }, []);

  if (config && !config.enabled) return null;
  const name = config?.name || 'ZTF Assistant';
  const welcome = (fr ? config?.welcome_fr : config?.welcome_en) || (L('Hello! How can I help you?', 'Bonjour ! Comment puis-je vous aider ?'));

  const panel = open && (
    <div role="dialog" aria-modal="true" aria-label={name} translate="no"
      className="fixed z-[70] inset-0 sm:inset-auto sm:bottom-6 sm:end-6 sm:w-[400px] sm:h-[min(620px,calc(100vh-3rem))] bg-white sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-gray-200 motion-safe:animate-[sheetUp_.25s_ease-out]">
      <header className="flex items-center gap-3 px-4 py-3 bg-[#0A1628] text-white pt-[calc(0.75rem+env(safe-area-inset-top))] sm:pt-3">
        <span className="w-9 h-9 rounded-full bg-[#C9A84C] text-[#0A1628] flex items-center justify-center flex-shrink-0"><Bot className="w-5 h-5" aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <p className="font-bold text-sm leading-tight">{name}</p>
          <p className="text-[11px] text-white/70 flex items-center gap-1"><Sparkles className="w-3 h-3" aria-hidden="true" />{config?.ai === false ? (L('Automatic answers', 'Réponses automatiques')) : (L('AI assistant · ZTF University', 'Assistant IA · ZTF University'))}</p>
        </div>
        {messages.length > 0 && (
          <button type="button" onClick={() => setMessages([])} className="p-2 rounded-lg hover:bg-white/10" aria-label={L('New conversation', 'Nouvelle conversation')} title={L('New conversation', 'Nouvelle conversation')}>
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
        <button type="button" onClick={() => setOpen(false)} className="p-2 rounded-lg hover:bg-white/10" aria-label={L('Close', 'Fermer')}><X className="w-5 h-5" aria-hidden="true" /></button>
      </header>

      <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-gray-50 overscroll-contain" aria-live="polite">
        <div className="bg-white border border-gray-200 rounded-2xl rounded-tl-sm p-3 text-sm text-gray-800 max-w-[90%]">{welcome}</div>
        {messages.length === 0 && (
          <div className="flex flex-col gap-2 pt-1">
            {SUGGESTIONS.map(([en, frS]) => L(en, frS)).map(s => (
              <button key={s} type="button" onClick={() => send(s)}
                className="text-start text-sm bg-white border border-[#C9A84C]/40 text-[#0A1628] rounded-xl px-3 py-2 hover:bg-[#C9A84C]/10 transition">{s}</button>
            ))}
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={m.role === 'user' ? 'flex justify-end' : 'flex'}>
            <div className={`text-sm rounded-2xl p-3 max-w-[88%] break-words ${m.role === 'user' ? 'bg-[#0A1628] text-white rounded-tr-sm whitespace-pre-wrap' : 'bg-white border border-gray-200 text-gray-800 rounded-tl-sm'}`}>
              {m.role === 'assistant'
                ? (m.content ? <Rich text={m.content} /> : <span className="inline-flex items-center gap-2 text-gray-500"><Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />{L('Thinking…', 'Réflexion…')}</span>)
                : m.content}
            </div>
          </div>
        ))}
      </div>

      <form onSubmit={e => { e.preventDefault(); void send(input); }} className="border-t border-gray-200 p-3 bg-white pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-3">
        <div className="flex items-end gap-2">
          <label htmlFor="chat-input" className="sr-only">{L('Your question', 'Votre question')}</label>
          <textarea id="chat-input" ref={inputRef} rows={1} value={input} maxLength={2000}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(input); } }}
            placeholder={L('Ask a question…', 'Posez votre question…')}
            className="flex-1 resize-none max-h-32 border border-gray-300 rounded-xl px-3 py-2.5 text-[16px] sm:text-sm focus:border-[#C9A84C] focus:ring-2 focus:ring-[#C9A84C]/30 outline-none" />
          <button type="submit" disabled={busy || !input.trim()} aria-label={L('Send', 'Envoyer')}
            className="w-11 h-11 flex-shrink-0 rounded-xl bg-[#C9A84C] text-[#0A1628] flex items-center justify-center hover:bg-[#E8C96A] disabled:opacity-40 transition">
            {busy ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : <Send className="w-5 h-5" aria-hidden="true" />}
          </button>
        </div>
        <p className="text-[10px] text-gray-400 mt-1.5 text-center">{L('Answers may contain mistakes; confirm fees with admissions.', 'Les réponses peuvent contenir des erreurs ; vérifiez les frais auprès de l’admission.')}</p>
      </form>
    </div>
  );

  return (
    <>
      {!open && (
        <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog"
          className="group relative w-12 h-12 lg:w-14 lg:h-14 rounded-full shadow-lg bg-[#0A1628] text-[#C9A84C] border-2 border-[#C9A84C] flex items-center justify-center hover:scale-105 transition"
          aria-label={L('Open {name}', 'Ouvrir {name}').replace('{name}', String(name))}>
          <Bot className="w-6 h-6 lg:w-7 lg:h-7" aria-hidden="true" />
          <span className="hidden lg:block absolute end-full me-3 whitespace-nowrap bg-white text-[#0A1628] text-xs font-bold px-3 py-1.5 rounded-full shadow border border-gray-200 opacity-0 group-hover:opacity-100 transition pointer-events-none">
            {L('Questions? Ask me', 'Une question ? Demandez-moi')}
          </span>
        </button>
      )}
      {mounted && panel ? createPortal(panel, document.body) : null}
    </>
  );
}
