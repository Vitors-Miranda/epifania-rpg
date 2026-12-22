import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Backpack,
  Dices,
  Flame,
  Minus,
  Plus,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import {
  campaignConfig,
  SKILL_DEFINITIONS,
  type AttributeKey,
} from '../config/campaignConfig';
import { EQUIPMENT_CATALOG } from '../data/equipmentCatalog';
import type {
  AcquiredTalent,
  AttributesMap,
  CharacterIdentity,
  CurrentSessionState,
  DerivedMaximums,
  EquipmentItem,
  IdentitySubTab,
  InventoryEntry,
  NavTabId,
} from '../types/character';
import {
  getIdentityCompletion,
  getMaxTalentsLimit,
  getShortTalentSummary,
  parseArmorRating,
  parseEquipmentBonus,
  sumSkillPoints,
} from '../utils/yzeCalculations';
import { CurrentStateBlock } from './CurrentStateBlock';
import { OperationalSummaryCard } from './OperationalSummaryCard';

interface FichaTabProps {
  identity: CharacterIdentity;
  attributes: AttributesMap;
  keyAttribute: AttributeKey;
  skills: Record<string, number>;
  talents: AcquiredTalent[];
  catalogItems: EquipmentItem[];
  customEquipment: EquipmentItem[];
  inventory: InventoryEntry[];
  armorRatings: Record<string, number>;
  derived: DerivedMaximums;
  current: CurrentSessionState;
  overloadAlert: string | null;
  onDismissOverloadAlert: () => void;
  identityBannerDismissed: boolean;
  onDismissIdentityBanner: () => void;
  onCompleteIdentity: (subTab: IdentitySubTab) => void;
  onChangeCurrent: (field: keyof CurrentSessionState, delta: number) => void;
  onResetCurrent: () => void;
  onChangeSkillLevel: (skillId: string, delta: number) => void;
  /** Mantido por compatibilidade: o rolador vive noutro fluxo da plataforma. */
  onPushRoll?: (stressAdded: number) => void;
  onDomHazardSanityLoss?: () => void;
  onUsePride?: () => void;
  onUpdateTalentPotency: (instanceId: string, potency: number) => void;
  onInvokeDomWithStress: (talent: AcquiredTalent, stressCost: number) => void;
  onAdjustArmorRating: (
    itemId: string,
    delta: number,
    defaultRating: number
  ) => void;
  onAdjustConsumableQty: (item: EquipmentItem, delta: number) => void;
  onNavigateTab: (tab: NavTabId) => void;
}

/**
 * Aba principal "Ficha" da Ficha de Mesa: resumo operacional horizontal
 * compacto no topo, estado atual, perícias, talentos e equipamento em
 * cartões escuros no padrão da Tela de Início. Sem o widget "Rolar dados".
 */
export const FichaTab: React.FC<FichaTabProps> = ({
  identity,
  attributes,
  keyAttribute,
  skills,
  talents = [],
  catalogItems = [],
  customEquipment = [],
  inventory = [],
  armorRatings = {},
  derived,
  current,
  overloadAlert,
  onDismissOverloadAlert,
  identityBannerDismissed,
  onDismissIdentityBanner,
  onCompleteIdentity,
  onChangeCurrent,
  onResetCurrent,
  onChangeSkillLevel,
  onUpdateTalentPotency,
  onInvokeDomWithStress,
  onAdjustArmorRating,
  onAdjustConsumableQty,
  onNavigateTab,
}) => {
  const [editingSkills, setEditingSkills] = useState(false);

  const investedSkills = SKILL_DEFINITIONS.filter(
    (skill) => (skills[skill.id] ?? 0) > 0
  );
  const usedSkillPoints = sumSkillPoints(skills);
  const remainingSkillPoints = Math.max(
    0,
    campaignConfig.STARTING_SKILL_POINTS - usedSkillPoints
  );
  const maxTalentsLimit = getMaxTalentsLimit(attributes);
  const identityCompletion = useMemo(
    () => getIdentityCompletion(identity),
    [identity]
  );
  const showIdentityBanner =
    !identityBannerDismissed && identityCompletion.percent < 100;

  const missingSummaryText = useMemo(() => {
    if (
      identityCompletion.missingTraits.length > 0 &&
      identityCompletion.missingIdentification.length === 0
    ) {
      return `Complete os traços na aba Identidade — faltam: ${identityCompletion.missingTraits.join(', ')}.`;
    }
    return `Complete sua ficha na aba Identidade — faltam: ${identityCompletion.missingAll.join(', ')}.`;
  }, [identityCompletion]);

  const allEquipment = useMemo(() => {
    const base = catalogItems.length > 0 ? catalogItems : EQUIPMENT_CATALOG;
    const map = new Map<string, EquipmentItem>();
    for (const item of base) map.set(item.id, item);
    for (const item of customEquipment) map.set(item.id, item);
    return Array.from(map.values());
  }, [catalogItems, customEquipment]);

  const ownedItems = useMemo(() => {
    const byId = new Map(allEquipment.map((item) => [item.id, item]));
    return inventory
      .map((entry) => {
        const item = byId.get(entry.itemId);
        return item ? { item, quantity: entry.quantity } : null;
      })
      .filter(
        (pair): pair is { item: EquipmentItem; quantity: number } =>
          pair !== null
      );
  }, [allEquipment, inventory]);

  const weaponsInHand = ownedItems
    .filter((p) => p.item.category === 'Armas')
    .slice(0, 3);
  const armorsEquipped = ownedItems.filter(
    (p) => p.item.category === 'Armaduras'
  );
  const toolsAndConsumables = ownedItems.filter(
    (p) => p.item.category === 'Investigação e Sobrevivência'
  );

  const handleInvokeDom = (talent: AcquiredTalent) => {
    const potency = talent.selectedPotency || talent.minCost || 1;
    onInvokeDomWithStress(talent, potency);
  };

  return (
    <div className="space-y-4">
      {/* Banner sutil de conclusão da aba Identidade */}
      {showIdentityBanner && (
        <div
          role="region"
          aria-label="Aviso de preenchimento da Identidade"
          className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-brass-400/30 bg-brass-500/[0.08] px-3.5 py-2 text-xs"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="shrink-0 rounded-full border border-brass-400/40 bg-brass-500/15 px-2.5 py-0.5 font-mono text-[10px] font-bold text-brass-200">
              Identidade: {identityCompletion.percent}%
            </span>
            <p
              className="truncate text-[11px] text-zinc-300"
              title={missingSummaryText}
            >
              {missingSummaryText}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => onCompleteIdentity(identityCompletion.targetSubTab)}
              className="whitespace-nowrap rounded-full bg-[#d99b38] px-3 py-1 text-[11px] font-semibold text-[#0b0f0d] transition hover:bg-[#e5a93c]"
            >
              Completar Identidade →
            </button>
            <button
              type="button"
              onClick={onDismissIdentityBanner}
              aria-label="Dispensar aviso de identidade"
              title="Dispensar durante esta sessão"
              className="rounded-full p-1 text-zinc-400 transition hover:bg-white/[0.06] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Aviso Visual Destacado de Sobrecarga Mental */}
      {overloadAlert && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-2xl border border-rose-500/40 bg-rose-950/50 px-4 py-2.5 text-xs font-semibold text-rose-100 shadow-xl"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-300" />
            <span>{overloadAlert}</span>
          </div>
          <button
            type="button"
            onClick={onDismissOverloadAlert}
            aria-label="Fechar aviso de sobrecarga"
            className="rounded-full p-1 text-rose-200/80 hover:bg-white/10 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Resumo Operacional horizontal compacto (FOR/AGI/INT/PRE + Exposição) */}
      <OperationalSummaryCard
        attributes={attributes}
        keyAttribute={keyAttribute}
        derived={derived}
        current={current}
      />

      <div className="space-y-4">
        <CurrentStateBlock
          current={current}
          derived={derived}
          onChangeCurrent={onChangeCurrent}
          onResetCurrent={onResetCurrent}
        />

        {/* Perícias Selecionadas */}
        <section
          aria-labelledby="heading-selected-skills"
          className="rounded-2xl border border-white/[0.08] bg-[#0e1412]/90 p-4 shadow-xl"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2.5">
            <div className="flex items-center gap-2">
              <h2
                id="heading-selected-skills"
                className="font-editorial text-lg font-semibold text-white"
              >
                Perícias Selecionadas
              </h2>
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-zinc-300">
                {usedSkillPoints}/{campaignConfig.STARTING_SKILL_POINTS} pts
              </span>
            </div>

            <button
              type="button"
              onClick={() => setEditingSkills((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-semibold transition ${
                editingSkills
                  ? 'border-brass-400/60 bg-brass-500/15 text-brass-100'
                  : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:border-brass-400/50 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="h-3 w-3" />
              <span>{editingSkills ? 'Concluir' : 'Selecionar perícias'}</span>
            </button>
          </div>

          {editingSkills ? (
            <div className="grid max-h-[200px] grid-cols-1 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-2 lg:grid-cols-3">
              {SKILL_DEFINITIONS.map((skill) => {
                const level = skills[skill.id] ?? 0;
                const attrVal = attributes[skill.attribute];
                const total = attrVal + level;
                const canAdd =
                  level < campaignConfig.MAX_SKILL_CREATION_LEVEL &&
                  remainingSkillPoints > 0;

                return (
                  <div
                    key={skill.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] px-2.5 py-1.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[9px] font-bold text-zinc-300">
                          {skill.attribute}
                        </span>
                        <span className="truncate text-xs font-semibold text-zinc-100">
                          {skill.name}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onChangeSkillLevel(skill.id, -1)}
                        disabled={level <= 0}
                        aria-label={`Reduzir ${skill.name}`}
                        className="flex h-5 w-5 items-center justify-center rounded-md border border-white/15 bg-white/10 text-stone-100 transition hover:bg-white/20 disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400"
                      >
                        <Minus className="h-2.5 w-2.5" />
                      </button>
                      <span className="w-7 text-center font-mono text-[10px] font-bold tabular-nums text-zinc-100">
                        N.{level}
                      </span>
                      <button
                        type="button"
                        onClick={() => onChangeSkillLevel(skill.id, 1)}
                        disabled={!canAdd}
                        aria-label={`Aumentar ${skill.name}`}
                        className="flex h-5 w-5 items-center justify-center rounded-md bg-[#d99b38] text-[#0b0f0d] font-bold transition hover:bg-[#e5a93c] disabled:cursor-not-allowed disabled:border disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400"
                      >
                        <Plus className="h-2.5 w-2.5" />
                      </button>
                      <span className="ml-1 w-7 text-right font-mono text-[10px] font-semibold tabular-nums text-brass-300">
                        {total}d6
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : investedSkills.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] p-4 text-center text-xs text-zinc-500">
              Nenhuma perícia com pontos investidos.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {investedSkills.map((skill) => {
                const level = skills[skill.id] ?? 0;
                const attrVal = attributes[skill.attribute];
                const totalDice = attrVal + level;

                return (
                  <div
                    key={skill.id}
                    className="epi-hover-card epi-hover-card--sm flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="flex h-7 w-9 shrink-0 items-center justify-center rounded-lg border border-brass-400/25 bg-brass-500/10 font-mono text-[10px] font-bold text-brass-200">
                        {skill.attribute}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-zinc-100">
                          {skill.name}
                        </p>
                        <p className="truncate font-mono text-[9px] text-zinc-500">
                          {skill.attribute} {attrVal} + Nív. {level}
                        </p>
                      </div>
                    </div>

                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-brass-400/35 bg-brass-500/10 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-brass-200">
                      <Dices className="h-2.5 w-2.5" />
                      {totalDice}d6
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Grade 2 Colunas: Especialidades & Dons + Equipamento */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Especialidades & Dons (Condensado) */}
          <section
            aria-labelledby="heading-condensed-talents"
            className="flex flex-col rounded-2xl border border-white/[0.08] bg-[#0e1412]/90 p-4 shadow-xl"
          >
            <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-white/[0.07] pb-2.5">
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-brass-400" />
                <h2
                  id="heading-condensed-talents"
                  className="font-editorial text-lg font-semibold text-white"
                >
                  Especialidades &amp; Dons
                </h2>
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[9px] font-semibold tabular-nums text-zinc-300">
                  {talents.length}/{maxTalentsLimit}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('especialidades')}
                className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 font-mono text-[10px] font-semibold text-zinc-300 transition hover:border-brass-400/50 hover:text-white"
              >
                Gerenciar
              </button>
            </div>

            {talents.length === 0 ? (
              <p className="py-4 text-center text-[11px] text-zinc-500">
                Nenhuma especialidade ou dom adquirido.
              </p>
            ) : (
              <div className="max-h-[180px] space-y-1.5 overflow-y-auto pr-0.5">
                {talents.map((talent) => {
                  const isDom = talent.category === 'dom';
                  const stressCost =
                    talent.selectedPotency || talent.minCost || 1;
                  const costBadge =
                    talent.minCost === talent.maxCost
                      ? `${talent.minCost} Est.`
                      : `${talent.minCost}–${talent.maxCost} Est.`;
                  const shortDesc = getShortTalentSummary(talent);

                  return (
                    <div
                      key={talent.instanceId}
                      title={talent.description}
                      className={`flex flex-wrap items-center justify-between gap-1.5 rounded-xl border px-3 py-2 text-xs ${
                        isDom
                          ? 'border-brass-400/35 bg-brass-500/[0.08]'
                          : 'border-white/[0.07] bg-white/[0.025]'
                      }`}
                    >
                      <div className="min-w-0 flex-1 truncate">
                        <span className="font-semibold text-zinc-100">
                          {talent.name}
                        </span>
                        <span className="mx-1 text-zinc-600">•</span>
                        <span className="text-[11px] text-zinc-400">
                          {isDom ? costBadge : shortDesc}
                        </span>
                      </div>

                      {isDom && (
                        <div className="flex shrink-0 items-center gap-1.5">
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3].map((p) => {
                              const allowed =
                                p >= talent.minCost && p <= talent.maxCost;
                              const active = stressCost === p;
                              return (
                                <button
                                  key={p}
                                  type="button"
                                  disabled={!allowed}
                                  onClick={() =>
                                    onUpdateTalentPotency(talent.instanceId, p)
                                  }
                                  className={`rounded-md px-1.5 py-0.5 font-mono text-[9px] font-bold transition ${
                                    active
                                      ? 'bg-[#d99b38] text-[#0b0f0d]'
                                      : allowed
                                        ? 'border border-white/15 bg-white/10 text-stone-100 hover:bg-white/20'
                                        : 'cursor-not-allowed border border-white/10 bg-white/5 text-stone-400'
                                  }`}
                                >
                                  {p}
                                </button>
                              );
                            })}
                          </div>

                          <button
                            type="button"
                            onClick={() => handleInvokeDom(talent)}
                            title={`Soma +${stressCost} Estresse (excedente drena Sanidade).`}
                            className="inline-flex items-center gap-1 rounded-full bg-[#d99b38] px-2.5 py-1 font-mono text-[10px] font-bold text-[#0b0f0d] transition hover:bg-[#e5a93c]"
                          >
                            <Flame className="h-2.5 w-2.5" />
                            <span>Invocar (+{stressCost})</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Equipamento (Condensado) */}
          <section
            aria-labelledby="heading-condensed-equipment"
            className="flex flex-col rounded-2xl border border-white/[0.08] bg-[#0e1412]/90 p-4 shadow-xl"
          >
            <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-white/[0.07] pb-2.5">
              <div className="flex items-center gap-1.5">
                <Backpack className="h-3.5 w-3.5 text-emerald-300/80" />
                <h2
                  id="heading-condensed-equipment"
                  className="font-editorial text-lg font-semibold text-white"
                >
                  Equipamento
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('equipamento')}
                className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 font-mono text-[10px] font-semibold text-zinc-300 transition hover:border-brass-400/50 hover:text-white"
              >
                Gerenciar
              </button>
            </div>

            {weaponsInHand.length === 0 &&
            armorsEquipped.length === 0 &&
            toolsAndConsumables.length === 0 ? (
              <p className="py-4 text-center text-[11px] text-zinc-500">
                Nenhum item pronto para uso em cena.
              </p>
            ) : (
              <div className="max-h-[180px] space-y-1.5 overflow-y-auto pr-0.5">
                {weaponsInHand.map(({ item }) => {
                  const bonusNum = parseEquipmentBonus(item.stats.bonus);
                  return (
                    <div
                      key={item.id}
                      title={item.description}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-zinc-100">
                          {item.name}
                        </p>
                        <p className="truncate font-mono text-[9px] text-zinc-500">
                          {bonusNum > 0 ? `+${bonusNum} ` : ''}
                          {item.stats.damage
                            ? `• Dano ${item.stats.damage} `
                            : ''}
                          {item.stats.range ? `• ${item.stats.range}` : ''}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-zinc-400">
                        Arma
                      </span>
                    </div>
                  );
                })}

                {armorsEquipped.map(({ item }) => {
                  const defaultRating = parseArmorRating(item.stats.armor);
                  const currentRating = armorRatings[item.id] ?? defaultRating;

                  return (
                    <div
                      key={item.id}
                      title={item.description}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-zinc-100">
                          {item.name}
                        </p>
                        <p className="font-mono text-[9px] text-zinc-500">
                          Armadura atual:{' '}
                          <strong className="text-zinc-200">
                            {currentRating}
                          </strong>
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            onAdjustArmorRating(item.id, -1, defaultRating)
                          }
                          disabled={currentRating <= 0}
                          aria-label={`Reduzir armadura de ${item.name}`}
                          className="rounded-md border border-white/15 bg-white/10 px-1.5 py-0.5 font-mono text-[9px] font-bold text-stone-100 hover:bg-white/20 disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400"
                        >
                          -1
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onAdjustArmorRating(item.id, 1, defaultRating)
                          }
                          disabled={currentRating >= 10}
                          aria-label={`Aumentar armadura de ${item.name}`}
                          className="rounded-md border border-white/15 bg-white/10 px-1.5 py-0.5 font-mono text-[9px] font-bold text-stone-100 hover:bg-white/20 disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400"
                        >
                          +1
                        </button>
                      </div>
                    </div>
                  );
                })}

                {toolsAndConsumables.map(({ item, quantity }) => {
                  const isConsumable =
                    item.name.toLowerCase().includes('ração') ||
                    item.name.toLowerCase().includes('cantil') ||
                    item.name.toLowerCase().includes('munição');

                  return (
                    <div
                      key={item.id}
                      title={item.description}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0 flex-1 truncate">
                        <span className="font-semibold text-zinc-100">
                          {item.name}
                        </span>
                        {item.stats.bonus && (
                          <span className="ml-1.5 font-mono text-[9px] font-semibold text-emerald-300/90">
                            ({item.stats.bonus})
                          </span>
                        )}
                      </div>

                      {isConsumable ? (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onAdjustConsumableQty(item, -1)}
                            aria-label={`Consumir 1 de ${item.name}`}
                            className="flex h-5 w-5 items-center justify-center rounded-md border border-white/15 bg-white/10 text-stone-100 hover:bg-white/20"
                          >
                            <Minus className="h-2.5 w-2.5" />
                          </button>
                          <span className="w-5 text-center font-mono text-[10px] font-bold tabular-nums text-zinc-100">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onAdjustConsumableQty(item, 1)}
                            aria-label={`Adicionar 1 de ${item.name}`}
                            className="flex h-5 w-5 items-center justify-center rounded-md border border-white/15 bg-white/10 text-stone-100 hover:bg-white/20"
                          >
                            <Plus className="h-2.5 w-2.5" />
                          </button>
                        </div>
                      ) : (
                        <span className="shrink-0 font-mono text-[10px] text-zinc-500">
                          ×{quantity}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
