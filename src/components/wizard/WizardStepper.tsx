import React from 'react';
import { motion } from 'framer-motion';
import { Check } from 'lucide-react';

export interface WizardStepItem {
  id: number;
  title: string;
}

interface WizardStepperProps {
  steps: WizardStepItem[];
  current: number;
  /** Passos com id menor que current contam como concluídos. */
  canSelect?: (id: number) => boolean;
  onSelect: (id: number) => void;
  className?: string;
}

/**
 * Trilho horizontal de etapas do wizard em pílula glass: concluída
 * (esmeralda suave), ativa (pílula deslizante em latão via layoutId) e
 * pendente. Rolagem horizontal discreta em telas estreitas.
 */
export const WizardStepper: React.FC<WizardStepperProps> = ({
  steps,
  current,
  canSelect,
  onSelect,
  className = '',
}) => {
  return (
    <nav
      aria-label="Etapas de criação"
      className={`epifania-no-scrollbar mx-auto flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-full border border-white/10 bg-[#0c110f]/80 p-1.5 shadow-[0_18px_44px_-26px_rgba(0,0,0,0.95)] backdrop-blur-md ${className}`}
    >
      {steps.map((s) => {
        const active = current === s.id;
        const completed = current > s.id;
        const selectable = canSelect ? canSelect(s.id) : s.id <= current;
        const number = String(s.id).padStart(2, '0');
        return (
          <button
            key={s.id}
            type="button"
            disabled={!selectable}
            data-hud-click="tab"
            onClick={() => onSelect(s.id)}
            aria-current={active ? 'step' : undefined}
            className={`relative inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3 py-1.5 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brass-400/50 disabled:cursor-not-allowed disabled:opacity-40 ${
              active
                ? 'text-white'
                : completed
                  ? 'text-emerald-100/90 hover:bg-emerald-400/10'
                  : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
            }`}
          >
            {active && (
              <motion.span
                layoutId="wizard-step-pill"
                className="absolute inset-0 rounded-full border border-brass-400/50 bg-brass-500/15"
                transition={{
                  type: 'spring',
                  stiffness: 420,
                  damping: 34,
                  mass: 0.6,
                }}
              />
            )}
            <span
              className={`relative z-10 flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[9px] font-bold ${
                active
                  ? 'bg-brass-450 text-argus-950'
                  : completed
                    ? 'bg-emerald-400/90 text-emerald-950'
                    : 'bg-white/[0.06] text-zinc-400'
              }`}
            >
              {completed ? <Check className="h-2.5 w-2.5" /> : number}
            </span>
            <span className="relative z-10 text-[11px] font-semibold leading-tight">
              {s.title}
            </span>
          </button>
        );
      })}
    </nav>
  );
};
