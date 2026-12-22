import React, { useEffect, useRef, useState } from 'react';
import { motion } from '../../motion/tokens';
import { usePrefersReducedMotion } from '../../motion/usePrefersReducedMotion';

interface PageTransitionProps {
  /** Muda quando a rota/aba/contexto muda. Troca a chave e re-anima. */
  routeKey: string;
  children: React.ReactNode;
  className?: string;
}

/**
 * Transição curta de página/aba: fade + deslocamento de 8px usando apenas
 * transform e opacity. Se o sistema pedir menos movimento, renderiza direto.
 */
export const PageTransition: React.FC<PageTransitionProps> = ({
  routeKey,
  children,
  className = '',
}) => {
  const reduced = usePrefersReducedMotion();
  const [shownKey, setShownKey] = useState(routeKey);
  const [phase, setPhase] = useState<'enter' | 'idle'>('enter');
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (reduced || routeKey === shownKey) {
      setShownKey(routeKey);
      setPhase('idle');
      return;
    }
    setShownKey(routeKey);
    setPhase('enter');
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setPhase('idle'), motion.duration.base);
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey, reduced]);

  const style: React.CSSProperties = reduced
    ? {}
    : {
        opacity: phase === 'enter' ? 0 : 1,
        transform: phase === 'enter' ? 'translate3d(0, 8px, 0)' : 'translate3d(0, 0, 0)',
        transition: `opacity ${motion.duration.base}ms ${motion.easing.standard}, transform ${motion.duration.base}ms ${motion.easing.standard}`,
        willChange: phase === 'enter' ? 'opacity, transform' : undefined,
      };

  return (
    <div key={shownKey} className={className} style={style}>
      {children}
    </div>
  );
};
