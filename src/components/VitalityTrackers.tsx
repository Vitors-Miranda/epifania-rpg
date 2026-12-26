import React, { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useReducedMotion,
} from 'framer-motion';
import { Minus, Plus } from 'lucide-react';
import type { CurrentSessionState, DerivedMaximums } from '../types/character';
import {
  getAnomalyExposure,
  getSanityStatus,
} from '../utils/yzeCalculations';
import { useHudSound } from '../sound/SoundProvider';

type VitalField = 'health' | 'stress' | 'sanity';
export type VitalityVariant = 'dark' | 'parchment';

interface VitalityTrackersProps {
  current: CurrentSessionState;
  derived: DerivedMaximums;
  onChangeCurrent: (field: keyof CurrentSessionState, delta: number) => void;
  variant?: VitalityVariant;
  className?: string;
}

interface FxState {
  field: VitalField;
  delta: number;
  heal: boolean;
  id: number;
}

const clampInt = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));

/* --------------------------- Ícones minimalistas --------------------------- */

const HeartGlyph: React.FC<{ broken?: boolean; className?: string }> = ({
  broken = false,
  className = '',
}) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <path d="M12 20.5s-7-4.4-9.2-8.8A5.1 5.1 0 0 1 12 6.3a5.1 5.1 0 0 1 9.2 5.4C19 16.1 12 20.5 12 20.5z" />
    {broken && (
      <path d="M12 6.3l-1.6 4.4 2.7 2-2 4.1" strokeWidth="1.3" />
    )}
  </svg>
);

const EyeGlyph: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12z" />
    <circle cx="12" cy="12" r="2.6" />
  </svg>
);

/** Coroa de Ferro minimalista: apagada em níveis baixos, acesa no limite. */
const IronCrownGlyph: React.FC<{
  lit: boolean;
  reduced: boolean;
  className?: string;
}> = ({ lit, reduced, className = '' }) => (
  <motion.svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
    initial={false}
    animate={
      lit && !reduced ? { opacity: [0.75, 1, 0.75] } : { opacity: 1 }
    }
    transition={
      lit && !reduced
        ? { duration: 1.8, repeat: Infinity, ease: 'easeInOut' }
        : { duration: 0.2 }
    }
  >
    <path
      d="M4 8.5l4 3.2L12 5.5l4 6.2 4-3.2-1.6 9.3H5.6L4 8.5z"
      fill="currentColor"
      fillOpacity={lit ? 0.22 : 0.06}
    />
  </motion.svg>
);

/* ------------------------------ Mini control ------------------------------ */

const StepButton: React.FC<{
  onClick: () => void;
  disabled?: boolean;
  label: string;
  variant: VitalityVariant;
  children: React.ReactNode;
}> = ({ onClick, disabled, label, variant, children }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    aria-label={label}
    className={
      variant === 'dark'
        ? 'epi-touch flex h-7 w-7 items-center justify-center rounded-md border border-white/10 bg-white/[0.05] text-stone-200 transition hover:bg-white/[0.12] disabled:cursor-not-allowed disabled:border-white/[0.06] disabled:bg-white/[0.02] disabled:text-stone-600'
        : 'epi-touch flex h-4 w-4 items-center justify-center rounded border border-[#b9a57e]/80 bg-[#f8f1e0] text-[#3a2c18] transition hover:border-[#8a5a22] disabled:cursor-not-allowed disabled:border-[#c9b99a] disabled:bg-transparent disabled:text-[#b3a488]'
    }
  >
    {children}
  </button>
);

/* ------------------------------- Component ------------------------------- */

export const VitalityTrackers: React.FC<VitalityTrackersProps> = ({
  current,
  derived,
  onChangeCurrent,
  variant = 'dark',
  className = '',
}) => {
  const reduced = useReducedMotion() ?? false;
  const { play } = useHudSound();

  const maxHealth = Math.max(1, derived.maxHealth);
  const maxStress = Math.max(1, derived.maxStress);
  const maxSanity = Math.max(1, derived.maxSanity);

  const anomaly = getAnomalyExposure(current.sanity, maxSanity);
  const sanityStatus = getSanityStatus(current.sanity, maxSanity);

  const healthPct = current.health / maxHealth;
  const isDead = current.health <= 0;
  const isWounded = !isDead && healthPct < 0.7;
  const healthLabel = isDead
    ? 'À Beira da Morte'
    : isWounded
      ? 'Ferido'
      : 'Saudável';
  const stressAtLimit = current.stress >= maxStress;
  const stressTense =
    !stressAtLimit && current.stress >= Math.max(1, maxStress - 2);
  const stressLabel = stressAtLimit
    ? 'No limite'
    : stressTense
      ? 'Tenso'
      : 'Estável';
  const sanityCritical =
    sanityStatus === 'À Beira do Colapso' || anomaly.tone === 'danger';

  const [hover, setHover] = useState<{ field: VitalField; k: number } | null>(
    null
  );
  const [fx, setFx] = useState<FxState | null>(null);
  const fxTimer = useRef<number | null>(null);
  const prevRef = useRef(current);

  const dark = variant === 'dark';

  // Reação a mudanças + sons apenas em limiares dramáticos
  useEffect(() => {
    const prev = prevRef.current;
    let nextFx: Omit<FxState, 'id'> | null = null;

    if (current.health !== prev.health) {
      const delta = current.health - prev.health;
      nextFx = { field: 'health', delta, heal: delta > 0 };
    } else if (current.stress !== prev.stress) {
      const delta = current.stress - prev.stress;
      nextFx = { field: 'stress', delta, heal: delta < 0 };
    } else if (current.sanity !== prev.sanity) {
      const delta = current.sanity - prev.sanity;
      nextFx = { field: 'sanity', delta, heal: delta > 0 };
    }

    if (nextFx) {
      setFx({ ...nextFx, id: Date.now() });
      if (fxTimer.current !== null) window.clearTimeout(fxTimer.current);
      fxTimer.current = window.setTimeout(() => setFx(null), 650);
    }

    const healthCritical =
      (prev.health > 1 && current.health <= 1) ||
      (prev.health === 1 && current.health === 0);
    const stressOverload =
      prev.stress < maxStress && current.stress >= maxStress;
    if (healthCritical) play('vitalCritical');
    if (stressOverload) play('stressOverload');
    if (current.sanity < prev.sanity) play('sanityLoss');

    prevRef.current = current;
  }, [current, maxStress, play]);

  useEffect(
    () => () => {
      if (fxTimer.current !== null) window.clearTimeout(fxTimer.current);
    },
    []
  );

  const setValue = (field: VitalField, target: number) => {
    const max =
      field === 'health' ? maxHealth : field === 'stress' ? maxStress : maxSanity;
    const cur = current[field];
    // Toggle: clicar no último segmento ativo desce 1
    const rawNext = target === cur ? cur - 1 : target;
    const next = clampInt(rawNext, 0, max);
    const delta = next - cur;
    if (delta !== 0) onChangeCurrent(field, delta);
  };

  const step = (field: VitalField, dir: number) => {
    const max =
      field === 'health' ? maxHealth : field === 'stress' ? maxStress : maxSanity;
    const next = clampInt(current[field] + dir, 0, max);
    const delta = next - current[field];
    if (delta !== 0) onChangeCurrent(field, delta);
  };

  const onTrackKey = (
    e: React.KeyboardEvent,
    field: VitalField,
    value: number,
    max: number
  ) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (value < max) step(field, 1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      if (value > 0) step(field, -1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      if (value !== 0) onChangeCurrent(field, -value);
    } else if (e.key === 'End') {
      e.preventDefault();
      if (value !== max) onChangeCurrent(field, max - value);
    }
  };

  const plateMotion = (field: VitalField) => {
    if (!fx || fx.field !== field || reduced) return { x: 0, scale: 1 };
    return fx.heal
      ? { scale: [1, 1.015, 1], x: 0 }
      : { x: [0, -3, 3, -2, 1, 0], scale: 1 };
  };

  const flashColor = (field: VitalField) =>
    field === 'health'
      ? 'rgba(158,47,47,0.16)'
      : field === 'stress'
        ? 'rgba(217,155,56,0.13)'
        : 'rgba(126,53,71,0.18)';

  const cardBorder = (field: VitalField) => {
    if (dark) {
      if (field === 'health') {
        return isDead
          ? 'border-red-500/45'
          : isWounded
            ? 'border-red-500/25'
            : 'border-white/10';
      }
      if (field === 'stress') {
        return stressAtLimit
          ? 'border-amber-400/50'
          : stressTense
            ? 'border-amber-400/25'
            : 'border-white/10';
      }
      return sanityCritical ? 'border-rose-500/40' : 'border-white/10';
    }
    if (field === 'health') {
      return isDead
        ? 'border-[#8d2f2f]/85'
        : isWounded
          ? 'border-[#8d4a3a]/70'
          : 'border-[#b9a57e]/80';
    }
    if (field === 'stress') {
      return stressAtLimit
        ? 'border-[#94621a]/85'
        : stressTense
          ? 'border-[#b28a4a]/75'
          : 'border-[#b9a57e]/80';
    }
    return sanityCritical
      ? 'border-[#7e3547]/80'
      : 'border-[#b9a57e]/80';
  };

  const badgeClass = (field: VitalField) => {
    if (dark) {
      if (field === 'health') {
        return isDead
          ? 'border-red-500/20 bg-red-500/10 text-red-300'
          : isWounded
            ? 'border-amber-500/20 bg-amber-500/10 text-amber-300'
            : 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300';
      }
      if (field === 'stress') {
        return stressAtLimit
          ? 'border-red-500/20 bg-red-500/10 text-red-300'
          : stressTense
            ? 'border-amber-500/20 bg-amber-500/10 text-amber-300'
            : 'border-white/10 bg-white/[0.04] text-stone-400';
      }
      return sanityCritical
        ? 'border-rose-500/20 bg-rose-500/10 text-rose-300'
        : anomaly.tone === 'amber'
          ? 'border-amber-500/20 bg-amber-500/10 text-amber-300'
          : 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300';
    }
    if (field === 'health') {
      return isDead
        ? 'border-[#8d2f2f]/50 bg-[#8d2f2f]/15 text-[#7a1818]'
        : isWounded
          ? 'border-[#94621a]/45 bg-[#94621a]/15 text-[#6b4416]'
          : 'border-[#4e7a5e]/50 bg-[#4e7a5e]/15 text-[#2f4a34]';
    }
    if (field === 'stress') {
      return stressAtLimit
        ? 'border-[#8d2f2f]/50 bg-[#8d2f2f]/15 text-[#7a1818]'
        : stressTense
          ? 'border-[#94621a]/45 bg-[#94621a]/15 text-[#6b4416]'
          : 'border-[#9a8260]/50 bg-[#e4d4b4]/50 text-[#5c4a34]';
    }
    return sanityCritical
      ? 'border-[#7e3547]/50 bg-[#7e3547]/15 text-[#6d2035]'
      : anomaly.tone === 'amber'
        ? 'border-[#94621a]/45 bg-[#94621a]/15 text-[#6b4416]'
        : 'border-[#4e7a5e]/50 bg-[#4e7a5e]/15 text-[#2f4a34]';
  };

  const headerIconClass = (field: VitalField) => {
    if (dark) {
      if (field === 'health') {
        return isDead
          ? 'text-red-400'
          : isWounded
            ? 'text-red-300/80'
            : 'text-stone-400';
      }
      if (field === 'stress') {
        return stressAtLimit ? 'text-amber-300' : 'text-stone-500';
      }
      return sanityCritical
        ? 'text-rose-300'
        : anomaly.tone === 'amber'
          ? 'text-amber-300/80'
          : 'text-stone-400';
    }
    if (field === 'health') return isDead ? 'text-[#7a1818]' : 'text-[#7a4b1e]';
    if (field === 'stress') return stressAtLimit ? 'text-[#9a4b12]' : 'text-[#7a6a52]';
    return sanityCritical ? 'text-[#6d2035]' : 'text-[#2e6b5e]';
  };

  // Cor plana do segmento preenchido.
  const healthFill = (critical: boolean) =>
    critical ? '#b03a3a' : '#9e2f2f';

  const stressFill = (k: number) => {
    if (k >= maxStress) return '#c24136';
    if (k >= 4) return '#d99b38';
    return '#d8d2c5';
  };

  const sanityFill = (k: number) => {
    if (sanityCritical) return '#7e3547';
    const exposure = getAnomalyExposure(k, maxSanity);
    if (exposure.level === 'Nível III') return '#7e3547';
    if (exposure.level === 'Nível II') return '#7c586d';
    if (exposure.level === 'Nível I') return '#9a7452';
    return '#457b6c';
  };

  const segmentBase = dark
    ? 'relative h-3 min-w-[8px] flex-1 overflow-hidden rounded-[3px] border transition-colors'
    : 'relative h-2 min-w-[6px] flex-1 overflow-hidden rounded-[2px] border transition-colors';

  const emptySegment = dark
    ? 'border-white/[0.08] bg-white/[0.06] hover:bg-white/[0.14]'
    : 'border-[#b9a57e]/70 bg-[#e4d4b4]/55 hover:bg-[#d9c9a6]/80';

  const cardClass = (field: VitalField) =>
    `relative flex min-w-0 flex-col overflow-hidden transition-colors ${
      dark
        ? 'rounded-xl border bg-[#0e1210] p-3.5'
        : 'rounded-lg border bg-[#f2e9d5]/45 p-1.5'
    } ${cardBorder(field)}`;

  const titleClass = dark
    ? 'text-sm font-medium text-stone-100'
    : 'text-[11px] font-semibold leading-[14px] text-[#3a2c18]';

  const valueClass = dark
    ? 'font-mono text-2xl font-semibold leading-none tabular-nums text-stone-100'
    : 'font-mono text-sm font-semibold leading-none tabular-nums text-[#221910]';

  const maxClass = dark
    ? 'font-mono text-sm text-stone-500 tabular-nums'
    : 'font-mono text-[10px] text-[#7a6a52] tabular-nums';

  const footerClass = dark
    ? 'mt-auto flex min-h-[18px] items-center pt-2 text-[11px] leading-[18px]'
    : 'mt-auto flex min-h-[13px] items-center pt-0.5 text-[9px] leading-[13px]';

  const badgeBase = dark
    ? 'shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium leading-none'
    : 'shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9px] font-semibold leading-none';

  const trackClass = () =>
    dark
      ? 'epi-vital-slider mt-3 flex items-stretch gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-brass-400/50 rounded-sm'
      : 'epi-vital-slider mt-1 flex items-stretch gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9a6f26]/45 rounded-sm';

  const previewOutline = dark
    ? 'rgba(244,208,111,0.7)'
    : 'rgba(122,24,24,0.6)';

  const hoverTextClass = dark ? 'text-[#f4d06f]' : 'text-[#7a4b1e]';
  const floatPositive = dark ? 'text-emerald-300' : 'text-[#2f6b4a]';

  const segmentStyle = (
    filled: boolean,
    fill: string,
    preview: boolean
  ): React.CSSProperties | undefined => {
    if (filled) return { backgroundColor: 'transparent', borderColor: fill };
    if (preview) {
      return { outline: `1px dashed ${previewOutline}`, outlineOffset: '-1px' };
    }
    return undefined;
  };

  const segmentTransition = (index: number) => ({
    duration: reduced ? 0 : 0.16,
    delay: reduced ? 0 : Math.min(index, 6) * 0.022,
    ease: [0.22, 1, 0.36, 1] as const,
  });

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={`grid min-w-0 ${
          dark ? 'grid-cols-1 gap-4 lg:grid-cols-3' : 'grid-cols-1 gap-1'
        } ${className}`}
      >
        {/* ============================ VIDA ============================ */}
        <motion.div
          role="group"
          aria-label="Vida Atual"
          animate={plateMotion('health')}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className={cardClass('health')}
        >
          <AnimatePresence>
            {fx?.field === 'health' && (
              <motion.span
                key={fx.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: [0, 1, 0] }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.35 }}
                className="pointer-events-none absolute inset-0"
                style={{ backgroundColor: flashColor('health') }}
              />
            )}
          </AnimatePresence>

          {/* Linha 1: cabeçalho */}
          <div className={`relative flex items-center justify-between gap-2 ${dark ? 'h-6' : 'h-4'}`}>
            <span className={`inline-flex min-w-0 items-center gap-1.5 ${titleClass}`}>
              <HeartGlyph
                broken={isDead}
                className={`h-4 w-4 shrink-0 ${headerIconClass('health')}`}
              />
              <span className="truncate">Vida Atual</span>
            </span>
            <span className={`${badgeBase} ${badgeClass('health')}`}>
              {healthLabel}
            </span>
          </div>

          {/* Linha 2: valor e controles */}
          <div className={`relative flex items-center justify-between gap-2 ${dark ? 'mt-2' : 'mt-1'}`}>
            <div className="relative flex items-baseline gap-1">
              <span className={valueClass}>{current.health}</span>
              <span className={maxClass}>/ {maxHealth}</span>
              <AnimatePresence>
                {hover?.field === 'health' && (
                  <motion.span
                    initial={{ opacity: 0, y: 3 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className={`pointer-events-none absolute left-full top-0.5 ml-2 whitespace-nowrap font-mono text-[10px] font-semibold ${hoverTextClass}`}
                  >
                    → {Math.min(hover.k, maxHealth)}/{maxHealth}
                  </motion.span>
                )}
              </AnimatePresence>
              <AnimatePresence>
                {fx?.field === 'health' && (
                  <motion.span
                    key={fx.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: -12 }}
                    exit={{ opacity: 0, y: -20 }}
                    transition={{ duration: 0.6, ease: 'easeOut' }}
                    className={`pointer-events-none absolute -top-1 left-7 font-mono text-xs font-bold tabular-nums ${
                      fx.delta < 0
                        ? dark
                          ? 'text-red-300'
                          : 'text-[#8d2f2f]'
                        : floatPositive
                    }`}
                  >
                    {fx.delta > 0 ? `+${fx.delta}` : fx.delta}
                  </motion.span>
                )}
              </AnimatePresence>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <StepButton
                variant={variant}
                label="Diminuir Vida"
                disabled={current.health <= 0}
                onClick={() => step('health', -1)}
              >
                <Minus className={dark ? 'h-3.5 w-3.5' : 'h-3 w-3'} />
              </StepButton>
              <StepButton
                variant={variant}
                label="Aumentar Vida"
                disabled={current.health >= maxHealth}
                onClick={() => step('health', 1)}
              >
                <Plus className={dark ? 'h-3.5 w-3.5' : 'h-3 w-3'} />
              </StepButton>
            </div>
          </div>

          {/* Linha 3: barra segmentada clean */}
          <div
            role="slider"
            tabIndex={0}
            aria-label="Vida Atual"
            aria-valuemin={0}
            aria-valuemax={maxHealth}
            aria-valuenow={current.health}
            aria-valuetext={`${current.health} de ${maxHealth}`}
            onKeyDown={(e) =>
              onTrackKey(e, 'health', current.health, maxHealth)
            }
            onMouseLeave={() => setHover(null)}
            className={trackClass()}
          >
            {Array.from({ length: maxHealth }, (_, i) => i + 1).map((k, i) => {
              const filled = k <= current.health;
              const preview =
                hover?.field === 'health' && k <= hover.k && !filled;
              const critical = current.health <= 1;
              const pulse =
                filled && critical && k === current.health && !reduced;
              return (
                <motion.button
                  key={k}
                  type="button"
                  tabIndex={-1}
                  aria-label={`Definir Vida Atual para ${k} de ${maxHealth}`}
                  title={`Vida ${k}/${maxHealth}`}
                  onMouseEnter={() => setHover({ field: 'health', k })}
                  onClick={() => setValue('health', k)}
                  className={`${segmentBase} ${filled ? '' : emptySegment}`}
                  style={segmentStyle(
                    filled,
                    healthFill(critical),
                    Boolean(preview)
                  )}
                  initial={false}
                >
                  <motion.span
                    aria-hidden
                    className="pointer-events-none absolute inset-0 rounded-[2px]"
                    style={{ backgroundColor: healthFill(critical) }}
                    initial={false}
                    animate={
                      filled
                        ? pulse
                          ? { opacity: [0.72, 1, 0.72], scaleY: 1 }
                          : { opacity: 1, scaleY: 1 }
                        : { opacity: 0, scaleY: 0.55 }
                    }
                    transition={
                      pulse
                        ? { duration: 1.6, repeat: Infinity, ease: 'easeInOut' }
                        : { opacity: segmentTransition(i), scaleY: segmentTransition(i) }
                    }
                  />
                </motion.button>
              );
            })}
          </div>

          {/* Linha 4: rodapé discreto */}
          <div className={footerClass}>
            <span
              className={`truncate ${
                dark
                  ? isDead
                    ? 'text-red-300/85'
                    : isWounded
                      ? 'text-amber-300/75'
                      : 'text-stone-500'
                  : isDead
                    ? 'text-[#7a1818]'
                    : isWounded
                      ? 'text-[#6b4416]'
                      : 'text-[#7a6a52]'
              }`}
            >
              {isDead
                ? 'À Beira da Morte'
                : isWounded
                  ? 'Ferido'
                  : 'Integridade física'}
            </span>
          </div>
        </motion.div>

        {/* =========================== ESTRESSE =========================== */}
        <motion.div
          role="group"
          aria-label="Estresse"
          animate={plateMotion('stress')}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className={cardClass('stress')}
        >
          <AnimatePresence>
            {fx?.field === 'stress' && (
              <motion.span
                key={fx.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: [0, 1, 0] }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.35 }}
                className="pointer-events-none absolute inset-0"
                style={{ backgroundColor: flashColor('stress') }}
              />
            )}
          </AnimatePresence>

          {/* Linha 1: cabeçalho (mesma altura dos demais) */}
          <div className={`relative flex items-center justify-between gap-2 ${dark ? 'h-6' : 'h-4'}`}>
            <span className={`inline-flex min-w-0 items-center gap-1.5 ${titleClass}`}>
              <IronCrownGlyph
                lit={stressAtLimit}
                reduced={reduced}
                className={`h-4 w-4 shrink-0 ${headerIconClass('stress')}`}
              />
              <span className="truncate">Estresse</span>
            </span>
            <span className={`${badgeBase} ${badgeClass('stress')}`}>
              {stressLabel}
            </span>
          </div>

          {/* Linha 2: valor e controles */}
          <div className={`relative flex items-center justify-between gap-2 ${dark ? 'mt-2' : 'mt-1'}`}>
            <div className="relative flex items-baseline gap-1">
              <span className={valueClass}>{current.stress}</span>
              <span className={maxClass}>/ {maxStress}</span>
              <AnimatePresence>
                {hover?.field === 'stress' && (
                  <motion.span
                    initial={{ opacity: 0, y: 3 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className={`pointer-events-none absolute left-full top-0.5 ml-2 whitespace-nowrap font-mono text-[10px] font-semibold ${hoverTextClass}`}
                  >
                    → {Math.min(hover.k, maxStress)}/{maxStress}
                  </motion.span>
                )}
              </AnimatePresence>
              <AnimatePresence>
                {fx?.field === 'stress' && (
                  <motion.span
                    key={fx.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: -12 }}
                    exit={{ opacity: 0, y: -20 }}
                    transition={{ duration: 0.6, ease: 'easeOut' }}
                    className={`pointer-events-none absolute -top-1 left-7 font-mono text-xs font-bold tabular-nums ${
                      !fx.heal
                        ? dark
                          ? 'text-amber-300'
                          : 'text-[#8a5a12]'
                        : floatPositive
                    }`}
                  >
                    {fx.delta > 0 ? `+${fx.delta}` : fx.delta}
                  </motion.span>
                )}
              </AnimatePresence>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <StepButton
                variant={variant}
                label="Diminuir Estresse"
                disabled={current.stress <= 0}
                onClick={() => step('stress', -1)}
              >
                <Minus className={dark ? 'h-3.5 w-3.5' : 'h-3 w-3'} />
              </StepButton>
              <StepButton
                variant={variant}
                label="Aumentar Estresse"
                disabled={current.stress >= maxStress}
                onClick={() => step('stress', 1)}
              >
                <Plus className={dark ? 'h-3.5 w-3.5' : 'h-3 w-3'} />
              </StepButton>
            </div>
          </div>

          {/* Linha 3: barra segmentada clean */}
          <div
            role="slider"
            tabIndex={0}
            aria-label="Estresse"
            aria-valuemin={0}
            aria-valuemax={maxStress}
            aria-valuenow={current.stress}
            aria-valuetext={`${current.stress} de ${maxStress}`}
            onKeyDown={(e) =>
              onTrackKey(e, 'stress', current.stress, maxStress)
            }
            onMouseLeave={() => setHover(null)}
            className={trackClass()}
          >
            {Array.from({ length: maxStress }, (_, i) => i + 1).map((k, i) => {
              const filled = k <= current.stress;
              const preview =
                hover?.field === 'stress' && k <= hover.k && !filled;
              return (
                <motion.button
                  key={k}
                  type="button"
                  tabIndex={-1}
                  aria-label={`Definir Estresse para ${k} de ${maxStress}`}
                  title={`Estresse ${k}/${maxStress}`}
                  onMouseEnter={() => setHover({ field: 'stress', k })}
                  onClick={() => setValue('stress', k)}
                  className={`${segmentBase} ${filled ? '' : emptySegment}`}
                  style={segmentStyle(
                    filled,
                    stressFill(k),
                    Boolean(preview)
                  )}
                  initial={false}
                >
                  <motion.span
                    aria-hidden
                    className="pointer-events-none absolute inset-0 rounded-[2px]"
                    style={{ backgroundColor: stressFill(k) }}
                    initial={false}
                    animate={{ opacity: filled ? 1 : 0, scaleY: filled ? 1 : 0.55 }}
                    transition={segmentTransition(i)}
                  />
                </motion.button>
              );
            })}
          </div>

          {/* Linha 4: rodapé discreto */}
          <div className={footerClass}>
            <span
              className={`truncate ${
                dark
                  ? stressAtLimit
                    ? 'text-rose-300/85'
                    : stressTense
                      ? 'text-amber-300/75'
                      : 'text-stone-500'
                  : stressAtLimit
                    ? 'text-[#7a1818]'
                    : stressTense
                      ? 'text-[#6b4416]'
                      : 'text-[#7a6a52]'
              }`}
              title={
                stressAtLimit
                  ? 'Sobrecarga: novos Dons drenam Sanidade'
                  : stressTense
                    ? 'Próximo ao limite mental'
                    : 'Tensão mental'
              }
            >
              {stressAtLimit
                ? 'Sobrecarga: novos Dons drenam Sanidade'
                : stressTense
                  ? 'Próximo ao limite mental'
                  : 'Tensão mental'}
            </span>
          </div>
        </motion.div>

        {/* =========================== SANIDADE =========================== */}
        <motion.div
          role="group"
          aria-label="Sanidade"
          animate={plateMotion('sanity')}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className={cardClass('sanity')}
        >
          <AnimatePresence>
            {fx?.field === 'sanity' && (
              <motion.span
                key={fx.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: [0, 1, 0] }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.35 }}
                className="pointer-events-none absolute inset-0"
                style={{ backgroundColor: flashColor('sanity') }}
              />
            )}
          </AnimatePresence>

          {/* Linha 1: cabeçalho */}
          <div className={`relative flex items-center justify-between gap-2 ${dark ? 'h-6' : 'h-4'}`}>
            <span className={`inline-flex min-w-0 items-center gap-1.5 ${titleClass}`}>
              <EyeGlyph
                className={`h-4 w-4 shrink-0 ${headerIconClass('sanity')}`}
              />
              <span className="truncate">Sanidade</span>
            </span>
            <span className={`${badgeBase} ${badgeClass('sanity')}`}>
              {sanityStatus}
            </span>
          </div>

          {/* Linha 2: valor e controles */}
          <div className={`relative flex items-center justify-between gap-2 ${dark ? 'mt-2' : 'mt-1'}`}>
            <div className="relative flex items-baseline gap-1">
              <span className={valueClass}>{current.sanity}</span>
              <span className={maxClass}>/ {maxSanity}</span>
              <AnimatePresence>
                {hover?.field === 'sanity' && (
                  <motion.span
                    initial={{ opacity: 0, y: 3 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className={`pointer-events-none absolute left-full top-0.5 ml-2 whitespace-nowrap font-mono text-[10px] font-semibold ${hoverTextClass}`}
                  >
                    → {Math.min(hover.k, maxSanity)}/{maxSanity}
                  </motion.span>
                )}
              </AnimatePresence>
              <AnimatePresence>
                {fx?.field === 'sanity' && (
                  <motion.span
                    key={fx.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: -12 }}
                    exit={{ opacity: 0, y: -20 }}
                    transition={{ duration: 0.6, ease: 'easeOut' }}
                    className={`pointer-events-none absolute -top-1 left-7 font-mono text-xs font-bold tabular-nums ${
                      fx.delta < 0
                        ? dark
                          ? 'text-rose-300'
                          : 'text-[#7e3547]'
                        : floatPositive
                    }`}
                  >
                    {fx.delta > 0 ? `+${fx.delta}` : fx.delta}
                  </motion.span>
                )}
              </AnimatePresence>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <StepButton
                variant={variant}
                label="Diminuir Sanidade"
                disabled={current.sanity <= 0}
                onClick={() => step('sanity', -1)}
              >
                <Minus className={dark ? 'h-3.5 w-3.5' : 'h-3 w-3'} />
              </StepButton>
              <StepButton
                variant={variant}
                label="Aumentar Sanidade"
                disabled={current.sanity >= maxSanity}
                onClick={() => step('sanity', 1)}
              >
                <Plus className={dark ? 'h-3.5 w-3.5' : 'h-3 w-3'} />
              </StepButton>
            </div>
          </div>

          {/* Linha 3: barra segmentada clean com espaçamento de limiar */}
          <div
            role="slider"
            tabIndex={0}
            aria-label="Sanidade"
            aria-valuemin={0}
            aria-valuemax={maxSanity}
            aria-valuenow={current.sanity}
            aria-valuetext={`${current.sanity} de ${maxSanity}`}
            onKeyDown={(e) =>
              onTrackKey(e, 'sanity', current.sanity, maxSanity)
            }
            onMouseLeave={() => setHover(null)}
            className={trackClass()}
          >
            {Array.from({ length: maxSanity }, (_, i) => i + 1).map((k, i) => {
              const filled = k <= current.sanity;
              const preview =
                hover?.field === 'sanity' && k <= hover.k && !filled;
              const markerBefore =
                k > 1 &&
                getAnomalyExposure(k, maxSanity).level !==
                  getAnomalyExposure(k - 1, maxSanity).level;
              return (
                <motion.button
                  key={k}
                  type="button"
                  tabIndex={-1}
                  aria-label={`Definir Sanidade para ${k} de ${maxSanity}`}
                  title={`Sanidade ${k}/${maxSanity} · ${getAnomalyExposure(k, maxSanity).level}`}
                  onMouseEnter={() => setHover({ field: 'sanity', k })}
                  onClick={() => setValue('sanity', k)}
                  className={`${segmentBase} ${
                    markerBefore ? 'ml-1.5' : ''
                  } ${filled ? '' : emptySegment}`}
                  style={segmentStyle(
                    filled,
                    sanityFill(k),
                    Boolean(preview)
                  )}
                  initial={false}
                >
                  <motion.span
                    aria-hidden
                    className="pointer-events-none absolute inset-0 rounded-[2px]"
                    style={{ backgroundColor: sanityFill(k) }}
                    initial={false}
                    animate={{ opacity: filled ? 1 : 0, scaleY: filled ? 1 : 0.55 }}
                    transition={segmentTransition(i)}
                  />
                </motion.button>
              );
            })}
          </div>

          {/* Linha 4: rodapé discreto */}
          <div
            className={`${footerClass} justify-between gap-2 ${
              dark ? 'text-stone-400' : 'text-[#6b5a44]'
            }`}
          >
            <span className="shrink-0 whitespace-nowrap">
              Exposição: {anomaly.level}
            </span>
            <span className="truncate text-right">{anomaly.label}</span>
          </div>
        </motion.div>
      </div>
    </MotionConfig>
  );
};

export default VitalityTrackers;
