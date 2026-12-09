'use client';
import { useL } from '@/lib/i18n/useL';
import { useLocale } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import type { HomeStat } from '@/lib/cms/types';

function CountUp({ value }: { value: string }) {
  const match = value.match(/^(\D*)(\d+)(.*)$/);
  const target = match ? parseInt(match[2], 10) : 0;
  const [count, setCount] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { const t = setTimeout(() => setCount(target), 0); return () => clearTimeout(t); }
    let interval: ReturnType<typeof setInterval> | undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const steps = 50; let current = 0;
      interval = setInterval(() => {
        current += target / steps;
        if (current >= target) { setCount(target); clearInterval(interval); } else setCount(Math.floor(current));
      }, 1600 / steps);
    });
    observer.observe(ref.current);
    return () => { observer.disconnect(); if (interval) clearInterval(interval); };
  }, [target]);

  if (!match) return <span>{value}</span>;
  return <span ref={ref} aria-label={value}><span aria-hidden="true">{match[1]}{count}{match[3]}</span></span>;
}

/** Key figures — edited in Admin → Home page → Statistics. */
export default function StatsSection({ stats }: { stats: HomeStat[] }) {
  const fr = useLocale() === 'fr';
  const L = useL();
  if (!stats.length) return null;
  const cols = stats.length >= 6 ? 'lg:grid-cols-6' : stats.length === 5 ? 'lg:grid-cols-5' : 'lg:grid-cols-4';
  return (
    <section className="bg-[#0A1628] py-6 sm:py-12 border-y border-[#C9A84C]/20" aria-label={L('Key figures', 'Chiffres clés')}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <dl className={`grid grid-cols-2 md:grid-cols-3 ${cols} gap-6 text-center`}>
          {stats.map((s, i) => (
            <div key={i} className="flex flex-col-reverse">
              <dt className="text-gray-300 text-xs sm:text-sm mt-1 leading-tight">{fr ? s.label_fr || s.label_en : s.label_en}</dt>
              <dd className="text-3xl md:text-4xl font-bold text-[#C9A84C] font-heading"><CountUp value={s.value} /></dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
