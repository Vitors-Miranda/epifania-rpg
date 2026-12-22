import React from 'react';
import {
  AlertTriangle,
  Brain,
  Flame,
  HeartPulse,
  RotateCcw,
} from 'lucide-react';
import type { CurrentSessionState, DerivedMaximums } from '../types/character';
import {
  getAnomalyExposure,
  getHealthStatus,
  getSanityStatus,
  getStressStatus,
} from '../utils/yzeCalculations';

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
  const healthStatus = getHealthStatus(current.health, derived.maxHealth);
  const stressStatus = getStressStatus(current.stress);
  const sanityStatus = getSanityStatus(current.sanity, derived.maxSanity);
  const anomaly = getAnomalyExposure(current.sanity, derived.maxSanity);

  const healthPct = Math.round((current.health / derived.maxHealth) * 100);
  const stressPct = Math.round((current.stress / derived.maxStress) * 100);
  const sanityPct = Math.round((current.sanity / derived.maxSanity) * 100);

  const isHealthCritical = current.health <= 0;
  const isStressTense = current.stress >= 4 && current.stress < 6;
  const isStressAtLimit = current.stress >= 6;
  const isSanityCritical = sanityStatus === 'À Beira do Colapso';

  return (
    <section
      aria-labelledby="heading-current-state"
      className="rounded-2xl border border-parchment-300 bg-parchment-50 p-3 shadow-sm"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-parchment-200 pb-2">
        <h2
          id="heading-current-state"
          className="font-editorial text-base font-semibold text-stone-900"
        >
          Estado Atual / Em Jogo
        </h2>

        <button
          type="button"
          onClick={onResetCurrent}
          className="inline-flex items-center gap-1 rounded-lg border border-parchment-300 bg-white px-2 py-1 text-[10px] font-medium text-stone-700 shadow-sm transition hover:bg-parchment-100 hover:text-stone-900"
        >
          <RotateCcw className="h-2.5 w-2.5 text-argus-700" />
          <span>Resetar</span>
        </button>
      </div>

      {/* Grid exato com 3 cards: Vida Atual, Estresse (0/6) e Sanidade */}
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
        {/* Card 1: Vida Atual */}
        <div
          className={`flex flex-col justify-between rounded-xl border p-3 transition ${
            isHealthCritical
              ? 'border-red-300 bg-red-50/70'
              : 'border-parchment-300 bg-white/85'
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-stone-700">
                <HeartPulse
                  className={`h-3.5 w-3.5 ${
                    isHealthCritical ? 'text-red-600' : 'text-argus-700'
                  }`}
                />
                Vida Atual
              </span>
              <span
                className={`rounded-full px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
                  healthStatus === 'Saudável'
                    ? 'bg-emerald-100 text-emerald-800'
                    : healthStatus === 'Ferido'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-red-100 text-red-800'
                }`}
              >
                {healthStatus}
              </span>
            </div>

            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="font-mono text-xl font-bold tabular-nums text-stone-900">
                {current.health}{' '}
                <span className="text-xs font-medium text-stone-400">
                  / {derived.maxHealth}
                </span>
              </span>
              <span className="font-mono text-[10px] text-stone-400">
                {healthPct}%
              </span>
            </div>

            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-parchment-200">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  healthStatus === 'Saudável'
                    ? 'bg-argus-700'
                    : healthStatus === 'Ferido'
                    ? 'bg-amber-500'
                    : 'bg-red-600'
                }`}
                style={{ width: `${healthPct}%` }}
              />
            </div>

            {isHealthCritical && (
              <p className="mt-1.5 flex items-center gap-1 rounded bg-red-100/90 px-2 py-1 text-[10px] font-medium text-red-800">
                <AlertTriangle className="h-3 w-3 shrink-0" />
                Quebrado
              </p>
            )}
          </div>

          <div className="mt-2.5 flex items-center gap-1.5 border-t border-parchment-200/80 pt-2">
            <button
              type="button"
              onClick={() => onChangeCurrent('health', -1)}
              disabled={current.health <= 0}
              className="flex-1 rounded-lg border border-white/15 bg-white/10 py-1 font-mono text-xs font-semibold text-stone-100 transition hover:bg-white/20 disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400"
            >
              -1
            </button>
            <button
              type="button"
              onClick={() => onChangeCurrent('health', 1)}
              disabled={current.health >= derived.maxHealth}
              className="flex-1 rounded-lg border border-emerald-400/35 bg-emerald-500/20 py-1 font-mono text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/30 disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400"
            >
              +1
            </button>
          </div>
        </div>

        {/* Card 2: Estresse (0 / 6) com Regra de Sobrecarga */}
        <div
          className={`flex flex-col justify-between rounded-xl border p-3 transition ${
            isStressAtLimit
              ? 'border-[#E5C16C] bg-red-50/80 ring-1 ring-red-400/50'
              : isStressTense
              ? 'border-amber-300 bg-amber-50/60'
              : 'border-parchment-300 bg-white/85'
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-stone-700">
                <Flame
                  className={`h-3.5 w-3.5 ${
                    isStressAtLimit
                      ? 'text-red-600'
                      : isStressTense
                      ? 'text-amber-600'
                      : 'text-brass-600'
                  }`}
                />
                Estresse
              </span>
              <span
                className={`rounded-full px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
                  stressStatus === 'Estável'
                    ? 'bg-stone-100 text-stone-700'
                    : stressStatus === 'Tenso'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-red-600 text-[#E5C16C]'
                }`}
              >
                {stressStatus}
              </span>
            </div>

            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="font-mono text-xl font-bold tabular-nums text-stone-900">
                {current.stress}{' '}
                <span className="text-xs font-medium text-stone-400">
                  / {derived.maxStress}
                </span>
              </span>
              <span className="font-mono text-[10px] text-stone-400">
                {stressPct}%
              </span>
            </div>

            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-parchment-200">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  stressStatus === 'Estável'
                    ? 'bg-stone-500'
                    : stressStatus === 'Tenso'
                    ? 'bg-amber-500'
                    : 'bg-red-600'
                }`}
                style={{ width: `${stressPct}%` }}
              />
            </div>

            {isStressTense && (
              <p className="mt-1.5 flex items-center gap-1 rounded bg-amber-100/90 px-2 py-1 text-[10px] font-medium text-amber-900">
                <AlertTriangle className="h-3 w-3 shrink-0 text-amber-700" />
                Próximo ao limite mental
              </p>
            )}

            {isStressAtLimit && (
              <p className="mt-1.5 flex items-center gap-1 rounded border border-[#E5C16C]/70 bg-red-100 px-2 py-1 text-[10px] font-semibold text-red-900">
                <AlertTriangle className="h-3 w-3 shrink-0 text-red-700" />
                Sobrecarga: novos Dons drenam Sanidade
              </p>
            )}
          </div>

          <div className="mt-2.5 flex items-center gap-1.5 border-t border-parchment-200/80 pt-2">
            <button
              type="button"
              onClick={() => onChangeCurrent('stress', -1)}
              disabled={current.stress <= 0}
              className="flex-1 rounded-lg border border-white/15 bg-white/10 py-1 font-mono text-xs font-semibold text-stone-100 transition hover:bg-white/20 disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400"
            >
              -1
            </button>
            <button
              type="button"
              onClick={() => onChangeCurrent('stress', 1)}
              disabled={current.stress >= derived.maxStress}
              className="flex-1 rounded-lg bg-[#d99b38] py-1 font-mono text-xs font-bold text-[#0b0f0d] transition hover:bg-[#e5a93c] disabled:cursor-not-allowed disabled:border disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400"
            >
              +1
            </button>
          </div>
        </div>

        {/* Card 3: Sanidade */}
        <div
          className={`flex flex-col justify-between rounded-xl border p-3 transition ${
            isSanityCritical
              ? 'border-red-300 bg-red-50/70'
              : 'border-parchment-300 bg-white/85'
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-stone-700">
                <Brain
                  className={`h-3.5 w-3.5 ${
                    isSanityCritical ? 'text-red-600' : 'text-argus-700'
                  }`}
                />
                Sanidade
              </span>
              <span
                className={`rounded-full px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
                  sanityStatus === 'Lúcido'
                    ? 'bg-emerald-100 text-emerald-800'
                    : sanityStatus === 'Abalado'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-red-100 text-red-800'
                }`}
              >
                {sanityStatus}
              </span>
            </div>

            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="font-mono text-xl font-bold tabular-nums text-stone-900">
                {current.sanity}{' '}
                <span className="text-xs font-medium text-stone-400">
                  / {derived.maxSanity}
                </span>
              </span>
              <span
                className={`font-mono text-[10px] font-semibold ${
                  anomaly.tone === 'neutral'
                    ? 'text-stone-400'
                    : anomaly.tone === 'amber'
                    ? 'text-amber-700'
                    : 'text-red-700'
                }`}
              >
                {anomaly.level}
              </span>
            </div>

            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-parchment-200">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  sanityStatus === 'Lúcido'
                    ? 'bg-argus-600'
                    : sanityStatus === 'Abalado'
                    ? 'bg-amber-500'
                    : 'bg-red-600'
                }`}
                style={{ width: `${sanityPct}%` }}
              />
            </div>

            {isSanityCritical && (
              <p className="mt-1.5 flex items-center gap-1 rounded bg-red-100/90 px-2 py-1 text-[10px] font-medium text-red-800">
                <AlertTriangle className="h-3 w-3 shrink-0" />
                Lucidez crítica
              </p>
            )}
          </div>

          <div className="mt-2.5 flex items-center gap-1.5 border-t border-parchment-200/80 pt-2">
            <button
              type="button"
              onClick={() => onChangeCurrent('sanity', -1)}
              disabled={current.sanity <= 0}
              className="flex-1 rounded-lg border border-white/15 bg-white/10 py-1 font-mono text-xs font-semibold text-stone-100 transition hover:bg-white/20 disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400"
            >
              -1
            </button>
            <button
              type="button"
              onClick={() => onChangeCurrent('sanity', 1)}
              disabled={current.sanity >= derived.maxSanity}
              className="flex-1 rounded-lg border border-emerald-400/35 bg-emerald-500/20 py-1 font-mono text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/30 disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400"
            >
              +1
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
