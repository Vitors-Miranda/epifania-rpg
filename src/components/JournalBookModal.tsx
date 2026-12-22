import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Clock,
  Flame,
  Heart,
  HelpCircle,
  IdCard,
  LayoutGrid,
  MapPin,
  Minus,
  Package,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Swords,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  ATTRIBUTE_DEFINITIONS,
  SKILL_DEFINITIONS,
  type AttributeKey,
} from '../config/campaignConfig';
import { EQUIPMENT_CATALOG } from '../data/equipmentCatalog';
import type {
  AcquiredTalent,
  CharacterSheetState,
  CurrentSessionState,
  EquipmentItem,
  RollRequest,
} from '../types/character';
import {
  calculateDerivedMaximums,
  getFullName,
  getInitials,
  getMaxTalentsLimit,
  isWeaponMelee,
  parseArmorRating,
  parseEquipmentBonus,
  sumSkillPoints,
} from '../utils/yzeCalculations';
import { FieldNotebook } from './FieldNotebook';

type BookmarkId = 'dossie' | 'anotacoes';
export type JournalInitialBookmark = 'ficha' | 'inventario' | 'anotacoes';

interface JournalBookModalProps {
  open: boolean;
  initialBookmark: JournalInitialBookmark;
  onClose: () => void;
  sheet: CharacterSheetState;
  catalogItems: EquipmentItem[];
  noteContent: string;
  isSavingNote: boolean;
  isNoteDirty: boolean;
  noteSavedAt: string | null;
  onChangeNote: (content: string) => void;
  onSaveNoteNow: () => void;
  /** Fecha o livro e abre o modal 3D com a parada montada. */
  onRollRequest: (request: RollRequest) => void;
  onChangeCurrent: (field: keyof CurrentSessionState, delta: number) => void;
  onInvokeDomWithStress: (talent: AcquiredTalent, stressCost: number) => void;
  onToggleEquipped: (itemId: string) => void;
  onRemoveItem: (itemId: string) => void;
  onAdjustQuantity: (item: EquipmentItem, delta: number) => void;
}

const CLUE_KINDS = [
  { key: 'PISTA', label: 'Pistas', icon: Search, tone: 'text-[#7a4b1e]' },
  { key: 'SUSPEITO', label: 'Suspeitos', icon: User, tone: 'text-[#7a3a2e]' },
  { key: 'LOCAL', label: 'Locais', icon: MapPin, tone: 'text-[#2f5a4a]' },
  { key: 'DÚVIDA', label: 'Dúvidas', icon: HelpCircle, tone: 'text-[#4a4460]' },
] as const;
type ClueKey = (typeof CLUE_KINDS)[number]['key'];

function parseClues(content: string): Record<ClueKey, string[]> {
  const groups: Record<ClueKey, string[]> = {
    PISTA: [],
    SUSPEITO: [],
    LOCAL: [],
    'DÚVIDA': [],
  };
  content.split(/\r?\n/).forEach((raw) => {
    const line = raw.trim();
    const match = /^[•\-–]\s*(PISTA|SUSPEITO|LOCAL|DÚVIDA)\s*:\s*(.*)$/i.exec(line);
    if (!match) return;
    const key = match[1].toUpperCase() as ClueKey;
    const text = match[2].trim();
    groups[key].push(text || '—');
  });
  return groups;
}

const PageLabel: React.FC<{ children: React.ReactNode; count?: string }> = ({
  children,
  count,
}) => (
  <div className="mb-2 flex items-center justify-between gap-2 border-b border-[#b9a57e]/70 pb-1">
    <h3 className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-[#7a4b1e]">
      {children}
    </h3>
    {count && (
      <span className="rounded-full border border-[#b9a57e] bg-[#f2e9d5]/80 px-2 py-0.5 font-mono text-[9px] font-bold tabular-nums text-[#5a452a]">
        {count}
      </span>
    )}
  </div>
);

/**
 * Modal central em formato de livro aberto (duas páginas): couro verde-escuro
 * com costura, miolo em pergaminho fosco e marca-páginas verticais animados.
 * Marca-página 1 = Dossiê (ficha + inventário); 2 = Anotações (caderneta).
 */
export const JournalBookModal: React.FC<JournalBookModalProps> = ({
  open,
  initialBookmark,
  onClose,
  sheet,
  catalogItems,
  noteContent,
  isSavingNote,
  isNoteDirty,
  noteSavedAt,
  onChangeNote,
  onSaveNoteNow,
  onRollRequest,
  onChangeCurrent,
  onInvokeDomWithStress,
  onToggleEquipped,
  onRemoveItem,
  onAdjustQuantity,
}) => {
  const reduced = useReducedMotion();
  const [bookmark, setBookmark] = useState<BookmarkId>(
    initialBookmark === 'anotacoes' ? 'anotacoes' : 'dossie'
  );

  // Reposiciona o livro ao abrir pelo dock (Ficha / Inventário / Anotações)
  useEffect(() => {
    if (!open) return;
    setBookmark(initialBookmark === 'anotacoes' ? 'anotacoes' : 'dossie');
  }, [open, initialBookmark]);

  // Fechar com Esc
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const derived = useMemo(
    () => calculateDerivedMaximums(sheet.attributes),
    [sheet.attributes]
  );
  const fullName = getFullName(
    sheet.identity.firstName,
    sheet.identity.lastName
  );
  const initials = getInitials(
    sheet.identity.firstName,
    sheet.identity.lastName
  );
  const maxTalentsLimit = useMemo(
    () => getMaxTalentsLimit(sheet.attributes),
    [sheet.attributes]
  );
  const usedSkillPoints = useMemo(
    () => sumSkillPoints(sheet.skills),
    [sheet.skills]
  );

  const allEquipment = useMemo(() => {
    const base = catalogItems.length > 0 ? catalogItems : EQUIPMENT_CATALOG;
    const map = new Map<string, EquipmentItem>();
    for (const item of base) map.set(item.id, item);
    for (const item of sheet.customEquipment ?? []) map.set(item.id, item);
    return Array.from(map.values());
  }, [catalogItems, sheet.customEquipment]);

  const inventoryRows = useMemo(() => {
    const byId = new Map(allEquipment.map((item) => [item.id, item]));
    return (sheet.inventory ?? [])
      .map((entry) => {
        const item = byId.get(entry.itemId);
        return item ? { entry, item } : null;
      })
      .filter(
        (pair): pair is { entry: (typeof sheet.inventory)[number]; item: EquipmentItem } =>
          pair !== null
      );
  }, [allEquipment, sheet.inventory]);

  const totalItems = inventoryRows.reduce(
    (sum, row) => sum + row.entry.quantity,
    0
  );
  const totalWeight = inventoryRows.reduce(
    (sum, row) => sum + row.item.weight * row.entry.quantity,
    0
  );
  const capacity = sheet.attributes.FOR * 2;

  const investedSkills = SKILL_DEFINITIONS.filter(
    (skill) => (sheet.skills[skill.id] ?? 0) > 0
  );

  const clueGroups = useMemo(() => parseClues(noteContent), [noteContent]);
  const totalClues = CLUE_KINDS.reduce(
    (sum, kind) => sum + clueGroups[kind.key].length,
    0
  );

  /* ------------------------------ Rolagens ------------------------------ */

  const requestAttributeRoll = (key: AttributeKey) => {
    const def = ATTRIBUTE_DEFINITIONS.find((d) => d.key === key);
    onRollRequest({
      id: `attr-${key}-${Date.now()}`,
      label: `Atributo: ${def?.name ?? key}`,
      sourceType: 'attribute',
      attributeKey: key,
      baseDice: sheet.attributes[key],
      equipmentDice: 0,
      allowPush: true,
    });
  };

  const requestSkillRoll = (skillId: string) => {
    const def = SKILL_DEFINITIONS.find((s) => s.id === skillId);
    if (!def) return;
    const level = sheet.skills[skillId] ?? 0;
    onRollRequest({
      id: `skill-${skillId}-${Date.now()}`,
      label: `${def.name} (${def.attribute} + Nv.${level})`,
      sourceType: 'skill',
      attributeKey: def.attribute,
      skillId,
      baseDice: sheet.attributes[def.attribute] + level,
      equipmentDice: 0,
      allowPush: true,
    });
  };

  const requestDomRoll = (talent: AcquiredTalent) => {
    const potency = talent.selectedPotency || talent.minCost || 1;
    onInvokeDomWithStress(talent, potency);
    onRollRequest({
      id: `dom-${talent.instanceId}-${Date.now()}`,
      label: `${talent.name} (+${potency} Estresse)`,
      sourceType: 'dom',
      attributeKey: 'INT',
      skillId: 'occult',
      baseDice: sheet.attributes.INT + (sheet.skills.occult ?? 0),
      equipmentDice: 0,
      allowPush: false,
      autoRoll: true,
      isDomInvocation: true,
      stressSpent: potency,
    });
  };

  const requestWeaponRoll = (item: EquipmentItem) => {
    const melee = isWeaponMelee(item);
    const attrKey: AttributeKey = melee ? 'FOR' : 'AGI';
    const skillId = melee ? 'brawl' : 'marksmanship';
    onRollRequest({
      id: `wpn-${item.id}-${Date.now()}`,
      label: `Ataque: ${item.name}`,
      sourceType: 'weapon',
      attributeKey: attrKey,
      skillId,
      baseDice: sheet.attributes[attrKey] + (sheet.skills[skillId] ?? 0),
      equipmentDice: parseEquipmentBonus(item.stats?.bonus),
      allowPush: true,
    });
  };

  const filterClass =
    sheet.identity.portraitFilter === 'bw'
      ? 'grayscale contrast-125'
      : 'sepia-[0.7] contrast-110';

  if (typeof document === 'undefined') return null;

  /* ------------------------------ Páginas ------------------------------ */

  const vitalCards: Array<{
    field: keyof CurrentSessionState;
    label: string;
    value: string;
    icon: React.ComponentType<{ className?: string }>;
    tone: string;
  }> = [
    {
      field: 'health',
      label: 'Vida',
      value: `${sheet.current.health}/${derived.maxHealth}`,
      icon: Heart,
      tone: 'text-[#8d2f2f]',
    },
    {
      field: 'stress',
      label: 'Estresse',
      value: `${sheet.current.stress}/${derived.maxStress}`,
      icon: AlertTriangle,
      tone: 'text-[#94621a]',
    },
    {
      field: 'sanity',
      label: 'Sanidade',
      value: `${sheet.current.sanity}/${derived.maxSanity}`,
      icon: ShieldAlert,
      tone: 'text-[#2f5a6b]',
    },
  ];

  const dossierLeft = (
    <div className="space-y-4">
      {/* Retrato + identidade */}
      <div className="flex items-start gap-3">
        <div className="relative h-[88px] w-[70px] shrink-0 overflow-hidden rounded-md border border-[#9a6f26]/60 bg-[#d9c9a6] p-0.5 shadow-[0_2px_10px_rgba(60,42,16,0.35)]">
          {sheet.identity.portraitUrl ? (
            <img
              src={sheet.identity.portraitUrl}
              alt={fullName}
              className={`h-full w-full rounded-[3px] object-cover object-top ${filterClass}`}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center rounded-[3px] bg-[#e7dcc3] font-editorial text-2xl font-bold text-[#7a4b1e]">
              {initials || 'AG'}
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[9px] font-bold uppercase tracking-[0.24em] text-[#8a5a22]">
            Dossiê do investigador • Agência Argus
          </p>
          <h2 className="mt-0.5 truncate font-editorial text-2xl font-semibold leading-tight text-[#221910]">
            {fullName}
          </h2>
          <p className="truncate text-xs text-[#6b5a44]">
            {sheet.identity.archetype || 'Investigador de Campo'}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[9px] font-bold uppercase tracking-wide">
            <span className="rounded-full border border-[#9a6f26]/50 bg-[#f2e9d5] px-2 py-0.5 text-[#7a4b1e]">
              Chave {sheet.keyAttribute}
            </span>
            {sheet.isNpc && (
              <span className="rounded-full border border-[#7a3a2e]/40 bg-[#f2e9d5] px-2 py-0.5 text-[#5c2c22]">
                NPC
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Atributos clicáveis */}
      <div>
        <PageLabel count="clique p/ rolar">Atributos</PageLabel>
        <div className="grid grid-cols-4 gap-1.5">
          {ATTRIBUTE_DEFINITIONS.map((def) => {
            const isKey = sheet.keyAttribute === def.key;
            return (
              <button
                key={def.key}
                type="button"
                onClick={() => requestAttributeRoll(def.key)}
                title={`Rolar ${def.name} (${sheet.attributes[def.key]}d6)`}
                className={`relative rounded-lg border px-2 py-1.5 text-center transition active:scale-[0.97] ${
                  isKey
                    ? 'border-[#9a6f26] bg-[#ead9b3] ring-1 ring-[#9a6f26]/30'
                    : 'border-[#b9a57e]/80 bg-[#f2e9d5]/65 hover:border-[#9a6f26] hover:bg-[#f8f1e0]'
                }`}
              >
                {isKey && (
                  <span
                    aria-hidden
                    className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[#9a6f26]"
                  />
                )}
                <span className="block font-mono text-[9px] font-bold uppercase tracking-wider text-[#7a6a52]">
                  {def.key}
                </span>
                <span className="block font-mono text-xl font-bold leading-none tabular-nums text-[#221910]">
                  {sheet.attributes[def.key]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Estado vital compacto */}
      <div>
        <PageLabel>Estado Vital</PageLabel>
        <div className="grid grid-cols-3 gap-1.5">
          {vitalCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.field}
                className="rounded-lg border border-[#b9a57e]/80 bg-[#f2e9d5]/55 px-1.5 py-1.5 text-center"
              >
                <div
                  className={`flex items-center justify-center gap-1 font-mono text-[8px] font-bold uppercase tracking-wide ${card.tone}`}
                >
                  <Icon className="h-2.5 w-2.5" />
                  {card.label}
                </div>
                <p className="my-0.5 font-mono text-sm font-bold tabular-nums text-[#221910]">
                  {card.value}
                </p>
                <div className="flex justify-center gap-1">
                  <button
                    type="button"
                    onClick={() => onChangeCurrent(card.field, -1)}
                    aria-label={`Reduzir ${card.label}`}
                    className="flex h-5 w-6 items-center justify-center rounded-md border border-[#b9a57e] bg-[#f8f1e0] text-[#4a3a26] transition hover:border-[#9a6f26] active:scale-95"
                  >
                    <Minus className="h-2.5 w-2.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeCurrent(card.field, 1)}
                    aria-label={`Aumentar ${card.label}`}
                    className="flex h-5 w-6 items-center justify-center rounded-md border border-[#b9a57e] bg-[#f8f1e0] text-[#4a3a26] transition hover:border-[#9a6f26] active:scale-95"
                  >
                    <Plus className="h-2.5 w-2.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Especialidades & Dons */}
      <div>
        <PageLabel count={`${sheet.talents.length}/${maxTalentsLimit}`}>
          Especialidades &amp; Dons
        </PageLabel>
        {sheet.talents.length === 0 ? (
          <p className="rounded-lg border border-dashed border-[#b9a57e] bg-[#f2e9d5]/40 px-3 py-2.5 text-center text-[11px] text-[#7a6a52]">
            Nenhuma especialidade ou dom adquirido.
          </p>
        ) : (
          <div className="space-y-1.5">
            {sheet.talents.map((talent) => {
              const isDom = talent.category === 'dom';
              return (
                <div
                  key={talent.instanceId}
                  title={talent.description}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                    isDom
                      ? 'border-[#9a6f26]/55 bg-[#ead9b3]/60'
                      : 'border-[#b9a57e]/70 bg-[#f2e9d5]/50'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate text-xs font-semibold text-[#221910]">
                      {isDom ? (
                        <Flame className="h-3 w-3 shrink-0 text-[#9a4b1e]" />
                      ) : (
                        <Sparkles className="h-3 w-3 shrink-0 text-[#7a4b1e]" />
                      )}
                      <span className="truncate">{talent.name}</span>
                    </p>
                    <p className="truncate font-mono text-[9px] text-[#7a6a52]">
                      {isDom
                        ? `Dom • ${talent.costLabel || `${talent.minCost}–${talent.maxCost} Estresse`}`
                        : talent.description}
                    </p>
                  </div>
                  {isDom && (
                    <button
                      type="button"
                      onClick={() => requestDomRoll(talent)}
                      data-hud-click="click"
                      title="Invoca o dom: soma Estresse e rola Intelecto + Ocultismo"
                      className="shrink-0 rounded-full bg-[#132a21] px-2.5 py-1 font-mono text-[9px] font-bold text-[#f1e4c6] transition hover:bg-[#1b3a2e]"
                    >
                      Invocar (+{talent.selectedPotency || talent.minCost || 1})
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  const dossierRight = (
    <div className="space-y-5">
      {/* Perícias clicáveis */}
      <div>
        <PageLabel count={`${usedSkillPoints}/10 pts`}>Perícias</PageLabel>
        {investedSkills.length === 0 ? (
          <p className="rounded-lg border border-dashed border-[#b9a57e] bg-[#f2e9d5]/40 px-3 py-2.5 text-center text-[11px] text-[#7a6a52]">
            Nenhuma perícia com pontos investidos.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 md:grid-cols-1">
            {investedSkills.map((skill) => {
              const level = sheet.skills[skill.id] ?? 0;
              const total =
                sheet.attributes[skill.attribute] + level;
              return (
                <button
                  key={skill.id}
                  type="button"
                  onClick={() => requestSkillRoll(skill.id)}
                  title={`Rolar ${skill.name}: ${skill.attribute} ${sheet.attributes[skill.attribute]} + Nív. ${level} = ${total}d6`}
                  className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#b9a57e]/75 bg-[#f2e9d5]/55 px-2.5 py-1.5 text-left transition hover:border-[#9a6f26] hover:bg-[#f8f1e0] active:scale-[0.99]"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="flex h-6 w-8 shrink-0 items-center justify-center rounded-md border border-[#b9a57e] bg-[#f8f1e0] font-mono text-[9px] font-bold text-[#5a452a]">
                      {skill.attribute}
                    </span>
                    <span className="truncate text-xs font-semibold text-[#221910]">
                      {skill.name}{' '}
                      <span className="font-mono text-[9px] font-normal text-[#7a6a52]">
                        ({skill.attribute} + {level})
                      </span>
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full bg-[#132a21] px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums text-[#f1e4c6]">
                    {total}d6
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Inventário / Equipamento */}
      <div>
        <PageLabel count={`${totalItems} itens • carga ${totalWeight.toFixed(1).replace(/\.0$/, '')}/${capacity}`}>
          Inventário / Equipamento
        </PageLabel>
        {inventoryRows.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#b9a57e] bg-[#f2e9d5]/40 px-3 py-4 text-center">
            <Package className="mx-auto mb-1 h-5 w-5 text-[#9a8a70]" />
            <p className="text-[11px] font-semibold text-[#5a452a]">
              Inventário vazio
            </p>
            <p className="mt-0.5 text-[10px] leading-relaxed text-[#7a6a52]">
              Itens enviados pelo Mestre entram aqui ao aceitar a pendência.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {inventoryRows.map(({ entry, item }) => {
              const isEquipped = Boolean(entry.equipped);
              const isArmor = item.category === 'Armaduras';
              const armorRating = isArmor
                ? sheet.armorRatings[item.id] ??
                  parseArmorRating(item.stats?.armor)
                : null;
              return (
                <div
                  key={entry.itemId}
                  className={`rounded-lg border p-2 ${
                    isEquipped
                      ? 'border-[#9a6f26] bg-[#f2e9d5]/75 ring-1 ring-[#9a6f26]/20'
                      : 'border-[#b9a57e]/70 bg-[#f2e9d5]/45'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#221910]">
                        {item.name}
                        <span className="ml-1 font-mono text-[10px] font-bold text-[#7a4b1e]">
                          ×{entry.quantity}
                        </span>
                      </p>
                      <p className="truncate font-mono text-[9px] uppercase tracking-wider text-[#7a6a52]">
                        {item.category}
                        {isArmor && armorRating !== null
                          ? ` • Armadura ${armorRating}`
                          : ''}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[8px] font-bold uppercase ${
                        isEquipped
                          ? 'bg-[#132a21] text-[#f1e4c6]'
                          : 'border border-[#b9a57e] bg-[#f8f1e0] text-[#7a6a52]'
                      }`}
                    >
                      {isEquipped ? 'Em cena' : 'Guardado'}
                    </span>
                  </div>

                  {(item.summary || item.description) && (
                    <p className="mt-1 line-clamp-1 text-[10px] leading-snug text-[#6b5a44]">
                      {item.summary || item.description}
                    </p>
                  )}

                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onToggleEquipped(entry.itemId)}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[9px] font-semibold transition ${
                        isEquipped
                          ? 'border border-[#b9a57e] bg-[#f8f1e0] text-[#5a452a] hover:border-[#9a6f26]'
                          : 'bg-[#132a21] text-[#f1e4c6] hover:bg-[#1b3a2e]'
                      }`}
                    >
                      {isEquipped ? (
                        <>
                          <RotateCcw className="h-2.5 w-2.5" /> Guardar
                        </>
                      ) : (
                        <>
                          <Check className="h-2.5 w-2.5" /> Equipar
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onAdjustQuantity(item, -1)}
                      title="Usar uma unidade"
                      className="inline-flex items-center gap-1 rounded-md border border-[#b9a57e] bg-[#f8f1e0] px-2 py-1 text-[9px] font-semibold text-[#5a452a] transition hover:border-[#9a6f26]"
                    >
                      <Package className="h-2.5 w-2.5" /> Usar
                    </button>
                    {item.category === 'Armas' && (
                      <button
                        type="button"
                        onClick={() => requestWeaponRoll(item)}
                        data-hud-click="click"
                        title={`Rolar ataque com ${item.name}`}
                        className="inline-flex items-center gap-1 rounded-md border border-[#9a6f26]/50 bg-[#ead9b3]/70 px-2 py-1 text-[9px] font-semibold text-[#5c3a14] transition hover:border-[#9a6f26]"
                      >
                        <Swords className="h-2.5 w-2.5" /> Atacar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onRemoveItem(entry.itemId)}
                      title="Remover uma unidade do inventário"
                      className="ml-auto inline-flex items-center gap-1 rounded-md border border-[#7a3a2e]/30 bg-[#f8f1e0] px-2 py-1 text-[9px] font-semibold text-[#7a3a2e] transition hover:border-[#7a3a2e]/60"
                    >
                      <Trash2 className="h-2.5 w-2.5" /> Remover
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  const notesLeft = (
    <div className="flex flex-col md:h-full">
      <div className="mb-2">
        <p className="font-mono text-[9px] font-bold uppercase tracking-[0.24em] text-[#8a5a22]">
          Caderneta de campo • Agência Argus
        </p>
        <h2 className="font-editorial text-2xl font-semibold leading-tight text-[#221910]">
          Anotações da Sessão
        </h2>
        <p className="mt-0.5 text-[11px] text-[#6b5a44]">
          Salvamento automático na campanha. Use os atalhos para marcar pistas,
          suspeitos, locais e dúvidas.
        </p>
      </div>
      <FieldNotebook
        bookMode
        content={noteContent}
        onChange={onChangeNote}
        onSaveNow={onSaveNoteNow}
        isSaving={isSavingNote}
        isDirty={isNoteDirty}
        savedAt={noteSavedAt}
        expanded
        onToggleExpanded={() => {}}
        className="flex-1"
      />
    </div>
  );

  const notesRight = (
    <div className="space-y-4">
      <div>
        <PageLabel count={`${totalClues} registros`}>
          Pistas &amp; Rascunhos
        </PageLabel>
        {totalClues === 0 ? (
          <p className="rounded-lg border border-dashed border-[#b9a57e] bg-[#f2e9d5]/40 px-3 py-3 text-center text-[11px] leading-relaxed text-[#7a6a52]">
            Nenhuma pista marcada ainda. Use os atalhos{' '}
            <strong className="text-[#5c3a14]">+ Pista</strong>,{' '}
            <strong className="text-[#5c3a14]">+ Suspeito</strong>,{' '}
            <strong className="text-[#5c3a14]">+ Local</strong> ou{' '}
            <strong className="text-[#5c3a14]">+ Dúvida</strong> na página ao
            lado: cada linha entra automaticamente nesta lista.
          </p>
        ) : (
          <div className="space-y-3">
            {CLUE_KINDS.map((kind) => {
              const items = clueGroups[kind.key];
              if (items.length === 0) return null;
              const Icon = kind.icon;
              return (
                <div key={kind.key}>
                  <p
                    className={`mb-1 flex items-center gap-1.5 font-mono text-[9px] font-bold uppercase tracking-[0.2em] ${kind.tone}`}
                  >
                    <Icon className="h-3 w-3" />
                    {kind.label}
                    <span className="text-[#9a8a70]">({items.length})</span>
                  </p>
                  <ul className="space-y-1">
                    {items.map((text, index) => (
                      <li
                        key={`${kind.key}-${index}`}
                        className="flex items-start gap-1.5 rounded-md border border-[#b9a57e]/50 bg-[#f2e9d5]/45 px-2 py-1 text-[11px] leading-snug text-[#2f251b]"
                      >
                        <span
                          aria-hidden
                          className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#9a6f26]"
                        />
                        <span className="min-w-0 break-words">{text}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Espaço preparado para o futuro Quadro de Evidências */}
      <div
        className="rounded-lg border border-[#b9a57e]/80 bg-[#f2e9d5]/35 p-3"
        style={{
          backgroundImage:
            'repeating-linear-gradient(to bottom, transparent 0px, transparent 27px, rgba(122, 92, 42, 0.16) 27px, rgba(122, 92, 42, 0.16) 28px)',
          backgroundSize: '100% 28px',
        }}
      >
        <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#7a4b1e]">
          <LayoutGrid className="h-3.5 w-3.5" />
          Quadro de Evidências
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-[#6b5a44]">
          Espaço reservado para o futuro quadro de evidências da campanha. As
          linhas pautadas acima ficam prontas para rascunhos rápidos da sessão.
        </p>
        <div className="flex items-center gap-1.5 pt-3 font-mono text-[9px] uppercase tracking-wider text-[#9a8a70]">
          <Clock className="h-3 w-3" />
          Em breve
        </div>
        <div aria-hidden className="h-16" />
      </div>
    </div>
  );

  const BOOKMARKS: Array<{
    id: BookmarkId;
    label: string;
    title: string;
    icon: React.ComponentType<{ className?: string }>;
    bg: string;
    text: string;
  }> = [
    {
      id: 'dossie',
      label: 'Dossiê',
      title: 'Dossiê — Ficha + Inventário',
      icon: IdCard,
      bg: '#6b4a2a',
      text: '#f6ead2',
    },
    {
      id: 'anotacoes',
      label: 'Anotações',
      title: 'Anotações — Caderneta de Campo',
      icon: BookOpen,
      bg: '#7a3a2e',
      text: '#f8e6da',
    },
  ];

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="journal-book"
          className="epifania-dark fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.2 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) onClose();
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Livro de campo do investigador"
            className="relative flex h-[80vh] max-h-[740px] min-h-[460px] w-full max-w-5xl"
            initial={reduced ? false : { opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.98 }}
            transition={{
              duration: reduced ? 0 : 0.28,
              ease: [0.22, 1, 0.36, 1],
            }}
            onMouseDown={(event) => event.stopPropagation()}
          >
            {/* Capa em couro verde-escuro */}
            <div className="relative flex min-w-0 flex-1 overflow-hidden rounded-l-[18px] rounded-r-[6px] border border-black/60 bg-[#132a21] p-2.5 shadow-[0_44px_90px_-28px_rgba(0,0,0,0.95),inset_0_0_0_1px_rgba(212,168,83,0.14)] sm:p-3.5">
              {/* Textura do couro */}
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 rounded-l-[18px] rounded-r-[6px] opacity-70"
                style={{
                  backgroundImage:
                    'radial-gradient(circle at 12% 8%, rgba(255,255,255,0.07), transparent 42%), repeating-linear-gradient(45deg, rgba(0,0,0,0.18) 0px, rgba(0,0,0,0.18) 1px, transparent 1px, transparent 5px)',
                }}
              />
              {/* Costura */}
              <div
                aria-hidden
                className="pointer-events-none absolute inset-[7px] rounded-l-[13px] rounded-r-[4px] border border-dashed border-[#d4a853]/25"
              />

              {/* Fechar */}
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar livro"
                title="Fechar (Esc)"
                data-hud-click="click"
                className="absolute right-3 top-3 z-30 flex h-8 w-8 items-center justify-center rounded-full border border-[#d4a853]/35 bg-[#0c1b15]/90 text-[#f1e4c6] shadow-lg backdrop-blur transition hover:border-[#d4a853]/80 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>

              {/* Miolo em pergaminho fosco */}
              <div
                className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden rounded-[10px] text-[#241b12] shadow-[inset_0_0_46px_rgba(60,42,16,0.24)]"
                style={{
                  backgroundImage:
                    'radial-gradient(ellipse at 18% 8%, rgba(255,250,236,0.45), transparent 55%), radial-gradient(ellipse at 86% 92%, rgba(122,92,42,0.18), transparent 55%), linear-gradient(90deg, #e1d5bb, #e9dec6 48%, #dfd2b6 52%, #e4d8bd)',
                }}
              >
                {/* Vinco central entre as páginas */}
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-y-0 left-1/2 z-20 hidden w-14 -translate-x-1/2 md:block"
                  style={{
                    backgroundImage:
                      'linear-gradient(90deg, transparent, rgba(60,42,16,0.16) 34%, rgba(20,14,8,0.42) 50%, rgba(60,42,16,0.16) 66%, transparent)',
                  }}
                />

                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={bookmark}
                    className="epifania-book-scroll flex min-h-0 flex-1 flex-col overflow-y-auto md:grid md:grid-cols-2 md:overflow-hidden"
                    initial={reduced ? false : { opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={reduced ? { opacity: 0 } : { opacity: 0, x: -8 }}
                    transition={{
                      duration: reduced ? 0 : 0.24,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  >
                    {bookmark === 'dossie' ? (
                      <>
                        <section
                          aria-label="Página esquerda: ficha do investigador"
                          className="epifania-book-scroll shrink-0 px-5 py-5 sm:px-7 md:min-h-0 md:overflow-y-auto md:pb-8 md:pr-8"
                        >
                          {dossierLeft}
                        </section>
                        <section
                          aria-label="Página direita: perícias e inventário"
                          className="epifania-book-scroll shrink-0 border-t border-[#b9a57e]/50 px-5 py-5 sm:px-7 md:min-h-0 md:overflow-y-auto md:border-l md:border-t-0 md:pb-8 md:pl-8"
                        >
                          {dossierRight}
                        </section>
                      </>
                    ) : (
                      <>
                        <section
                          aria-label="Página esquerda: caderneta de campo"
                          className="epifania-book-scroll shrink-0 px-5 py-5 sm:px-7 md:min-h-0 md:overflow-y-auto md:pb-8 md:pr-8"
                        >
                          {notesLeft}
                        </section>
                        <section
                          aria-label="Página direita: pistas e rascunhos"
                          className="epifania-book-scroll shrink-0 border-t border-[#b9a57e]/50 px-5 py-5 sm:px-7 md:min-h-0 md:overflow-y-auto md:border-l md:border-t-0 md:pb-8 md:pl-8"
                        >
                          {notesRight}
                        </section>
                      </>
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            {/* Marca-páginas verticais na borda direita externa */}
            <div className="relative z-20 -ml-0.5 flex w-9 shrink-0 flex-col gap-2 pt-12 sm:w-10">
              {BOOKMARKS.map((tab) => {
                const Icon = tab.icon;
                const active = bookmark === tab.id;
                return (
                  <motion.button
                    key={tab.id}
                    type="button"
                    onClick={() => setBookmark(tab.id)}
                    aria-pressed={active}
                    aria-label={tab.title}
                    title={tab.title}
                    data-hud="hover"
                    data-hud-click="tab"
                    animate={{ x: active ? -7 : 0, opacity: active ? 1 : 0.85 }}
                    transition={{
                      type: 'spring',
                      stiffness: 420,
                      damping: 32,
                      mass: 0.6,
                    }}
                    className="relative flex h-[104px] w-full shrink-0 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-r-lg border border-l-0 shadow-[4px_6px_14px_-6px_rgba(0,0,0,0.85)] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brass-400/70"
                    style={{
                      backgroundColor: tab.bg,
                      color: tab.text,
                      borderColor: active
                        ? 'rgba(217, 155, 56, 0.85)'
                        : 'rgba(0,0,0,0.5)',
                      writingMode: 'vertical-rl',
                      backgroundImage:
                        'repeating-linear-gradient(90deg, rgba(255,255,255,0.05) 0px, rgba(255,255,255,0.05) 1px, transparent 1px, transparent 4px)',
                    }}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em]">
                      {tab.label}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
