import React from 'react';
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
 * Trilho horizontal de etapas do wizard: concluída (verde/latão suave),
 * ativa (âmbar/latão) e pendente. Rolagem horizontal em telas estreitas.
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
      className={`epifania-no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1 ${className}`}
    >
      {steps.map((s, index) => {
        const active = current === s.id;
        const completed = current > s.id;
        const selectable = canSelect ? canSelect(s.id) : s.id <= current;
        const number = String(s.id).padStart(2, '0');
        return (
          <React.Fragment key={s.id}>
            <button
              type="button"
              disabled={!selectable}
              onClick={() => onSelect(s.id)}
              aria-current={active ? 'step' : undefined}
              className={`group inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border px-3 py-2 text-left transition disabled:cursor-not-allowed disabled:opacity-45 ${
                active
                  ? 'border-brass-400/70 bg-brass-500/15 text-white shadow-[0_0_0_1px_rgba(212,168,83,0.15)]'
                  : completed
                    ? 'border-emerald-500/25 bg-emerald-950/20 text-emerald-100 hover:border-emerald-400/40'
                    : 'border-white/[0.07] bg-white/[0.02] text-zinc-400 hover:border-white/15 hover:text-zinc-200'
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold ${
                  active
                    ? 'bg-brass-500 text-argus-950'
                    : completed
                      ? 'bg-emerald-400/90 text-emerald-950'
                      : 'bg-white/[0.06] text-zinc-400'
                }`}
              >
                {completed ? <Check className="h-3 w-3" /> : number}
              </span>
              <span className="min-w-0">
                <span
                  className={`block text-[11px] font-semibold leading-tight ${
                    active ? 'text-white' : completed ? 'text-emerald-100' : 'text-zinc-400'
                  }`}
                >
                  {s.title}
                </span>
              </span>
            </button>
            {index < steps.length - 1 && (
              <span
                aria-hidden
                className={`h-px w-4 shrink-0 ${
                  completed ? 'bg-brass-400/50' : 'bg-white/10'
                }`}
              />
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
};
