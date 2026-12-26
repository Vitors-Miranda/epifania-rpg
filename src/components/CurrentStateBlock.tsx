import React from 'react';
import { RotateCcw } from 'lucide-react';
import type { CurrentSessionState, DerivedMaximums } from '../types/character';
import { VitalityTrackers } from './VitalityTrackers';

interface CurrentStateBlockProps {
  current: CurrentSessionState;
  derived: DerivedMaximums;
  onChangeCurrent: (
    field: keyof CurrentSessionState,
    delta: number
  ) => void;
  onResetCurrent: () => void;
}

export const CurrentStateBlock: React.FC<CurrentStateBlockProps> = ({
  current,
  derived,
  onChangeCurrent,
  onResetCurrent,
}) => {
  return (
    <section
      aria-labelledby="heading-current-state"
      className="rounded-2xl border border-white/[0.08] bg-[#0e1412]/90 p-4 shadow-xl"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2.5">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-brass-400/90">
            HUD do Investigador
          </p>
          <h2
            id="heading-current-state"
            className="font-editorial text-lg font-semibold text-white"
          >
            Estado Atual / Em Jogo
          </h2>
        </div>

        <button
          type="button"
          onClick={onResetCurrent}
          className="epi-touch inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[10px] font-semibold text-zinc-300 transition hover:border-brass-400/50 hover:bg-white/[0.06] hover:text-white"
        >
          <RotateCcw className="h-2.5 w-2.5 text-brass-400" />
          <span>Resetar</span>
        </button>
      </div>

      <VitalityTrackers
        current={current}
        derived={derived}
        onChangeCurrent={onChangeCurrent}
        variant="dark"
      />
    </section>
  );
};
