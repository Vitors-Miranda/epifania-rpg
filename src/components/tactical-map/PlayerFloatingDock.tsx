import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronDown,
  Dices,
  Flame,
  Heart,
  IdCard,
  Minus,
  Package,
  Plus,
  RotateCcw,
  Shield,
  ShieldAlert,
  Sparkles,
  Swords,
  Trash2,
} from 'lucide-react';
import {
  ATTRIBUTE_DEFINITIONS,
  SKILL_DEFINITIONS,
  type AttributeKey,
} from '../../config/campaignConfig';
import { EQUIPMENT_CATALOG } from '../../data/equipmentCatalog';
import type {
  AcquiredTalent,
  CharacterSheetState,
  CurrentSessionState,
  EquipmentItem,
  RollRequest,
} from '../../types/character';
import {
  calculateDerivedMaximums,
  getFullName,
  getInitials,
  isWeaponMelee,
  parseArmorRating,
  parseEquipmentBonus,
} from '../../utils/yzeCalculations';
import { DiceRollerPanel } from '../DiceRollerPanel';
import { FieldNotebook } from '../FieldNotebook';

interface PlayerFloatingDockProps {
  sheet: CharacterSheetState;
  catalogItems: EquipmentItem[];
  noteContent: string;
  isSavingNote: boolean;
  isNoteDirty: boolean;
  noteSavedAt: string | null;
  onChangeNote: (content: string) => void;
  onSaveNoteNow: () => void;
  onChangeCurrent: (field: keyof CurrentSessionState, delta: number) => void;
  onPushRoll: (stressAdded: number) => void;
  onDomHazardSanityLoss: () => void;
  onUsePride: () => void;
  onInvokeDomWithStress: (talent: AcquiredTalent, stressCost: number) => void;
  /** Inventário em cena: alterna equipado/guardado. */
  onToggleEquipped: (itemId: string) => void;
  /** Remove uma unidade do item do inventário. */
  onRemoveItem: (itemId: string) => void;
  /** Usa uma unidade do item (consumo rápido). */
  onAdjustQuantity: (item: EquipmentItem, delta: number) => void;
}

type DockTab = 'ficha' | 'rolagem' | 'inventario' | 'anotacoes';

export const PlayerFloatingDock: React.FC<PlayerFloatingDockProps> = ({
  sheet,
  catalogItems,
  noteContent,
  isSavingNote,
  isNoteDirty,
  noteSavedAt,
  onChangeNote,
  onSaveNoteNow,
  onChangeCurrent,
  onPushRoll,
  onDomHazardSanityLoss,
  onUsePride,
  onInvokeDomWithStress,
  onToggleEquipped,
  onRemoveItem,
  onAdjustQuantity,
}) => {
  const [activeTab, setActiveTab] = useState<DockTab | null>('ficha');
  const [rollRequest, setRollRequest] = useState<RollRequest | null>(null);
  const [notebookExpanded, setNotebookExpanded] = useState(false);

  useEffect(() => {
    // Mantém drawer fechado no mobile muito estreito? No desktop abre com Ficha por padrão
  }, []);

  const derived = calculateDerivedMaximums(sheet.attributes);
  const fullName = getFullName(
    sheet.identity.firstName,
    sheet.identity.lastName
  );
  const initials = getInitials(
    sheet.identity.firstName,
    sheet.identity.lastName
  );

  const allEquipment = React.useMemo(() => {
    const base = catalogItems.length > 0 ? catalogItems : EQUIPMENT_CATALOG;
    const map = new Map<string, EquipmentItem>();
    for (const item of base) map.set(item.id, item);
    for (const item of sheet.customEquipment ?? []) map.set(item.id, item);
    return Array.from(map.values());
  }, [catalogItems, sheet.customEquipment]);

  const ownedItems = React.useMemo(() => {
    const byId = new Map(allEquipment.map((i) => [i.id, i]));
    return (sheet.inventory ?? [])
      .map((entry) => {
        const item = byId.get(entry.itemId);
        return item ? { item, quantity: entry.quantity } : null;
      })
      .filter(
        (pair): pair is { item: EquipmentItem; quantity: number } =>
          pair !== null
      );
  }, [allEquipment, sheet.inventory]);

  const inventoryRows = React.useMemo(() => {
    const byId = new Map(allEquipment.map((i) => [i.id, i]));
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

  const weapons = ownedItems.filter((p) => p.item.category === 'Armas');
  const armors = ownedItems.filter((p) => p.item.category === 'Armaduras');
  const investedSkills = SKILL_DEFINITIONS.filter(
    (s) => (sheet.skills[s.id] ?? 0) > 0
  );

  const toggleTab = (tab: DockTab) => {
    setActiveTab((prev) => (prev === tab ? null : tab));
  };

  const sendAttributeRoll = (key: AttributeKey) => {
    const def = ATTRIBUTE_DEFINITIONS.find((d) => d.key === key);
    setRollRequest({
      id: `attr-${key}-${Date.now()}`,
      label: `Atributo: ${def?.name ?? key}`,
      sourceType: 'attribute',
      attributeKey: key,
      baseDice: sheet.attributes[key],
      equipmentDice: 0,
      allowPush: true,
    });
    setActiveTab('rolagem');
  };

  const sendSkillRoll = (skillId: string) => {
    const def = SKILL_DEFINITIONS.find((s) => s.id === skillId);
    if (!def) return;
    const level = sheet.skills[skillId] ?? 0;
    const attrVal = sheet.attributes[def.attribute];
    setRollRequest({
      id: `skill-${skillId}-${Date.now()}`,
      label: `${def.name} (${def.attribute} + Nv.${level})`,
      sourceType: 'skill',
      attributeKey: def.attribute,
      skillId,
      baseDice: attrVal + level,
      equipmentDice: 0,
      allowPush: true,
    });
    setActiveTab('rolagem');
  };

  const sendWeaponRoll = (item: EquipmentItem) => {
    const melee = isWeaponMelee(item);
    const attrKey: AttributeKey = melee ? 'FOR' : 'AGI';
    const skillId = melee ? 'brawl' : 'marksmanship';
    const baseDice = sheet.attributes[attrKey] + (sheet.skills[skillId] ?? 0);
    const equipDice = parseEquipmentBonus(item.stats?.bonus);
    setRollRequest({
      id: `wpn-${item.id}-${Date.now()}`,
      label: `Ataque: ${item.name}`,
      sourceType: 'weapon',
      attributeKey: attrKey,
      skillId,
      baseDice,
      equipmentDice: equipDice,
      allowPush: true,
    });
    setActiveTab('rolagem');
  };

  const sendDomRoll = (talent: AcquiredTalent) => {
    const potency = talent.selectedPotency || talent.minCost || 1;
    onInvokeDomWithStress(talent, potency);
    const baseDice = sheet.attributes.INT + (sheet.skills.occult ?? 0);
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
    setActiveTab('rolagem');
  };

  return (
    <div
      className="epifania-dark pointer-events-none absolute bottom-4 right-4 z-30 flex flex-col items-end gap-2 select-text"
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Painel / Drawer Flutuante */}
      {activeTab !== null && (
        <div
          className={`epi-drawer-in pointer-events-auto flex max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-brass-400/40 bg-parchment-50 text-stone-900 shadow-2xl ${
            activeTab === 'anotacoes' && notebookExpanded
              ? 'max-h-[88vh] w-[520px]'
              : 'max-h-[72vh] w-[360px]'
          }`}
        >
          {/* Cabeçalho do Drawer */}
          <div className="flex shrink-0 items-center justify-between border-b border-parchment-300 bg-argus-900 px-4 py-2.5 text-parchment-50">
            <div className="flex min-w-0 items-center gap-2.5">
              {sheet.identity.portraitUrl ? (
                <img
                  src={sheet.identity.portraitUrl}
                  alt={fullName}
                  className={`h-8 w-8 shrink-0 rounded-full border border-brass-400/60 object-cover ${
                    sheet.identity.portraitFilter === 'bw'
                      ? 'grayscale contrast-125'
                      : 'sepia-[0.75]'
                  }`}
                />
              ) : (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-argus-800 font-editorial text-xs font-bold text-brass-400">
                  {initials}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-white">
                  {fullName}
                </p>
                <p className="truncate font-mono text-[10px] text-brass-300">
                  {sheet.identity.archetype || 'Investigador'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab(null)}
              title="Recolher painel"
              className="rounded-lg p-1 text-parchment-200 transition hover:bg-argus-800 hover:text-white"
            >
              <ChevronDown className="h-4 w-4" />
            </button>
          </div>

          {/* Conteúdo interno com rolagem */}
          <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
            {activeTab === 'ficha' && (
              <div className="space-y-3">
                {/* Atributos clicáveis */}
                <div>
                  <p className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                    Atributos (clique para rolar)
                  </p>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['FOR', 'AGI', 'INT', 'PRE'] as const).map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => sendAttributeRoll(key)}
                        className={`rounded-xl border px-2 py-1.5 text-center transition hover:border-argus-700 hover:bg-white ${
                          sheet.keyAttribute === key
                            ? 'border-brass-400 bg-brass-100/50'
                            : 'border-parchment-300 bg-parchment-100/80'
                        }`}
                      >
                        <span className="block font-mono text-[9px] font-bold text-stone-500">
                          {key}
                        </span>
                        <span className="font-mono text-base font-bold text-stone-900">
                          {sheet.attributes[key]}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Status Vitais em Cena */}
                <div className="grid grid-cols-3 gap-1.5">
                  <div className="rounded-xl border border-parchment-300 bg-white p-2 text-center">
                    <div className="flex items-center justify-center gap-1 font-mono text-[9px] font-semibold uppercase text-rose-700">
                      <Heart className="h-3 w-3" /> Vida
                    </div>
                    <p className="my-0.5 font-mono text-sm font-bold text-stone-900">
                      {sheet.current.health}/{derived.maxHealth}
                    </p>
                    <div className="flex justify-center gap-1">
                      <button
                        type="button"
                        onClick={() => onChangeCurrent('health', -1)}
                        className="rounded border border-parchment-300 px-1.5 py-0.5 text-[10px] hover:bg-parchment-100"
                      >
                        <Minus className="h-2.5 w-2.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeCurrent('health', 1)}
                        className="rounded border border-parchment-300 px-1.5 py-0.5 text-[10px] hover:bg-parchment-100"
                      >
                        <Plus className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl border border-parchment-300 bg-white p-2 text-center">
                    <div className="flex items-center justify-center gap-1 font-mono text-[9px] font-semibold uppercase text-amber-700">
                      <AlertTriangle className="h-3 w-3" /> Estresse
                    </div>
                    <p className="my-0.5 font-mono text-sm font-bold text-stone-900">
                      {sheet.current.stress}/{derived.maxStress}
                    </p>
                    <div className="flex justify-center gap-1">
                      <button
                        type="button"
                        onClick={() => onChangeCurrent('stress', -1)}
                        className="rounded border border-parchment-300 px-1.5 py-0.5 text-[10px] hover:bg-parchment-100"
                      >
                        <Minus className="h-2.5 w-2.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeCurrent('stress', 1)}
                        className="rounded border border-parchment-300 px-1.5 py-0.5 text-[10px] hover:bg-parchment-100"
                      >
                        <Plus className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl border border-parchment-300 bg-white p-2 text-center">
                    <div className="flex items-center justify-center gap-1 font-mono text-[9px] font-semibold uppercase text-sky-700">
                      <ShieldAlert className="h-3 w-3" /> Sanidade
                    </div>
                    <p className="my-0.5 font-mono text-sm font-bold text-stone-900">
                      {sheet.current.sanity}/{derived.maxSanity}
                    </p>
                    <div className="flex justify-center gap-1">
                      <button
                        type="button"
                        onClick={() => onChangeCurrent('sanity', -1)}
                        className="rounded border border-parchment-300 px-1.5 py-0.5 text-[10px] hover:bg-parchment-100"
                      >
                        <Minus className="h-2.5 w-2.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeCurrent('sanity', 1)}
                        className="rounded border border-parchment-300 px-1.5 py-0.5 text-[10px] hover:bg-parchment-100"
                      >
                        <Plus className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Perícias */}
                <div>
                  <p className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                    Perícias (clique para rolar)
                  </p>
                  {investedSkills.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-parchment-300 bg-white/70 p-2.5 text-center text-[11px] text-stone-500">
                      Nenhuma perícia com pontos investidos.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-1.5">
                      {investedSkills.map((sk) => {
                        const lvl = sheet.skills[sk.id] ?? 0;
                        const total = sheet.attributes[sk.attribute] + lvl;
                        return (
                          <button
                            key={sk.id}
                            type="button"
                            onClick={() => sendSkillRoll(sk.id)}
                            className="flex items-center justify-between rounded-xl border border-parchment-300 bg-white px-3 py-1.5 text-left transition hover:border-argus-700 hover:bg-parchment-100/70"
                          >
                            <span className="truncate text-xs font-semibold text-stone-800">
                              {sk.name}{' '}
                              <span className="font-mono text-[10px] font-normal text-stone-400">
                                ({sk.attribute} + {lvl})
                              </span>
                            </span>
                            <span className="rounded-md bg-argus-900 px-2 py-0.5 font-mono text-[10px] font-bold text-brass-300">
                              {total}d6
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Especialidades e Dons */}
                {sheet.talents.length > 0 && (
                  <div>
                    <p className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                      Especialidades & Dons
                    </p>
                    <div className="space-y-1.5">
                      {sheet.talents.map((t) => (
                        <div
                          key={t.instanceId}
                          title={t.description}
                          className="flex items-center justify-between gap-2 rounded-xl border border-parchment-300 bg-white px-3 py-1.5"
                        >
                          <div className="min-w-0">
                            <p className="flex items-center gap-1 truncate text-xs font-semibold text-stone-900">
                              {t.category === 'dom' ? (
                                <Flame className="h-3 w-3 shrink-0 text-amber-600" />
                              ) : (
                                <Sparkles className="h-3 w-3 shrink-0 text-argus-700" />
                              )}
                              <span className="truncate">{t.name}</span>
                            </p>
                          </div>
                          {t.category === 'dom' && (
                            <button
                              type="button"
                              onClick={() => sendDomRoll(t)}
                              className="shrink-0 rounded-lg bg-argus-900 px-2 py-1 font-mono text-[10px] font-semibold text-brass-300 hover:bg-argus-800"
                            >
                              Invocar (+{t.selectedPotency || t.minCost || 1})
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Equipamento de combate / proteção */}
                {(weapons.length > 0 || armors.length > 0) && (
                  <div>
                    <p className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                      Armas & Proteção
                    </p>
                    <div className="space-y-1.5">
                      {weapons.map(({ item }) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-parchment-300 bg-white px-3 py-1.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-stone-900">
                              {item.name}
                            </p>
                            <p className="font-mono text-[10px] text-stone-500">
                              {item.summary}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => sendWeaponRoll(item)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-argus-900 px-2 py-1 text-[10px] font-semibold text-parchment-50 hover:bg-argus-800"
                          >
                            <Swords className="h-3 w-3 text-brass-400" />
                            Atacar
                          </button>
                        </div>
                      ))}
                      {armors.map(({ item }) => {
                        const rating =
                          sheet.armorRatings[item.id] ??
                          parseArmorRating(item.stats?.armor);
                        return (
                          <div
                            key={item.id}
                            className="flex items-center justify-between rounded-xl border border-parchment-300 bg-white px-3 py-1.5 text-xs"
                          >
                            <span className="flex items-center gap-1.5 truncate font-semibold text-stone-800">
                              <Shield className="h-3.5 w-3.5 text-argus-700" />
                              {item.name}
                            </span>
                            <span className="font-mono text-[11px] font-bold text-argus-900">
                              Armadura {rating}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'inventario' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                    Inventário do Agente
                  </p>
                  <span className="rounded-full border border-parchment-300 bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-stone-600">
                    {inventoryRows.reduce((sum, r) => sum + r.entry.quantity, 0)} itens
                  </span>
                </div>

                {inventoryRows.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-parchment-300 bg-white/70 p-4 text-center">
                    <Package className="mx-auto mb-1.5 h-6 w-6 text-stone-400" />
                    <p className="text-xs font-semibold text-stone-700">
                      Inventário vazio
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-stone-500">
                      Itens enviados pelo Mestre entram aqui quando você aceita
                      a pendência. Na mesa completa, use a aba Equipamento para
                      comprar mais itens.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {inventoryRows.map(({ entry, item }) => {
                      const isEquipped = Boolean(entry.equipped);
                      return (
                        <div
                          key={entry.itemId}
                          className={`rounded-xl border bg-white p-2.5 ${
                            isEquipped
                              ? 'border-brass-400 ring-1 ring-brass-400/30'
                              : 'border-parchment-300'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-stone-900">
                                {item.name}
                              </p>
                              <p className="truncate font-mono text-[9px] uppercase tracking-wider text-stone-500">
                                {item.category} • Qtd. {entry.quantity}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[9px] font-bold uppercase ${
                                isEquipped
                                  ? 'bg-brass-500 text-argus-950'
                                  : 'bg-parchment-200 text-stone-600'
                              }`}
                            >
                              {isEquipped ? 'Em cena' : 'Guardado'}
                            </span>
                          </div>

                          {(item.summary || item.description) && (
                            <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-stone-600">
                              {item.summary || item.description}
                            </p>
                          )}

                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onToggleEquipped(entry.itemId)}
                              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold transition ${
                                isEquipped
                                  ? 'border border-parchment-300 bg-parchment-50 text-stone-700 hover:bg-parchment-200'
                                  : 'bg-argus-900 text-parchment-50 hover:bg-argus-800'
                              }`}
                            >
                              {isEquipped ? (
                                <>
                                  <RotateCcw className="h-3 w-3" /> Guardar
                                </>
                              ) : (
                                <>
                                  <Check className="h-3 w-3" /> Equipar
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              title="Usar uma unidade"
                              onClick={() => onAdjustQuantity(item, -1)}
                              className="inline-flex items-center gap-1 rounded-lg border border-parchment-300 bg-parchment-50 px-2 py-1 text-[10px] font-semibold text-stone-700 transition hover:bg-parchment-200"
                            >
                              <Package className="h-3 w-3" /> Usar
                            </button>
                            <button
                              type="button"
                              title="Remover do inventário"
                              onClick={() => onRemoveItem(entry.itemId)}
                              className="ml-auto inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2 py-1 text-[10px] font-semibold text-rose-700 transition hover:bg-rose-50"
                            >
                              <Trash2 className="h-3 w-3" /> Remover
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'rolagem' && (
              <DiceRollerPanel
                rollRequest={rollRequest}
                pride={sheet.identity.pride}
                prideUsedInSession={sheet.identity.prideUsedInSession}
                onPushRoll={onPushRoll}
                onDomHazardSanityLoss={onDomHazardSanityLoss}
                onUsePride={onUsePride}
              />
            )}

            {activeTab === 'anotacoes' && (
              <FieldNotebook
                content={noteContent}
                onChange={onChangeNote}
                onSaveNow={onSaveNoteNow}
                isSaving={isSavingNote}
                isDirty={isNoteDirty}
                savedAt={noteSavedAt}
                expanded={notebookExpanded}
                onToggleExpanded={() =>
                  setNotebookExpanded((prev) => !prev)
                }
              />
            )}
          </div>
        </div>
      )}

      {/* Dock / Barra de Botões Flutuantes */}
      <div className="epi-popover pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-brass-400/40 bg-parchment-50/95 p-1.5 shadow-2xl backdrop-blur-md">
        {(
          [
            { id: 'ficha', label: 'Ficha', icon: IdCard },
            { id: 'rolagem', label: 'Rolagem', icon: Dices },
            { id: 'inventario', label: 'Inventário', icon: Package },
            { id: 'anotacoes', label: 'Anotações', icon: BookOpen },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const isOpen = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => toggleTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                isOpen
                  ? 'bg-argus-900 text-parchment-50 shadow-sm'
                  : 'text-stone-700 hover:bg-parchment-200/80 hover:text-stone-900'
              }`}
            >
              <Icon
                className={`h-4 w-4 ${
                  isOpen ? 'text-brass-400' : 'text-argus-800'
                }`}
              />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
