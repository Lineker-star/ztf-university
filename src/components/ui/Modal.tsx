'use client';
import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

/** Accessible modal dialog: Escape closes, focus moves in and is restored on close. */
export default function Modal({ isOpen, onClose, title, children, size = 'md' }: ModalProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    document.body.style.overflow = 'hidden';
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCloseRef.current(); };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        className={cn('relative bg-white rounded-2xl shadow-2xl w-full max-h-[92vh] overflow-y-auto outline-none', {
          'max-w-sm': size === 'sm',
          'max-w-lg': size === 'md',
          'max-w-2xl': size === 'lg',
          'max-w-4xl': size === 'xl',
        })}
      >
        {title ? (
          <div className="flex items-center justify-between p-5 sm:p-6 border-b border-gray-100 sticky top-0 bg-white z-10">
            <h2 id={titleId} className="text-lg sm:text-xl font-bold text-[#0A1628]">{title}</h2>
            <button type="button" onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100 transition" aria-label="Close">
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button type="button" onClick={onClose} className="absolute top-4 right-4 p-2 rounded-lg hover:bg-gray-100 transition z-10" aria-label="Close">
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        )}
        <div className="p-5 sm:p-6">{children}</div>
      </div>
    </div>
  );
}
