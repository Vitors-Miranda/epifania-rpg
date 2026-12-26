import React from 'react';
import { Check } from 'lucide-react';

export interface WizardStepItem {
  id: number;
  /** Nome completo da etapa (tooltip e acessibilidade). */
  title: string;
  /** Rótulo curto exibido na barra horizontal. */
  shortLabel?: string;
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
 * Trilho horizontal de etapas do wizard, direto sobre a Top Bar (sem caixas
 * grandes): indicador quadrado-suave + rótulo curto, com conectores flexíveis.
 * Em telas < 1280px só a etapa ativa mostra o rótulo de texto.
 */
export const WizardStepper: React.FC<WizardStepperProps> = React.memo(function WizardStepper({
  steps,
  current,
  canSelect,
  onSelect,
  className = '',
}) {
  return (
    <nav
      aria-label="Etapas de criação"
      className={`flex min-w-0 flex-1 items-center justify-between ${className}`}
    >
      {steps.map((s, idx) => {
        const active = current === s.id;
        const completed = current > s.id;
        const selectable = canSelect ? canSelect(s.id) : s.id <= current;
        const number = String(s.id).padStart(2, '0');
        const label = s.shortLabel ?? s.title;
        const prev = steps[idx - 1];
        const connectorDone = prev ? current > prev.id : false;
        return (
          <React.Fragment key={s.id}>
            {idx > 0 && (
              <span
                aria-hidden
                className={`mx-0.5 h-px min-w-[2px] flex-1 sm:mx-1.5 sm:min-w-[8px] sm:max-w-[36px] ${
                  connectorDone ? 'bg-emerald-400/40' : 'bg-white/10'
                }`}
              />
            )}
            <button
              type="button"
              disabled={!selectable}
              data-hud-click="tab"
              title={s.title}
              onClick={() => onSelect(s.id)}
              aria-current={active ? 'step' : undefined}
              aria-label={`Etapa ${number}: ${s.title}`}
              className={`epi-touch inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d99b38]/50 disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-0 ${
                active
                  ? 'bg-[#d99b38]/10 px-1.5 py-1.5 sm:px-2.5'
                  : 'px-1 py-1.5 hover:bg-white/[0.05]'
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold sm:h-6 sm:w-6 ${
                  active
                    ? 'bg-[#d99b38] text-[#0b0f0d]'
                    : completed
                      ? 'border border-emerald-400/30 bg-emerald-500/20 text-emerald-300'
                      : 'border border-white/10 bg-white/5 text-stone-400'
                }`}
              >
                {completed ? <Check className="h-3 w-3" /> : number}
              </span>
              <span
                className={`text-xs ${
                  active
                    ? 'hidden font-semibold text-[#f4d06f] sm:inline'
                    : completed
                      ? 'hidden font-medium text-stone-200 xl:inline'
                      : 'hidden font-medium text-stone-400 xl:inline'
                }`}
              >
                {label}
              </span>
            </button>
          </React.Fragment>
        );
      })}
    </nav>
  );
});
