import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

export type StepDirection = 'forward' | 'back';

interface StepTransitionProps {
  /** Identificador da etapa atual (ex.: número do passo). */
  stepKey: string | number;
  direction: StepDirection;
  children: React.ReactNode;
  className?: string;
}

const EASE_SMOOTH: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * Transição direcional entre etapas com AnimatePresence: avançar entra da
 * direita, voltar entra da esquerda (fade + 14px, 0.28s). Respeita
 * prefers-reduced-motion.
 */
export const StepTransition: React.FC<StepTransitionProps> = ({
  stepKey,
  direction,
  children,
  className = '',
}) => {
  const reduced = useReducedMotion();
  const offset = direction === 'forward' ? 14 : -14;

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={String(stepKey)}
        className={className}
        initial={reduced ? false : { opacity: 0, x: offset }}
        animate={{ opacity: 1, x: 0 }}
        exit={reduced ? { opacity: 1 } : { opacity: 0, x: -offset }}
        transition={{ duration: reduced ? 0 : 0.28, ease: EASE_SMOOTH }}
        style={{ willChange: 'opacity, transform' }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
};
