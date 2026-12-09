'use client';
import { useState, useEffect } from 'react';
import Image from 'next/image';
import { isOptimizable } from '@/lib/utils';

export interface Slide { src: string; position?: string }

export const DEFAULT_SLIDES: Slide[] = [
  { src: '/images/campus1.png', position: 'center' },
  { src: '/images/campus2.png', position: 'center' },
  { src: '/images/students-group.jpeg', position: 'top' },
  { src: '/images/1.jpg', position: 'top' },
];

/** Full-height cross-fading hero background. Slides are managed in Admin → Hero sections ("home"). */
export default function HeroSlideshow({ children, slides = DEFAULT_SLIDES, overlayOpacity = 0.72, intervalMs = 8000, label = 'Slide' }: {
  children: React.ReactNode; slides?: Slide[]; overlayOpacity?: number; intervalMs?: number; label?: string;
}) {
  const list = slides.length ? slides : DEFAULT_SLIDES;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (list.length < 2 || paused) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => setIndex(i => (i + 1) % list.length), Math.max(3000, intervalMs));
    return () => clearInterval(timer);
  }, [list.length, intervalMs, paused]);

  return (
    <section className="relative min-h-[64svh] sm:min-h-[80svh] lg:min-h-[100svh] flex items-center justify-center overflow-hidden bg-[#0A1628]"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="absolute inset-0" aria-hidden="true">
        {list.map((s, i) => (
          <div key={s.src + i} className={`absolute inset-0 transition-opacity duration-1000 ${i === index ? 'opacity-100' : 'opacity-0'}`}>
            <Image src={s.src} alt="" fill sizes="100vw" priority={i === 0}
              className={`object-cover ${i === index ? 'hero-slide-active' : ''}`} style={{ objectPosition: s.position || 'center' }}
              unoptimized={!isOptimizable(s.src)} />
          </div>
        ))}
        <div className="absolute inset-0 z-10" style={{ backgroundColor: `rgba(10,22,40,${overlayOpacity})` }} />
        <div className="absolute inset-0 z-10 bg-gradient-to-t from-[#0A1628]/80 via-transparent to-[#0A1628]/20" />
      </div>

      {list.length > 1 && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-30 flex gap-2">
          {list.map((_, i) => (
            <button key={i} type="button" onClick={() => setIndex(i)} aria-label={`${label} ${i + 1}`} aria-current={i === index}
              className={`transition-all duration-300 rounded-full ${i === index ? 'w-8 h-2 bg-[#C9A84C]' : 'w-2 h-2 bg-white/50 hover:bg-white/80'}`} />
          ))}
        </div>
      )}
      <div className="relative z-20 w-full">{children}</div>
    </section>
  );
}
