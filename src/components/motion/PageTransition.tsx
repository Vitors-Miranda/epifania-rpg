import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { MOTION_EASE } from './MotionPrimitives';

export type PageTransitionVariant = 'page' | 'canvas' | 'tab';

interface PageTransitionProps {
  /** Muda quando a rota/aba/contexto muda. Troca a chave e anima entrada/saída. */
  routeKey: string;
  children: React.ReactNode;
  className?: string;
  /**
   * - `page`: entrada opacity 0→1 + y 12→0 (260ms), saída y -8 (200ms), sem transform residual.
   * - `canvas`: apenas opacity 0→1 (280ms), sem transform/scale para preservar `position: fixed`.
   * - `tab`: troca horizontal sutil x 12→0 (240ms), saída x -10 (180ms).
   */
  variant?: PageTransitionVariant;
  /** false evita animação de entrada no primeiro render (ex.: abas internas). */
  initial?: boolean;
}

/**
 * Wrapper de transição padronizada entre páginas, telas full-bleed e abas.
 * Remove `will-change: transform` estático para nunca criar containing block
 * fantasma em elementos `position: fixed`.
 */
export const PageTransition: React.FC<PageTransitionProps> = ({
  routeKey,
  children,
  className = '',
  variant = 'page',
  initial = true,
}) => {
  const reduced = useReducedMotion();

  if (variant === 'canvas') {
    return (
      <AnimatePresence mode="wait" initial={initial}>
        <motion.div
          key={routeKey}
          className={className}
          initial={reduced ? false : { opacity: 0 }}
          animate={{
            opacity: 1,
            transition: { duration: reduced ? 0 : 0.28, ease: MOTION_EASE },
          }}
          exit={
            reduced
              ? { opacity: 1 }
              : {
                  opacity: 0,
                  transition: { duration: 0.22, ease: MOTION_EASE },
                }
          }
        >
          {children}
        </motion.div>
      </AnimatePresence>
    );
  }

  if (variant === 'tab') {
    return (
      <AnimatePresence mode="wait" initial={initial}>
        <motion.div
          key={routeKey}
          className={className}
          initial={reduced ? false : { opacity: 0, x: 12 }}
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
                  x: -10,
                  transition: { duration: 0.22, ease: MOTION_EASE },
                }
          }
        >
          {children}
        </motion.div>
      </AnimatePresence>
    );
  }

  return (
    <AnimatePresence mode="wait" initial={initial}>
      <motion.div
        key={routeKey}
        className={className}
        initial={reduced ? false : { opacity: 0, y: 12 }}
        animate={{
          opacity: 1,
          y: 0,
          transition: { duration: reduced ? 0 : 0.26, ease: MOTION_EASE },
        }}
        exit={
          reduced
            ? { opacity: 1 }
            : {
                opacity: 0,
                y: -8,
                transition: { duration: 0.22, ease: MOTION_EASE },
              }
        }
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
};
