import React from 'react';
import { Minus, Plus, RotateCcw, Sparkles, Star } from 'lucide-react';
import {
  ATTRIBUTE_DEFINITIONS,
  campaignConfig,
  type AttributeKey,
} from '../config/campaignConfig';
import type { AttributesMap, DerivedMaximums } from '../types/character';
import { getAttributeMaxForKey, getAttributeScaleTier } from '../utils/yzeCalculations';
import { AttributeRadar } from './AttributeRadar';

interface PrimaryAttributesBlockProps {
  attributes: AttributesMap;
  keyAttribute: AttributeKey;
  derived: DerivedMaximums;
  usedPoints: number;
  totalPoints: number;
  skills?: Record<string, number>;
  onChangeAttribute: (key: AttributeKey, delta: number) => void;
  onResetAttributes: () => void;
}

const VERTEX_PLACEMENT: Record<AttributeKey, string> = {
  FOR: 'md:col-start-2 md:row-start-1',
  AGI: 'md:col-start-1 md:row-start-2',
  INT: 'md:col-start-3 md:row-start-2',
  PRE: 'md:col-start-2 md:row-start-3',
};

export const PrimaryAttributesBlock: React.FC<PrimaryAttributesBlockProps> = ({
  attributes,
  keyAttribute,
  derived,
  usedPoints,
  totalPoints,
  skills,
  onChangeAttribute,
  onResetAttributes,
}) => {
  const remainingPoints = totalPoints - usedPoints;

  return (
    <section
      aria-labelledby="heading-base-attributes"
      className="rounded-2xl border border-parchment-300 bg-parchment-50 p-5 shadow-sm sm:p-7"
    >
      {/* Cabeçalho Clean */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="heading-base-attributes"
            className="font-editorial text-2xl font-medium tracking-tight text-stone-900"
          >
            Atributos principais
          </h2>
          <p className="mt-1 text-xs text-stone-500">
            Orçamento de{' '}
            <strong className="font-mono text-stone-700">{totalPoints} pontos</strong>{' '}
            (mín. {campaignConfig.MIN_BASE_ATTRIBUTE}, máx.{' '}
            {campaignConfig.MAX_NORMAL_ATTRIBUTE} ou{' '}
            {campaignConfig.MAX_BASE_ATTRIBUTE} no Atributo-Chave).
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-stone-200">
          <Sparkles className="h-3 w-3 text-[#d99b38]" />
          08 EIXOS • {usedPoints}/{totalPoints} PTS
        </span>
      </div>

      {/* Layout em Vértices ao redor do Gráfico Octogonal */}
      <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2 md:grid-cols-3 md:gap-3">
        <div className="py-1 sm:col-span-2 md:col-span-1 md:col-start-2 md:row-start-2">
          <AttributeRadar
            attributes={attributes}
            usedPoints={usedPoints}
            derived={derived}
            skills={skills}
            showModeSwitch
          />
        </div>

        {ATTRIBUTE_DEFINITIONS.map((def) => {
          const value = attributes[def.key];
          const tier = getAttributeScaleTier(value);
          const isKey = keyAttribute === def.key;
          const attrCap = getAttributeMaxForKey(def.key, keyAttribute);
          const canDecrease = value > campaignConfig.MIN_BASE_ATTRIBUTE;
          const canIncrease = value < attrCap && remainingPoints > 0;

          return (
            <div
              key={def.key}
              title={def.description}
              className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 shadow-[0_1px_2px_rgba(28,25,23,0.03)] transition ${
                isKey
                  ? 'border-brass-500/60 bg-brass-100/35'
                  : 'border-parchment-300 bg-parchment-50 hover:border-parchment-400'
              } ${VERTEX_PLACEMENT[def.key]}`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-stone-400">
                    {def.key}
                  </span>
                  {isKey && (
                    <Star
                      className="h-3 w-3 fill-brass-500 text-brass-600"
                      aria-label="Atributo-Chave"
                    />
                  )}
                </div>
                <span className="block truncate text-sm font-semibold text-stone-800">
                  {def.name}
                </span>
                <span className="block font-mono text-[10px] text-stone-500">
                  {tier.label}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => onChangeAttribute(def.key, -1)}
                  disabled={!canDecrease}
                  aria-label={`Diminuir ${def.name}`}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-stone-100 transition hover:bg-white/20 disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>

                <span className="w-5 text-center font-mono text-lg font-semibold tabular-nums text-stone-100">
                  {value}
                </span>

                <button
                  type="button"
                  onClick={() => onChangeAttribute(def.key, 1)}
                  disabled={!canIncrease}
                  aria-label={`Aumentar ${def.name}`}
                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#d99b38] text-[#0b0f0d] font-bold transition hover:bg-[#e5a93c] disabled:cursor-not-allowed disabled:border disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Rodapé discreto de pontos */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
        <p className="font-mono text-[11px]">
          {usedPoints} de {totalPoints} pontos distribuídos •{' '}
          <span className="text-stone-700">
            {remainingPoints} {remainingPoints === 1 ? 'restante' : 'restantes'}
          </span>{' '}
          • - / + ajustam em passos de 1
        </p>

        <button
          type="button"
          onClick={onResetAttributes}
          className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[11px] font-medium text-stone-200 transition hover:bg-white/10 hover:text-white"
        >
          <RotateCcw className="h-3 w-3" />
          <span>Restaurar padrão</span>
        </button>
      </div>

      {/* Tetos Automáticos Fixos resultantes dos Atributos */}
      <div className="mt-5 grid grid-cols-2 gap-2.5 border-t border-parchment-200 pt-4 sm:grid-cols-4">
        <div className="flex items-center justify-between rounded-xl border border-parchment-200 bg-parchment-100/70 px-3.5 py-2.5">
          <span className="text-xs font-medium text-stone-600">Vida Máxima</span>
          <span className="font-mono text-sm font-bold text-stone-900">
            {derived.maxHealth}
          </span>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-parchment-200 bg-parchment-100/70 px-3.5 py-2.5">
          <span className="text-xs font-medium text-stone-600">Estresse Máx.</span>
          <span className="font-mono text-sm font-bold text-stone-900">
            {derived.maxStress}
          </span>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-parchment-200 bg-parchment-100/70 px-3.5 py-2.5">
          <span className="text-xs font-medium text-stone-600">Sanidade Máx.</span>
          <span className="font-mono text-sm font-bold text-stone-900">
            {derived.maxSanity}
          </span>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-parchment-200 bg-parchment-100/70 px-3.5 py-2.5">
          <span className="text-xs font-medium text-stone-600">Pool Base</span>
          <span className="font-mono text-sm font-bold text-argus-800">
            {derived.baseDicePoolReference}d6
          </span>
        </div>
      </div>
    </section>
  );
};
