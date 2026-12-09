'use client';
import { useL } from '@/lib/i18n/useL';
import Link from 'next/link';
import { useLocale } from 'next-intl';
import { BookOpen, Wallet, GraduationCap, Bot, ClipboardList, Newspaper, Phone, School, Briefcase } from 'lucide-react';
import { openChat } from '@/components/shared/ChatWidget';

/** App-style launcher shown under the hero on phones and tablets. */
export default function AppQuickActions({ admissionsOpen }: { admissionsOpen: boolean }) {
  const locale = useLocale();
  const fr = locale === 'fr';
  const L = useL();
  const base = `/${locale}`;
  const items: { label: string; Icon: typeof BookOpen; href?: string; onClick?: () => void; accent?: boolean }[] = [
    { label: L('Programmes', 'Filières'), Icon: BookOpen, href: `${base}/schools/programs` },
    { label: L('Fees', 'Frais'), Icon: Wallet, href: `${base}/schools#fees` },
    admissionsOpen
      ? { label: L('Apply', 'Postuler'), Icon: GraduationCap, href: `${base}/admission/apply`, accent: true }
      : { label: 'Admission', Icon: ClipboardList, href: `${base}/admission`, accent: true },
    { label: L('Ask AI', 'Assistant IA'), Icon: Bot, onClick: () => openChat() },
    { label: L('Institutes', 'Instituts'), Icon: School, href: `${base}/schools` },
    { label: L('Jobs', 'Emplois'), Icon: Briefcase, href: `${base}/careers` },
    { label: L('News', 'Actualités'), Icon: Newspaper, href: `${base}/blog` },
    { label: 'Contact', Icon: Phone, href: `${base}/contact` },
  ];
  const cls = (accent?: boolean) =>
    `flex flex-col items-center gap-1.5 p-2 rounded-2xl active:scale-95 transition ${accent ? 'bg-[#C9A84C] text-[#0A1628]' : 'bg-white text-[#0A1628]'} shadow-sm border border-gray-100`;
  const icon = (Icon: typeof BookOpen, accent?: boolean) => (
    <span className={`w-11 h-11 rounded-xl flex items-center justify-center ${accent ? 'bg-[#0A1628] text-[#C9A84C]' : 'bg-[#0A1628]/5 text-[#0A1628]'}`}>
      <Icon className="w-5 h-5" aria-hidden="true" />
    </span>
  );

  return (
    <nav aria-label={L('Quick access', 'Accès rapide')} className="lg:hidden relative z-20 -mt-6 px-4">
      <ul className="max-w-2xl mx-auto grid grid-cols-4 gap-2.5 bg-gray-50/95 backdrop-blur rounded-3xl p-3 shadow-xl border border-gray-100">
        {items.map(it => (
          <li key={it.href || it.label}>
            {it.href ? (
              <Link href={it.href} className={cls(it.accent)}>
                {icon(it.Icon, it.accent)}
                <span className="text-[11px] font-semibold text-center leading-tight line-clamp-1">{it.label}</span>
              </Link>
            ) : (
              <button type="button" onClick={it.onClick} className={`w-full ${cls(it.accent)}`}>
                {icon(it.Icon, it.accent)}
                <span className="text-[11px] font-semibold text-center leading-tight line-clamp-1">{it.label}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
