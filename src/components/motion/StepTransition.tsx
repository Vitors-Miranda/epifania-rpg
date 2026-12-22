import React, { useEffect, useRef, useState } from 'react';
import { motion } from '../../motion/tokens';
import { usePrefersReducedMotion } from '../../motion/usePrefersReducedMotion';

export type StepDirection = 'forward' | 'back';

interface StepTransitionProps {
  /** Identificador da etapa atual (ex.: número do passo). */
  stepKey: string | number;
  direction: StepDirection;
  children: React.ReactNode;
  className?: string;
}

/**
 * Transição direcional entre etapas: avançar entra da direita, voltar entra
 * da esquerda. Usa apenas transform + opacity (sem layout shift) e respeita
 * prefers-reduced-motion.
 */
export const StepTransition: React.FC<StepTransitionProps> = ({
  stepKey,
  direction,
  children,
  className = '',
}) => {
  const reduced = usePrefersReducedMotion();
  const [shownKey, setShownKey] = useState<string | number>(stepKey);
  const [entering, setEntering] = useState(false);
  const prevKeyRef = useRef(stepKey);

  useEffect(() => {
    if (reduced) {
      setShownKey(stepKey);
      setEntering(false);
      prevKeyRef.current = stepKey;
      return;
    }
    if (stepKey === prevKeyRef.current) return;
    prevKeyRef.current = stepKey;
    setShownKey(stepKey);
    setEntering(true);
    const timer = window.setTimeout(() => setEntering(false), motion.duration.base);
    return () => window.clearTimeout(timer);
  }, [stepKey, reduced]);

  const offset = direction === 'forward' ? 18 : -18;
  const style: React.CSSProperties = reduced
    ? {}
    : {
        opacity: entering ? 0 : 1,
        transform: entering
          ? `translate3d(${offset}px, 0, 0)`
          : 'translate3d(0, 0, 0)',
        transition: `opacity ${motion.duration.base}ms ${motion.easing.standard}, transform ${motion.duration.base}ms ${motion.easing.standard}`,
        willChange: entering ? 'opacity, transform' : undefined,
      };

  return (
    <div key={String(shownKey)} className={className} style={style}>
      {children}
    </div>
  );
};
