import { useState } from 'react';
import { fallbackGradient, initials } from '../lib/format';

interface Props {
  src?: string;
  alt: string;
  title?: string;
  className?: string;
  /** Показывать инициалы поверх градиента, если картинка не загрузилась */
  showInitials?: boolean;
  eager?: boolean;
}

/**
 * Постер с аккуратной деградацией: пока грузится — шиммер,
 * если CDN недоступен — градиент с инициалами вместо «битой» картинки.
 */
export function SmartImage({ src, alt, title, className, showInitials = false, eager }: Props) {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const seed = title ?? alt;

  if (!src || state === 'error') {
    return (
      <div
        className="poster__fallback"
        style={{ background: fallbackGradient(seed) }}
        role="img"
        aria-label={alt}
      >
        {showInitials ? initials(seed) : null}
      </div>
    );
  }

  return (
    <>
      {state === 'loading' && (
        <div className="skeleton" style={{ position: 'absolute', inset: 0 }} aria-hidden />
      )}
      <img
        className={className}
        src={src}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setState('ready')}
        onError={() => setState('error')}
        style={{ opacity: state === 'ready' ? 1 : 0, transition: 'opacity .25s ease' }}
      />
    </>
  );
}

/** Миниатюра фиксированного размера (расписание, история) с корректным fallback */
export function SmartThumb({
  src,
  alt,
  title,
  width = 46,
  height = 64,
}: {
  src?: string;
  alt: string;
  title?: string;
  width?: number;
  height?: number;
}) {
  return (
    <div className="thumb" style={{ width, height }}>
      <SmartImage src={src} alt={alt} title={title} showInitials />
    </div>
  );
}
