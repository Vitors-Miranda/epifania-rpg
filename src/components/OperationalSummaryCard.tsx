import React from 'react';
import { Eye, ShieldAlert, Star } from 'lucide-react';
import {
  ATTRIBUTE_DEFINITIONS,
  campaignConfig,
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
  onSelectAttributeRoll?: (key: AttributeKey, name: string) => void;
}

export const OperationalSummaryCard: React.FC<OperationalSummaryCardProps> = ({
  attributes,
  keyAttribute,
  derived,
  current,
  onSelectAttributeRoll,
}) => {
  const anomaly = getAnomalyExposure(current.sanity, derived.maxSanity);

  return (
    <section
      aria-labelledby="heading-operational-summary"
      className="rounded-2xl bg-argus-900 p-3.5 text-parchment-50 shadow-md"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-3.5 w-3.5 text-brass-400" />
          <h2
            id="heading-operational-summary"
            className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-parchment-200"
          >
            Resumo Operacional
          </h2>
        </div>
        <span className="rounded-full border border-argus-700 bg-argus-800 px-2 py-0.5 font-mono text-[9px] text-parchment-300">
          {campaignConfig.ERA} • Toque p/ rolar
        </span>
      </div>

      {/* Grade horizontal de 4 colunas clicáveis com FOR, AGI, INT, PRE */}
      <div className="grid grid-cols-4 gap-2">
        {ATTRIBUTE_DEFINITIONS.map((def) => {
          const isKey = keyAttribute === def.key;
          return (
            <button
              key={def.key}
              type="button"
              onClick={() => onSelectAttributeRoll?.(def.key, def.name)}
              title={`Preparar teste puro de ${def.name} (${attributes[def.key]}d6)`}
              className={`relative rounded-xl px-2 py-2 text-center transition hover:bg-argus-700 active:scale-[0.97] ${
                isKey
                  ? 'bg-argus-800 ring-1 ring-brass-400/50'
                  : 'bg-argus-800/80'
              }`}
            >
              {isKey && (
                <Star
                  className="absolute right-1.5 top-1.5 h-2.5 w-2.5 fill-brass-400 text-brass-400"
                  aria-label="Atributo-Chave"
                />
              )}
              <span className="block font-mono text-lg font-bold leading-none text-white">
                {attributes[def.key]}
              </span>
              <span className="mt-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-parchment-300">
                {def.key}
              </span>
            </button>
          );
        })}
      </div>

      {/* Exposição às Anomalias */}
      <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl bg-argus-950/60 px-3 py-1.5 text-[11px]">
        <span className="flex items-center gap-1.5 text-parchment-200">
          <Eye className="h-3.5 w-3.5 text-brass-400" />
          Exposição às Anomalias
        </span>
        <span
          className={`font-mono font-semibold ${
            anomaly.tone === 'neutral'
              ? 'text-emerald-300'
              : anomaly.tone === 'amber'
              ? 'text-amber-300'
              : 'text-red-300'
          }`}
        >
          {anomaly.level} • {anomaly.label.split(' ')[0]}
        </span>
      </div>
    </section>
  );
};
