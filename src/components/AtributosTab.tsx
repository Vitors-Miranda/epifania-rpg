import React from 'react';
import { Compass, Scale, Star } from 'lucide-react';
import {
  ATTRIBUTE_DEFINITIONS,
  ATTRIBUTE_SCALE_TIERS,
  campaignConfig,
  type AttributeKey,
} from '../config/campaignConfig';
import type { AttributesMap, DerivedMaximums } from '../types/character';
import { FadeUp } from './motion/MotionPrimitives';
import { PrimaryAttributesBlock } from './PrimaryAttributesBlock';

interface AtributosTabProps {
  attributes: AttributesMap;
  keyAttribute: AttributeKey;
  derived: DerivedMaximums;
  usedPoints: number;
  totalPoints: number;
  skills?: Record<string, number>;
  /** Vagas de Especialidades/Dons ocupadas (trava redução de INT/PRE). */
  usedTalentSlots?: number;
  onChangeAttribute: (key: AttributeKey, delta: number) => void;
  onSelectKeyAttribute: (key: AttributeKey) => void;
  onResetAttributes: () => void;
  onGoToTalents?: () => void;
}

export const AtributosTab: React.FC<AtributosTabProps> = ({
  attributes,
  keyAttribute,
  derived,
  usedPoints,
  totalPoints,
  skills,
  usedTalentSlots = 0,
  onChangeAttribute,
  onSelectKeyAttribute,
  onResetAttributes,
  onGoToTalents,
}) => {
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Coluna Esquerda: Orçamento + Distribuição + Explicações Mecânicas */}
      <FadeUp distance={12} duration={0.3} className="space-y-6 xl:col-span-8">
        <PrimaryAttributesBlock
          attributes={attributes}
          keyAttribute={keyAttribute}
          derived={derived}
          usedPoints={usedPoints}
          totalPoints={totalPoints}
          skills={skills}
          usedTalentSlots={usedTalentSlots}
          onChangeAttribute={onChangeAttribute}
          onResetAttributes={onResetAttributes}
          onGoToTalents={onGoToTalents}
        />


      </FadeUp>

      {/* Coluna Direita: Seletor de Atributo-Chave + Descrição da Escala (Fraco -> Extraordinário) */}
      <FadeUp distance={12} duration={0.32} delay={0.06} className="space-y-6 xl:col-span-4">
        {/* Seletor de Atributo-Chave */}
        <section
          aria-labelledby="heading-key-attribute"
          className="rounded-2xl border border-parchment-300 bg-parchment-50 p-5 shadow-sm"
        >
          <div className="mb-3 flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-brass-100 text-brass-600">
              <Compass className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="heading-key-attribute"
                className="font-editorial text-lg font-semibold text-stone-900"
              >
                Atributo-Chave
              </h2>
            </div>
          </div>

          <p className="mb-3.5 text-xs leading-relaxed text-stone-500">
            Define a vocação principal do investigador na Agência Argus e recebe destaque
            nos testes centrais da ficha.
          </p>

          <div className="grid grid-cols-2 gap-2">
            {ATTRIBUTE_DEFINITIONS.map((def) => {
              const selected = keyAttribute === def.key;
              return (
                <button
                  key={def.key}
                  type="button"
                  onClick={() => onSelectKeyAttribute(def.key)}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left transition ${
                    selected
                      ? 'border-brass-400/60 bg-argus-900 text-stone-100 shadow-sm ring-1 ring-brass-400/25'
                      : 'border-white/10 bg-white/[0.04] text-stone-200 hover:border-white/20 hover:bg-white/[0.08]'
                  }`}
                >
                  <div>
                    <span
                      className={`block font-mono text-[10px] font-bold uppercase ${
                        selected ? 'text-brass-400' : 'text-stone-400'
                      }`}
                    >
                      {def.key}
                    </span>
                    <span className="text-xs font-semibold">{def.name}</span>
                  </div>
                  <Star
                    className={`h-3.5 w-3.5 ${
                      selected
                        ? 'fill-brass-400 text-brass-400'
                        : 'text-stone-300'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </section>

        {/* Descrição da Escala (Fraco a Extraordinário) */}
        <section
          aria-labelledby="heading-attribute-scale"
          className="rounded-2xl border border-parchment-300 bg-parchment-50 p-5 shadow-sm"
        >
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Scale className="h-4 w-4 text-argus-700" />
              <h2
                id="heading-attribute-scale"
                className="font-editorial text-lg font-semibold text-stone-900"
              >
                Escala de Atributos
              </h2>
            </div>
            <span className="font-mono text-[10px] uppercase text-stone-400">
              1 a {campaignConfig.MAX_BASE_ATTRIBUTE}
            </span>
          </div>

          <div className="space-y-2">
            {ATTRIBUTE_SCALE_TIERS.map((tier) => {
              const isUsedByAny = Object.values(attributes).includes(tier.level);
              const isBelowCreationMin =
                tier.level < campaignConfig.MIN_BASE_ATTRIBUTE;

              return (
                <div
                  key={tier.level}
                  className={`rounded-xl border px-3 py-2.5 transition ${
                    isUsedByAny
                      ? 'border-argus-600/35 bg-argus-50/75'
                      : isBelowCreationMin
                      ? 'border-parchment-200 bg-parchment-100/40 opacity-75'
                      : 'border-parchment-200 bg-white/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-5 w-5 items-center justify-center rounded-md bg-argus-900 font-mono text-[11px] font-bold text-parchment-50">
                        {tier.level}
                      </span>
                      <span className="text-xs font-semibold text-stone-900">
                        {tier.label}
                      </span>
                    </div>
                    {isUsedByAny && (
                      <span className="rounded-full bg-argus-100 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase text-argus-800">
                        Em uso
                      </span>
                    )}
                    {isBelowCreationMin && (
                      <span className="font-mono text-[9px] uppercase text-stone-400">
                        Abaixo do piso ({campaignConfig.MIN_BASE_ATTRIBUTE})
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-stone-500">
                    {tier.summary}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </FadeUp>
    </div>
  );
};
