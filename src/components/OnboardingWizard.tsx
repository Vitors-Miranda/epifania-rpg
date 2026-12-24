import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Coins,
  Flame,
  Heart,
  Loader2,
  Minus,
  Plus,
  Save,
  Search,
  ShieldAlert,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { FadeUp } from './motion/MotionPrimitives';
import { StepTransition } from './motion/StepTransition';
import { WizardStepper } from './wizard/WizardStepper';
import { PointCounter } from './wizard/PointCounter';
import { SelectableCard } from './wizard/SelectableCard';
import { NpcSwitch } from './NpcSwitch';
import {
  ATTRIBUTE_DEFINITIONS,
  campaignConfig,
  SKILL_DEFINITIONS,
  type AttributeKey,
} from '../config/campaignConfig';
import { EQUIPMENT_CATALOG } from '../data/equipmentCatalog';
import { uploadCharacterPortrait } from '../lib/api/charactersApi';
import { SPECIALTIES_CATALOG } from '../data/specialtiesCatalog';
import type {
  AcquiredTalent,
  CatalogTalent,
  CharacterSheetState,
  EquipmentCategory,
  EquipmentItem,
  InventoryEntry,
} from '../types/character';
import {
  calculateDerivedMaximums,
  createBlankSheetForOnboarding,
  getAttributeMaxForKey,
  getAttributeScaleTier,
  getFullName,
  getInitials,
  getMaxTalentsLimit,
  sumAttributePoints,
  sumSkillPoints,
} from '../utils/yzeCalculations';
import { AttributeRadar } from './AttributeRadar';

interface OnboardingWizardProps {
  catalogItems: EquipmentItem[];
  catalogAbilities: CatalogTalent[];
  /** Inicia o fluxo já marcado como NPC/criatura (não jogável). */
  initialIsNpc?: boolean;
  /** Exibe o Switch "NPC / Criatura" (apenas Mestre autenticado). */
  allowNpcFlag?: boolean;
  onCancel: () => void;
  onComplete: (newSheet: CharacterSheetState) => Promise<void>;
  /** Salva o agente em construção como rascunho (catálogo local / localStorage). */
  onSaveDraft?: (draftSheet: CharacterSheetState) => void | Promise<void>;
}

type WizardStep = 1 | 2 | 3 | 4 | 5 | 6;

const STEPS: Array<{
  id: WizardStep;
  title: string;
  shortLabel?: string;
  subtitle: string;
}> = [
  {
    id: 1,
    title: 'Identificação',
    shortLabel: 'Identificação',
    subtitle: 'Retrato de época, nome, arquétipo e aparência em campo.',
  },
  {
    id: 2,
    title: 'Atributos',
    shortLabel: 'Atributos',
    subtitle: 'Distribua 14 pontos e defina o Atributo-Chave.',
  },
  {
    id: 3,
    title: 'Perícias',
    shortLabel: 'Perícias',
    subtitle: 'Invista até 10 pontos (máximo de 3 por perícia na criação).',
  },
  {
    id: 4,
    title: 'Especialidades & Dons',
    shortLabel: 'Dons',
    subtitle: 'Selecione talentos dentro da capacidade do investigador.',
  },
  {
    id: 5,
    title: 'Equipamento Inicial',
    shortLabel: 'Equip.',
    subtitle: 'Adquira armas, proteção e suprimentos com o saldo inicial.',
  },
  {
    id: 6,
    title: 'Revisão',
    shortLabel: 'Revisão',
    subtitle: 'Revise todo o dossiê antes de registrar o agente.',
  },
];

const VERTEX_PLACEMENT: Record<AttributeKey, string> = {
  FOR: 'md:col-start-2 md:row-start-1',
  AGI: 'md:col-start-1 md:row-start-2',
  INT: 'md:col-start-3 md:row-start-2',
  PRE: 'md:col-start-2 md:row-start-3',
};

/**
 * Wizard de criação de agente em 6 etapas com layout split-screen unificado:
 * coluna esquerda (resumo vivo + stepper vertical) e coluna direita (formulário + rodapé fixo).
 */
export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({
  catalogItems,
  catalogAbilities,
  initialIsNpc = false,
  allowNpcFlag = false,
  onCancel,
  onComplete,
  onSaveDraft,
}) => {
  const [step, setStep] = useState<WizardStep>(1);
  const [stepDirection, setStepDirection] = useState<'forward' | 'back'>('forward');
  const [draftSaved, setDraftSaved] = useState(false);
  const [draft, setDraft] = useState<CharacterSheetState>(() => ({
    ...createBlankSheetForOnboarding(),
    ...(initialIsNpc && allowNpcFlag ? { isNpc: true } : { isNpc: false }),
  }));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Filtros internos (Etapa 4 e Etapa 5)
  const [abilityFilter, setAbilityFilter] = useState<'all' | 'especialidade' | 'dom'>('all');
  const [abilityQuery, setAbilityQuery] = useState('');
  const [itemCategory, setItemCategory] = useState<'Todos' | EquipmentCategory>('Todos');
  const [itemQuery, setItemQuery] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveAbilities = useMemo(
    () => (catalogAbilities.length > 0 ? catalogAbilities : SPECIALTIES_CATALOG),
    [catalogAbilities]
  );

  const effectiveItems = useMemo(
    () => (catalogItems.length > 0 ? catalogItems : EQUIPMENT_CATALOG),
    [catalogItems]
  );

  const derived = useMemo(
    () => calculateDerivedMaximums(draft.attributes),
    [draft.attributes]
  );

  const usedAttrPoints = useMemo(
    () => sumAttributePoints(draft.attributes),
    [draft.attributes]
  );
  const remainingAttrPoints =
    campaignConfig.STARTING_ATTRIBUTE_POINTS - usedAttrPoints;

  const usedSkillPoints = useMemo(
    () => sumSkillPoints(draft.skills),
    [draft.skills]
  );
  const remainingSkillPoints =
    campaignConfig.STARTING_SKILL_POINTS - usedSkillPoints;

  const maxTalentsLimit = useMemo(
    () => getMaxTalentsLimit(draft.attributes),
    [draft.attributes]
  );

  const maxWeight = draft.attributes.FOR * 2;
  const currentWeight = useMemo(() => {
    return draft.inventory.reduce((sum, entry) => {
      const item = effectiveItems.find((i) => i.id === entry.itemId);
      return sum + (item ? item.weight * entry.quantity : 0);
    }, 0);
  }, [draft.inventory, effectiveItems]);

  // Manipulação de Retrato (R2 em produção; DataURL como fallback local)
  const handlePortraitFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const publicUrl = await uploadCharacterPortrait(file);
      setDraft((prev) => ({
        ...prev,
        identity: { ...prev.identity, portraitUrl: publicUrl },
      }));
      return;
    } catch {
      // Dev local sem R2: segue para o DataURL local.
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraft((prev) => ({
          ...prev,
          identity: { ...prev.identity, portraitUrl: reader.result as string },
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  // Etapa 2: Atributos
  const handleChangeAttribute = (key: AttributeKey, delta: number) => {
    setDraft((prev) => {
      const currentVal = prev.attributes[key];
      const maxAllowed = getAttributeMaxForKey(key, prev.keyAttribute);
      const nextVal = currentVal + delta;

      if (nextVal < campaignConfig.MIN_BASE_ATTRIBUTE || nextVal > maxAllowed) {
        return prev;
      }

      const nextAttributes = { ...prev.attributes, [key]: nextVal };
      if (
        sumAttributePoints(nextAttributes) >
        campaignConfig.STARTING_ATTRIBUTE_POINTS
      ) {
        return prev;
      }

      const nextDerived = calculateDerivedMaximums(nextAttributes);
      const nextMaxTalents = getMaxTalentsLimit(nextAttributes);

      return {
        ...prev,
        attributes: nextAttributes,
        talents: prev.talents.slice(0, nextMaxTalents),
        current: {
          health: nextDerived.maxHealth,
          stress: 0,
          sanity: nextDerived.maxSanity,
        },
      };
    });
  };

  const handleSelectKeyAttribute = (key: AttributeKey) => {
    setDraft((prev) => {
      const nextAttributes = { ...prev.attributes };
      (Object.keys(nextAttributes) as AttributeKey[]).forEach((k) => {
        if (k !== key && nextAttributes[k] > campaignConfig.MAX_NORMAL_ATTRIBUTE) {
          nextAttributes[k] = campaignConfig.MAX_NORMAL_ATTRIBUTE;
        }
      });
      const nextDerived = calculateDerivedMaximums(nextAttributes);
      const nextMaxTalents = getMaxTalentsLimit(nextAttributes);
      return {
        ...prev,
        keyAttribute: key,
        attributes: nextAttributes,
        talents: prev.talents.slice(0, nextMaxTalents),
        current: {
          health: nextDerived.maxHealth,
          stress: 0,
          sanity: nextDerived.maxSanity,
        },
      };
    });
  };

  // Etapa 3: Perícias
  const handleChangeSkill = (skillId: string, delta: number) => {
    setDraft((prev) => {
      const currentLevel = prev.skills[skillId] ?? 0;
      const nextLevel = currentLevel + delta;
      if (nextLevel < 0 || nextLevel > campaignConfig.MAX_SKILL_CREATION_LEVEL) {
        return prev;
      }
      const nextSkills = { ...prev.skills, [skillId]: nextLevel };
      if (sumSkillPoints(nextSkills) > campaignConfig.STARTING_SKILL_POINTS) {
        return prev;
      }
      return { ...prev, skills: nextSkills };
    });
  };

  // Etapa 4: Especialidades & Dons
  const handleAddAbility = (entry: CatalogTalent) => {
    if (draft.talents.length >= maxTalentsLimit) return;

    const existingCount = draft.talents.filter(
      (t) => t.catalogId === entry.id || t.name === entry.name
    ).length;
    const maxStacks = entry.maxStacks ?? 1;
    if (existingCount >= maxStacks) return;

    const minCost = entry.minCost ?? (entry.category === 'dom' ? 1 : 0);
    const maxCost = entry.maxCost ?? (entry.category === 'dom' ? 3 : 0);

    const newTalent: AcquiredTalent = {
      instanceId: `tal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      catalogId: entry.id,
      name: entry.name,
      category: entry.category,
      discipline: entry.discipline,
      costLabel: entry.costLabel,
      minCost,
      maxCost,
      selectedPotency: minCost,
      description: entry.description,
      isCustom: entry.isCustom,
    };

    setDraft((prev) => ({
      ...prev,
      talents: [...prev.talents, newTalent],
    }));
  };

  const handleRemoveTalent = (instanceId: string) => {
    setDraft((prev) => ({
      ...prev,
      talents: prev.talents.filter((t) => t.instanceId !== instanceId),
    }));
  };

  // Etapa 5: Equipamento Inicial
  const handleAddItem = (item: EquipmentItem) => {
    if (draft.moneyBalance < item.price) return;
    setDraft((prev) => {
      const existing = prev.inventory.find((i) => i.itemId === item.id);
      const nextInventory: InventoryEntry[] = existing
        ? prev.inventory.map((i) =>
            i.itemId === item.id ? { ...i, quantity: i.quantity + 1 } : i
          )
        : [...prev.inventory, { itemId: item.id, quantity: 1 }];

      return {
        ...prev,
        inventory: nextInventory,
        moneyBalance: prev.moneyBalance - item.price,
        moneySpent: prev.moneySpent + item.price,
      };
    });
  };

  const handleRemoveItem = (item: EquipmentItem) => {
    setDraft((prev) => {
      const existing = prev.inventory.find((i) => i.itemId === item.id);
      if (!existing) return prev;
      const nextInventory = prev.inventory
        .map((i) =>
          i.itemId === item.id ? { ...i, quantity: i.quantity - 1 } : i
        )
        .filter((i) => i.quantity > 0);
      return {
        ...prev,
        inventory: nextInventory,
        moneyBalance: prev.moneyBalance + item.price,
        moneySpent: Math.max(0, prev.moneySpent - item.price),
      };
    });
  };

  // Validação por etapa
  const stepValidation = useMemo(() => {
    switch (step) {
      case 1:
        if (!draft.identity.firstName.trim()) {
          return { valid: false, reason: 'Informe ao menos o Nome do investigador.' };
        }
        return { valid: true, reason: null };
      case 2:
        if (usedAttrPoints !== campaignConfig.STARTING_ATTRIBUTE_POINTS) {
          return {
            valid: false,
            reason: `Distribua exatamente ${campaignConfig.STARTING_ATTRIBUTE_POINTS} pontos de atributo (restam ${remainingAttrPoints}).`,
          };
        }
        return { valid: true, reason: null };
      case 3:
        if (usedSkillPoints > campaignConfig.STARTING_SKILL_POINTS) {
          return { valid: false, reason: 'Limite de 10 pontos de perícias excedido.' };
        }
        return { valid: true, reason: null };
      case 4:
        if (draft.talents.length > maxTalentsLimit) {
          return {
            valid: false,
            reason: `Limite máximo de ${maxTalentsLimit} Especialidades/Dons excedido.`,
          };
        }
        return { valid: true, reason: null };
      case 5:
        return { valid: true, reason: null };
      case 6:
        if (usedAttrPoints !== campaignConfig.STARTING_ATTRIBUTE_POINTS) {
          return {
            valid: false,
            reason: `Faltam ${remainingAttrPoints} pontos de atributo para concluir o agente.`,
          };
        }
        return { valid: true, reason: null };
    }
  }, [step, draft, usedAttrPoints, remainingAttrPoints, usedSkillPoints, maxTalentsLimit]);

  const goToStep = (target: WizardStep) => {
    setStepDirection(target >= step ? 'forward' : 'back');
    setStep(target);
  };
  const goNext = () => {
    if (step < 6 && stepValidation.valid) {
      goToStep((step + 1) as WizardStep);
    }
  };
  const goPrev = () => {
    if (step > 1) goToStep((step - 1) as WizardStep);
  };

  const filteredAbilities = useMemo(() => {
    const q = abilityQuery.trim().toLowerCase();
    return effectiveAbilities.filter((ab) => {
      if (abilityFilter !== 'all' && ab.category !== abilityFilter) return false;
      if (!q) return true;
      return (
        ab.name.toLowerCase().includes(q) ||
        ab.description.toLowerCase().includes(q) ||
        (ab.discipline ?? '').toLowerCase().includes(q)
      );
    });
  }, [effectiveAbilities, abilityFilter, abilityQuery]);

  const filteredItems = useMemo(() => {
    const q = itemQuery.trim().toLowerCase();
    return effectiveItems.filter((item) => {
      if (itemCategory !== 'Todos' && item.category !== itemCategory) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [effectiveItems, itemCategory, itemQuery]);

  const handleSaveDraft = async () => {
    if (!onSaveDraft) return;
    setDraftSaved(false);
    try {
      await onSaveDraft({
        ...draft,
        isNpc: allowNpcFlag && (initialIsNpc || Boolean(draft.isNpc)),
      });
      setDraftSaved(true);
    } catch {
      setDraftSaved(false);
    }
  };

  const handleFinish = async () => {
    setSubmitError(null);
    setIsSubmitting(true);
    try {
      const prepared: CharacterSheetState = {
        ...draft,
        identity: {
          ...draft.identity,
          firstName: draft.identity.firstName.trim() || 'Novo',
          lastName: draft.identity.lastName.trim() || 'Investigador',
          archetype: draft.identity.archetype.trim() || 'Investigador de Campo',
        },
        current: {
          health: derived.maxHealth,
          stress: 0,
          sanity: derived.maxSanity,
        },
        isNpc: allowNpcFlag && (initialIsNpc || Boolean(draft.isNpc)),
        lastSavedAt: new Date().toISOString(),
      };
      await onComplete(prepared);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Não foi possível salvar os dados do investigador.'
      );
      setIsSubmitting(false);
    }
  };

  const fullName = getFullName(
    draft.identity.firstName || 'Novo',
    draft.identity.lastName || 'Investigador'
  );
  const initials = getInitials(
    draft.identity.firstName || 'N',
    draft.identity.lastName || 'I'
  );

  const currentStepMeta = STEPS[step - 1];

  return (
    <div className="epifania-dark epi-atmos epi-min-h-dvh flex w-full justify-center overflow-x-clip p-0 text-zinc-100 sm:p-3 lg:items-center lg:overflow-hidden lg:p-4">
      <FadeUp
        distance={10}
        duration={0.28}
        className="epi-onboarding-shell mx-auto flex w-full max-w-[1280px] flex-col overflow-x-clip bg-[#0c110f] shadow-[0_28px_80px_-28px_rgba(0,0,0,0.95)] sm:rounded-2xl sm:border sm:border-white/10"
      >
        {/* LINHA 1 — TOP BAR: stepper horizontal de largura total */}
        <header className="flex h-14 shrink-0 items-center border-b border-white/10 bg-white/[0.02] px-4 lg:px-6">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-stone-100 transition hover:border-[#d99b38]/60 hover:bg-white/20 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d99b38]/50 sm:px-3"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Arquivo
          </button>

          <div className="ml-2 flex min-w-0 flex-1 items-center justify-between gap-2 sm:ml-4 lg:ml-6">
            <WizardStepper
              steps={STEPS}
              current={step}
              canSelect={(id) => id <= step || stepValidation.valid}
              onSelect={(id) => goToStep(id as WizardStep)}
            />
            <span className="hidden shrink-0 font-mono text-[10px] tabular-nums text-stone-400 xl:inline-flex">
              {String(step).padStart(2, '0')} / {String(STEPS.length).padStart(2, '0')}
            </span>
          </div>
        </header>

        {/* LINHA 2 — CORPO EM SPLIT-SCREEN */}
        <div className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[280px_1fr] lg:overflow-hidden xl:grid-cols-[310px_1fr]">
        {/* RESUMO COMPACTO (mobile/tablet): recolhível no topo, substitui a coluna lateral */}
        <details className="group mx-3 mt-3 shrink-0 rounded-xl border border-white/10 bg-white/[0.03] text-stone-200 lg:hidden">
          <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-xs font-semibold [&::-webkit-details-marker]:hidden">
            <span className="flex min-w-0 items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#d99b38]/35 bg-[#0b1a14] font-editorial text-[11px] font-bold text-[#e5c16c]">
                {initials}
              </span>
              <span className="truncate">{fullName}</span>
            </span>
            <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-stone-400">
              Resumo
            </span>
          </summary>
          <div className="space-y-2.5 border-t border-white/10 px-3 py-2.5">
            <div className="grid grid-cols-4 gap-1.5">
              {(['FOR', 'AGI', 'INT', 'PRE'] as const).map((attr) => {
                const isKey = draft.keyAttribute === attr;
                return (
                  <div
                    key={attr}
                    className={`rounded-lg border px-1.5 py-1 text-center ${
                      isKey
                        ? 'border-[#d99b38]/60 bg-[#d99b38]/15'
                        : 'border-white/10 bg-white/[0.04]'
                    }`}
                  >
                    <p className="font-mono text-[9px] font-semibold text-stone-300">{attr}</p>
                    <p className="font-mono text-sm font-bold tabular-nums text-white">
                      {draft.attributes[attr]}
                    </p>
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-4 gap-1.5 text-center font-mono text-[10px] tabular-nums text-stone-200">
              <div className="rounded-lg border border-white/10 bg-white/[0.03] px-1.5 py-1.5" title="Vida Máxima">
                <Heart className="mx-auto mb-0.5 h-3 w-3 text-rose-400" />
                {derived.maxHealth}
              </div>
              <div className="rounded-lg border border-white/10 bg-white/[0.03] px-1.5 py-1.5" title="Estresse Máximo">
                <Flame className="mx-auto mb-0.5 h-3 w-3 text-amber-400" />
                0/{derived.maxStress}
              </div>
              <div className="rounded-lg border border-white/10 bg-white/[0.03] px-1.5 py-1.5" title="Sanidade Máxima">
                <ShieldAlert className="mx-auto mb-0.5 h-3 w-3 text-sky-400" />
                {derived.maxSanity}
              </div>
              <div className="rounded-lg border border-white/10 bg-white/[0.03] px-1.5 py-1.5" title="Saldo Disponível">
                <Coins className="mx-auto mb-0.5 h-3 w-3 text-[#d99b38]" />
                ${draft.moneyBalance}
              </div>
            </div>
            <div className="space-y-1.5">
              <PointCounter
                label="Atributos"
                used={usedAttrPoints}
                total={campaignConfig.STARTING_ATTRIBUTE_POINTS}
              />
              <PointCounter
                label="Perícias"
                used={usedSkillPoints}
                total={campaignConfig.STARTING_SKILL_POINTS}
                mode="cap"
              />
              <PointCounter
                label="Espec. & Dons"
                used={draft.talents.length}
                total={maxTalentsLimit}
                mode="cap"
              />
            </div>
            <div className="border-t border-white/10 pt-2 font-mono text-[10px] text-stone-400">
              Carga estimada: {currentWeight.toFixed(2).replace(/\.?0+$/, '')} / {maxWeight} itens
            </div>
          </div>
        </details>

        {/* COLUNA ESQUERDA: Painel de Estado do Agente */}
        <aside className="epifania-scroll hidden min-h-0 flex-col justify-between gap-3 overflow-y-auto border-r border-white/10 bg-gradient-to-b from-[#132a21] via-[#0d1813] to-[#080b0a] p-4 lg:flex">
          <div className="space-y-3">
            {/* Cabeçalho de Dossiê */}
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[#d99b38]">
                  Expresso Argus • {campaignConfig.ERA}
                </p>
                <p className="mt-0.5 font-editorial text-lg font-semibold text-white">
                  {allowNpcFlag && draft.isNpc
                    ? 'NPC / Criatura'
                    : 'Novo Investigador'}
                </p>
              </div>
              {allowNpcFlag && draft.isNpc && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#d99b38]/45 bg-[#d99b38]/15 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-[#f3cf88]">
                  <ShieldAlert className="h-3 w-3" />
                  NPC
                </span>
              )}
            </div>

            {/* Cartão Vivo do Agente */}
            <div className="rounded-xl border border-white/10 bg-black/25 p-3 backdrop-blur-sm">
              <div className="flex items-center gap-3">
                {draft.identity.portraitUrl ? (
                  <img
                    src={draft.identity.portraitUrl}
                    alt={fullName}
                    className={`epi-art h-14 w-14 shrink-0 rounded-xl border border-[#d99b38]/45 object-cover shadow-md ${
                      draft.identity.portraitFilter === 'bw'
                        ? 'grayscale contrast-125'
                        : 'sepia-[0.6] contrast-110'
                    }`}
                  />
                ) : (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-[#d99b38]/35 bg-[#0b1a14] font-editorial text-lg font-bold text-[#e5c16c]">
                    {initials}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate font-editorial text-base font-semibold leading-tight text-white">
                    {fullName}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-stone-300">
                    {draft.identity.archetype || 'Investigador de Campo'}
                  </p>
                </div>
              </div>

              {/* Mini-grid de Atributos */}
              <div className="mt-3 grid grid-cols-4 gap-1.5">
                {(['FOR', 'AGI', 'INT', 'PRE'] as const).map((attr) => {
                  const isKey = draft.keyAttribute === attr;
                  return (
                    <div
                      key={attr}
                      className={`rounded-lg border px-1.5 py-1 text-center ${
                        isKey
                          ? 'border-[#d99b38]/60 bg-[#d99b38]/15'
                          : 'border-white/10 bg-white/[0.04]'
                      }`}
                    >
                      <p className="font-mono text-[9px] font-semibold text-stone-300">
                        {attr}
                      </p>
                      <p className="font-mono text-sm font-bold tabular-nums text-white">
                        {draft.attributes[attr]}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Vitais & Saldo */}
              <div className="mt-2.5 grid grid-cols-4 gap-1.5 text-center font-mono text-[10px] tabular-nums text-stone-200">
                <div className="rounded-lg border border-white/10 bg-white/[0.03] px-1.5 py-1.5" title="Vida Máxima">
                  <Heart className="mx-auto mb-0.5 h-3 w-3 text-rose-400" />
                  {derived.maxHealth}
                </div>
                <div className="rounded-lg border border-white/10 bg-white/[0.03] px-1.5 py-1.5" title="Estresse Máximo">
                  <Flame className="mx-auto mb-0.5 h-3 w-3 text-amber-400" />
                  0/{derived.maxStress}
                </div>
                <div className="rounded-lg border border-white/10 bg-white/[0.03] px-1.5 py-1.5" title="Sanidade Máxima">
                  <ShieldAlert className="mx-auto mb-0.5 h-3 w-3 text-sky-400" />
                  {derived.maxSanity}
                </div>
                <div className="rounded-lg border border-white/10 bg-white/[0.03] px-1.5 py-1.5" title="Saldo Disponível">
                  <Coins className="mx-auto mb-0.5 h-3 w-3 text-[#d99b38]" />
                  ${draft.moneyBalance}
                </div>
              </div>
            </div>

            {/* Barras de Progresso */}
            <div className="space-y-1.5">
              <PointCounter
                label="Atributos"
                used={usedAttrPoints}
                total={campaignConfig.STARTING_ATTRIBUTE_POINTS}
              />
              <PointCounter
                label="Perícias"
                used={usedSkillPoints}
                total={campaignConfig.STARTING_SKILL_POINTS}
                mode="cap"
              />
              <PointCounter
                label="Espec. & Dons"
                used={draft.talents.length}
                total={maxTalentsLimit}
                mode="cap"
              />
            </div>

          </div>

          <div className="border-t border-white/10 pt-3 font-mono text-[10px] text-stone-400">
            Carga estimada: {currentWeight.toFixed(2).replace(/\.?0+$/, '')} / {maxWeight} itens
          </div>
        </aside>

        {/* COLUNA DIREITA: Formulário Limpo + Rodapé Fixo */}
        <main className="flex min-h-0 flex-1 flex-col bg-[#0c110f] lg:overflow-hidden">
          {/* Linha enxuta de contexto da etapa */}
          <div className="shrink-0 px-4 pt-3 lg:px-5">
            <p
              className="truncate text-xs text-stone-400"
              title={currentStepMeta.subtitle}
            >
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#d99b38]">
                Etapa {String(step).padStart(2, '0')} de {String(STEPS.length).padStart(2, '0')} ·{' '}
              </span>
              {currentStepMeta.subtitle}
            </p>
          </div>

          {/* Área Central da Etapa (sem scroll na moldura; listas rolam por dentro) */}
          <div className="flex flex-col px-4 py-2.5 lg:min-h-0 lg:flex-1 lg:overflow-hidden lg:px-5">
            {submitError && (
              <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <StepTransition
              stepKey={step}
              direction={stepDirection}
              className="flex min-h-0 flex-1 flex-col"
            >
              {/* ETAPA 1 — IDENTIFICAÇÃO */}
              {step === 1 && (
                <div className="epifania-scroll mx-auto w-full max-w-2xl space-y-3 pr-1 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
                  {allowNpcFlag && (
                    <NpcSwitch
                      checked={Boolean(draft.isNpc)}
                      onChange={(checked) =>
                        setDraft((p) => ({ ...p, isNpc: checked }))
                      }
                    />
                  )}

                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                    {/* Retrato */}
                    <div className="flex shrink-0 flex-col items-center gap-2">
                      {draft.identity.portraitUrl ? (
                        <img
                          src={draft.identity.portraitUrl}
                          alt={fullName}
                          className={`epi-art h-28 w-24 rounded-xl border border-[#d99b38]/50 bg-[#0b1a14] object-cover shadow-lg ${
                            draft.identity.portraitFilter === 'bw'
                              ? 'grayscale contrast-125'
                              : 'sepia-[0.75] contrast-110'
                          }`}
                        />
                      ) : (
                        <div className="flex h-28 w-24 items-center justify-center rounded-xl border border-dashed border-[#d99b38]/45 bg-[#0b1a14] font-editorial text-2xl font-bold text-[#e5c16c]">
                          {initials}
                        </div>
                      )}
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handlePortraitFile}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-stone-100 transition hover:bg-white/20"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        Enviar Foto
                      </button>
                      <div className="flex rounded-lg border border-white/15 bg-white/[0.04] p-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              identity: { ...p.identity, portraitFilter: 'sepia' },
                            }))
                          }
                          className={`rounded-md px-2.5 py-1 font-semibold transition ${
                            draft.identity.portraitFilter === 'sepia'
                              ? 'bg-[#d99b38] text-[#0b0f0d]'
                              : 'text-stone-200 hover:text-white'
                          }`}
                        >
                          Sépia
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              identity: { ...p.identity, portraitFilter: 'bw' },
                            }))
                          }
                          className={`rounded-md px-2.5 py-1 font-semibold transition ${
                            draft.identity.portraitFilter === 'bw'
                              ? 'bg-[#d99b38] text-[#0b0f0d]'
                              : 'text-stone-200 hover:text-white'
                          }`}
                        >
                          P&amp;B
                        </button>
                      </div>
                    </div>

                    {/* Campos */}
                    <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="wiz-first-name"
                          className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-300"
                        >
                          Nome *
                        </label>
                        <input
                          id="wiz-first-name"
                          type="text"
                          value={draft.identity.firstName}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              identity: { ...p.identity, firstName: e.target.value },
                            }))
                          }
                          placeholder="Ex.: Arthur"
                          className="mt-1.5 w-full rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder:text-stone-500 transition focus:border-[#d99b38] focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-[#d99b38]/25"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="wiz-last-name"
                          className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-300"
                        >
                          Sobrenome
                        </label>
                        <input
                          id="wiz-last-name"
                          type="text"
                          value={draft.identity.lastName}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              identity: { ...p.identity, lastName: e.target.value },
                            }))
                          }
                          placeholder="Ex.: Pendelton"
                          className="mt-1.5 w-full rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder:text-stone-500 transition focus:border-[#d99b38] focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-[#d99b38]/25"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label
                          htmlFor="wiz-archetype"
                          className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-300"
                        >
                          Arquétipo / Ocupação
                        </label>
                        <input
                          id="wiz-archetype"
                          type="text"
                          value={draft.identity.archetype}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              identity: { ...p.identity, archetype: e.target.value },
                            }))
                          }
                          placeholder="Ex.: Detetive Particular, Jornalista, Ocultista..."
                          className="mt-1.5 w-full rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder:text-stone-500 transition focus:border-[#d99b38] focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-[#d99b38]/25"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label
                          htmlFor="wiz-portrait-url"
                          className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-300"
                        >
                          URL do Retrato (opcional)
                        </label>
                        <input
                          id="wiz-portrait-url"
                          type="url"
                          value={draft.identity.portraitUrl}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              identity: { ...p.identity, portraitUrl: e.target.value },
                            }))
                          }
                          placeholder="https://..."
                          className="mt-1 w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs text-white placeholder:text-stone-500 transition focus:border-[#d99b38] focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-[#d99b38]/25"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label
                          htmlFor="wiz-appearance"
                          className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-300"
                        >
                          Aparência &amp; Vestimenta (Anos 1930)
                        </label>
                        <textarea
                          id="wiz-appearance"
                          rows={2}
                          value={draft.identity.appearance}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              identity: { ...p.identity, appearance: e.target.value },
                            }))
                          }
                          placeholder="Sobretudo cinza, chapéu fedora, olhar cansado de quem lê arquivos até tarde..."
                          className="mt-1.5 w-full resize-none rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2.5 text-xs leading-relaxed text-white placeholder:text-stone-500 transition focus:border-[#d99b38] focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-[#d99b38]/25"
                        />
                      </div>
                    </div>
                  </div>

                  <p className="rounded-xl border border-white/10 bg-white/[0.025] px-3 py-2 text-[11px] text-stone-300">
                    Traços de personalidade (Orgulho, Fraqueza, Segredo Sombrio e Grande Sonho) podem ser preenchidos opcionalmente depois na aba{' '}
                    <strong className="text-white">Identidade</strong> da ficha principal.
                  </p>
                </div>
              )}

              {/* ETAPA 2 — ATRIBUTOS (RADAR OCTOGONAL + 14 PONTOS) */}
              {step === 2 && (
                <div className="epifania-scroll flex flex-col gap-1.5 pr-1 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <p className="text-xs text-stone-300">
                      Escala {campaignConfig.MIN_BASE_ATTRIBUTE}–{campaignConfig.MAX_NORMAL_ATTRIBUTE} nos eixos comuns e até{' '}
                      <strong className="text-[#d99b38]">{campaignConfig.MAX_BASE_ATTRIBUTE}</strong> no Atributo-Chave.
                    </p>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-bold ${
                        remainingAttrPoints === 0
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                          : 'border-[#d99b38]/45 bg-[#d99b38]/15 text-[#f3cf88]'
                      }`}
                    >
                      {usedAttrPoints}/{campaignConfig.STARTING_ATTRIBUTE_POINTS} PTS • Restam {remainingAttrPoints}
                    </span>
                  </div>

                  {/* Diagrama Octogonal + Vértices */}
                  <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-2 md:grid-cols-3">
                    <div className="flex items-center justify-center sm:col-span-2 md:col-span-1 md:col-start-2 md:row-start-2">
                      <AttributeRadar
                        attributes={draft.attributes}
                        usedPoints={usedAttrPoints}
                        derived={derived}
                        skills={draft.skills}
                        showModeSwitch
                        compact
                      />
                    </div>

                    {ATTRIBUTE_DEFINITIONS.map((def) => {
                      const value = draft.attributes[def.key];
                      const tier = getAttributeScaleTier(value);
                      const isKey = draft.keyAttribute === def.key;
                      const maxAllowed = getAttributeMaxForKey(
                        def.key,
                        draft.keyAttribute
                      );
                      const canDecrease = value > campaignConfig.MIN_BASE_ATTRIBUTE;
                      const canIncrease = value < maxAllowed && remainingAttrPoints > 0;

                      return (
                        <div
                          key={def.key}
                          title={def.description}
                          className={`rounded-xl border px-2.5 py-1.5 transition ${
                            isKey
                              ? 'border-[#d99b38]/65 bg-[#d99b38]/10'
                              : 'border-white/10 bg-white/[0.03] hover:border-white/20'
                          } ${VERTEX_PLACEMENT[def.key]}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#d99b38]">
                                  {def.key}
                                </span>
                                <span className="truncate text-sm font-semibold text-white">
                                  {def.name}
                                </span>
                              </div>
                              <span className="block font-mono text-[10px] text-stone-300">
                                {tier.label} (máx. {maxAllowed})
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleSelectKeyAttribute(def.key)}
                              title={
                                isKey
                                  ? 'Atributo-Chave selecionado (permite nível 5)'
                                  : `Definir ${def.name} como Atributo-Chave`
                              }
                              className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[9px] font-semibold transition ${
                                isKey
                                  ? 'border-[#d99b38] bg-[#d99b38] text-[#0b0f0d]'
                                  : 'border-white/15 bg-white/10 text-stone-200 hover:bg-white/20'
                              }`}
                            >
                              <Star
                                className={`h-2.5 w-2.5 ${
                                  isKey ? 'fill-[#0b0f0d] text-[#0b0f0d]' : ''
                                }`}
                              />
                              {isKey ? 'Chave' : 'Chave?'}
                            </button>
                          </div>

                          <div className="mt-1 flex items-center justify-between border-t border-white/10 pt-1">
                            <span className="font-mono text-[10px] text-stone-400">
                              Escala {campaignConfig.MIN_BASE_ATTRIBUTE}–{maxAllowed}
                            </span>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={!canDecrease}
                                onClick={() => handleChangeAttribute(def.key, -1)}
                                aria-label={`Diminuir ${def.name}`}
                                className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-stone-100 transition hover:bg-white/20 disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400 sm:h-6 sm:w-6"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>

                              <span
                                key={value}
                                className="epi-pulse inline-block w-6 text-center font-mono text-base font-bold tabular-nums text-white"
                              >
                                {value}
                              </span>

                              <button
                                type="button"
                                disabled={!canIncrease}
                                onClick={() => handleChangeAttribute(def.key, 1)}
                                aria-label={`Aumentar ${def.name}`}
                                className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#d99b38] font-bold text-[#0b0f0d] transition hover:bg-[#e5a93c] disabled:cursor-not-allowed disabled:border disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400 sm:h-6 sm:w-6"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Capacidades Derivadas */}
                  <div className="grid shrink-0 grid-cols-2 gap-1.5 border-t border-white/10 pt-1.5 sm:grid-cols-4">
                    <div className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1">
                      <span className="text-[11px] text-stone-300">Vida Máx.</span>
                      <span className="font-mono text-sm font-bold text-[#d99b38]">
                        {derived.maxHealth}
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1">
                      <span className="text-[11px] text-stone-300">Sanidade</span>
                      <span className="font-mono text-sm font-bold text-[#d99b38]">
                        {derived.maxSanity}
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1">
                      <span className="text-[11px] text-stone-300">Carga</span>
                      <span className="font-mono text-sm font-bold text-[#d99b38]">
                        {maxWeight}
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1">
                      <span className="text-[11px] text-stone-300">Teto Dons</span>
                      <span className="font-mono text-sm font-bold text-[#d99b38]">
                        {maxTalentsLimit}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* ETAPA 3 — PERÍCIAS */}
              {step === 3 && (
                <div className="flex flex-col gap-2.5 lg:min-h-0 lg:flex-1">
                  <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-stone-300">
                      15 perícias oficiais • máximo de 3 pontos por perícia na criação.
                    </p>
                    <span
                      className={`rounded-xl border px-3 py-1 font-mono text-xs font-bold ${
                        remainingSkillPoints === 0
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                          : 'border-[#d99b38]/45 bg-[#d99b38]/15 text-[#f3cf88]'
                      }`}
                    >
                      {remainingSkillPoints} / {campaignConfig.STARTING_SKILL_POINTS} pontos restantes
                    </span>
                  </div>

                  <div className="epifania-scroll pr-1 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
                    <div className="epi-stagger grid grid-cols-1 content-start auto-rows-max gap-2 sm:grid-cols-2">
                    {SKILL_DEFINITIONS.map((sk) => {
                      const level = draft.skills[sk.id] ?? 0;
                      const attrVal = draft.attributes[sk.attribute];
                      const totalPool = attrVal + level;

                      return (
                        <div
                          key={sk.id}
                          className={`epi-hover-card epi-hover-card--sm flex h-auto min-h-fit shrink-0 items-center justify-between rounded-xl border px-3 py-2.5 ${
                            level > 0
                              ? 'border-[#d99b38]/50 bg-[#d99b38]/10'
                              : 'border-white/10 bg-white/[0.03]'
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            <div className="flex items-center gap-1.5">
                              <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-stone-200">
                                {sk.attribute}
                              </span>
                              <p className="truncate text-sm font-semibold text-white">
                                {sk.name}
                              </p>
                            </div>
                            <p className="mt-0.5 truncate text-[11px] text-stone-300">
                              Parada:{' '}
                              <span className="font-mono font-semibold text-[#e5c16c]">
                                {totalPool}d6
                              </span>{' '}
                              • {sk.specialty}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              disabled={level <= 0}
                              onClick={() => handleChangeSkill(sk.id, -1)}
                              aria-label={`Reduzir ${sk.name}`}
                              className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-stone-100 transition hover:bg-white/20 disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400 sm:h-7 sm:w-7"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span
                              key={level}
                              className="epi-pulse inline-block w-5 text-center font-mono text-sm font-bold tabular-nums text-white"
                            >
                              {level}
                            </span>
                            <button
                              type="button"
                              disabled={
                                level >= campaignConfig.MAX_SKILL_CREATION_LEVEL ||
                                remainingSkillPoints <= 0
                              }
                              onClick={() => handleChangeSkill(sk.id, 1)}
                              aria-label={`Aumentar ${sk.name}`}
                              className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#d99b38] font-bold text-[#0b0f0d] transition hover:bg-[#e5a93c] disabled:cursor-not-allowed disabled:border disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400 sm:h-7 sm:w-7"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    </div>
                  </div>
                </div>
              )}

              {/* ETAPA 4 — ESPECIALIDADES & DONS */}
              {step === 4 && (
                <div className="flex flex-col gap-2.5 lg:min-h-0 lg:flex-1">
                  <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-stone-400" />
                      <input
                        type="text"
                        value={abilityQuery}
                        onChange={(e) => setAbilityQuery(e.target.value)}
                        placeholder="Buscar..."
                        className="w-48 rounded-lg border border-white/15 bg-white/[0.04] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-stone-500 focus:border-[#d99b38] focus:outline-none"
                      />
                    </div>

                    <div className="flex rounded-lg border border-white/15 bg-white/[0.04] p-0.5 text-[11px]">
                      {(
                        [
                          ['all', 'Todos'],
                          ['especialidade', 'Especialidades'],
                          ['dom', 'Dons / Paranormal'],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setAbilityFilter(id)}
                          className={`rounded-md px-2.5 py-1 font-semibold transition ${
                            abilityFilter === id
                              ? 'bg-[#d99b38] text-[#0b0f0d]'
                              : 'text-stone-200 hover:text-white'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {draft.talents.length > 0 && (
                    <div className="shrink-0 rounded-xl border border-[#d99b38]/35 bg-[#d99b38]/10 p-2.5">
                      <div className="mb-2 flex items-center justify-between text-xs font-semibold text-white">
                        <span>Selecionadas ({draft.talents.length}/{maxTalentsLimit})</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {draft.talents.map((t) => (
                          <span
                            key={t.instanceId}
                            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#0c110f] px-2.5 py-1 text-xs text-stone-100"
                          >
                            {t.name}
                            <button
                              type="button"
                              onClick={() => handleRemoveTalent(t.instanceId)}
                              aria-label={`Remover ${t.name}`}
                              className="rounded-full p-0.5 text-stone-300 hover:bg-rose-500/20 hover:text-rose-200"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="epifania-scroll pr-1 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
                    <div className="epi-stagger grid grid-cols-1 content-start auto-rows-max gap-2 sm:grid-cols-2">
                    {filteredAbilities.map((ab) => {
                      const countOwned = draft.talents.filter(
                        (t) => t.catalogId === ab.id || t.name === ab.name
                      ).length;
                      const maxStacks = ab.maxStacks ?? 1;
                      const atLimit = draft.talents.length >= maxTalentsLimit;
                      const alreadyMaxed = countOwned >= maxStacks;

                      return (
                        <SelectableCard
                          key={ab.id}
                          selected={countOwned > 0}
                          disabled={atLimit || alreadyMaxed}
                          onSelect={() => handleAddAbility(ab)}
                          eyebrow={
                            ab.category === 'dom'
                              ? `${ab.discipline || 'Paranormal'} • ${ab.costLabel || '1–3 Estresse'}`
                              : 'Especialidade'
                          }
                          title={ab.name}
                          description={ab.description}
                          actionLabel={
                            alreadyMaxed
                              ? `Adicionado${countOwned > 1 ? ` (${countOwned}×)` : ''}`
                              : 'Selecionar'
                          }
                        />
                      );
                    })}
                    </div>
                  </div>
                </div>
              )}

              {/* ETAPA 5 — EQUIPAMENTO INICIAL */}
              {step === 5 && (
                <div className="flex flex-col gap-2.5 lg:min-h-0 lg:flex-1">
                  <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-stone-400" />
                        <input
                          type="text"
                          value={itemQuery}
                          onChange={(e) => setItemQuery(e.target.value)}
                          placeholder="Buscar equipamento..."
                          className="w-44 rounded-lg border border-white/15 bg-white/[0.04] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-stone-500 focus:border-[#d99b38] focus:outline-none"
                        />
                      </div>
                      <select
                        value={itemCategory}
                        onChange={(e) =>
                          setItemCategory(e.target.value as 'Todos' | EquipmentCategory)
                        }
                        className="rounded-lg border border-white/15 bg-[#0b0f0d] px-2.5 py-1.5 text-xs text-stone-100 focus:border-[#d99b38] focus:outline-none"
                      >
                        <option value="Todos">Todas categorias</option>
                        <option value="Armas">Armas</option>
                        <option value="Armaduras">Armaduras</option>
                        <option value="Investigação e Sobrevivência">
                          Investigação &amp; Sobrevivência
                        </option>
                      </select>
                    </div>

                    <div className="flex items-center gap-2 font-mono text-xs">
                      <span className="rounded-lg border border-[#d99b38]/40 bg-[#d99b38]/15 px-2.5 py-1 font-bold text-[#f3cf88]">
                        ${draft.moneyBalance} disponíveis
                      </span>
                      <span
                        className={`rounded-lg border px-2.5 py-1 font-bold ${
                          currentWeight > maxWeight
                            ? 'border-rose-500/40 bg-rose-950/35 text-rose-200'
                            : 'border-white/15 bg-white/5 text-stone-200'
                        }`}
                      >
                        {currentWeight.toFixed(2).replace(/\.?0+$/, '')}/{maxWeight} itens
                      </span>
                    </div>
                  </div>

                  {draft.inventory.length > 0 && (
                    <div className="shrink-0 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                      <p className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-300">
                        Mochila Inicial
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {draft.inventory.map((entry) => {
                          const item = effectiveItems.find((i) => i.id === entry.itemId);
                          if (!item) return null;
                          return (
                            <span
                              key={entry.itemId}
                              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#0c110f] px-2.5 py-1 text-xs text-stone-100"
                            >
                              {entry.quantity}× {item.name}
                              <button
                                type="button"
                                onClick={() => handleRemoveItem(item)}
                                aria-label={`Remover ${item.name}`}
                                className="rounded-full p-0.5 text-stone-300 hover:bg-rose-500/20 hover:text-rose-200"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="epifania-scroll pr-1 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
                    <div className="epi-stagger grid grid-cols-1 content-start auto-rows-max gap-2 sm:grid-cols-2">
                    {filteredItems.map((item) => {
                      const canAfford = draft.moneyBalance >= item.price;
                      const ownedQty =
                        draft.inventory.find((i) => i.itemId === item.id)?.quantity ?? 0;
                      return (
                        <SelectableCard
                          key={item.id}
                          selected={ownedQty > 0}
                          disabled={!canAfford}
                          onSelect={() => handleAddItem(item)}
                          eyebrow={item.category}
                          title={item.name}
                          description={item.summary}
                          meta={
                            <span className="font-mono text-[11px] font-bold tabular-nums text-stone-200">
                              ${item.price} • {item.weight}kg
                              {ownedQty > 0 ? ` • ${ownedQty}× no inventário` : ''}
                            </span>
                          }
                          actionLabel={`Adicionar (−$${item.price})`}
                        />
                      );
                    })}
                    </div>
                  </div>
                </div>
              )}

              {/* ETAPA 6 — REVISÃO */}
              {step === 6 && (
                <div className="epi-stagger epifania-scroll space-y-3 pr-1 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
                  <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="flex min-w-0 items-center gap-4">
                        {draft.identity.portraitUrl ? (
                          <img
                            src={draft.identity.portraitUrl}
                            alt={fullName}
                            className={`epi-art h-16 w-16 shrink-0 rounded-xl border border-[#d99b38]/40 object-cover ${
                              draft.identity.portraitFilter === 'bw'
                                ? 'grayscale contrast-125'
                                : 'sepia-[0.6] contrast-110'
                            }`}
                          />
                        ) : (
                          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-[#d99b38]/35 bg-[#0b1a14] font-editorial text-xl font-bold text-[#e5c16c]">
                            {initials}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[#d99b38]">
                            Revisão do dossiê
                          </p>
                          <h2 className="truncate font-editorial text-2xl font-semibold text-white">
                            {fullName}
                          </h2>
                          <p className="truncate text-xs text-stone-300">
                            {draft.identity.archetype || 'Investigador de Campo'}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {allowNpcFlag && draft.isNpc && (
                          <span className="rounded-full border border-[#d99b38]/50 bg-[#d99b38]/15 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#f3cf88]">
                            NPC • não jogável
                          </span>
                        )}
                        <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-stone-200">
                          Chave {draft.keyAttribute}
                        </span>
                      </div>
                    </div>
                  </section>

                  <div className="grid gap-4 md:grid-cols-2">
                    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                      <h3 className="font-editorial text-base font-semibold text-white">
                        Atributos &amp; Estado
                      </h3>
                      <div className="mt-3 grid grid-cols-4 gap-1.5">
                        {(['FOR', 'AGI', 'INT', 'PRE'] as const).map((attr) => (
                          <div
                            key={attr}
                            className={`rounded-lg border px-2 py-1.5 text-center ${
                              draft.keyAttribute === attr
                                ? 'border-[#d99b38]/60 bg-[#d99b38]/15'
                                : 'border-white/10 bg-white/[0.03]'
                            }`}
                          >
                            <p className="font-mono text-[9px] font-semibold text-stone-300">
                              {attr}
                            </p>
                            <p className="font-mono text-base font-bold tabular-nums text-white">
                              {draft.attributes[attr]}
                            </p>
                          </div>
                        ))}
                      </div>
                      <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center font-mono text-[10px] tabular-nums text-stone-200">
                        <div className="rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5">
                          Vida {derived.maxHealth}
                        </div>
                        <div className="rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5">
                          Estresse 0/{derived.maxStress}
                        </div>
                        <div className="rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5">
                          Sanidade {derived.maxSanity}
                        </div>
                      </div>
                    </section>

                    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-editorial text-base font-semibold text-white">
                          Perícias
                        </h3>
                        <span className="font-mono text-[10px] tabular-nums text-stone-300">
                          {usedSkillPoints}/{campaignConfig.STARTING_SKILL_POINTS} pts
                        </span>
                      </div>
                      {usedSkillPoints === 0 ? (
                        <p className="mt-3 rounded-xl border border-dashed border-white/10 bg-white/[0.02] p-3 text-center text-[11px] text-stone-400">
                          Nenhuma perícia investida.
                        </p>
                      ) : (
                        <ul className="mt-2.5 flex flex-wrap gap-1.5">
                          {SKILL_DEFINITIONS.filter((s) => (draft.skills[s.id] ?? 0) > 0).map((s) => (
                            <li
                              key={s.id}
                              className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 font-mono text-[10px] text-stone-100"
                            >
                              {s.name} +{draft.skills[s.id]}
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>

                    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-editorial text-base font-semibold text-white">
                          Especialidades &amp; Dons
                        </h3>
                        <span className="font-mono text-[10px] tabular-nums text-stone-300">
                          {draft.talents.length}/{maxTalentsLimit}
                        </span>
                      </div>
                      {draft.talents.length === 0 ? (
                        <p className="mt-3 rounded-xl border border-dashed border-white/10 bg-white/[0.02] p-3 text-center text-[11px] text-stone-400">
                          Nenhum talento selecionado.
                        </p>
                      ) : (
                        <ul className="mt-2.5 space-y-1.5">
                          {draft.talents.map((t) => (
                            <li
                              key={t.instanceId}
                              className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs text-stone-100"
                            >
                              <span className="truncate">{t.name}</span>
                              <span className="font-mono text-[9px] uppercase text-stone-400">
                                {t.category === 'dom' ? 'Dom' : 'Especialidade'}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>

                    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-editorial text-base font-semibold text-white">
                          Equipamento
                        </h3>
                        <span className="font-mono text-[10px] tabular-nums text-stone-300">
                          ${draft.moneyBalance} restantes
                        </span>
                      </div>
                      {draft.inventory.length === 0 ? (
                        <p className="mt-3 rounded-xl border border-dashed border-white/10 bg-white/[0.02] p-3 text-center text-[11px] text-stone-400">
                          Nenhum item adquirido.
                        </p>
                      ) : (
                        <ul className="mt-2.5 space-y-1.5">
                          {draft.inventory.map((entry) => {
                            const item = effectiveItems.find((i) => i.id === entry.itemId);
                            if (!item) return null;
                            return (
                              <li
                                key={entry.itemId}
                                className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs text-stone-100"
                              >
                                <span className="truncate">
                                  {entry.quantity}× {item.name}
                                </span>
                                <span className="font-mono text-[10px] tabular-nums text-stone-300">
                                  ${item.price * entry.quantity}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </section>
                  </div>
                </div>
              )}
            </StepTransition>
          </div>

          {/* Rodapé Fixo Alinhado à Margem do Formulário */}
          <footer className="epi-safe-bottom flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#090d0b] px-4 pt-2.5">
            <div className="min-w-0 text-xs">
              {!stepValidation.valid && stepValidation.reason ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  {stepValidation.reason}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-stone-300">
                  <Sparkles className="h-3.5 w-3.5 text-[#d99b38]" />
                  Etapa {String(step).padStart(2, '0')} de {String(STEPS.length).padStart(2, '0')} •{' '}
                  {currentStepMeta.title}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {step > 1 && (
                <button
                  type="button"
                  data-hud-click="tab"
                  onClick={goPrev}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold text-stone-100 transition hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d99b38]/50"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Anterior
                </button>
              )}

              {onSaveDraft && (
                <button
                  type="button"
                  data-hud-click="click"
                  onClick={() => void handleSaveDraft()}
                  disabled={isSubmitting}
                  title="Guardar rascunho local do agente"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold text-stone-100 transition hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d99b38]/50 disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400"
                >
                  <Save className="h-3.5 w-3.5 text-[#d99b38]" />
                  {draftSaved ? 'Rascunho guardado' : 'Guardar rascunho'}
                </button>
              )}

              {step < 6 ? (
                <button
                  type="button"
                  data-hud-click="tab"
                  disabled={!stepValidation.valid}
                  onClick={goNext}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#d99b38] px-5 py-2 text-xs font-semibold text-[#0b0f0d] shadow-[0_10px_24px_-12px_rgba(217,155,56,0.8)] transition hover:bg-[#e5a93c] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d99b38]/60 disabled:cursor-not-allowed disabled:border disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400"
                >
                  Próxima etapa
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  data-hud-click="confirm"
                  disabled={
                    isSubmitting ||
                    usedAttrPoints !== campaignConfig.STARTING_ATTRIBUTE_POINTS
                  }
                  onClick={handleFinish}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#d99b38] px-5 py-2 text-xs font-semibold text-[#0b0f0d] shadow-[0_10px_24px_-12px_rgba(217,155,56,0.8)] transition hover:bg-[#e5a93c] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d99b38]/60 disabled:cursor-not-allowed disabled:border disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Registrando investigador...
                    </>
                  ) : (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Concluir agente
                    </>
                  )}
                </button>
              )}
            </div>
          </footer>
        </main>
        </div>
      </FadeUp>
    </div>
  );
};
