import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

interface PageTransitionProps {
  /** Muda quando a rota/aba/contexto muda. Troca a chave e anima a troca. */
  routeKey: string;
  children: React.ReactNode;
  className?: string;
  /** false evita animação de entrada no primeiro render (ex.: abas internas). */
  initial?: boolean;
}

const EASE_SMOOTH: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * Transição cinematográfica de página/aba com AnimatePresence (mode="wait"):
 * fade + deslocamento vertical de 10px, 0.3s, curva suave. Usa apenas
 * transform e opacity. Com MotionConfig reducedMotion="user" ou
 * prefers-reduced-motion, a troca é instantânea.
 */
export const PageTransition: React.FC<PageTransitionProps> = ({
  routeKey,
  children,
  className = '',
  initial = true,
}) => {
  const reduced = useReducedMotion();

  return (
    <AnimatePresence mode="wait" initial={initial}>
      <motion.div
        key={routeKey}
        className={className}
        initial={reduced ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={reduced ? { opacity: 1 } : { opacity: 0, y: -6 }}
        transition={{ duration: reduced ? 0 : 0.3, ease: EASE_SMOOTH }}
        style={{ willChange: 'opacity, transform' }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
};
