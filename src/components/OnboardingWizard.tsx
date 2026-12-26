import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Backpack,
  Check,
  Coins,
  Flame,
  Heart,
  Loader2,
  Lock,
  Minus,
  Plus,
  Save,
  Search,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useHudSound } from '../sound/SoundProvider';
import { FadeUp } from './motion/MotionPrimitives';
import { StepTransition } from './motion/StepTransition';
import { WizardStepper } from './wizard/WizardStepper';
import { PointCounter } from './wizard/PointCounter';
import { TalentHudCard } from './wizard/TalentHudCard';
import { TalentHudSection } from './wizard/TalentHudSection';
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
  migrateSkillKeys,
  normalizeTalentFixedCost,
  sumAttributePoints,
  sumSkillPoints,
} from '../utils/yzeCalculations';
import { AttributeRadar } from './AttributeRadar';
import { ItemArtwork } from './ItemArtwork';

interface OnboardingWizardProps {
  catalogItems: EquipmentItem[];
  catalogAbilities: CatalogTalent[];
  /** Inicia o fluxo já marcado como NPC/criatura (não jogável). */
  initialIsNpc?: boolean;
  /** Exibe o Switch "NPC / Criatura" (apenas Mestre autenticado). */
  allowNpcFlag?: boolean;
  onCancel: () => void;
  onComplete: (newSheet: CharacterSheetState) => Promise<void>;
  /** Salva o agente em construção como rascunho local (localStorage). */
  onSaveDraft?: (
    draftSheet: CharacterSheetState
  ) =>
    | void
    | CharacterSheetState
    | Promise<void | CharacterSheetState>;
  /** Retoma um rascunho salvo apenas no localStorage. */
  initialSheet?: CharacterSheetState | null;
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
    subtitle: 'Adquira armas e equipamentos com o saldo inicial.',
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

/** Ordem oficial das perícias: FOR → AGI → INT → PRE. */
const SKILL_ATTRIBUTE_ORDER: AttributeKey[] = ['FOR', 'AGI', 'INT', 'PRE'];

/** Cores das tags de atributo base nos cards de perícia. */
const ATTRIBUTE_TAG_STYLES: Record<AttributeKey, string> = {
  FOR: 'border-rose-400/45 bg-rose-500/15 text-rose-200',
  AGI: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200',
  INT: 'border-sky-400/45 bg-sky-500/15 text-sky-200',
  PRE: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
};

const DOM_CAROUSEL_SUBTITLE =
  'Poderes anômalos que ultrapassam o comum. Cada uso cobra um custo fixo de Estresse e desgasta a mente do investigador.';
const SPECIALTY_CAROUSEL_SUBTITLE =
  'Habilidades mundanas adquiridas com tempo, treino e esforço. Não consomem a mente humana nem custam Estresse.';

function formatEquipmentSpecs(item: EquipmentItem): string {
  const parts: string[] = [];
  if (item.stats?.bonus) parts.push(`Bônus ${item.stats.bonus}`);
  if (item.stats?.damage) parts.push(`Dano ${item.stats.damage}`);
  if (item.stats?.range) parts.push(`Alcance ${item.stats.range}`);
  return parts.length > 0
    ? parts.join(' • ')
    : item.summary || item.description || 'Sem efeito mecânico.';
}

function formatItemWeight(weight: number): string {
  return Number.isInteger(weight)
    ? String(weight)
    : weight.toFixed(2).replace(/\.?0+$/, '');
}

/**
 * Wizard de criação de agente em 6 etapas com layout split-screen unificado:
 * coluna esquerda (resumo vivo + stepper vertical) e coluna direita (formulário + rodapé fixo).
 */
export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({
  catalogItems,
  catalogAbilities,
  initialIsNpc = false,
  allowNpcFlag = false,
  initialSheet = null,
  onCancel,
  onComplete,
  onSaveDraft,
}) => {
  const { playBlocked } = useHudSound();
  const [step, setStep] = useState<WizardStep>(1);
  const [stepDirection, setStepDirection] = useState<'forward' | 'back'>('forward');
  const [draftSaved, setDraftSaved] = useState(false);
  const [draft, setDraft] = useState<CharacterSheetState>(() => {
    const base: CharacterSheetState = {
      ...createBlankSheetForOnboarding(),
      ...(initialSheet ?? {}),
      ...(initialIsNpc && allowNpcFlag ? { isNpc: true } : { isNpc: false }),
    };
    return {
      ...base,
      skills: migrateSkillKeys(base.skills),
      talents: Array.isArray(base.talents)
        ? base.talents.map((t) => normalizeTalentFixedCost(t))
        : [],
    };
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [attrAlert, setAttrAlert] = useState<{
    key: AttributeKey;
    name: string;
    excess: number;
    nextMax: number;
  } | null>(null);
  const [attrShake, setAttrShake] = useState<AttributeKey | null>(null);
  const [attrNonce, setAttrNonce] = useState(0);
  const shakeTimerRef = useRef<number | null>(null);
  const alertTimerRef = useRef<number | null>(null);

  const [customTalentModal, setCustomTalentModal] = useState<{
    editingId: string | null;
    name: string;
    category: 'especialidade' | 'dom';
    description: string;
    slotCost: string;
    stressCost: string;
  } | null>(null);
  const [customItemModal, setCustomItemModal] = useState<{
    editingId: string | null;
    name: string;
    category: EquipmentCategory;
    price: string;
    weight: string;
    quantity: string;
    description: string;
  } | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setCustomTalentModal(null);
      setCustomItemModal(null);
      setModalError(null);
      setAttrAlert(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== null) {
        window.clearTimeout(shakeTimerRef.current);
      }
      if (alertTimerRef.current !== null) {
        window.clearTimeout(alertTimerRef.current);
      }
    };
  }, []);

  // Filtros internos (Etapa 4 e Etapa 5)
  const [abilityTab, setAbilityTab] = useState<'disponiveis' | 'selecionadas'>(
    'disponiveis'
  );
  const [abilityQuery, setAbilityQuery] = useState('');
  const [abilityExpandedSection, setAbilityExpandedSection] = useState<
    'especialidade' | 'dom' | null
  >(null);
  const [domSchoolFilter, setDomSchoolFilter] = useState<string>('Todas');
  const [itemCategory, setItemCategory] = useState<'Todos' | EquipmentCategory>('Todos');
  const [itemQuery, setItemQuery] = useState('');
  const [equipmentTab, setEquipmentTab] = useState<'loja' | 'inventario'>('loja');

  const rootRef = useRef<HTMLDivElement | null>(null);
  // Ao trocar de etapa, volta ao topo do contêiner rolável (mobile/tablet).
  useEffect(() => {
    let el: HTMLElement | null = rootRef.current?.parentElement ?? null;
    while (el) {
      const overflowY = window.getComputedStyle(el).overflowY;
      if (/(auto|scroll)/.test(overflowY) && el.scrollHeight > el.clientHeight + 1) {
        el.scrollTop = 0;
      }
      el = el.parentElement;
    }
    window.scrollTo(0, 0);
  }, [step]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveAbilities = useMemo(
    () =>
      (catalogAbilities.length > 0 ? catalogAbilities : SPECIALTIES_CATALOG).map(
        (ab) => normalizeTalentFixedCost(ab)
      ),
    [catalogAbilities]
  );

  const effectiveItems = useMemo(() => {
    const base = catalogItems.length > 0 ? catalogItems : EQUIPMENT_CATALOG;
    const custom = draft.customEquipment || [];
    const customIds = new Set(custom.map((c) => c.id));
    return [...base.filter((item) => !customIds.has(item.id)), ...custom];
  }, [catalogItems, draft.customEquipment]);

  /** Armaduras ficam fora da loja ativa (preparadas para reativação futura). */
  const storeItems = useMemo(
    () => effectiveItems.filter((item) => item.category !== 'Armaduras'),
    [effectiveItems]
  );

  const inventoryCount = useMemo(
    () => draft.inventory.reduce((sum, entry) => sum + entry.quantity, 0),
    [draft.inventory]
  );

  const inventoryRows = useMemo(
    () =>
      draft.inventory
        .map((entry) => {
          const item = effectiveItems.find((i) => i.id === entry.itemId);
          return item ? { entry, item } : null;
        })
        .filter(
          (row): row is { entry: InventoryEntry; item: EquipmentItem } => row !== null
        ),
    [draft.inventory, effectiveItems]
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
  const usedTalentSlots = useMemo(
    () => draft.talents.reduce((sum, t) => sum + (t.slotCost ?? 1), 0),
    [draft.talents]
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
    const currentVal = draft.attributes[key];
    const maxAllowed = getAttributeMaxForKey(key, draft.keyAttribute);
    const nextVal = currentVal + delta;

    if (nextVal < campaignConfig.MIN_BASE_ATTRIBUTE || nextVal > maxAllowed) {
      return;
    }

    const nextAttributes = { ...draft.attributes, [key]: nextVal };
    if (
      sumAttributePoints(nextAttributes) >
      campaignConfig.STARTING_ATTRIBUTE_POINTS
    ) {
      return;
    }

    // Bloqueia reducao de INT/PRE que retire vagas ocupadas por Dons/Especialidades.
    if (delta < 0 && (key === 'INT' || key === 'PRE')) {
      const nextMaxTalents = getMaxTalentsLimit(nextAttributes);
      if (usedTalentSlots > nextMaxTalents) {
        const def = ATTRIBUTE_DEFINITIONS.find((d) => d.key === key);
        const excess = usedTalentSlots - nextMaxTalents;
        playBlocked();
        setAttrShake(key);
        setAttrNonce((n) => n + 1);
        if (shakeTimerRef.current !== null) {
          window.clearTimeout(shakeTimerRef.current);
        }
        shakeTimerRef.current = window.setTimeout(() => setAttrShake(null), 900);
        setAttrAlert({
          key,
          name: def?.name ?? key,
          excess,
          nextMax: nextMaxTalents,
        });
        if (alertTimerRef.current !== null) {
          window.clearTimeout(alertTimerRef.current);
        }
        alertTimerRef.current = window.setTimeout(() => setAttrAlert(null), 8000);
        return;
      }
    }

    const nextDerived = calculateDerivedMaximums(nextAttributes);
    setDraft((prev) => ({
      ...prev,
      attributes: nextAttributes,
      current: {
        health: nextDerived.maxHealth,
        stress: 0,
        sanity: nextDerived.maxSanity,
      },
    }));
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
    const slotCost = Math.max(1, entry.slotCost ?? 1);
    if (usedTalentSlots + slotCost > maxTalentsLimit) return;

    const existingCount = draft.talents.filter(
      (t) => t.catalogId === entry.id || t.name === entry.name
    ).length;
    const maxStacks = entry.maxStacks ?? 1;
    if (existingCount >= maxStacks) return;

    const normalizedEntry = normalizeTalentFixedCost(entry);
    const stressCost = Math.max(1, Math.round(Number(entry.minCost) || 1));
    const minCost = entry.category === 'dom' ? stressCost : 0;
    const maxCost = minCost;

    const newTalent: AcquiredTalent = {
      instanceId: `tal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      catalogId: entry.id,
      name: entry.name,
      category: entry.category,
      discipline: entry.discipline,
      costLabel: normalizedEntry.costLabel,
      minCost,
      maxCost,
      selectedPotency: minCost,
      slotCost,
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

  /** Marca/desmarca um talento do catálogo (permite desmarcar na própria aba). */
  const handleToggleAbility = (entry: CatalogTalent) => {
    const owned = draft.talents.filter(
      (t) => t.catalogId === entry.id || t.name === entry.name
    );
    if (owned.length > 0) {
      handleRemoveTalent(owned[owned.length - 1].instanceId);
      return;
    }
    handleAddAbility(entry);
  };

  const openCustomTalentModal = (talent?: AcquiredTalent) => {
    setModalError(null);
    setCustomTalentModal({
      editingId: talent?.instanceId ?? null,
      name: talent?.name ?? '',
      category: talent?.category === 'dom' ? 'dom' : 'especialidade',
      description: talent?.description ?? '',
      slotCost: String(talent?.slotCost ?? 1),
      stressCost: String(talent?.category === 'dom' ? talent.minCost || 1 : 1),
    });
  };

  const handleSaveCustomTalent = () => {
    if (!customTalentModal) return;
    const name = customTalentModal.name.trim();
    const slotCost = Math.max(1, Math.round(Number(customTalentModal.slotCost) || 1));
    if (!name) {
      setModalError('Informe o nome do dom ou especialidade.');
      return;
    }
    const editing = customTalentModal.editingId;
    const oldTalent = editing
      ? draft.talents.find((t) => t.instanceId === editing)
      : undefined;
    const otherSlots = usedTalentSlots - (oldTalent?.slotCost ?? 1);
    if (otherSlots + slotCost > maxTalentsLimit) {
      setModalError(
        `Capacidade insuficiente: restam ${Math.max(0, maxTalentsLimit - otherSlots)} vaga(s) e este talento custa ${slotCost}.`
      );
      return;
    }
    const category = customTalentModal.category;
    const description = customTalentModal.description.trim();
    const stressCost = Math.min(
      3,
      Math.max(1, Math.round(Number(customTalentModal.stressCost) || 1))
    );
    const costLabel = category === 'dom' ? `${stressCost} Estresse` : undefined;
    const minCost = category === 'dom' ? stressCost : 0;
    const maxCost = minCost;
    const selectedPotency = minCost;
    if (editing && oldTalent) {
      setDraft((prev) => ({
        ...prev,
        talents: prev.talents.map((t) =>
          t.instanceId === editing
            ? {
                ...t,
                name,
                category,
                discipline: undefined,
                costLabel,
                minCost,
                maxCost,
                selectedPotency,
                description,
                slotCost,
                isCustom: true,
              }
            : t
        ),
      }));
    } else {
      const newTalent: AcquiredTalent = {
        instanceId: `tal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        catalogId: `custom-talent-${Date.now()}`,
        name,
        category,
        discipline: undefined,
        costLabel,
        minCost,
        maxCost,
        selectedPotency,
        slotCost,
        description,
        isCustom: true,
      };
      setDraft((prev) => ({ ...prev, talents: [...prev.talents, newTalent] }));
    }
    setCustomTalentModal(null);
    setModalError(null);
    setAbilityTab('selecionadas');
    setAbilityExpandedSection(null);
    setAbilityQuery('');
    setDomSchoolFilter('Todas');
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

  /** Remove unidades do inventário e reembolsa o valor no saldo da loja. */
  const handleRemoveItemUnit = (item: EquipmentItem, quantity = 1) => {
    setDraft((prev) => {
      const existing = prev.inventory.find((i) => i.itemId === item.id);
      if (!existing) return prev;
      const qty = Math.max(1, Math.min(quantity, existing.quantity));
      const refund = item.price * qty;
      const remaining = existing.quantity - qty;
      const nextInventory =
        remaining <= 0
          ? prev.inventory.filter((i) => i.itemId !== item.id)
          : prev.inventory.map((i) =>
              i.itemId === item.id ? { ...i, quantity: remaining } : i
            );
      const nextCustom =
        item.isCustom && remaining <= 0
          ? (prev.customEquipment || []).filter((c) => c.id !== item.id)
          : prev.customEquipment;
      return {
        ...prev,
        inventory: nextInventory,
        customEquipment: nextCustom,
        moneyBalance: prev.moneyBalance + refund,
        moneySpent: Math.max(0, prev.moneySpent - refund),
      };
    });
  };

  const openCustomItemModal = (item?: EquipmentItem) => {
    setModalError(null);
    const existing = item
      ? draft.inventory.find((i) => i.itemId === item.id)
      : undefined;
    setCustomItemModal({
      editingId: item?.id ?? null,
      name: item?.name ?? '',
      category:
        item?.category && item.category !== 'Armaduras'
          ? item.category
          : 'Equipamentos',
      price: String(item?.price ?? 0),
      weight: String(item?.weight ?? 1),
      quantity: String(existing?.quantity ?? 1),
      description: item?.description ?? '',
    });
  };

  const handleSaveCustomItem = () => {
    if (!customItemModal) return;
    const name = customItemModal.name.trim();
    if (!name) {
      setModalError('Informe o nome do item.');
      return;
    }
    const price = Math.max(0, Math.round(Number(customItemModal.price) || 0));
    const weight = Math.max(0, Number(customItemModal.weight) || 0);
    const quantity = Math.max(1, Math.round(Number(customItemModal.quantity) || 1));
    const total = price * quantity;
    const editingId = customItemModal.editingId;
    const oldItem = editingId
      ? (draft.customEquipment || []).find((c) => c.id === editingId)
      : undefined;
    const oldQty = editingId
      ? draft.inventory.find((i) => i.itemId === editingId)?.quantity ?? 0
      : 0;
    const diff = total - (oldItem ? oldItem.price * oldQty : 0);
    if (diff > draft.moneyBalance) {
      setModalError(
        `Saldo insuficiente: disponível $${draft.moneyBalance}, necessário $${diff}.`
      );
      return;
    }
    const description = customItemModal.description.trim();
    const savedItem: EquipmentItem = {
      ...(oldItem ?? {}),
      id: oldItem?.id ?? `custom-eq-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name,
      category: customItemModal.category,
      price,
      weight,
      description,
      summary: description || customItemModal.category,
      stats: oldItem?.stats ?? {},
      imageUrl: oldItem?.imageUrl,
      isCustom: true,
    };
    setDraft((prev) => {
      const nextCustom = oldItem
        ? (prev.customEquipment || []).map((c) =>
            c.id === savedItem.id ? savedItem : c
          )
        : [...(prev.customEquipment || []), savedItem];
      const nextInventory = oldItem
        ? prev.inventory.map((i) =>
            i.itemId === savedItem.id ? { ...i, quantity } : i
          )
        : [...prev.inventory, { itemId: savedItem.id, quantity }];
      return {
        ...prev,
        customEquipment: nextCustom,
        inventory: nextInventory,
        moneyBalance: prev.moneyBalance - diff,
        moneySpent: Math.max(0, prev.moneySpent + diff),
      };
    });
    setCustomItemModal(null);
    setModalError(null);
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
        if (usedTalentSlots > maxTalentsLimit) {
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
  }, [step, draft, usedAttrPoints, remainingAttrPoints, usedSkillPoints, maxTalentsLimit, usedTalentSlots]);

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
    if (!q) return effectiveAbilities;
    return effectiveAbilities.filter(
      (ab) =>
        ab.name.toLowerCase().includes(q) ||
        ab.description.toLowerCase().includes(q) ||
        (ab.discipline ?? '').toLowerCase().includes(q)
    );
  }, [effectiveAbilities, abilityQuery]);

  const filteredAbilitiesBySchool = useMemo(() => {
    if (domSchoolFilter === 'Todas') return filteredAbilities;
    return filteredAbilities.filter(
      (ab) => ab.category !== 'dom' || ab.discipline === domSchoolFilter
    );
  }, [filteredAbilities, domSchoolFilter]);

  const filteredSelectedTalents = useMemo(() => {
    const q = abilityQuery.trim().toLowerCase();
    if (!q) return draft.talents;
    return draft.talents.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        (t.discipline ?? '').toLowerCase().includes(q)
    );
  }, [draft.talents, abilityQuery]);

  const domDisciplines = useMemo(() => {
    const disciplines = new Set<string>();
    for (const ab of effectiveAbilities) {
      if (ab.category === 'dom' && ab.discipline) disciplines.add(ab.discipline);
    }
    return Array.from(disciplines).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [effectiveAbilities]);

  const filteredItems = useMemo(() => {
    const q = itemQuery.trim().toLowerCase();
    return storeItems.filter((item) => {
      if (itemCategory !== 'Todos' && item.category !== itemCategory) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [storeItems, itemCategory, itemQuery]);

  const carouselSpecialties = useMemo(
    () => effectiveAbilities.filter((ab) => ab.category === 'especialidade'),
    [effectiveAbilities]
  );

  const carouselDoms = useMemo(
    () => effectiveAbilities.filter((ab) => ab.category === 'dom'),
    [effectiveAbilities]
  );

  const orderedSkills = useMemo(
    () =>
      [...SKILL_DEFINITIONS].sort(
        (a, b) =>
          SKILL_ATTRIBUTE_ORDER.indexOf(a.attribute) -
          SKILL_ATTRIBUTE_ORDER.indexOf(b.attribute)
      ),
    []
  );

  const handleSaveDraft = async () => {
    if (!onSaveDraft) return;
    setDraftSaved(false);
    try {
      const saved = await onSaveDraft({
        ...draft,
        isNpc: allowNpcFlag && (initialIsNpc || Boolean(draft.isNpc)),
      });
      if (saved && typeof saved === 'object' && 'id' in saved && saved.id) {
        setDraft((prev) => ({ ...prev, id: saved.id }));
      }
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
        id: draft.id,
        status: 'complete',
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

  const renderAbilityCard = (ab: CatalogTalent, className?: string) => {
    const countOwned = draft.talents.filter(
      (t) => t.catalogId === ab.id || t.name === ab.name
    ).length;
    const maxStacks = ab.maxStacks ?? 1;
    const abSlotCost = Math.max(1, ab.slotCost ?? 1);
    const selected = countOwned > 0;
    const atLimit = usedTalentSlots + abSlotCost > maxTalentsLimit;
    const canAdd = !atLimit && countOwned < maxStacks;
    const alreadyMaxed = selected && countOwned >= maxStacks;

    return (
      <TalentHudCard
        key={ab.id}
        talent={ab}
        selectedCount={countOwned}
        disabled={!selected && !canAdd}
        alreadyMaxed={alreadyMaxed}
        className={className}
        onSelect={() => handleToggleAbility(ab)}
      />
    );
  };

  const renderSelectedCard = (t: AcquiredTalent, className?: string) => {
    const asCatalog: CatalogTalent = {
      id: t.catalogId ?? t.instanceId,
      name: t.name,
      category: t.category,
      discipline: t.discipline,
      costLabel: t.costLabel,
      minCost: t.minCost,
      maxCost: t.maxCost,
      description: t.description,
      slotCost: t.slotCost,
      isCustom: t.isCustom,
    };
    return (
      <TalentHudCard
        key={t.instanceId}
        talent={asCatalog}
        selectedCount={1}
        disabled={false}
        alreadyMaxed={false}
        className={className}
        selectedActionLabel="Remover"
        removeAriaLabel={`Remover ${t.name}`}
        onEdit={t.isCustom ? () => openCustomTalentModal(t) : undefined}
        onSelect={() => handleRemoveTalent(t.instanceId)}
      />
    );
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
    <div
      ref={rootRef}
      className="epifania-dark epi-atmos epi-min-h-dvh flex w-full justify-center overflow-x-clip p-0 text-zinc-100 sm:p-3 lg:items-center lg:overflow-hidden lg:p-4"
    >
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
                used={usedTalentSlots}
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
                used={usedTalentSlots}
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

                  <div className="epi-id-card flex w-full flex-col gap-4 rounded-xl border border-white/10 bg-white/[0.02] p-3 sm:flex-row sm:items-start">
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
                        className="epi-touch inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-stone-100 transition hover:bg-white/20"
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
                          className={`epi-touch rounded-md px-2.5 py-1 font-semibold transition ${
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
                          className={`epi-touch rounded-md px-2.5 py-1 font-semibold transition ${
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

                  <p className="epi-id-note w-full rounded-xl border border-white/10 bg-white/[0.025] px-3 py-2 text-[11px] text-stone-300">
                    Traços de personalidade (Orgulho, Fraqueza, Segredo Sombrio e Grande Sonho) podem ser preenchidos opcionalmente depois na aba{' '}
                    <strong className="text-white">Identidade</strong> da ficha principal.
                  </p>
                </div>
              )}

              {/* ETAPA 2 — ATRIBUTOS (RADAR OCTOGONAL + 14 PONTOS) */}
              {step === 2 && (
                <div className="epifania-scroll flex flex-col gap-1.5 pr-1 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
                  {attrAlert && (
                    <div
                      key={attrNonce}
                      role="alert"
                      aria-live="assertive"
                      data-qa="attribute-block-banner"
                      className="epi-shake epi-block-flash mb-1 flex shrink-0 flex-wrap items-start justify-between gap-3 rounded-xl border-2 border-rose-400/90 bg-[#2a0b12] px-3.5 py-3 text-xs text-rose-50 shadow-[0_14px_34px_-14px_rgba(244,63,94,0.78)]"
                    >
                      <div className="flex min-w-0 flex-1 basis-52 items-start gap-2.5">
                        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-rose-400/50 bg-rose-500/15 text-rose-200">
                          <Lock className="h-5 w-5" aria-hidden />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold leading-snug text-white">
                            Ação bloqueada: remova Especialidades/Dons antes de reduzir{' '}
                            {attrAlert.key} ({attrAlert.name}) (teto atual: {attrAlert.nextMax}).
                          </p>
                          <p className="mt-0.5 leading-relaxed text-rose-100/90">
                            Remova {attrAlert.excess}{' '}
                            {attrAlert.excess === 1
                              ? 'dom ou especialidade selecionado'
                              : 'dons ou especialidades selecionados'}{' '}
                            para liberar a redução (o novo valor permite até {attrAlert.nextMax} vaga(s)).
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setAttrAlert(null);
                            goToStep(4);
                          }}
                          className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#d99b38] px-3 py-2 text-xs font-bold text-[#0b0f0d] transition hover:bg-[#e5a93c]"
                        >
                          Ir para Especialidades e Dons
                        </button>
                        <button
                          type="button"
                          onClick={() => setAttrAlert(null)}
                          aria-label="Fechar aviso de bloqueio"
                          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-rose-300/40 text-rose-100 transition hover:bg-rose-500/20"
                        >
                          <X className="h-5 w-5" aria-hidden />
                        </button>
                      </div>
                    </div>
                  )}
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
                          key={`${def.key}:${attrShake === def.key ? attrNonce : 0}`}
                          title={def.description}
                          data-qa={`attribute-card-${def.key}`}
                          className={`rounded-xl border px-2.5 py-1.5 transition ${
                            attrShake === def.key
                              ? 'epi-shake epi-block-flash border-rose-400 bg-rose-950/40'
                              : isKey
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
                              className={`epi-touch inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[9px] font-semibold transition ${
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
                                className="epi-touch flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-stone-100 transition hover:bg-white/20 disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400 sm:h-6 sm:w-6"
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
                                className="epi-touch flex h-10 w-10 items-center justify-center rounded-lg bg-[#d99b38] font-bold text-[#0b0f0d] transition hover:bg-[#e5a93c] disabled:cursor-not-allowed disabled:border disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400 sm:h-6 sm:w-6"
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

              {/* ETAPA 3 — PERÍCIAS (15 oficiais em grid plano de 2 colunas) */}
              {step === 3 && (
                <div className="flex flex-col gap-2 lg:min-h-0 lg:flex-1">
                  <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5">
                    <p className="truncate text-[10.5px] text-stone-300">
                      15 perícias oficiais em ordem FOR → AGI → INT → PRE • máximo de 3 pontos por perícia.
                    </p>
                    <span
                      className={`rounded-lg border px-2.5 py-0.5 font-mono text-[11px] font-bold ${
                        remainingSkillPoints === 0
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                          : 'border-[#d99b38]/45 bg-[#d99b38]/15 text-[#f3cf88]'
                      }`}
                    >
                      {remainingSkillPoints} / {campaignConfig.STARTING_SKILL_POINTS} pts restantes
                    </span>
                  </div>

                  <div className="epifania-scroll pr-1 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
                    <div className="epi-stagger grid grid-cols-1 content-start gap-1.5 md:grid-cols-2">
                      {orderedSkills.map((sk) => {
                        const level = draft.skills[sk.id] ?? 0;
                        const totalPool = draft.attributes[sk.attribute] + level;
                        return (
                          <div
                            key={sk.id}
                            data-qa={`skill-card-${sk.id}`}
                            data-attribute={sk.attribute}
                            title={`${sk.name}: ${sk.specialty}`}
                            className={`epi-hover-card epi-hover-card--sm flex shrink-0 items-center justify-between gap-2 rounded-xl border px-3 py-1.5 ${
                              level > 0
                                ? 'border-[#d99b38]/50 bg-[#d99b38]/10'
                                : 'border-white/10 bg-white/[0.03]'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex min-w-0 items-center gap-1.5">
                                <span
                                  className={`shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-[0.1em] ${ATTRIBUTE_TAG_STYLES[sk.attribute]}`}
                                >
                                  {sk.attribute}
                                </span>
                                <p className="truncate text-[13px] font-semibold leading-tight text-white">
                                  {sk.name}
                                </p>
                              </div>
                              <p className="mt-1 truncate text-[11px] leading-tight text-stone-400">
                                Parada:{' '}
                                <span className="font-mono font-semibold text-[#e5c16c]">
                                  {totalPool}d6
                                </span>{' '}
                                • {sk.specialty}
                              </p>
                            </div>

                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                disabled={level <= 0}
                                onClick={() => handleChangeSkill(sk.id, -1)}
                                aria-label={`Reduzir ${sk.name}`}
                                className="epi-touch flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-stone-100 transition hover:bg-white/20 disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400 sm:h-7 sm:w-7"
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
                                className="epi-touch flex h-10 w-10 items-center justify-center rounded-lg bg-[#d99b38] font-bold text-[#0b0f0d] transition hover:bg-[#e5a93c] disabled:cursor-not-allowed disabled:border disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400 sm:h-7 sm:w-7"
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

              {/* ETAPA 4 — ESPECIALIDADES & DONS (abas Disponíveis | Selecionadas) */}
              {step === 4 && (() => {
                const isSelectedTab = abilityTab === 'selecionadas';
                const searchActive = abilityQuery.trim().length > 0;
                const expanded = abilityExpandedSection;
                const expandedAbilities = expanded
                  ? filteredAbilitiesBySchool.filter((ab) => ab.category === expanded)
                  : [];
                const expandedSubtitle =
                  expanded === 'dom'
                    ? DOM_CAROUSEL_SUBTITLE
                    : SPECIALTY_CAROUSEL_SUBTITLE;
                const expandedTitle =
                  expanded === 'dom' ? 'Dons' : 'Especialidades';

                const selectTab = (tab: 'disponiveis' | 'selecionadas') => {
                  setAbilityTab(tab);
                  setAbilityExpandedSection(null);
                  setAbilityQuery('');
                  setDomSchoolFilter('Todas');
                };

                const openSection = (section: 'especialidade' | 'dom') => {
                  setAbilityExpandedSection(section);
                  setAbilityQuery('');
                  if (section === 'dom') setDomSchoolFilter('Todas');
                };

                return (
                  <div className="flex flex-col gap-2 lg:min-h-0 lg:flex-1">
                    {/* Barra superior: tabs no padrão de Equipamentos + busca + custom */}
                    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
                      <div
                        className="flex rounded-full border border-white/15 bg-white/[0.04] p-0.5 text-[11px]"
                        role="tablist"
                        aria-label="Seções de especialidades e dons"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={!isSelectedTab}
                          data-qa="ability-tab-disponiveis"
                          onClick={() => selectTab('disponiveis')}
                          className={`epi-touch inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-semibold transition ${
                            !isSelectedTab
                              ? 'bg-[#d99b38] text-[#0b0f0d]'
                              : 'text-stone-200 hover:text-white'
                          }`}
                        >
                          <Star className="h-3.5 w-3.5" />
                          Disponíveis
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={isSelectedTab}
                          data-qa="ability-tab-selecionadas"
                          onClick={() => selectTab('selecionadas')}
                          className={`epi-touch inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-semibold transition ${
                            isSelectedTab
                              ? 'bg-[#d99b38] text-[#0b0f0d]'
                              : 'text-stone-200 hover:text-white'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                          Selecionadas
                          <span
                            data-qa="ability-selected-count"
                            className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                              isSelectedTab
                                ? 'bg-[#0b0f0d]/15 text-[#0b0f0d]'
                                : 'bg-white/10 text-[#e5c16c]'
                            }`}
                          >
                            {draft.talents.length}
                          </span>
                        </button>
                      </div>

                      <div className="flex flex-1 flex-wrap items-center justify-end gap-1.5">
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-2 top-1.5 h-3 w-3 text-stone-400" />
                          <input
                            type="text"
                            value={abilityQuery}
                            onChange={(e) => setAbilityQuery(e.target.value)}
                            placeholder="Buscar..."
                            aria-label="Buscar especialidade ou dom"
                            className="w-32 rounded-full border border-white/15 bg-white/[0.04] py-1 pl-7 pr-2 text-[11px] text-white placeholder:text-stone-500 focus:border-[#d99b38] focus:outline-none sm:w-36"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => openCustomTalentModal()}
                          className="inline-flex min-h-[28px] items-center gap-1 rounded-full border border-[#d99b38]/45 bg-[#d99b38]/10 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#f3cf88] transition hover:bg-[#d99b38]/20"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Adicionar dom personalizado
                        </button>
                      </div>
                    </div>

                    <div
                      className={`epifania-scroll pr-1 lg:min-h-0 lg:flex-1 ${
                        !isSelectedTab && !expanded && !searchActive
                          ? 'lg:flex lg:flex-col lg:overflow-hidden'
                          : 'lg:overflow-y-auto'
                      }`}
                    >
                      {isSelectedTab ? (
                        <div className="space-y-2 pb-1">
                          {filteredSelectedTalents.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] p-8 text-center text-xs text-stone-400">
                              {searchActive
                                ? 'Nenhuma especialidade ou dom selecionado corresponde à busca.'
                                : 'Nenhuma especialidade ou dom selecionado ainda. Acesse a aba Disponíveis para escolher.'}
                            </div>
                          ) : (
                            <>
                              <p className="text-[11px] text-stone-400">
                                {draft.talents.length}{' '}
                                {draft.talents.length === 1
                                  ? 'talento selecionado'
                                  : 'talentos selecionados'}{' '}
                                • {usedTalentSlots}/{maxTalentsLimit} vagas ocupadas
                              </p>
                              <div className="epi-stagger grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                                {filteredSelectedTalents.map((t) =>
                                  renderSelectedCard(t, 'w-full')
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      ) : expanded ? (
                        <div className="space-y-2 pb-1">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h2 className="font-editorial text-[20px] font-semibold leading-[24px] tracking-tight text-white">
                                {expandedTitle}
                              </h2>
                              <p
                                title={expandedSubtitle}
                                className="truncate text-[10.5px] leading-[13px] text-zinc-400"
                              >
                                {expandedSubtitle}
                              </p>
                            </div>
                            <button
                              type="button"
                              data-qa="ability-back"
                              onClick={() => {
                                setAbilityExpandedSection(null);
                                setAbilityQuery('');
                                setDomSchoolFilter('Todas');
                              }}
                              className="inline-flex min-h-[30px] shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-0.5 text-[10.5px] font-semibold text-zinc-300 transition hover:border-brass-400/50 hover:text-brass-300"
                            >
                              <ArrowLeft className="h-3 w-3" />
                              Voltar
                            </button>
                          </div>

                          {expanded === 'dom' && (
                            <div
                              role="group"
                              aria-label="Filtrar por escola de Dom"
                              className="epifania-no-scrollbar flex items-center gap-1 overflow-x-auto pb-0.5"
                            >
                              {['Todas', ...domDisciplines].map((school) => (
                                <button
                                  key={school}
                                  type="button"
                                  onClick={() => setDomSchoolFilter(school)}
                                  className={`shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold transition ${
                                    domSchoolFilter === school
                                      ? 'border-[#8b6bc7]/60 bg-[#8b6bc7]/20 text-[#e4d8ff]'
                                      : 'border-white/10 bg-white/[0.03] text-stone-300 hover:border-[#8b6bc7]/40 hover:text-white'
                                  }`}
                                >
                                  {school}
                                </button>
                              ))}
                            </div>
                          )}

                          {expandedAbilities.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] p-8 text-center text-xs text-stone-400">
                              Nenhum item encontrado nesta seção.
                            </div>
                          ) : (
                            <div className="epi-stagger grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                              {expandedAbilities.map((ab) =>
                                renderAbilityCard(ab, 'w-full')
                              )}
                            </div>
                          )}
                        </div>
                      ) : searchActive ? (
                        <div className="space-y-2 pb-1">
                          <p className="text-[11px] text-stone-400">
                            Resultados para{' '}
                            <span className="font-semibold text-white">
                              “{abilityQuery.trim()}”
                            </span>{' '}
                            • {filteredAbilities.length}{' '}
                            {filteredAbilities.length === 1 ? 'item' : 'itens'}
                          </p>
                          {filteredAbilities.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] p-8 text-center text-xs text-stone-400">
                              Nenhuma especialidade ou dom encontrado para “
                              {abilityQuery.trim()}”.
                            </div>
                          ) : (
                            <div className="epi-stagger grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                              {filteredAbilities.map((ab) =>
                                renderAbilityCard(ab, 'w-full')
                              )}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="flex min-h-0 flex-col gap-2 lg:flex-1">
                          <TalentHudSection
                            title="Especialidades"
                            subtitle={SPECIALTY_CAROUSEL_SUBTITLE}
                            ariaLabel="Especialidades"
                            onExpand={() => openSection('especialidade')}
                          >
                            {carouselSpecialties.map((ab) =>
                              renderAbilityCard(
                                ab,
                                'w-full lg:h-full'
                              )
                            )}
                          </TalentHudSection>

                          <TalentHudSection
                            title="Dons"
                            subtitle={DOM_CAROUSEL_SUBTITLE}
                            ariaLabel="Dons"
                            onExpand={() => openSection('dom')}
                          >
                            {carouselDoms.map((ab) =>
                              renderAbilityCard(
                                ab,
                                'w-full lg:h-full'
                              )
                            )}
                          </TalentHudSection>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* ETAPA 5 — EQUIPAMENTO INICIAL (Loja / Catálogo | Inventário em cards) */}
              {step === 5 && (
                <div className="flex flex-col gap-2.5 lg:min-h-0 lg:flex-1">
                  <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
                    <div
                      className="flex rounded-full border border-white/15 bg-white/[0.04] p-0.5 text-[11px]"
                      role="tablist"
                      aria-label="Seções de equipamento"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={equipmentTab === 'loja'}
                        data-qa="equip-tab-loja"
                        onClick={() => setEquipmentTab('loja')}
                        className={`epi-touch inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-semibold transition ${
                          equipmentTab === 'loja'
                            ? 'bg-[#d99b38] text-[#0b0f0d]'
                            : 'text-stone-200 hover:text-white'
                        }`}
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        Loja / Catálogo
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={equipmentTab === 'inventario'}
                        data-qa="equip-tab-inventario"
                        onClick={() => setEquipmentTab('inventario')}
                        className={`epi-touch inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-semibold transition ${
                          equipmentTab === 'inventario'
                            ? 'bg-[#d99b38] text-[#0b0f0d]'
                            : 'text-stone-200 hover:text-white'
                        }`}
                      >
                        <Backpack className="h-3.5 w-3.5" />
                        Inventário
                        <span
                          data-qa="equip-inventory-count"
                          className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                            equipmentTab === 'inventario'
                              ? 'bg-[#0b0f0d]/15 text-[#0b0f0d]'
                              : 'bg-white/10 text-[#e5c16c]'
                          }`}
                        >
                          {inventoryCount}
                        </span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2 font-mono text-[11px]">
                      <span className="rounded-full border border-[#d99b38]/40 bg-[#d99b38]/15 px-2.5 py-1 font-bold text-[#f3cf88]">
                        Saldo ${draft.moneyBalance}
                      </span>
                      <span
                        title={`Carga ${formatItemWeight(currentWeight)} de ${maxWeight}`}
                        className={`rounded-full border px-2.5 py-1 font-bold ${
                          currentWeight > maxWeight
                            ? 'border-rose-500/40 bg-rose-950/35 text-rose-200'
                            : 'border-white/15 bg-white/5 text-stone-200'
                        }`}
                      >
                        Carga {formatItemWeight(currentWeight)}/{maxWeight}
                      </span>
                    </div>
                  </div>

                  {equipmentTab === 'loja' ? (
                    <>
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-stone-400" />
                          <input
                            type="text"
                            value={itemQuery}
                            onChange={(e) => setItemQuery(e.target.value)}
                            placeholder="Buscar equipamento..."
                            aria-label="Buscar equipamento"
                            className="w-48 rounded-full border border-white/15 bg-white/[0.04] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-stone-500 focus:border-[#d99b38] focus:outline-none sm:w-56"
                          />
                        </div>
                        <select
                          value={itemCategory}
                          onChange={(e) =>
                            setItemCategory(e.target.value as 'Todos' | EquipmentCategory)
                          }
                          aria-label="Categoria de equipamento"
                          className="rounded-full border border-white/15 bg-[#0b0f0d] px-3 py-1.5 text-xs text-stone-100 focus:border-[#d99b38] focus:outline-none"
                        >
                          <option value="Todos">Todos os tipos</option>
                          <option value="Armas">Armas</option>
                          <option value="Equipamentos">Equipamentos</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => openCustomItemModal()}
                          className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-[#d99b38]/45 bg-[#d99b38]/10 px-3 py-1.5 text-[11px] font-semibold text-[#f3cf88] transition hover:bg-[#d99b38]/20"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Adicionar Novo Item
                        </button>
                      </div>

                      <div className="epifania-scroll pr-1 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
                        {filteredItems.length === 0 ? (
                          <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] p-8 text-center text-xs text-stone-400">
                            Nenhum item encontrado para os filtros atuais.
                          </div>
                        ) : (
                          <div className="epi-stagger grid grid-cols-1 content-start gap-3 pb-1 sm:grid-cols-2 xl:grid-cols-3">
                            {filteredItems.map((item) => {
                              const canAfford = draft.moneyBalance >= item.price;
                              const ownedQty =
                                draft.inventory.find((i) => i.itemId === item.id)?.quantity ?? 0;
                              const specs = formatEquipmentSpecs(item);
                              return (
                                <article
                                  key={item.id}
                                  data-qa={`store-item-${item.id}`}
                                  className="epi-hover-card epi-hover-card--sm flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#0f1512]"
                                >
                                  <ItemArtwork item={item} size="md" showPill />
                                  <div className="flex flex-1 flex-col p-3">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="truncate font-mono text-[9px] font-semibold uppercase tracking-wider text-brass-400">
                                        {item.category}
                                        {item.isCustom ? ' • Personalizado' : ''}
                                      </span>
                                      {ownedQty > 0 && (
                                        <span className="shrink-0 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[9px] font-bold text-emerald-200">
                                          {ownedQty}× no inventário
                                        </span>
                                      )}
                                    </div>
                                    <h3
                                      title={item.name}
                                      className="mt-0.5 truncate text-sm font-bold text-white"
                                    >
                                      {item.name}
                                    </h3>
                                    <p
                                      title={specs}
                                      className="mt-1 line-clamp-2 min-h-[32px] text-[11px] leading-snug text-stone-400"
                                    >
                                      {specs}
                                    </p>
                                    <div className="mt-2 flex items-center justify-between gap-2 font-mono text-[11px] text-stone-300">
                                      <span className="font-bold text-[#e5c16c]">${item.price}</span>
                                      <span>Peso {formatItemWeight(item.weight)}</span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleAddItem(item)}
                                      disabled={!canAfford}
                                      title={
                                        canAfford
                                          ? `Adicionar 1× por $${item.price}`
                                          : 'Saldo insuficiente'
                                      }
                                      className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#d99b38] px-3 py-1.5 text-[11px] font-bold text-[#0b0f0d] transition hover:bg-[#e5a93c] disabled:cursor-not-allowed disabled:border disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400"
                                    >
                                      <Plus className="h-3 w-3" />
                                      Adicionar
                                    </button>
                                  </div>
                                </article>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="flex min-h-0 flex-1 flex-col">
                      {inventoryRows.length === 0 ? (
                        <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-white/[0.02] p-8 text-center">
                          <Backpack className="mb-2 h-7 w-7 text-stone-400" />
                          <p className="text-sm font-semibold text-white">
                            Inventário vazio
                          </p>
                          <p className="mt-1 max-w-sm text-xs text-stone-400">
                            Adquira armas e equipamentos na Loja / Catálogo para vê-los aqui.
                          </p>
                          <button
                            type="button"
                            onClick={() => setEquipmentTab('loja')}
                            className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#d99b38] px-4 py-2 text-xs font-semibold text-[#0b0f0d] transition hover:bg-[#e5a93c]"
                          >
                            <ShoppingBag className="h-3.5 w-3.5" />
                            Ir para a Loja / Catálogo
                          </button>
                        </div>
                      ) : (
                        <div className="epifania-scroll pr-1 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
                          <div
                            data-qa="inventory-list"
                            className="epi-stagger grid grid-cols-1 content-start gap-3 pb-1 sm:grid-cols-2 xl:grid-cols-3"
                          >
                            {inventoryRows.map(({ entry, item }) => {
                              const specs = formatEquipmentSpecs(item);
                              const canBuyMore = draft.moneyBalance >= item.price;
                              return (
                                <article
                                  key={item.id}
                                  data-qa={`inventory-item-${item.id}`}
                                  className="epi-hover-card epi-hover-card--sm flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#0f1512]"
                                >
                                  <ItemArtwork item={item} size="md" showPill />
                                  <div className="flex flex-1 flex-col p-3">
                                    <span className="truncate font-mono text-[9px] font-semibold uppercase tracking-wider text-brass-400">
                                      {item.category}
                                      {item.isCustom ? ' • Personalizado' : ''}
                                    </span>
                                    <h3
                                      title={item.name}
                                      className="mt-0.5 truncate text-sm font-bold text-white"
                                    >
                                      {item.name}
                                    </h3>
                                    <p
                                      title={specs}
                                      className="mt-1 line-clamp-2 min-h-[32px] text-[11px] leading-snug text-stone-400"
                                    >
                                      {specs}
                                    </p>
                                    <p className="mt-1.5 font-mono text-[10px] font-semibold text-stone-300">
                                      Qtd: {entry.quantity} • Peso:{' '}
                                      {formatItemWeight(item.weight * entry.quantity)} • $
                                      {item.price * entry.quantity}
                                    </p>
                                    <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-white/10 pt-2">
                                      <div className="flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveItemUnit(item, 1)}
                                          aria-label={`Remover ${item.name} do inventário`}
                                          title={`Vender 1 unidade (+$${item.price})`}
                                          className="flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-white/5 text-stone-200 transition hover:border-rose-400/50 hover:bg-rose-500/20"
                                        >
                                          <Minus className="h-3 w-3" />
                                        </button>
                                        <span className="w-6 text-center font-mono text-xs font-bold text-white">
                                          {entry.quantity}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => handleAddItem(item)}
                                          disabled={!canBuyMore}
                                          aria-label={`Comprar mais 1 unidade de ${item.name}`}
                                          title={
                                            canBuyMore
                                              ? `Adicionar 1 unidade (-$${item.price})`
                                              : 'Saldo insuficiente'
                                          }
                                          className="flex h-7 w-7 items-center justify-center rounded-md border border-[#d99b38]/35 bg-[#d99b38]/15 text-[#f3cf88] transition hover:bg-[#d99b38]/25 disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-500"
                                        >
                                          <Plus className="h-3 w-3" />
                                        </button>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveItemUnit(item, entry.quantity)}
                                        title={`Vender tudo e devolver $${item.price * entry.quantity} ao saldo`}
                                        className="inline-flex items-center gap-1 rounded-md border border-rose-400/35 bg-rose-500/10 px-2.5 py-1 text-[10px] font-semibold text-rose-200 transition hover:bg-rose-500/20"
                                      >
                                        <Trash2 className="h-3 w-3" />
                                        Vender (+${item.price * entry.quantity})
                                      </button>
                                    </div>
                                  </div>
                                </article>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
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
                  title="Guardar rascunho apenas neste navegador (localStorage)"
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

      {customTalentModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="custom-talent-title"
          className="fixed inset-0 z-[140] flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4"
          onClick={() => {
            setCustomTalentModal(null);
            setModalError(null);
          }}
        >
          <div
            className="w-full max-w-lg rounded-t-2xl border border-[#d99b38]/40 bg-[#0d1411] p-4 text-zinc-100 shadow-2xl sm:rounded-2xl sm:p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 id="custom-talent-title" className="font-editorial text-xl font-semibold text-white">
                  {customTalentModal.editingId
                    ? 'Editar dom personalizado'
                    : 'Adicionar dom personalizado'}
                </h2>
                <p className="mt-0.5 text-xs text-stone-400">
                  Salvo apenas na ficha deste investigador, sem alterar o catálogo global.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCustomTalentModal(null);
                  setModalError(null);
                }}
                aria-label="Fechar"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/15 text-stone-200 transition hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label htmlFor="custom-talent-name" className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-300">
                  Nome *
                </label>
                <input
                  id="custom-talent-name"
                  type="text"
                  value={customTalentModal.name}
                  onChange={(e) =>
                    setCustomTalentModal((prev) =>
                      prev ? { ...prev, name: e.target.value } : prev
                    )
                  }
                  placeholder="Ex.: Sensibilidade Espectral"
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder:text-stone-500 focus:border-[#d99b38] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="custom-talent-type" className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-300">
                    Tipo
                  </label>
                  <select
                    id="custom-talent-type"
                    value={customTalentModal.category}
                    onChange={(e) =>
                      setCustomTalentModal((prev) =>
                        prev
                          ? {
                              ...prev,
                              category: e.target.value === 'dom' ? 'dom' : 'especialidade',
                            }
                          : prev
                      )
                    }
                    className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#0b0f0d] px-3 py-2.5 text-sm text-white focus:border-[#d99b38] focus:outline-none"
                  >
                    <option value="especialidade">Especialidade</option>
                    <option value="dom">Dom</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="custom-talent-slot" className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-300">
                    Custo de vaga
                  </label>
                  <input
                    id="custom-talent-slot"
                    type="number"
                    min={1}
                    max={Math.max(1, maxTalentsLimit)}
                    value={customTalentModal.slotCost}
                    onChange={(e) =>
                      setCustomTalentModal((prev) =>
                        prev ? { ...prev, slotCost: e.target.value } : prev
                      )
                    }
                    className="mt-1.5 w-full rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white focus:border-[#d99b38] focus:outline-none"
                  />
                </div>
              </div>
              {customTalentModal.category === 'dom' && (
                <div>
                  <label htmlFor="custom-talent-stress" className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-300">
                    Custo fixo de Estresse
                  </label>
                  <input
                    id="custom-talent-stress"
                    type="number"
                    min={1}
                    max={3}
                    value={customTalentModal.stressCost}
                    onChange={(e) =>
                      setCustomTalentModal((prev) =>
                        prev ? { ...prev, stressCost: e.target.value } : prev
                      )
                    }
                    className="mt-1.5 w-full rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white focus:border-[#d99b38] focus:outline-none"
                  />
                  <p className="mt-1 text-[10px] text-stone-400">
                    Valor fixo por uso, de 1 a 3 de Estresse.
                  </p>
                </div>
              )}
              <div>
                <label htmlFor="custom-talent-desc" className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-300">
                  Descrição
                </label>
                <textarea
                  id="custom-talent-desc"
                  rows={3}
                  value={customTalentModal.description}
                  onChange={(e) =>
                    setCustomTalentModal((prev) =>
                      prev ? { ...prev, description: e.target.value } : prev
                    )
                  }
                  placeholder="Explique o efeito narrativo e as regras combinadas com o Mestre."
                  className="mt-1.5 w-full resize-none rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2.5 text-xs leading-relaxed text-white placeholder:text-stone-500 focus:border-[#d99b38] focus:outline-none"
                />
              </div>
              {modalError && (
                <p role="alert" className="rounded-lg border border-rose-400/50 bg-rose-950/50 px-3 py-2 text-xs font-medium text-rose-100">
                  {modalError}
                </p>
              )}
            </div>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setCustomTalentModal(null);
                  setModalError(null);
                }}
                className="inline-flex min-h-[44px] items-center rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-stone-100 hover:bg-white/10"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveCustomTalent}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#d99b38] px-4 py-2 text-xs font-bold text-[#0b0f0d] hover:bg-[#e5a93c]"
              >
                <Check className="h-4 w-4" />
                Salvar dom
              </button>
            </div>
          </div>
        </div>
      )}

      {customItemModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="custom-item-title"
          className="fixed inset-0 z-[140] flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4"
          onClick={() => {
            setCustomItemModal(null);
            setModalError(null);
          }}
        >
          <div
            className="w-full max-w-lg rounded-t-2xl border border-[#d99b38]/40 bg-[#0d1411] p-4 text-zinc-100 shadow-2xl sm:rounded-2xl sm:p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 id="custom-item-title" className="font-editorial text-xl font-semibold text-white">
                  {customItemModal.editingId
                    ? 'Editar item personalizado'
                    : 'Adicionar item personalizado'}
                </h2>
                <p className="mt-0.5 text-xs text-stone-400">
                  Fica no inventário deste investigador, sem alterar o catálogo global.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCustomItemModal(null);
                  setModalError(null);
                }}
                aria-label="Fechar"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/15 text-stone-200 transition hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label htmlFor="custom-item-name" className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-300">
                  Nome *
                </label>
                <input
                  id="custom-item-name"
                  type="text"
                  value={customItemModal.name}
                  onChange={(e) =>
                    setCustomItemModal((prev) =>
                      prev ? { ...prev, name: e.target.value } : prev
                    )
                  }
                  placeholder="Ex.: Lanterna de querosene"
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder:text-stone-500 focus:border-[#d99b38] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="custom-item-category" className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-300">
                    Categoria
                  </label>
                  <select
                    id="custom-item-category"
                    value={customItemModal.category}
                    onChange={(e) =>
                      setCustomItemModal((prev) =>
                        prev
                          ? { ...prev, category: e.target.value as EquipmentCategory }
                          : prev
                      )
                    }
                    className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#0b0f0d] px-3 py-2.5 text-sm text-white focus:border-[#d99b38] focus:outline-none"
                  >
                    <option value="Armas">Armas</option>
                    <option value="Equipamentos">Equipamentos</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="custom-item-price" className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-300">
                    Preço ($, 0 para item pessoal)
                  </label>
                  <input
                    id="custom-item-price"
                    type="number"
                    min={0}
                    value={customItemModal.price}
                    onChange={(e) =>
                      setCustomItemModal((prev) =>
                        prev ? { ...prev, price: e.target.value } : prev
                      )
                    }
                    className="mt-1.5 w-full rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white focus:border-[#d99b38] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="custom-item-weight" className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-300">
                    Peso / Carga (kg)
                  </label>
                  <input
                    id="custom-item-weight"
                    type="number"
                    min={0}
                    step="0.1"
                    value={customItemModal.weight}
                    onChange={(e) =>
                      setCustomItemModal((prev) =>
                        prev ? { ...prev, weight: e.target.value } : prev
                      )
                    }
                    className="mt-1.5 w-full rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white focus:border-[#d99b38] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="custom-item-qty" className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-300">
                    Quantidade
                  </label>
                  <input
                    id="custom-item-qty"
                    type="number"
                    min={1}
                    value={customItemModal.quantity}
                    onChange={(e) =>
                      setCustomItemModal((prev) =>
                        prev ? { ...prev, quantity: e.target.value } : prev
                      )
                    }
                    className="mt-1.5 w-full rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white focus:border-[#d99b38] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="custom-item-desc" className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-300">
                  Descrição / Notas
                </label>
                <textarea
                  id="custom-item-desc"
                  rows={3}
                  value={customItemModal.description}
                  onChange={(e) =>
                    setCustomItemModal((prev) =>
                      prev ? { ...prev, description: e.target.value } : prev
                    )
                  }
                  placeholder="Detalhes, procedência ou observações de jogo."
                  className="mt-1.5 w-full resize-none rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2.5 text-xs leading-relaxed text-white placeholder:text-stone-500 focus:border-[#d99b38] focus:outline-none"
                />
              </div>
              {modalError && (
                <p role="alert" className="rounded-lg border border-rose-400/50 bg-rose-950/50 px-3 py-2 text-xs font-medium text-rose-100">
                  {modalError}
                </p>
              )}
            </div>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setCustomItemModal(null);
                  setModalError(null);
                }}
                className="inline-flex min-h-[44px] items-center rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-stone-100 hover:bg-white/10"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveCustomItem}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#d99b38] px-4 py-2 text-xs font-bold text-[#0b0f0d] hover:bg-[#e5a93c]"
              >
                <Check className="h-4 w-4" />
                Salvar item
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
