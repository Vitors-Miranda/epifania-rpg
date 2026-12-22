import React from 'react';
import { Eye, ShieldAlert, Star } from 'lucide-react';
import {
  ATTRIBUTE_DEFINITIONS,
  type AttributeKey,
} from '../config/campaignConfig';
import type {
  AttributesMap,
  CurrentSessionState,
  DerivedMaximums,
} from '../types/character';
import { getAnomalyExposure } from '../utils/yzeCalculations';

interface OperationalSummaryCardProps {
  attributes: AttributesMap;
  keyAttribute: AttributeKey;
  derived: DerivedMaximums;
  current: CurrentSessionState;
  /** Opcional: quando ausente, os atributos são apenas informativos. */
  onSelectAttributeRoll?: (key: AttributeKey, name: string) => void;
}

/**
 * Resumo Operacional compacto e horizontal: grade FOR / AGI / INT / PRE +
 * Exposição às Anomalias, em cartão escuro no padrão da Tela de Início.
 */
export const OperationalSummaryCard: React.FC<OperationalSummaryCardProps> = ({
  attributes,
  keyAttribute,
  derived,
  current,
  onSelectAttributeRoll,
}) => {
  const anomaly = getAnomalyExposure(current.sanity, derived.maxSanity);
  const interactive = Boolean(onSelectAttributeRoll);

  return (
    <section
      aria-labelledby="heading-operational-summary"
      className="rounded-2xl border border-white/[0.08] bg-[#0e1412]/90 p-3.5 shadow-xl"
    >
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-[170px] items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-brass-400/30 bg-brass-500/10 text-brass-300">
            <ShieldAlert className="h-4 w-4" />
          </span>
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-brass-400/90">
              Resumo Operacional
            </p>
            <h2
              id="heading-operational-summary"
              className="font-editorial text-base font-semibold leading-tight text-white"
            >
              Atributos &amp; Exposição
            </h2>
          </div>
        </div>

        {/* Grade horizontal de 4 atributos */}
        <div className="grid min-w-[240px] flex-1 grid-cols-4 gap-2">
          {ATTRIBUTE_DEFINITIONS.map((def) => {
            const isKey = keyAttribute === def.key;
            const cellClasses = `relative rounded-xl border px-2 py-1.5 text-center transition ${
              isKey
                ? 'border-brass-400/50 bg-brass-500/10'
                : 'border-white/[0.07] bg-white/[0.025]'
            } ${
              interactive
                ? 'hover:border-brass-400/50 hover:bg-white/[0.05] active:scale-[0.97]'
                : ''
            }`;
            const inner = (
              <>
                {isKey && (
                  <Star
                    className="absolute right-1.5 top-1.5 h-2.5 w-2.5 fill-brass-400 text-brass-400"
                    aria-label="Atributo-Chave"
                  />
                )}
                <span className="block font-mono text-lg font-bold leading-none tabular-nums text-white">
                  {attributes[def.key]}
                </span>
                <span className="mt-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  {def.key}
                </span>
              </>
            );

            if (!onSelectAttributeRoll) {
              return (
                <div
                  key={def.key}
                  title={`${def.name} (${attributes[def.key]}d6)`}
                  className={cellClasses}
                >
                  {inner}
                </div>
              );
            }

            return (
              <button
                key={def.key}
                type="button"
                onClick={() => onSelectAttributeRoll(def.key, def.name)}
                title={`Preparar teste puro de ${def.name} (${attributes[def.key]}d6)`}
                className={cellClasses}
              >
                {inner}
              </button>
            );
          })}
        </div>

        {/* Exposição às Anomalias */}
        <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.025] py-1.5 pl-3 pr-1.5 text-[11px]">
          <Eye className="h-3.5 w-3.5 text-brass-400" />
          <span className="text-zinc-300">Exposição às Anomalias</span>
          <span
            className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${
              anomaly.tone === 'neutral'
                ? 'bg-emerald-400/90 text-emerald-950'
                : anomaly.tone === 'amber'
                  ? 'bg-brass-450 text-argus-950'
                  : 'bg-rose-500/85 text-rose-50'
            }`}
          >
            {anomaly.level} • {anomaly.label.split(' ')[0]}
          </span>
        </div>
      </div>
    </section>
  );
};
