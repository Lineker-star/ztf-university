'use client';
import { useEffect, useState } from 'react';
import Image from 'next/image';
import { isOptimizable } from '@/lib/utils';

/** Cross-fading background slideshow (respects prefers-reduced-motion). */
export default function HeroBackground({
  images, intervalMs = 6000, position = 'center', alt = '',
}: { images: string[]; intervalMs?: number; position?: string; alt?: string }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (images.length < 2) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => setIndex(i => (i + 1) % images.length), Math.max(intervalMs, 3000));
    return () => clearInterval(timer);
  }, [images.length, intervalMs]);

  return (
    <div className="absolute inset-0" aria-hidden="true">
      {images.map((src, i) => (
        <Image
          key={src + i}
          src={src}
          alt={i === index ? alt : ''}
          fill
          priority={i === 0}
          unoptimized={!isOptimizable(src)}
          sizes="100vw"
          className={`object-cover transition-opacity duration-1000 ${i === index ? 'opacity-100' : 'opacity-0'}`}
          style={{ objectPosition: position }}
        />
      ))}
    </div>
  );
}
