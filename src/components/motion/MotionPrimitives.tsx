import React from 'react';
import { motion, useReducedMotion, type Variants } from 'framer-motion';

export const MOTION_EASE = [0.22, 1, 0.36, 1] as const;

export const MOTION_SPRING = {
  type: 'spring',
  stiffness: 320,
  damping: 30,
} as const;

interface BaseMotionProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Elevação suave de entrada (opacity 0→1, y 16→0).
 * Dispara ao carregar (se já visível) ou ao rolar até o elemento (whileInView).
 * `amount: 'some'` garante que qualquer parte visível (inclusive blocos mais
 * altos que a viewport) revele o elemento, sem deixá-lo preso invisível.
 */
export const FadeUp: React.FC<
  BaseMotionProps & {
    duration?: number;
    delay?: number;
    distance?: number;
    /** Quando true, anima apenas na montagem (ignora scroll). */
    onMount?: boolean;
  }
> = ({
  children,
  className = '',
  duration = 0.36,
  delay = 0,
  distance = 16,
  onMount = false,
}) => {
  const reduced = useReducedMotion();

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  if (onMount) {
    return (
      <motion.div
        className={className}
        initial={{ opacity: 0, y: distance }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration, delay, ease: MOTION_EASE }}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: distance }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration, delay, ease: MOTION_EASE }}
    >
      {children}
    </motion.div>
  );
};

const staggerContainerVariants: Variants = {
  hidden: {},
  visible: (custom: { stagger: number; delay: number }) => ({
    transition: {
      staggerChildren: custom.stagger,
      delayChildren: custom.delay,
    },
  }),
};

/**
 * Container para aparição em cascata (staggerChildren: 0.055s).
 */
export const StaggerGroup: React.FC<
  BaseMotionProps & {
    stagger?: number;
    delay?: number;
  }
> = ({ children, className = '', stagger = 0.055, delay = 0 }) => {
  const reduced = useReducedMotion();

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={className}
      variants={staggerContainerVariants}
      custom={{ stagger, delay }}
      initial="hidden"
      animate="visible"
    >
      {children}
    </motion.div>
  );
};

/**
 * Item filho de StaggerGroup. Quando `index` é passado, limita o atraso
 * acumulado em listas longas (teto em 8 itens) para não atrasar a mesa.
 */
export const StaggerItem: React.FC<
  BaseMotionProps & {
    index?: number;
    liftOnHover?: boolean;
  }
> = ({ children, className = '', index, liftOnHover = false }) => {
  const reduced = useReducedMotion();

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  if (typeof index === 'number') {
    const cappedDelay = Math.min(index, 8) * 0.05;
    return (
      <motion.div
        className={className}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        whileHover={liftOnHover ? { y: -2 } : undefined}
        transition={{ duration: 0.28, delay: cappedDelay, ease: MOTION_EASE }}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      className={className}
      variants={{
        hidden: { opacity: 0, y: 12 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.28, ease: MOTION_EASE },
        },
      }}
      whileHover={liftOnHover ? { y: -2 } : undefined}
    >
      {children}
    </motion.div>
  );
};

/**
 * Revelação editorial via clipPath + opacity para retratos, banners e painéis.
 */
export const DossierReveal: React.FC<
  BaseMotionProps & {
    direction?: 'down' | 'right';
    duration?: number;
    delay?: number;
  }
> = ({
  children,
  className = '',
  direction = 'down',
  duration = 0.4,
  delay = 0,
}) => {
  const reduced = useReducedMotion();

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  const hiddenClip =
    direction === 'right' ? 'inset(0 100% 0 0)' : 'inset(0 0 100% 0)';

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, clipPath: hiddenClip }}
      animate={{ opacity: 1, clipPath: 'inset(0 0% 0% 0)' }}
      transition={{ duration, delay, ease: MOTION_EASE }}
    >
      {children}
    </motion.div>
  );
};

/**
 * Foco / assentamento discreto para modais, lightboxes e popovers (scale 0.96→1).
 */
export const SoftScaleIn: React.FC<
  BaseMotionProps & {
    duration?: number;
    role?: string;
    'aria-modal'?: boolean | 'true' | 'false';
    'aria-label'?: string;
    onMouseDown?: (event: React.MouseEvent<HTMLDivElement>) => void;
  }
> = ({ children, className = '', duration = 0.22, ...rest }) => {
  const reduced = useReducedMotion();

  return (
    <motion.div
      className={className}
      initial={reduced ? false : { opacity: 0, scale: 0.96 }}
      animate={{
        opacity: 1,
        scale: 1,
        transition: { duration: reduced ? 0 : duration, ease: MOTION_EASE },
      }}
      exit={
        reduced
          ? { opacity: 0 }
          : {
              opacity: 0,
              scale: 0.98,
              transition: { duration: 0.16, ease: MOTION_EASE },
            }
      }
      {...rest}
    >
      {children}
    </motion.div>
  );
};

/**
 * Deslizamento direcional para gavetas, strips horizontais e livro de campo.
 */
export const DeskSlide: React.FC<
  BaseMotionProps & {
    direction?: 'left' | 'right' | 'top' | 'bottom';
    distance?: number;
    duration?: number;
    onMouseDown?: (event: React.MouseEvent<HTMLDivElement>) => void;
  }
> = ({
  children,
  className = '',
  direction = 'right',
  distance = 20,
  duration = 0.26,
  ...rest
}) => {
  const reduced = useReducedMotion();
  const offset =
    direction === 'left'
      ? { x: -distance, y: 0 }
      : direction === 'right'
        ? { x: distance, y: 0 }
        : direction === 'top'
          ? { x: 0, y: -distance }
          : { x: 0, y: distance };

  return (
    <motion.div
      className={className}
      initial={reduced ? false : { opacity: 0, ...offset }}
      animate={{
        opacity: 1,
        x: 0,
        y: 0,
        transition: { duration: reduced ? 0 : duration, ease: MOTION_EASE },
      }}
      exit={
        reduced
          ? { opacity: 0 }
          : {
              opacity: 0,
              ...offset,
              transition: { duration: 0.18, ease: MOTION_EASE },
            }
      }
      {...rest}
    >
      {children}
    </motion.div>
  );
};

/**
 * Linha decorativa em latão (scaleX 0→1) para separadores editoriais.
 */
export const BrassRule: React.FC<{
  className?: string;
  origin?: 'left' | 'center';
  duration?: number;
  delay?: number;
}> = ({ className = '', origin = 'left', duration = 0.45, delay = 0 }) => {
  const reduced = useReducedMotion();

  if (reduced) {
    return (
      <div
        aria-hidden="true"
        className={`h-px bg-gradient-to-r from-[#d99b38]/60 via-[#d99b38]/30 to-transparent ${className}`}
      />
    );
  }

  return (
    <motion.div
      aria-hidden="true"
      className={`h-px bg-gradient-to-r from-[#d99b38]/70 via-[#d99b38]/35 to-transparent ${className}`}
      style={{ transformOrigin: origin === 'center' ? '50% 50%' : '0% 50%' }}
      initial={{ scaleX: 0, opacity: 0 }}
      animate={{ scaleX: 1, opacity: 1 }}
      transition={{ duration, delay, ease: MOTION_EASE }}
    />
  );
};

/**
 * Versão de FadeUp baseada em scroll com amount: 'some' para nunca prender
 * elementos em opacity 0 em viewports baixas ou muito altas.
 */
export const InViewReveal: React.FC<
  BaseMotionProps & {
    duration?: number;
    delay?: number;
    distance?: number;
  }
> = ({ children, className = '', duration = 0.36, delay = 0, distance = 16 }) => {
  const reduced = useReducedMotion();

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: distance }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration, delay, ease: MOTION_EASE }}
    >
      {children}
    </motion.div>
  );
};
