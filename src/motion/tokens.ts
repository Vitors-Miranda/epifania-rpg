/**
 * Tokens de motion centralizados. Usados pelos wrappers (PageTransition,
 * StepTransition, HoverCard) e espelhados nas CSS variables --epi-* de
 * src/index.css para animações puras de CSS.
 */
export const motion = {
  duration: {
    fast: 140,
    base: 200,
    slow: 320,
    hover: 180,
    art: 420,
  },
  easing: {
    standard: 'cubic-bezier(0.22, 1, 0.36, 1)',
    exit: 'cubic-bezier(0.4, 0, 1, 1)',
  },
  staggerMs: 40,
  hover: {
    lift: -3,
    liftSmall: -2,
    artScale: 1.03,
  },
  reducedMotionQuery: '(prefers-reduced-motion: reduce)',
} as const;

export type MotionDuration = keyof typeof motion.duration;
export type MotionEasing = keyof typeof motion.easing;
