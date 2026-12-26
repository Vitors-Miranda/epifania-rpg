import React, { useEffect, useRef, useState } from 'react';
import { Lock, Minus, Plus, RotateCcw, Sparkles, Star, X } from 'lucide-react';
import {
  ATTRIBUTE_DEFINITIONS,
  campaignConfig,
  type AttributeKey,
} from '../config/campaignConfig';
import type { AttributesMap, DerivedMaximums } from '../types/character';
import {
  getAttributeMaxForKey,
  getAttributeScaleTier,
  getMaxTalentsLimit,
} from '../utils/yzeCalculations';
import { useHudSound } from '../sound/SoundProvider';
import { AttributeRadar } from './AttributeRadar';

interface PrimaryAttributesBlockProps {
  attributes: AttributesMap;
  keyAttribute: AttributeKey;
  derived: DerivedMaximums;
  usedPoints: number;
  totalPoints: number;
  skills?: Record<string, number>;
  /** Vagas de Especialidades/Dons ocupadas (trava redução de INT/PRE). */
  usedTalentSlots?: number;
  onChangeAttribute: (key: AttributeKey, delta: number) => void;
  onResetAttributes: () => void;
  onGoToTalents?: () => void;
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
  usedTalentSlots = 0,
  onChangeAttribute,
  onResetAttributes,
  onGoToTalents,
}) => {
  const remainingPoints = totalPoints - usedPoints;
  const { playBlocked } = useHudSound();
  const [blocked, setBlocked] = useState<{
    key: AttributeKey;
    name: string;
    nextMax: number;
    nonce: number;
  } | null>(null);
  const blockTimerRef = useRef<number | null>(null);

  const dismissBlocked = () => {
    if (blockTimerRef.current !== null) {
      window.clearTimeout(blockTimerRef.current);
      blockTimerRef.current = null;
    }
    setBlocked(null);
  };

  useEffect(
    () => () => {
      if (blockTimerRef.current !== null) {
        window.clearTimeout(blockTimerRef.current);
      }
    },
    []
  );

  useEffect(() => {
    if (!blocked) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismissBlocked();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [blocked]);

  const handleDecrease = (def: (typeof ATTRIBUTE_DEFINITIONS)[number]) => {
    const nextValue = attributes[def.key] - 1;
    if (
      nextValue >= campaignConfig.MIN_BASE_ATTRIBUTE &&
      (def.key === 'INT' || def.key === 'PRE')
    ) {
      const nextAttributes = { ...attributes, [def.key]: nextValue };
      const nextMax = getMaxTalentsLimit(nextAttributes);
      if (usedTalentSlots > nextMax) {
        playBlocked();
        setBlocked({ key: def.key, name: def.name, nextMax, nonce: Date.now() });
        if (blockTimerRef.current !== null) {
          window.clearTimeout(blockTimerRef.current);
        }
        blockTimerRef.current = window.setTimeout(() => setBlocked(null), 8000);
        return;
      }
    }
    onChangeAttribute(def.key, -1);
  };

  return (
    <section
      aria-labelledby="heading-base-attributes"
      className="rounded-2xl border border-parchment-300 bg-parchment-50 p-5 shadow-sm sm:p-7"
    >
      {/* Alerta evidente: redução de INT/PRE bloqueada por Especialidades/Dons */}
      {blocked && (
        <div
          key={blocked.nonce}
          role="alert"
          aria-live="assertive"
          data-qa="attribute-block-banner"
          className="epi-shake epi-block-flash mb-5 flex flex-wrap items-start gap-3 rounded-xl border-2 border-rose-400/90 bg-[#2a0b12] px-3.5 py-3 text-rose-50 shadow-[0_14px_34px_-14px_rgba(244,63,94,0.75)]"
        >
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-rose-400/50 bg-rose-500/15 text-rose-200">
            <Lock className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1 basis-52">
            <p className="text-sm font-bold leading-snug text-white">
              Ação bloqueada: remova Especialidades/Dons antes de reduzir{' '}
              {blocked.key} ({blocked.name}) (teto atual: {blocked.nextMax}).
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-rose-100/90">
              O valor atual ainda sustenta os talentos escolhidos. Ajuste INT/PRE
              ou remova um talento para liberar a redução.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            {onGoToTalents && (
              <button
                type="button"
                onClick={() => {
                  dismissBlocked();
                  onGoToTalents();
                }}
                className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#d99b38] px-3 py-2 text-xs font-bold text-[#0b0f0d] transition hover:bg-[#e5a93c]"
              >
                Ir para Especialidades e Dons
              </button>
            )}
            <button
              type="button"
              onClick={dismissBlocked}
              aria-label="Fechar aviso de bloqueio"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-rose-300/40 text-rose-100 transition hover:bg-rose-500/20"
            >
              <X className="h-5 w-5" aria-hidden />
            </button>
          </div>
        </div>
      )}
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
              key={`${def.key}:${blocked?.key === def.key ? blocked.nonce : 0}`}
              title={def.description}
              data-qa={`attribute-card-${def.key}`}
              className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 shadow-[0_1px_2px_rgba(28,25,23,0.03)] transition ${
                blocked?.key === def.key
                  ? 'epi-shake epi-block-flash border-rose-400 bg-rose-950/25'
                  : isKey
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
                  onClick={() => handleDecrease(def)}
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
