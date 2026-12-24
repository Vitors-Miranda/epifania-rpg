import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { MOTION_EASE } from './MotionPrimitives';

export type StepDirection = 'forward' | 'back';

interface StepTransitionProps {
  /** Identificador da etapa atual (ex.: número do passo). */
  stepKey: string | number;
  direction: StepDirection;
  children: React.ReactNode;
  className?: string;
}

/**
 * Transição sutil entre etapas do Onboarding com AnimatePresence (mode="wait"):
 * opacity + deslocamento contido de 10px em 240ms (saída em 180ms).
 */
export const StepTransition: React.FC<StepTransitionProps> = ({
  stepKey,
  direction,
  children,
  className = '',
}) => {
  const reduced = useReducedMotion();
  const offset = direction === 'forward' ? 10 : -10;

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={String(stepKey)}
        className={className}
        initial={reduced ? false : { opacity: 0, x: offset }}
        animate={{
          opacity: 1,
          x: 0,
          transition: { duration: reduced ? 0 : 0.24, ease: MOTION_EASE },
        }}
        exit={
          reduced
            ? { opacity: 1 }
            : {
                opacity: 0,
                x: -offset,
                transition: { duration: 0.22, ease: MOTION_EASE },
              }
        }
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
};
