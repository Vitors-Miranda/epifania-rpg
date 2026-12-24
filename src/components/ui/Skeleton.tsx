import React, { useEffect, useRef, useState } from 'react';

/**
 * Base de skeleton do Epifania (anos 1930):
 * - verde-obsidiana translúcido + borda âmbar sutil + shimmer diagonal em latão;
 * - shimmer animado só com transform (GPU) e estático com prefers-reduced-motion.
 */
export const Skeleton: React.FC<{
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}> = ({ className = '', style, children }) => (
  <div
    aria-hidden="true"
    className={`epi-skeleton rounded-lg ${className}`}
    style={style}
  >
    {children}
  </div>
);

/**
 * Container acessível de carregamento: anuncia o estado via role="status"
 * e marca aria-busy="true" enquanto os skeletons estão visíveis.
 */
export const SkeletonGroup: React.FC<{
  label: string;
  className?: string;
  children: React.ReactNode;
}> = ({ label, className = '', children }) => (
  <div role="status" aria-busy="true" aria-live="polite" className={className}>
    <span className="sr-only">{label}</span>
    {children}
  </div>
);

/**
 * Imagem com skeleton dentro da moldura até o onLoad. Em erro mostra um
 * fallback discreto (ou o conteúdo passado em `fallback`), nunca um skeleton infinito.
 */
export const SkeletonImage: React.FC<{
  src: string;
  alt: string;
  wrapperClassName?: string;
  imgClassName?: string;
  draggable?: boolean;
  fallback?: React.ReactNode;
  fallbackLabel?: string;
}> = ({
  src,
  alt,
  wrapperClassName = '',
  imgClassName = '',
  draggable,
  fallback,
  fallbackLabel = 'Imagem indisponível',
}) => {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    setState('loading');
    const img = imgRef.current;
    if (img && img.complete) {
      setState(img.naturalWidth > 0 ? 'ready' : 'error');
    }
  }, [src]);

  if (state === 'error') {
    if (fallback) {
      return <span className={wrapperClassName}>{fallback}</span>;
    }
    return (
      <span
        className={`flex items-center justify-center bg-[#111c17] text-center font-mono text-[9px] uppercase tracking-wider text-amber-200/50 ${wrapperClassName}`}
      >
        {fallbackLabel}
      </span>
    );
  }

  return (
    <span className={`relative inline-flex overflow-hidden ${wrapperClassName}`}>
      {state === 'loading' && (
        <Skeleton className="absolute inset-0 z-10 rounded-none" />
      )}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        draggable={draggable}
        onLoad={() => setState('ready')}
        onError={() => setState('error')}
        className={`${imgClassName} transition-opacity duration-200 ${
          state === 'ready' ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </span>
  );
};
