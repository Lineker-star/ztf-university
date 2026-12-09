import { useL } from '@/lib/i18n/useL';
import { MapPin, Phone, Mail, Clock } from 'lucide-react';
import type { FooterContact } from '@/components/layout/Footer';

export default function ContactStrip({ contact, locale }: { contact: FooterContact; locale: string }) {
  const fr = locale === 'fr';
  const L = useL();
  const items = [
    { icon: MapPin, label: L('Location', 'Adresse'), lines: [contact.address] },
    { icon: Phone, label: L('Phone', 'Téléphone'), lines: contact.phones.slice(0, 2), href: (v: string) => `tel:${v.replace(/[^\d+]/g, '')}` },
    { icon: Mail, label: 'Email', lines: contact.emails.slice(0, 1), href: (v: string) => `mailto:${v}` },
    { icon: Clock, label: L('Office Hours', 'Horaires'), lines: [contact.hours] },
  ].filter(i => i.lines.some(Boolean));

  return (
    <section className="py-12 bg-[#0A1628] border-t border-white/10" aria-label={L('Contact details', 'Coordonnées')}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 text-white">
          {items.map(({ icon: Icon, label, lines, href }) => (
            <div key={label} className="flex gap-4 items-start">
              <span className="w-10 h-10 bg-[#C9A84C]/20 rounded-lg flex items-center justify-center flex-shrink-0"><Icon className="w-5 h-5 text-[#C9A84C]" aria-hidden="true" /></span>
              <div className="min-w-0">
                <div className="text-xs text-gray-400 mb-1 uppercase tracking-wider">{label}</div>
                {lines.filter(Boolean).map(l => href
                  ? <a key={l} href={href(l)} className="block text-sm hover:text-[#C9A84C] break-words">{l}</a>
                  : <div key={l} className="text-sm">{l}</div>)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
