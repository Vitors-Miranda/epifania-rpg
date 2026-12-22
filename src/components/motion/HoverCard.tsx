import React from 'react';

interface HoverCardProps {
  children: React.ReactNode;
  className?: string;
  /** Intensidade da elevação: padrão (-3px) ou sutil (-2px). */
  lift?: 'default' | 'small';
  /** Quando true, renderiza como <button>. */
  onClick?: () => void;
  disabled?: boolean;
  ariaLabel?: string;
  title?: string;
}

/**
 * Wrapper de hover para cards: elevação leve, borda com brilho âmbar e
 * foco suave. Usa apenas transform/border-color/box-shadow (CSS em
 * `.epi-hover-card`) e respeita prefers-reduced-motion no index.css.
 */
export const HoverCard: React.FC<HoverCardProps> = ({
  children,
  className = '',
  lift = 'default',
  onClick,
  disabled,
  ariaLabel,
  title,
}) => {
  const classes = `epi-hover-card ${lift === 'small' ? 'epi-hover-card--sm' : ''} ${className}`;
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={ariaLabel}
        title={title}
        className={`${classes} block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brass-400/50`}
      >
        {children}
      </button>
    );
  }
  return <div className={classes}>{children}</div>;
};

/** Classe para a arte/retrato interno que ganha zoom discreto no hover do card. */
export const HOVER_ART_CLASS = 'epi-art';
