import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Backpack,
  Dices,
  Flame,
  Minus,
  Plus,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Swords,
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
  RollRequest,
} from '../types/character';
import {
  getIdentityCompletion,
  getMaxTalentsLimit,
  getShortTalentSummary,
  isWeaponMelee,
  parseArmorRating,
  parseEquipmentBonus,
  sumSkillPoints,
} from '../utils/yzeCalculations';
import { CurrentStateBlock } from './CurrentStateBlock';
import { DiceRollerPanel } from './DiceRollerPanel';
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
  onPushRoll: (stressAdded: number) => void;
  onDomHazardSanityLoss: () => void;
  onUsePride: () => void;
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
  onPushRoll,
  onDomHazardSanityLoss,
  onUsePride,
  onUpdateTalentPotency,
  onInvokeDomWithStress,
  onAdjustArmorRating,
  onAdjustConsumableQty,
  onNavigateTab,
}) => {
  const [rollRequest, setRollRequest] = useState<RollRequest | null>(null);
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

  const handleSelectAttributeRoll = (key: AttributeKey, name: string) => {
    setRollRequest({
      id: `attr-${key}-${Date.now()}`,
      label: `${name} (Atributo Puro)`,
      sourceType: 'attribute',
      attributeKey: key,
      baseDice: attributes[key],
      equipmentDice: 0,
      allowPush: true,
      autoRoll: false,
    });
  };

  const handleSelectSkillRoll = (
    skillId: string,
    skillName: string,
    attributeKey: AttributeKey
  ) => {
    const attrDice = attributes[attributeKey];
    const skillDice = skills[skillId] ?? 0;
    setRollRequest({
      id: `skill-${skillId}-${Date.now()}`,
      label: `${skillName} (${attributeKey})`,
      sourceType: 'skill',
      attributeKey,
      skillId,
      baseDice: attrDice + skillDice,
      equipmentDice: 0,
      allowPush: true,
      autoRoll: false,
    });
  };

  const handleAttackWithWeapon = (item: EquipmentItem) => {
    const melee = isWeaponMelee(item);
    const attrKey: AttributeKey = melee ? 'FOR' : 'AGI';
    const skillId = melee ? 'brawl' : 'marksmanship';
    const baseDice = attributes[attrKey] + (skills[skillId] ?? 0);
    const equipDice = parseEquipmentBonus(item.stats.bonus);

    setRollRequest({
      id: `weapon-${item.id}-${Date.now()}`,
      label: `${item.name} • Atacar`,
      sourceType: 'weapon',
      attributeKey: attrKey,
      skillId,
      baseDice,
      equipmentDice: equipDice,
      allowPush: true,
      autoRoll: false,
    });
  };

  const handleAbsorbWithArmor = (
    item: EquipmentItem,
    currentRating: number
  ) => {
    setRollRequest({
      id: `armor-${item.id}-${Date.now()}`,
      label: `${item.name} • Absorver`,
      sourceType: 'armor',
      baseDice: 0,
      equipmentDice: Math.max(0, currentRating),
      allowPush: false,
      autoRoll: false,
    });
  };

  const handleInvokeDom = (talent: AcquiredTalent) => {
    const potency = talent.selectedPotency || talent.minCost || 1;
    onInvokeDomWithStress(talent, potency);

    const baseDice = attributes.INT + (skills.occult ?? 0);
    setRollRequest({
      id: `dom-${talent.instanceId}-${Date.now()}`,
      label: `${talent.name} (+${potency} Estresse)`,
      sourceType: 'dom',
      attributeKey: 'INT',
      skillId: 'occult',
      baseDice,
      equipmentDice: 0,
      allowPush: false,
      autoRoll: true,
      isDomInvocation: true,
      stressSpent: potency,
    });
  };

  return (
    <div className="space-y-2.5">
      {/* Banner sutil de conclusão da aba Identidade (1 linha) */}
      {showIdentityBanner && (
        <div
          role="region"
          aria-label="Aviso de preenchimento da Identidade"
          className="flex items-center justify-between gap-2.5 rounded-xl border border-[#E5C16C] bg-[#FBF6E8] px-3 py-1.5 text-xs shadow-sm"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="shrink-0 rounded-full border border-[#E5C16C] bg-[#E5C16C]/25 px-2 py-0.5 font-mono text-[10px] font-bold text-stone-900">
              Identidade: {identityCompletion.percent}%
            </span>
            <p className="truncate text-[11px] text-stone-700" title={missingSummaryText}>
              {missingSummaryText}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => onCompleteIdentity(identityCompletion.targetSubTab)}
              className="whitespace-nowrap rounded-lg bg-argus-900 px-2.5 py-1 text-[11px] font-semibold text-parchment-50 transition hover:bg-argus-800"
            >
              Completar Identidade →
            </button>
            <button
              type="button"
              onClick={onDismissIdentityBanner}
              aria-label="Dispensar aviso de identidade"
              title="Dispensar durante esta sessão"
              className="rounded-md p-1 text-stone-500 transition hover:bg-[#E5C16C]/25 hover:text-stone-900"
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
          className="flex items-center justify-between gap-3 rounded-xl border-2 border-[#E5C16C] bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-md"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#E5C16C]" />
            <span>{overloadAlert}</span>
          </div>
          <button
            type="button"
            onClick={onDismissOverloadAlert}
            aria-label="Fechar aviso de sobrecarga"
            className="rounded-lg p-1 text-white/80 hover:bg-white/15 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-3 xl:grid-cols-12">
        {/* Coluna Esquerda */}
        <div className="space-y-3 xl:col-span-8">
          <CurrentStateBlock
            current={current}
            derived={derived}
            onChangeCurrent={onChangeCurrent}
            onResetCurrent={onResetCurrent}
          />

          {/* Perícias Selecionadas */}
          <section
            aria-labelledby="heading-selected-skills"
            className="rounded-2xl border border-parchment-300 bg-parchment-50 p-3 shadow-sm"
          >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-parchment-200 pb-2">
              <div className="flex items-center gap-2">
                <h2
                  id="heading-selected-skills"
                  className="font-editorial text-base font-semibold text-stone-900"
                >
                  Perícias Selecionadas
                </h2>
                <span className="rounded-md bg-parchment-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-stone-600 ring-1 ring-parchment-300">
                  {usedSkillPoints}/{campaignConfig.STARTING_SKILL_POINTS} pts
                </span>
              </div>

              <button
                type="button"
                onClick={() => setEditingSkills((prev) => !prev)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-medium transition ${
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
              <div className="grid max-h-[180px] grid-cols-1 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-2">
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
                      className="flex items-center justify-between gap-2 rounded-xl border border-parchment-200 bg-parchment-100/60 px-2.5 py-1.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[9px] font-bold text-stone-700 ring-1 ring-parchment-300">
                            {skill.attribute}
                          </span>
                          <span className="truncate text-xs font-semibold text-stone-900">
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
                          className="flex h-5 w-5 items-center justify-center rounded border border-parchment-300 bg-white text-stone-600 hover:bg-parchment-100 disabled:opacity-35"
                        >
                          <Minus className="h-2.5 w-2.5" />
                        </button>
                        <span className="w-7 text-center font-mono text-[10px] font-bold text-stone-800">
                          N.{level}
                        </span>
                        <button
                          type="button"
                          onClick={() => onChangeSkillLevel(skill.id, 1)}
                          disabled={!canAdd}
                          aria-label={`Aumentar ${skill.name}`}
                          className="flex h-5 w-5 items-center justify-center rounded border border-argus-600/30 bg-argus-100 text-argus-900 hover:bg-argus-600/20 disabled:opacity-35"
                        >
                          <Plus className="h-2.5 w-2.5" />
                        </button>
                        <span className="ml-1 w-7 text-right font-mono text-[10px] font-semibold text-argus-800">
                          {total}d6
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : investedSkills.length === 0 ? (
              <div className="rounded-xl border border-dashed border-parchment-300 bg-parchment-100/50 p-3 text-center text-xs text-stone-500">
                Nenhuma perícia com pontos investidos.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {investedSkills.map((skill) => {
                  const level = skills[skill.id] ?? 0;
                  const attrVal = attributes[skill.attribute];
                  const totalDice = attrVal + level;

                  return (
                    <button
                      key={skill.id}
                      type="button"
                      onClick={() =>
                        handleSelectSkillRoll(
                          skill.id,
                          skill.name,
                          skill.attribute
                        )
                      }
                      className="group flex w-full items-center justify-between gap-2 rounded-xl border border-parchment-200 bg-parchment-100/60 px-2.5 py-1.5 text-left transition hover:border-argus-600/45 hover:bg-white hover:shadow-sm"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="flex h-6 w-8 shrink-0 items-center justify-center rounded-md border border-parchment-300 bg-white font-mono text-[10px] font-bold text-stone-700 group-hover:border-argus-600/30">
                          {skill.attribute}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-stone-900">
                            {skill.name}
                          </p>
                          <p className="truncate font-mono text-[9px] text-stone-500">
                            {skill.attribute} {attrVal} + Nív. {level}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="rounded-md border border-brass-400/40 bg-brass-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-brass-600">
                          {totalDice}d6
                        </span>
                        <Dices className="h-3 w-3 text-stone-300 transition group-hover:text-argus-700" />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Grade 2 Colunas: Especialidades & Dons (Condensado) + Equipamento (Condensado) */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {/* Bloco Especialidades & Dons (Condensado) */}
            <section
              aria-labelledby="heading-condensed-talents"
              className="flex flex-col rounded-2xl border border-parchment-300 bg-parchment-50 p-3 shadow-sm"
            >
              <div className="mb-2 flex items-center justify-between gap-2 border-b border-parchment-200 pb-2">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-brass-600" />
                  <h2
                    id="heading-condensed-talents"
                    className="font-editorial text-base font-semibold text-stone-900"
                  >
                    Especialidades &amp; Dons
                  </h2>
                  <span className="rounded bg-parchment-100 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-stone-600">
                    {talents.length}/{maxTalentsLimit}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('especialidades')}
                  className="rounded-lg border border-parchment-300 bg-white px-2 py-0.5 font-mono text-[10px] font-medium text-stone-600 transition hover:bg-parchment-100 hover:text-stone-900"
                >
                  Gerenciar
                </button>
              </div>

              {talents.length === 0 ? (
                <p className="py-3 text-center text-[11px] text-stone-500">
                  Nenhuma especialidade ou dom adquirido.
                </p>
              ) : (
                <div className="max-h-[160px] space-y-1.5 overflow-y-auto pr-0.5">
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
                        className={`flex flex-wrap items-center justify-between gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs ${
                          isDom
                            ? 'border-brass-400/40 bg-brass-100/35'
                            : 'border-parchment-200 bg-parchment-100/60'
                        }`}
                      >
                        <div className="min-w-0 flex-1 truncate">
                          <span className="font-semibold text-stone-900">
                            {talent.name}
                          </span>
                          <span className="mx-1 text-stone-300">•</span>
                          <span className="text-[11px] text-stone-500">
                            {isDom ? costBadge : shortDesc}
                          </span>
                        </div>

                        {isDom && (
                          <div className="flex shrink-0 items-center gap-1">
                            {/* Seletor rápido de Potência (1, 2 ou 3) */}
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
                                      onUpdateTalentPotency(
                                        talent.instanceId,
                                        p
                                      )
                                    }
                                    className={`rounded px-1 py-0.5 font-mono text-[9px] font-bold transition ${
                                      active
                                        ? 'bg-argus-900 text-brass-400'
                                        : allowed
                                        ? 'border border-parchment-300 bg-white text-stone-600 hover:bg-parchment-100'
                                        : 'cursor-not-allowed text-stone-300 opacity-50'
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
                              title={`Soma +${stressCost} Estresse (excedente drena Sanidade) e rola Intelecto + Ocultismo`}
                              className="inline-flex items-center gap-1 rounded-lg bg-argus-900 px-2 py-0.5 font-mono text-[10px] font-semibold text-brass-400 transition hover:bg-argus-800"
                            >
                              <Flame className="h-2.5 w-2.5" />
                              <span>Invocar (+{stressCost} Estresse)</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Bloco Equipamento (Condensado) */}
            <section
              aria-labelledby="heading-condensed-equipment"
              className="flex flex-col rounded-2xl border border-parchment-300 bg-parchment-50 p-3 shadow-sm"
            >
              <div className="mb-2 flex items-center justify-between gap-2 border-b border-parchment-200 pb-2">
                <div className="flex items-center gap-1.5">
                  <Backpack className="h-3.5 w-3.5 text-argus-700" />
                  <h2
                    id="heading-condensed-equipment"
                    className="font-editorial text-base font-semibold text-stone-900"
                  >
                    Equipamento
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('equipamento')}
                  className="rounded-lg border border-parchment-300 bg-white px-2 py-0.5 font-mono text-[10px] font-medium text-stone-600 transition hover:bg-parchment-100 hover:text-stone-900"
                >
                  Gerenciar
                </button>
              </div>

              {weaponsInHand.length === 0 &&
              armorsEquipped.length === 0 &&
              toolsAndConsumables.length === 0 ? (
                <p className="py-3 text-center text-[11px] text-stone-500">
                  Nenhum item pronto para uso em cena.
                </p>
              ) : (
                <div className="max-h-[160px] space-y-1.5 overflow-y-auto pr-0.5">
                  {weaponsInHand.map(({ item }) => {
                    const bonusNum = parseEquipmentBonus(item.stats.bonus);
                    return (
                      <div
                        key={item.id}
                        title={item.description}
                        className="flex items-center justify-between gap-2 rounded-xl border border-parchment-200 bg-parchment-100/60 px-2.5 py-1.5 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-stone-900">
                            {item.name}
                          </p>
                          <p className="truncate font-mono text-[9px] text-stone-500">
                            {bonusNum > 0 ? `+${bonusNum} ` : ''}
                            {item.stats.damage
                              ? `• Dano ${item.stats.damage} `
                              : ''}
                            {item.stats.range ? `• ${item.stats.range}` : ''}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleAttackWithWeapon(item)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-argus-900 px-2 py-1 font-mono text-[10px] font-semibold text-white transition hover:bg-argus-800"
                        >
                          <Swords className="h-2.5 w-2.5 text-brass-400" />
                          <span>Atacar</span>
                        </button>
                      </div>
                    );
                  })}

                  {armorsEquipped.map(({ item }) => {
                    const defaultRating = parseArmorRating(item.stats.armor);
                    const currentRating =
                      armorRatings[item.id] ?? defaultRating;

                    return (
                      <div
                        key={item.id}
                        title={item.description}
                        className="flex items-center justify-between gap-2 rounded-xl border border-parchment-200 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-stone-900">
                            {item.name}
                          </p>
                          <p className="font-mono text-[9px] text-stone-500">
                            Armadura atual: <strong>{currentRating}</strong>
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
                            className="rounded border border-parchment-300 bg-parchment-50 px-1.5 py-0.5 font-mono text-[9px] font-bold text-stone-700 hover:bg-parchment-200 disabled:opacity-35"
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
                            className="rounded border border-parchment-300 bg-parchment-50 px-1.5 py-0.5 font-mono text-[9px] font-bold text-stone-700 hover:bg-parchment-200 disabled:opacity-35"
                          >
                            +1
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleAbsorbWithArmor(item, currentRating)
                            }
                            disabled={currentRating <= 0}
                            className="inline-flex items-center gap-1 rounded-lg bg-argus-800 px-2 py-1 font-mono text-[10px] font-semibold text-parchment-50 transition hover:bg-argus-900 disabled:opacity-40"
                          >
                            <Shield className="h-2.5 w-2.5 text-brass-400" />
                            <span>Absorver</span>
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
                        className="flex items-center justify-between gap-2 rounded-xl border border-parchment-200 bg-parchment-100/50 px-2.5 py-1.5 text-xs"
                      >
                        <div className="min-w-0 flex-1 truncate">
                          <span className="font-semibold text-stone-900">
                            {item.name}
                          </span>
                          {item.stats.bonus && (
                            <span className="ml-1.5 font-mono text-[9px] font-semibold text-argus-800">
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
                              className="flex h-5 w-5 items-center justify-center rounded border border-parchment-300 bg-white text-stone-700 hover:bg-parchment-100"
                            >
                              <Minus className="h-2.5 w-2.5" />
                            </button>
                            <span className="w-5 text-center font-mono text-[10px] font-bold text-stone-900">
                              {quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => onAdjustConsumableQty(item, 1)}
                              aria-label={`Adicionar 1 de ${item.name}`}
                              className="flex h-5 w-5 items-center justify-center rounded border border-parchment-300 bg-white text-stone-700 hover:bg-parchment-100"
                            >
                              <Plus className="h-2.5 w-2.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="shrink-0 font-mono text-[10px] text-stone-500">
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

        {/* Coluna Direita */}
        <div className="space-y-3 xl:col-span-4">
          <OperationalSummaryCard
            attributes={attributes}
            keyAttribute={keyAttribute}
            derived={derived}
            current={current}
            onSelectAttributeRoll={handleSelectAttributeRoll}
          />

          <DiceRollerPanel
            rollRequest={rollRequest}
            pride={identity.pride}
            prideUsedInSession={identity.prideUsedInSession}
            onPushRoll={onPushRoll}
            onDomHazardSanityLoss={onDomHazardSanityLoss}
            onUsePride={onUsePride}
          />
        </div>
      </div>
    </div>
  );
};
