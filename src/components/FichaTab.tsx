import React, { useState } from 'react';
import { Dices, Minus, Plus, SlidersHorizontal } from 'lucide-react';
import { SKILL_DEFINITIONS, type AttributeKey } from '../config/campaignConfig';
import type {
  AttributesMap,
  CharacterIdentity,
  CurrentSessionState,
  DerivedMaximums,
  RollRequest,
} from '../types/character';
import { CurrentStateBlock } from './CurrentStateBlock';
import { DiceRollerPanel } from './DiceRollerPanel';
import { OperationalSummaryCard } from './OperationalSummaryCard';

interface FichaTabProps {
  identity: CharacterIdentity;
  attributes: AttributesMap;
  keyAttribute: AttributeKey;
  skills: Record<string, number>;
  derived: DerivedMaximums;
  current: CurrentSessionState;
  onChangeCurrent: (field: keyof CurrentSessionState, delta: number) => void;
  onResetCurrent: () => void;
  onChangeSkillLevel: (skillId: string, delta: number) => void;
  onPushRoll: (stressAdded: number) => void;
  onUsePride: () => void;
}

export const FichaTab: React.FC<FichaTabProps> = ({
  identity,
  attributes,
  keyAttribute,
  skills,
  derived,
  current,
  onChangeCurrent,
  onResetCurrent,
  onChangeSkillLevel,
  onPushRoll,
  onUsePride,
}) => {
  const [rollRequest, setRollRequest] = useState<RollRequest | null>(null);
  const [editingSkills, setEditingSkills] = useState(false);

  const investedSkills = SKILL_DEFINITIONS.filter(
    (skill) => (skills[skill.id] ?? 0) > 0
  );

  const handleRollSkill = (
    skillId: string,
    skillName: string,
    attributeKey: AttributeKey
  ) => {
    const attrDice = attributes[attributeKey];
    const skillDice = skills[skillId] ?? 0;
    setRollRequest({
      id: `skill-${skillId}-${Date.now()}`,
      label: skillName,
      sourceType: 'skill',
      attributeKey,
      skillId,
      attributeDice: attrDice,
      skillDice,
      totalDice: attrDice + skillDice,
    });
  };

  return (
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
      {/* Coluna Esquerda: Estado Atual + Perícias Selecionadas */}
      <div className="space-y-4 xl:col-span-8">
        <CurrentStateBlock
          current={current}
          derived={derived}
          hasGift={identity.hasGift}
          onChangeCurrent={onChangeCurrent}
          onResetCurrent={onResetCurrent}
        />

        {/* Perícias Selecionadas (logo abaixo de Estado Atual / Em Jogo) */}
        <section
          aria-labelledby="heading-selected-skills"
          className="rounded-2xl border border-parchment-300 bg-parchment-50 p-4 shadow-sm"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-parchment-200 pb-2.5">
            <div>
              <h2
                id="heading-selected-skills"
                className="font-editorial text-lg font-semibold text-stone-900"
              >
                Perícias Selecionadas
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setEditingSkills((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                editingSkills
                  ? 'border-argus-800 bg-argus-900 text-white'
                  : 'border-parchment-300 bg-white text-stone-700 hover:bg-parchment-100'
              }`}
            >
              <SlidersHorizontal className="h-3 w-3" />
              <span>{editingSkills ? 'Concluir' : 'Selecionar perícias'}</span>
            </button>
          </div>

          {editingSkills ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {SKILL_DEFINITIONS.map((skill) => {
                const level = skills[skill.id] ?? 0;
                const attrVal = attributes[skill.attribute];
                const total = attrVal + level;

                return (
                  <div
                    key={skill.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-parchment-200 bg-parchment-100/60 px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-stone-700 ring-1 ring-parchment-300">
                          {skill.attribute}
                        </span>
                        <span className="truncate text-xs font-semibold text-stone-900">
                          {skill.name}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onChangeSkillLevel(skill.id, -1)}
                        disabled={level <= 0}
                        aria-label={`Reduzir ${skill.name}`}
                        className="flex h-6 w-6 items-center justify-center rounded border border-parchment-300 bg-white text-stone-600 hover:bg-parchment-100 disabled:opacity-35"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-8 text-center font-mono text-[11px] font-bold text-stone-800">
                        Nív.{level}
                      </span>
                      <button
                        type="button"
                        onClick={() => onChangeSkillLevel(skill.id, 1)}
                        disabled={level >= 5}
                        aria-label={`Aumentar ${skill.name}`}
                        className="flex h-6 w-6 items-center justify-center rounded border border-argus-600/30 bg-argus-100 text-argus-900 hover:bg-argus-600/20 disabled:opacity-35"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                      <span className="ml-1 w-8 text-right font-mono text-[11px] font-semibold text-argus-800">
                        {total}d6
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : investedSkills.length === 0 ? (
            <div className="rounded-xl border border-dashed border-parchment-300 bg-parchment-100/50 p-4 text-center text-xs text-stone-500">
              Nenhuma perícia com pontos investidos. Clique em{' '}
              <strong>Selecionar perícias</strong> para investir níveis.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {investedSkills.map((skill) => {
                const level = skills[skill.id] ?? 0;
                const attrVal = attributes[skill.attribute];
                const totalDice = attrVal + level;

                return (
                  <button
                    key={skill.id}
                    type="button"
                    onClick={() =>
                      handleRollSkill(skill.id, skill.name, skill.attribute)
                    }
                    className="group flex w-full items-center justify-between gap-2.5 rounded-xl border border-parchment-200 bg-parchment-100/60 px-3 py-2 text-left transition hover:border-argus-600/45 hover:bg-white hover:shadow-sm"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-7 w-9 shrink-0 items-center justify-center rounded-lg border border-parchment-300 bg-white font-mono text-[10px] font-bold text-stone-700 group-hover:border-argus-600/30">
                        {skill.attribute}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-stone-900 sm:text-sm">
                          {skill.name}
                        </p>
                        <p className="truncate font-mono text-[10px] text-stone-500">
                          {skill.attribute} {attrVal} + Nív. {level}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="rounded-lg border border-brass-400/40 bg-brass-100 px-2 py-0.5 font-mono text-xs font-bold text-brass-600">
                        {totalDice}d6
                      </span>
                      <Dices className="h-3.5 w-3.5 text-stone-300 transition group-hover:text-argus-700" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Coluna Direita: Resumo Operacional no Topo + Módulo Rolar dados logo abaixo */}
      <div className="space-y-4 xl:col-span-4">
        <OperationalSummaryCard
          attributes={attributes}
          keyAttribute={keyAttribute}
          derived={derived}
          current={current}
        />

        <DiceRollerPanel
          attributes={attributes}
          skills={skills}
          externalRollRequest={rollRequest}
          hasGift={identity.hasGift}
          pride={identity.pride}
          prideUsedInSession={identity.prideUsedInSession}
          onPushRoll={onPushRoll}
          onUsePride={onUsePride}
        />
      </div>
    </div>
  );
};
