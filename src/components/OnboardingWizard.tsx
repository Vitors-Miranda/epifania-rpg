import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Backpack,
  Check,
  ClipboardCheck,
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
  User,
} from 'lucide-react';
import { StepTransition } from './motion/StepTransition';
import { WizardStepper } from './wizard/WizardStepper';
import { PointCounter } from './wizard/PointCounter';
import { SelectableCard } from './wizard/SelectableCard';
import {
  ATTRIBUTE_DEFINITIONS,
  campaignConfig,
  SKILL_DEFINITIONS,
  type AttributeKey,
} from '../config/campaignConfig';
import { EQUIPMENT_CATALOG } from '../data/equipmentCatalog';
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
  /** Exibe o marcador explícito "NPC / Criatura — não jogável" (apenas Mestre). */
  allowNpcFlag?: boolean;
  onCancel: () => void;
  onComplete: (newSheet: CharacterSheetState) => Promise<void>;
  /** Salva o agente em construção como rascunho (catálogo local / localStorage). */
  onSaveDraft?: (draftSheet: CharacterSheetState) => void | Promise<void>;
}

type WizardStep = 1 | 2 | 3 | 4 | 5 | 6;

const STEPS: Array<{ id: WizardStep; title: string }> = [
  { id: 1, title: 'Identificação' },
  { id: 2, title: 'Atributos' },
  { id: 3, title: 'Perícias' },
  { id: 4, title: 'Especialidades & Dons' },
  { id: 5, title: 'Equipamento Inicial' },
  { id: 6, title: 'Revisão' },
];

const VERTEX_PLACEMENT: Record<AttributeKey, string> = {
  FOR: 'md:col-start-2 md:row-start-1',
  AGI: 'md:col-start-1 md:row-start-2',
  INT: 'md:col-start-3 md:row-start-2',
  PRE: 'md:col-start-2 md:row-start-3',
};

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
    ...(initialIsNpc ? { isNpc: true } : {}),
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
  const remainingAttrPoints = campaignConfig.STARTING_ATTRIBUTE_POINTS - usedAttrPoints;

  const usedSkillPoints = useMemo(
    () => sumSkillPoints(draft.skills),
    [draft.skills]
  );
  const remainingSkillPoints = campaignConfig.STARTING_SKILL_POINTS - usedSkillPoints;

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

  // Manipulação de Retrato (upload local DataURL)
  const handlePortraitFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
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
      if (sumAttributePoints(nextAttributes) > campaignConfig.STARTING_ATTRIBUTE_POINTS) {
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
      // Se outro atributo estava em 5 por ser o antigo Atributo-Chave, ajusta para 4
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
      if (
        nextLevel < 0 ||
        nextLevel > campaignConfig.MAX_SKILL_CREATION_LEVEL
      ) {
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

  // Navegação entre etapas com direção (para a transição deslizante)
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
        isNpc: initialIsNpc || (allowNpcFlag && Boolean(draft.isNpc)),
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
        isNpc: initialIsNpc || (allowNpcFlag && Boolean(draft.isNpc)),
        lastSavedAt: new Date().toISOString(),
      };
      await onComplete(prepared);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Falha ao salvar investigador no PostgreSQL.'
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

  return (
    <div className="flex h-full min-h-full flex-col overflow-hidden bg-[#080b0a] text-zinc-100">
      {/* Cabeçalho de Dossiê + stepper de etapas */}
      <header className="shrink-0 border-b border-white/[0.07] bg-[#0c100e]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-5 pb-3 pt-3 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs font-semibold text-zinc-300 transition hover:border-brass-400/40 hover:bg-white/[0.07] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brass-400/50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar ao Arquivo
            </button>
            <span aria-hidden className="hidden h-8 w-px bg-white/10 sm:block" />
            <div className="flex min-w-0 items-center gap-3">
              <div className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-brass-400/30 bg-gradient-to-br from-argus-800 to-argus-950 text-brass-400 sm:flex">
                {draft.isNpc && initialIsNpc ? (
                  <ShieldAlert className="h-5 w-5" />
                ) : (
                  <User className="h-5 w-5" />
                )}
              </div>
              <div className="min-w-0">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-brass-400/90">
                  Recrutamento Expresso Argus • {campaignConfig.ERA}
                </p>
                <h1 className="truncate font-editorial text-2xl font-semibold tracking-tight text-white sm:text-[26px]">
                  {draft.isNpc ? 'Criar NPC / Criatura' : 'Criar Novo Agente'}
                </h1>
                <p className="truncate text-xs text-zinc-400">
                  Monte o dossiê em 6 etapas — {fullName}.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {allowNpcFlag && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider ${
                  draft.isNpc
                    ? 'border-rose-400/50 bg-rose-500/15 text-rose-200'
                    : 'border-white/10 bg-white/[0.03] text-zinc-400'
                }`}
              >
                <ShieldAlert className="h-3 w-3" />
                {draft.isNpc ? 'NPC • não jogável' : 'Agente jogável'}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brass-400/35 bg-brass-500/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-brass-200">
              <ClipboardCheck className="h-3 w-3" />
              {draftSaved ? 'Rascunho salvo' : 'Em criação'}
            </span>
            <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-300 tabular-nums">
              Etapa {String(step).padStart(2, '0')} / {String(STEPS.length).padStart(2, '0')}
            </span>
          </div>
        </div>

        <div className="mx-auto max-w-[1440px] px-5 pb-3 sm:px-8">
          <WizardStepper
            steps={STEPS}
            current={step}
            canSelect={(id) => id <= step || stepValidation.valid}
            onSelect={(id) => goToStep(id as WizardStep)}
          />
        </div>
      </header>

      {/* Conteúdo principal: coluna de etapas + resumo fixo à direita */}
      <main className="mx-auto flex min-h-0 w-full max-w-[1440px] flex-1 gap-5 px-5 py-4 sm:px-8">
        <div className="epifania-scroll flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto pb-4 pr-0.5">
        {submitError && (
          <div className="mb-3 flex shrink-0 items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-950/30 px-3 py-2 text-xs text-rose-200">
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
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <section className="w-full max-w-3xl rounded-2xl border border-white/[0.08] bg-[#101512] p-6 shadow-xl">
              <div className="mb-4 flex items-center gap-2 border-b border-white/[0.07] pb-2.5">
                <User className="h-4 w-4 text-brass-600" />
                <h2 className="font-editorial text-lg font-semibold text-zinc-100">
                  {draft.isNpc
                    ? 'Identificação do NPC / Criatura'
                    : 'Identificação de Campo (Anos 1930)'}
                </h2>
              </div>

              {allowNpcFlag && (
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
                  <label className="flex cursor-pointer items-start gap-2.5 text-xs">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.isNpc)}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, isNpc: e.target.checked }))
                      }
                      className="mt-0.5 h-4 w-4 accent-[#d4a853]"
                    />
                    <span>
                      <span className="font-semibold text-zinc-100">
                        NPC / Criatura — não jogável
                      </span>
                      <span className="block text-[11px] text-zinc-500">
                        Fica marcado como NPC nesta campanha: aparece só na visão
                        do Mestre e nunca como opção de investigador para jogadores.
                      </span>
                    </span>
                  </label>
                </div>
              )}

              <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
                {/* Retrato */}
                <div className="flex shrink-0 flex-col items-center gap-2">
                  {draft.identity.portraitUrl ? (
                    <img
                      src={draft.identity.portraitUrl}
                      alt={fullName}
                      className={`epi-art h-28 w-24 rounded-xl border border-brass-400/50 bg-[#0b1a14] object-cover shadow-lg ${
                        draft.identity.portraitFilter === 'bw'
                          ? 'grayscale contrast-125'
                          : 'sepia-[0.75] contrast-110'
                      }`}
                    />
                  ) : (
                    <div className="flex h-28 w-24 items-center justify-center rounded-xl border border-dashed border-brass-400/50 bg-[#0b1a14] font-editorial text-2xl font-bold text-brass-300">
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
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[10px] font-semibold text-zinc-200 transition hover:border-brass-400/40 hover:bg-white/[0.07] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brass-400/50"
                  >
                    <Upload className="h-3 w-3" />
                    Foto
                  </button>
                  <div className="flex rounded-lg border border-white/10 bg-white/[0.02] p-0.5 text-[10px]">
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          identity: { ...p.identity, portraitFilter: 'sepia' },
                        }))
                      }
                      className={`rounded px-2 py-0.5 font-medium ${
                        draft.identity.portraitFilter === 'sepia'
                          ? 'bg-brass-500 text-argus-950'
                          : 'text-zinc-400 hover:text-zinc-200'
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
                      className={`rounded px-2 py-0.5 font-medium ${
                        draft.identity.portraitFilter === 'bw'
                          ? 'bg-brass-500 text-argus-950'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      P&B
                    </button>
                  </div>
                </div>

                {/* Campos principais */}
                <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      Nome *
                    </label>
                    <input
                      type="text"
                      value={draft.identity.firstName}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          identity: { ...p.identity, firstName: e.target.value },
                        }))
                      }
                      placeholder="Ex.: Arthur"
                      className="mt-1 w-full rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 transition focus:border-brass-400/70 focus:bg-white/[0.04] focus:outline-none focus:ring-2 focus:ring-brass-400/20"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      Sobrenome
                    </label>
                    <input
                      type="text"
                      value={draft.identity.lastName}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          identity: { ...p.identity, lastName: e.target.value },
                        }))
                      }
                      placeholder="Ex.: Pendelton"
                      className="mt-1 w-full rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 transition focus:border-brass-400/70 focus:bg-white/[0.04] focus:outline-none focus:ring-2 focus:ring-brass-400/20"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      Arquétipo / Ocupação
                    </label>
                    <input
                      type="text"
                      value={draft.identity.archetype}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          identity: { ...p.identity, archetype: e.target.value },
                        }))
                      }
                      placeholder="Ex.: Detetive Particular, Jornalista, Ocultista..."
                      className="mt-1 w-full rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 transition focus:border-brass-400/70 focus:bg-white/[0.04] focus:outline-none focus:ring-2 focus:ring-brass-400/20"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      URL do Retrato (opcional)
                    </label>
                    <input
                      type="url"
                      value={draft.identity.portraitUrl}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          identity: { ...p.identity, portraitUrl: e.target.value },
                        }))
                      }
                      placeholder="https://..."
                      className="mt-1 w-full rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 transition focus:border-brass-400/70 focus:bg-white/[0.04] focus:outline-none focus:ring-2 focus:ring-brass-400/20"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      Aparência & Vestimenta (Anos 1930)
                    </label>
                    <textarea
                      rows={3}
                      value={draft.identity.appearance}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          identity: { ...p.identity, appearance: e.target.value },
                        }))
                      }
                      placeholder="Sobretudo cinza, chapéu fedora, olhar cansado de quem lê arquivos até tarde..."
                      className="mt-1 w-full resize-none rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs leading-relaxed text-zinc-100 placeholder:text-zinc-600 transition focus:border-brass-400/70 focus:bg-white/[0.04] focus:outline-none focus:ring-2 focus:ring-brass-400/20"
                    />
                  </div>
                </div>
              </div>

              <p className="mt-4 border-t border-white/[0.07] pt-3 text-[11px] text-zinc-500">
                Traços de personalidade (Orgulho, Fraqueza, Segredo Sombrio e Grande Sonho) podem ser preenchidos opcionalmente depois na aba <strong>Identidade</strong> da ficha principal.
              </p>
            </section>
          </div>
        )}

        {/* ETAPA 2 — ATRIBUTOS (RADAR 4 EIXOS + 14 PONTOS) */}
        {step === 2 && (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
            <section className="flex min-h-0 flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#101512] p-4 shadow-xl lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2">
                <div>
                  <h2 className="font-editorial text-lg font-semibold text-zinc-100">
                    Atributos Principais (14 Pontos Exatos)
                  </h2>
                  <p className="text-[11px] text-zinc-500">
                    Escala {campaignConfig.MIN_BASE_ATTRIBUTE}–{campaignConfig.MAX_NORMAL_ATTRIBUTE} nos demais eixos e até {campaignConfig.MAX_BASE_ATTRIBUTE} apenas no Atributo-Chave.
                  </p>
                </div>

                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-bold ${
                    remainingAttrPoints === 0
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                      : 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                  }`}
                >
                  {usedAttrPoints}/{campaignConfig.STARTING_ATTRIBUTE_POINTS} PTS • Restam {remainingAttrPoints}
                </span>
              </div>

              {/* Gráfico Diamante de 4 Eixos + Cards nos Vértices */}
              <div className="my-auto grid grid-cols-1 items-center gap-2.5 py-2 sm:grid-cols-2 md:grid-cols-3">
                <div className="flex items-center justify-center sm:col-span-2 md:col-span-1 md:col-start-2 md:row-start-2">
                  <AttributeRadar
                    attributes={draft.attributes}
                    usedPoints={usedAttrPoints}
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
                      className={`rounded-2xl border px-3.5 py-2.5 shadow-[0_1px_2px_rgba(28,25,23,0.03)] transition ${
                        isKey
                          ? 'border-brass-500/70 bg-brass-100/35'
                          : 'border-white/10 bg-white hover:border-brass-400/50'
                      } ${VERTEX_PLACEMENT[def.key]}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-brass-700">
                              {def.key}
                            </span>
                            <span className="truncate text-sm font-semibold text-zinc-100">
                              {def.name}
                            </span>
                          </div>
                          <span className="block font-mono text-[10px] text-zinc-500">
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
                              ? 'border-brass-400/60 bg-brass-500/15 text-brass-300'
                              : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:border-brass-400/50 hover:text-zinc-200'
                          }`}
                        >
                          <Star
                            className={`h-2.5 w-2.5 ${
                              isKey ? 'fill-brass-400 text-brass-400' : ''
                            }`}
                          />
                          {isKey ? 'Chave' : 'Chave?'}
                        </button>
                      </div>

                      <div className="mt-2 flex items-center justify-between border-t border-white/[0.06] pt-2">
                        <span className="font-mono text-[10px] text-zinc-500">
                          {campaignConfig.MIN_BASE_ATTRIBUTE}–{maxAllowed}
                        </span>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={!canDecrease}
                            onClick={() => handleChangeAttribute(def.key, -1)}
                            aria-label={`Diminuir ${def.name}`}
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-zinc-300 transition hover:bg-white/[0.07] disabled:cursor-not-allowed disabled:opacity-35"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>

                          <span
                            key={value}
                            className="epi-pulse inline-block w-6 text-center font-mono text-lg font-bold tabular-nums text-zinc-100"
                          >
                            {value}
                          </span>

                          <button
                            type="button"
                            disabled={!canIncrease}
                            onClick={() => handleChangeAttribute(def.key, 1)}
                            aria-label={`Aumentar ${def.name}`}
                            className="flex h-7 w-7 items-center justify-center rounded-lg bg-brass-500 text-argus-950 transition hover:bg-brass-400 disabled:cursor-not-allowed disabled:opacity-35"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Resumo derivado automático */}
            <aside className="flex flex-col justify-between rounded-2xl border border-brass-400/20 bg-argus-900 p-4 text-parchment-50 shadow-xl lg:col-span-4">
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-brass-400">
                  Cálculo Automático YZE
                </p>
                <h3 className="mt-1 font-editorial text-xl font-semibold text-white">
                  Capacidades Derivadas
                </h3>

                <div className="mt-3 space-y-2.5">
                  <div className="flex items-center justify-between rounded-xl border border-argus-700 bg-argus-800/70 px-3.5 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <Heart className="h-4 w-4 text-rose-400" />
                      <div>
                        <p className="text-xs font-semibold text-white">Vida Máxima</p>
                        <p className="font-mono text-[10px] text-parchment-300">
                          ⌈(FOR + AGI) / 2⌉ + 1
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-2xl font-bold text-brass-400">
                      {derived.maxHealth}
                    </span>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-argus-700 bg-argus-800/70 px-3.5 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <ShieldAlert className="h-4 w-4 text-sky-400" />
                      <div>
                        <p className="text-xs font-semibold text-white">Sanidade Máxima</p>
                        <p className="font-mono text-[10px] text-parchment-300">
                          10 + (INT − 4)
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-2xl font-bold text-brass-400">
                      {derived.maxSanity}
                    </span>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-argus-700 bg-argus-800/70 px-3.5 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <Backpack className="h-4 w-4 text-emerald-400" />
                      <div>
                        <p className="text-xs font-semibold text-white">Limite de Carga</p>
                        <p className="font-mono text-[10px] text-parchment-300">
                          FOR × 2 itens
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-2xl font-bold text-brass-400">
                      {maxWeight}
                    </span>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-argus-700 bg-argus-800/70 px-3.5 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <Sparkles className="h-4 w-4 text-amber-300" />
                      <div>
                        <p className="text-xs font-semibold text-white">
                          Teto Especialidades / Dons
                        </p>
                        <p className="font-mono text-[10px] text-parchment-300">
                          ⌊(INT + PRE) / 2⌋
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-2xl font-bold text-brass-400">
                      {maxTalentsLimit}
                    </span>
                  </div>
                </div>
              </div>

              <p className="mt-3 rounded-xl border border-argus-700/80 bg-argus-950/50 p-3 text-[11px] leading-relaxed text-parchment-200/85">
                Estresse inicial começa em <strong>0 / 6</strong>. Apenas o Atributo-Chave ({draft.keyAttribute}) pode atingir o nível 5 na criação.
              </p>
            </aside>
          </div>
        )}

        {/* ETAPA 3 — PERÍCIAS (MÁXIMO 10 PONTOS, TETO 3 POR PERÍCIA) */}
        {step === 3 && (
          <section className="flex min-h-0 flex-1 flex-col rounded-2xl border border-white/[0.08] bg-[#101512] p-4 shadow-xl">
            <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2">
              <div>
                <h2 className="font-editorial text-base font-semibold text-zinc-100">
                  Distribuição de Perícias (15 Perícias Oficiais)
                </h2>
                <p className="text-xs text-zinc-500">
                  Invista até 10 pontos totais (máximo de 3 pontos por perícia na criação).
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-xl border px-3 py-1 font-mono text-xs font-bold ${
                    remainingSkillPoints === 0
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                      : 'border-brass-400/40 bg-white/[0.03] text-brass-200'
                  }`}
                >
                  {remainingSkillPoints} / {campaignConfig.STARTING_SKILL_POINTS} pontos restantes
                </span>
              </div>
            </div>

            <div className="epi-stagger grid min-h-0 flex-1 grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
              {SKILL_DEFINITIONS.map((sk) => {
                const level = draft.skills[sk.id] ?? 0;
                const attrVal = draft.attributes[sk.attribute];
                const totalPool = attrVal + level;

                return (
                  <div
                    key={sk.id}
                    className={`epi-hover-card epi-hover-card--sm flex items-center justify-between rounded-xl border px-3 py-2.5 ${
                      level > 0
                        ? 'border-brass-400/45 bg-brass-500/[0.08]'
                        : 'border-white/[0.08] bg-white/[0.03]'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-white/[0.07] px-1.5 py-0.5 font-mono text-[10px] font-bold text-zinc-300">
                          {sk.attribute}
                        </span>
                        <p className="truncate text-sm font-semibold text-zinc-100">
                          {sk.name}
                        </p>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                        Parada total: <span className="font-mono font-semibold text-zinc-200">{totalPool}d6</span> ({sk.specialty})
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        disabled={level <= 0}
                        onClick={() => handleChangeSkill(sk.id, -1)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white text-zinc-300 hover:bg-white/[0.05] disabled:opacity-35"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span
                        key={level}
                        className="epi-pulse inline-block w-5 text-center font-mono text-sm font-bold tabular-nums text-zinc-100"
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
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-brass-500 text-argus-950 transition hover:bg-brass-400 disabled:opacity-35"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ETAPA 4 — ESPECIALIDADES E DONS (LIMITE FLOOR((INT+PRE)/2)) */}
        {step === 4 && (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Catálogo filtrável */}
            <section className="flex min-h-0 flex-col rounded-2xl border border-white/[0.08] bg-[#101512] p-4 shadow-xl lg:col-span-8">
              <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2">
                <div>
                  <h2 className="font-editorial text-base font-semibold text-zinc-100">
                    Catálogo de Especialidades e Dons
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Limite inicial: ⌊(INT {draft.attributes.INT} + PRE {draft.attributes.PRE}) / 2⌋ = {maxTalentsLimit} talentos.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-500" />
                    <input
                      type="text"
                      value={abilityQuery}
                      onChange={(e) => setAbilityQuery(e.target.value)}
                      placeholder="Buscar..."
                      className="w-40 rounded-lg border border-white/10 bg-white/[0.03] py-1 pl-8 pr-2.5 text-xs text-zinc-100 placeholder:text-zinc-600 transition focus:border-brass-400/70 focus:bg-white/[0.04] focus:outline-none focus:ring-2 focus:ring-brass-400/20"
                    />
                  </div>
                  <div className="flex rounded-lg border border-white/10 bg-white/[0.03] p-0.5 text-[11px]">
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
                        className={`rounded-md px-2 py-1 font-medium transition ${
                          abilityFilter === id
                            ? 'bg-brass-500 text-argus-950'
                            : 'text-zinc-400 hover:text-zinc-100'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="epi-stagger grid min-h-0 flex-1 grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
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
            </section>

            {/* Selecionadas */}
            <aside className="flex min-h-0 flex-col rounded-2xl border border-white/[0.08] bg-[#101512] p-4 shadow-xl lg:col-span-4">
              <div className="mb-3 flex shrink-0 items-center justify-between border-b border-white/[0.07] pb-2">
                <h3 className="font-editorial text-base font-semibold text-zinc-100">
                  Selecionadas
                </h3>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ${
                    draft.talents.length >= maxTalentsLimit
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-white/[0.07] text-zinc-200'
                  }`}
                >
                  {draft.talents.length} / {maxTalentsLimit}
                </span>
              </div>

              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
                {draft.talents.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.03] p-4 text-center text-xs text-zinc-500">
                    Escolha até {maxTalentsLimit} Especialidades ou Dons Paranormais no catálogo ao lado (ou avance sem selecionar agora).
                  </div>
                ) : (
                  draft.talents.map((t) => (
                    <div
                      key={t.instanceId}
                      className="flex items-start justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.03] p-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-zinc-100">
                          {t.name}
                        </p>
                        <p className="font-mono text-[10px] text-zinc-500">
                          {t.category === 'dom'
                            ? `Dom • ${t.costLabel || `${t.minCost}-${t.maxCost} Estresse`}`
                            : 'Especialidade Comum'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveTalent(t.instanceId)}
                        className="rounded p-1 text-zinc-500 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </aside>
          </div>
        )}

        {/* ETAPA 5 — EQUIPAMENTO INICIAL */}
        {step === 5 && (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Loja compacta */}
            <section className="flex min-h-0 flex-col rounded-2xl border border-white/[0.08] bg-[#101512] p-4 shadow-xl lg:col-span-8">
              <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-2">
                <div>
                  <h2 className="font-editorial text-base font-semibold text-zinc-100">
                    Equipamento Inicial de Campo
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Adquira armas, proteção e ferramentas dentro do orçamento inicial.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-500" />
                    <input
                      type="text"
                      value={itemQuery}
                      onChange={(e) => setItemQuery(e.target.value)}
                      placeholder="Buscar equipamento..."
                      className="w-40 rounded-lg border border-white/10 bg-white/[0.03] py-1 pl-8 pr-2.5 text-xs text-zinc-100 placeholder:text-zinc-600 transition focus:border-brass-400/70 focus:bg-white/[0.04] focus:outline-none focus:ring-2 focus:ring-brass-400/20"
                    />
                  </div>
                  <select
                    value={itemCategory}
                    onChange={(e) =>
                      setItemCategory(e.target.value as 'Todos' | EquipmentCategory)
                    }
                    className="rounded-lg border border-white/10 bg-[#0b0f0d] px-2.5 py-1 text-xs text-zinc-100 transition focus:border-brass-400/70 focus:outline-none focus:ring-2 focus:ring-brass-400/20 [&>option]:bg-[#101512]"
                  >
                    <option value="Todos">Todas categorias</option>
                    <option value="Armas">Armas</option>
                    <option value="Armaduras">Armaduras</option>
                    <option value="Investigação e Sobrevivência">
                      Investigação & Sobrevivência
                    </option>
                  </select>
                </div>
              </div>

              <div className="epi-stagger grid min-h-0 flex-1 grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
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
                        <span className="font-mono text-[11px] font-bold tabular-nums text-zinc-200">
                          ${item.price} • {item.weight}kg
                          {ownedQty > 0 ? ` • ${ownedQty}× no inventário` : ''}
                        </span>
                      }
                      actionLabel={`Adicionar (−$${item.price})`}
                    />
                  );
                })}
              </div>
            </section>

            {/* Mochila + Orçamento */}
            <aside className="flex min-h-0 flex-col rounded-2xl border border-white/[0.08] bg-[#101512] p-4 shadow-xl lg:col-span-4">
              <div className="mb-3 shrink-0 space-y-2 border-b border-white/[0.07] pb-3">
                <div className="flex items-center justify-between rounded-xl border border-brass-400/25 bg-[#10251c] px-3 py-2 text-zinc-100">
                  <span className="inline-flex items-center gap-1.5 text-xs">
                    <Coins className="h-4 w-4 text-brass-400" />
                    Orçamento
                  </span>
                  <span className="font-mono text-sm font-bold text-brass-400">
                    ${draft.moneyBalance} disponíveis
                  </span>
                </div>

                <div
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                    currentWeight > maxWeight
                      ? 'border-rose-300 bg-rose-50 text-rose-800'
                      : 'border-white/[0.07] bg-white/[0.03] text-zinc-300'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Backpack className="h-4 w-4" />
                    Carga (FOR × 2)
                  </span>
                  <span className="font-mono font-bold">
                    {currentWeight.toFixed(2).replace(/\.?0+$/, '')} / {maxWeight} itens
                  </span>
                </div>
              </div>

              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
                {draft.inventory.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.03] p-4 text-center text-xs text-zinc-500">
                    Nenhum item selecionado ainda. Você também pode equipar o investigador depois na aba Equipamento.
                  </div>
                ) : (
                  draft.inventory.map((entry) => {
                    const item = effectiveItems.find((i) => i.id === entry.itemId);
                    if (!item) return null;
                    return (
                      <div
                        key={entry.itemId}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-zinc-100">
                            {entry.quantity}× {item.name}
                          </p>
                          <p className="font-mono text-[10px] text-zinc-500">
                            ${item.price * entry.quantity} • Peso {(item.weight * entry.quantity).toFixed(2).replace(/\.?0+$/, '')}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item)}
                          className="rounded p-1 text-zinc-500 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </aside>
          </div>
        )}

        {/* ETAPA 6 — REVISÃO */}
        {step === 6 && (
          <div className="epi-stagger min-h-0 flex-1 space-y-4 pb-2">
            <section className="rounded-2xl border border-white/[0.08] bg-[#0e1412] p-5 shadow-xl">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex min-w-0 items-center gap-4">
                  {draft.identity.portraitUrl ? (
                    <img
                      src={draft.identity.portraitUrl}
                      alt={fullName}
                      className={`epi-art h-16 w-16 shrink-0 rounded-xl border border-brass-400/40 object-cover ${
                        draft.identity.portraitFilter === 'bw'
                          ? 'grayscale contrast-125'
                          : 'sepia-[0.6] contrast-110'
                      }`}
                    />
                  ) : (
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-brass-400/30 bg-argus-900 font-editorial text-xl font-bold text-brass-300">
                      {initials}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-brass-400/90">
                      Revisão do dossiê
                    </p>
                    <h2 className="truncate font-editorial text-2xl font-semibold tracking-tight text-white">
                      {fullName}
                    </h2>
                    <p className="truncate text-xs text-zinc-400">
                      {draft.identity.archetype || 'Investigador de Campo'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {draft.isNpc && (
                    <span className="rounded-full border border-rose-400/50 bg-rose-500/15 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-rose-200">
                      NPC • não jogável
                    </span>
                  )}
                  <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-zinc-300">
                    Chave {draft.keyAttribute}
                  </span>
                </div>
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-3">
                <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2">
                  <p className="font-mono text-[9px] uppercase tracking-wider text-zinc-500">Nome</p>
                  <p className="truncate text-xs font-semibold text-zinc-100">{fullName}</p>
                </div>
                <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2">
                  <p className="font-mono text-[9px] uppercase tracking-wider text-zinc-500">Arquétipo</p>
                  <p className="truncate text-xs font-semibold text-zinc-100">
                    {draft.identity.archetype || 'Investigador de Campo'}
                  </p>
                </div>
                <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2">
                  <p className="font-mono text-[9px] uppercase tracking-wider text-zinc-500">Orgulho</p>
                  <p className="truncate text-xs font-semibold text-zinc-100">
                    {draft.identity.pride || '—'}
                  </p>
                </div>
              </div>
            </section>

            <div className="grid gap-4 md:grid-cols-2">
              <section className="rounded-2xl border border-white/[0.08] bg-[#0e1412] p-4 shadow-xl">
                <h3 className="font-editorial text-base font-semibold text-white">
                  Atributos & Estado
                </h3>
                <div className="mt-3 grid grid-cols-4 gap-1.5">
                  {(['FOR', 'AGI', 'INT', 'PRE'] as const).map((attr) => (
                    <div
                      key={attr}
                      className={`rounded-lg border px-2 py-1.5 text-center ${
                        draft.keyAttribute === attr
                          ? 'border-brass-400/50 bg-brass-500/10'
                          : 'border-white/[0.07] bg-white/[0.025]'
                      }`}
                    >
                      <p className="font-mono text-[9px] font-semibold text-zinc-500">{attr}</p>
                      <p className="font-mono text-base font-bold tabular-nums text-zinc-100">
                        {draft.attributes[attr]}
                      </p>
                    </div>
                  ))}
                </div>
                <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center font-mono text-[10px] tabular-nums text-zinc-300">
                  <div className="rounded-lg border border-white/[0.07] bg-white/[0.025] px-2 py-1.5">
                    <Heart className="mx-auto h-3 w-3 text-rose-400" /> Vida {derived.maxHealth}
                  </div>
                  <div className="rounded-lg border border-white/[0.07] bg-white/[0.025] px-2 py-1.5">
                    <Flame className="mx-auto h-3 w-3 text-amber-400" /> Estresse 0/{derived.maxStress}
                  </div>
                  <div className="rounded-lg border border-white/[0.07] bg-white/[0.025] px-2 py-1.5">
                    <ShieldAlert className="mx-auto h-3 w-3 text-sky-400" /> Sanidade {derived.maxSanity}
                  </div>
                </div>
              </section>

              <section className="rounded-2xl border border-white/[0.08] bg-[#0e1412] p-4 shadow-xl">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-editorial text-base font-semibold text-white">Perícias</h3>
                  <span className="font-mono text-[10px] tabular-nums text-zinc-400">
                    {usedSkillPoints}/{campaignConfig.STARTING_SKILL_POINTS} pts
                  </span>
                </div>
                {usedSkillPoints === 0 ? (
                  <p className="mt-3 rounded-xl border border-dashed border-white/10 bg-white/[0.02] p-3 text-center text-[11px] text-zinc-500">
                    Nenhuma perícia investida.
                  </p>
                ) : (
                  <ul className="mt-2.5 flex flex-wrap gap-1.5">
                    {SKILL_DEFINITIONS.filter((s) => (draft.skills[s.id] ?? 0) > 0).map((s) => (
                      <li
                        key={s.id}
                        className="rounded-lg border border-white/[0.07] bg-white/[0.025] px-2 py-1 font-mono text-[10px] text-zinc-200"
                      >
                        {s.name} +{draft.skills[s.id]}
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="rounded-2xl border border-white/[0.08] bg-[#0e1412] p-4 shadow-xl">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-editorial text-base font-semibold text-white">
                    Especialidades & Dons
                  </h3>
                  <span className="font-mono text-[10px] tabular-nums text-zinc-400">
                    {draft.talents.length}/{maxTalentsLimit}
                  </span>
                </div>
                {draft.talents.length === 0 ? (
                  <p className="mt-3 rounded-xl border border-dashed border-white/10 bg-white/[0.02] p-3 text-center text-[11px] text-zinc-500">
                    Nenhum talento selecionado.
                  </p>
                ) : (
                  <ul className="mt-2.5 space-y-1.5">
                    {draft.talents.map((t) => (
                      <li
                        key={t.instanceId}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-white/[0.025] px-2.5 py-1.5 text-xs text-zinc-200"
                      >
                        <span className="truncate">{t.name}</span>
                        <span className="font-mono text-[9px] uppercase text-zinc-500">
                          {t.category === 'dom' ? 'Dom' : 'Especialidade'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="rounded-2xl border border-white/[0.08] bg-[#0e1412] p-4 shadow-xl">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-editorial text-base font-semibold text-white">Equipamento</h3>
                  <span className="font-mono text-[10px] tabular-nums text-zinc-400">
                    ${draft.moneyBalance} restantes
                  </span>
                </div>
                {draft.inventory.length === 0 ? (
                  <p className="mt-3 rounded-xl border border-dashed border-white/10 bg-white/[0.02] p-3 text-center text-[11px] text-zinc-500">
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
                          className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-white/[0.025] px-2.5 py-1.5 text-xs text-zinc-200"
                        >
                          <span className="truncate">{entry.quantity}× {item.name}</span>
                          <span className="font-mono text-[10px] tabular-nums text-zinc-500">
                            ${item.price * entry.quantity}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>

            {!stepValidation.valid && stepValidation.reason && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-950/25 px-3.5 py-2.5 text-xs font-medium text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {stepValidation.reason}
              </div>
            )}
          </div>
        )}
        </StepTransition>
        </div>

        {/* Painel lateral / resumo fixo do agente em construção */}
        <aside className="hidden w-[300px] shrink-0 flex-col gap-3 self-start lg:flex">
          <div className="rounded-2xl border border-white/[0.08] bg-[#0e1412] p-4 shadow-xl">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-brass-400/90">
              Agente em construção
            </p>
            <div className="mt-3 flex items-center gap-3">
              {draft.identity.portraitUrl ? (
                <img
                  src={draft.identity.portraitUrl}
                  alt={fullName}
                  className={`epi-art h-14 w-14 shrink-0 rounded-xl border border-brass-400/40 object-cover ${
                    draft.identity.portraitFilter === 'bw'
                      ? 'grayscale contrast-125'
                      : 'sepia-[0.6] contrast-110'
                  }`}
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-brass-400/30 bg-argus-900 font-editorial text-lg font-bold text-brass-300">
                  {initials}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate font-editorial text-base font-semibold leading-tight text-white">
                  {fullName}
                </p>
                <p className="truncate text-[11px] text-zinc-400">
                  {draft.identity.archetype || 'Investigador de Campo'}
                </p>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-4 gap-1.5">
              {(['FOR', 'AGI', 'INT', 'PRE'] as const).map((attr) => (
                <div
                  key={attr}
                  className={`rounded-lg border px-1.5 py-1 text-center ${
                    draft.keyAttribute === attr
                      ? 'border-brass-400/50 bg-brass-500/10'
                      : 'border-white/[0.07] bg-white/[0.025]'
                  }`}
                >
                  <p className="font-mono text-[9px] font-semibold text-zinc-500">{attr}</p>
                  <p className="font-mono text-sm font-bold tabular-nums text-zinc-100">
                    {draft.attributes[attr]}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-3 space-y-1.5">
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
                hint={`⌊(INT ${draft.attributes.INT} + PRE ${draft.attributes.PRE})/2⌋`}
              />
              <div className="grid grid-cols-2 gap-1.5">
                <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-2.5 py-2">
                  <p className="font-mono text-[9px] uppercase tracking-wider text-zinc-500">Saldo</p>
                  <p className="font-mono text-sm font-bold tabular-nums text-brass-300">
                    ${draft.moneyBalance}
                  </p>
                </div>
                <div
                  className={`rounded-xl border px-2.5 py-2 ${
                    currentWeight > maxWeight
                      ? 'border-rose-500/40 bg-rose-950/25'
                      : 'border-white/[0.07] bg-white/[0.025]'
                  }`}
                >
                  <p className="font-mono text-[9px] uppercase tracking-wider text-zinc-500">Carga</p>
                  <p
                    className={`font-mono text-sm font-bold tabular-nums ${
                      currentWeight > maxWeight ? 'text-rose-300' : 'text-zinc-100'
                    }`}
                  >
                    {currentWeight.toFixed(2).replace(/\.?0+$/, '')}/{maxWeight}
                  </p>
                </div>
              </div>
            </div>

            {allowNpcFlag && (
              <label className="mt-3 flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2">
                <span>
                  <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-300">
                    NPC / Não jogável
                  </span>
                  <span className="block text-[10px] text-zinc-500">
                    Só aparece na visão do Mestre
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={Boolean(draft.isNpc)}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, isNpc: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#d4a853]"
                />
              </label>
            )}
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] px-4 py-3">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
              Estado inicial
            </p>
            <div className="mt-2 grid grid-cols-3 gap-1.5 text-center font-mono text-[10px] tabular-nums text-zinc-300">
              <div className="rounded-lg border border-white/[0.07] bg-white/[0.025] px-2 py-1.5">
                <Heart className="mx-auto mb-0.5 h-3 w-3 text-rose-400" />
                {derived.maxHealth}
              </div>
              <div className="rounded-lg border border-white/[0.07] bg-white/[0.025] px-2 py-1.5">
                <Flame className="mx-auto mb-0.5 h-3 w-3 text-amber-400" />
                0/{derived.maxStress}
              </div>
              <div className="rounded-lg border border-white/[0.07] bg-white/[0.025] px-2 py-1.5">
                <ShieldAlert className="mx-auto mb-0.5 h-3 w-3 text-sky-400" />
                {derived.maxSanity}
              </div>
            </div>
          </div>
        </aside>
      </main>

      {/* Rodapé de navegação entre etapas */}
      <footer className="shrink-0 border-t border-white/[0.07] bg-[#0c100e]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-8">
          <div className="min-w-0 text-xs">
            {!stepValidation.valid && stepValidation.reason ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                {stepValidation.reason}
              </span>
            ) : (
              <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
                Etapa {String(step).padStart(2, '0')} de {String(STEPS.length).padStart(2, '0')} —{' '}
                {STEPS[step - 1].title}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {step > 1 && (
              <button
                type="button"
                onClick={goPrev}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:border-brass-400/40 hover:bg-white/[0.07] focus:outline-none focus-visible:ring-2 focus-visible:ring-brass-400/50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Anterior
              </button>
            )}

            {onSaveDraft && (
              <button
                type="button"
                onClick={() => void handleSaveDraft()}
                disabled={isSubmitting}
                title="Guardar rascunho local do agente"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2 text-xs font-semibold text-zinc-300 transition hover:border-brass-400/40 hover:bg-white/[0.07] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brass-400/50 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5 text-brass-400" />
                {draftSaved ? 'Rascunho guardado' : 'Guardar rascunho'}
              </button>
            )}

            {step < 6 ? (
              <button
                type="button"
                disabled={!stepValidation.valid}
                onClick={goNext}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brass-500 px-5 py-2 text-xs font-bold text-argus-950 shadow-sm transition hover:bg-brass-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brass-400/60 disabled:cursor-not-allowed disabled:opacity-45"
              >
                Próxima etapa
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={
                  isSubmitting ||
                  usedAttrPoints !== campaignConfig.STARTING_ATTRIBUTE_POINTS
                }
                onClick={handleFinish}
                className="inline-flex items-center gap-2 rounded-xl bg-brass-500 px-5 py-2 text-xs font-bold text-argus-950 shadow-sm transition hover:bg-brass-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brass-400/60 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Salvando no PostgreSQL...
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
        </div>
      </footer>
    </div>
  );
};
