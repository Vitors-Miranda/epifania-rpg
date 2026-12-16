import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Dices,
  Flame,
  Plus,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { SPECIALTIES_CATALOG } from '../data/specialtiesCatalog';
import type {
  AcquiredTalent,
  CatalogTalent,
  TalentCategory,
} from '../types/character';
import { DieFace } from './DieFace';

interface EspecialidadesTabProps {
  talents: AcquiredTalent[];
  catalogAbilities?: CatalogTalent[];
  maxTalentsLimit: number;
  intelecto: number;
  occultSkillLevel: number;
  currentStress: number;
  maxStress: number;
  currentSanity: number;
  maxSanity: number;
  onAddTalent: (talent: AcquiredTalent) => void;
  onRemoveTalent: (instanceId: string) => void;
  onUpdatePotency: (instanceId: string, potency: number) => void;
  onInvokeDom: (
    talent: AcquiredTalent,
    stressCost: number,
    dice: number[]
  ) => { sanityDrain: number };
}

type ModalMode = 'catalog' | 'custom';
type CatalogFilter = 'all' | 'especialidade' | 'dom';

interface InvocationResult {
  talentName: string;
  discipline?: string;
  stressCost: number;
  overloadSanityDrain: number;
  dice: number[];
  isRolling: boolean;
}

const STRESS_RANGE_OPTIONS = [
  { id: '1-3', label: '1 a 3 Estresse', min: 1, max: 3 },
  { id: '1-2', label: '1 a 2 Estresse', min: 1, max: 2 },
  { id: '2-3', label: '2 a 3 Estresse', min: 2, max: 3 },
  { id: '1-1', label: '1 Estresse fixo', min: 1, max: 1 },
  { id: '2-2', label: '2 Estresse fixo', min: 2, max: 2 },
  { id: '3-3', label: '3 Estresse fixo', min: 3, max: 3 },
];

function rollD6(): number {
  return Math.floor(Math.random() * 6) + 1;
}

export const EspecialidadesTab: React.FC<EspecialidadesTabProps> = ({
  talents,
  catalogAbilities,
  maxTalentsLimit,
  intelecto,
  occultSkillLevel,
  currentStress,
  maxStress,
  currentSanity,
  maxSanity,
  onAddTalent,
  onRemoveTalent,
  onUpdatePotency,
  onInvokeDom,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<ModalMode>('catalog');
  const [filter, setFilter] = useState<CatalogFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Campos de criação personalizada
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] =
    useState<TalentCategory>('especialidade');
  const [customDiscipline, setCustomDiscipline] = useState('');
  const [customStressRangeId, setCustomStressRangeId] = useState('1-3');
  const [customDescription, setCustomDescription] = useState('');

  // Resultado da invocação de Dom
  const [invocation, setInvocation] = useState<InvocationResult | null>(null);
  const animTimerRef = useRef<number | null>(null);
  const intervalRef = useRef<number | null>(null);

  const occultPool = intelecto + occultSkillLevel;

  const stopTimers = () => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (animTimerRef.current !== null) {
      window.clearTimeout(animTimerRef.current);
      animTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopTimers();
  }, []);

  const acquiredCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const t of talents) {
      if (t.catalogId) {
        map[t.catalogId] = (map[t.catalogId] ?? 0) + 1;
      }
    }
    return map;
  }, [talents]);

  const activeCatalog =
    catalogAbilities && catalogAbilities.length > 0
      ? catalogAbilities
      : SPECIALTIES_CATALOG;
  const isAtTalentCap = talents.length >= maxTalentsLimit;

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeCatalog.filter((item) => {
      if (filter !== 'all' && item.category !== filter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.discipline && item.discipline.toLowerCase().includes(q))
      );
    });
  }, [activeCatalog, filter, searchQuery]);

  const specialtiesList = talents.filter((t) => t.category === 'especialidade');
  const giftsList = talents.filter((t) => t.category === 'dom');

  const handleAddFromCatalog = (item: CatalogTalent) => {
    if (isAtTalentCap) return;
    const minCost = item.category === 'dom' ? item.minCost ?? 1 : 0;
    const maxCost = item.category === 'dom' ? item.maxCost ?? 3 : 0;
    const newEntry: AcquiredTalent = {
      instanceId: `${item.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      catalogId: item.id,
      name: item.name,
      category: item.category,
      discipline: item.discipline,
      costLabel: item.costLabel,
      minCost,
      maxCost,
      selectedPotency: minCost,
      description: item.description,
    };
    onAddTalent(newEntry);
  };

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = customName.trim();
    const trimmedDesc = customDescription.trim();
    if (!trimmedName || !trimmedDesc) return;

    const range =
      STRESS_RANGE_OPTIONS.find((r) => r.id === customStressRangeId) ??
      STRESS_RANGE_OPTIONS[0];

    const isDom = customCategory === 'dom';

    const newEntry: AcquiredTalent = {
      instanceId: `custom-${Date.now()}`,
      name: trimmedName,
      category: customCategory,
      discipline: isDom
        ? customDiscipline.trim() || 'Disciplina Personalizada'
        : undefined,
      costLabel: isDom ? range.label : undefined,
      minCost: isDom ? range.min : 0,
      maxCost: isDom ? range.max : 0,
      selectedPotency: isDom ? range.min : 0,
      description: trimmedDesc,
      isCustom: true,
    };

    onAddTalent(newEntry);
    setCustomName('');
    setCustomDiscipline('');
    setCustomDescription('');
    setIsModalOpen(false);
  };

  const handleTriggerInvokeDom = (talent: AcquiredTalent) => {
    const potency = talent.selectedPotency || talent.minCost || 1;
    const projectedOverflow = Math.max(0, currentStress + potency - maxStress);

    stopTimers();
    const finalDice = Array.from({ length: occultPool }, rollD6);

    setInvocation({
      talentName: talent.name,
      discipline: talent.discipline,
      stressCost: potency,
      overloadSanityDrain: projectedOverflow,
      dice: Array.from({ length: occultPool }, rollD6),
      isRolling: true,
    });

    intervalRef.current = window.setInterval(() => {
      setInvocation((prev) =>
        prev ? { ...prev, dice: Array.from({ length: occultPool }, rollD6) } : prev
      );
    }, 75);

    animTimerRef.current = window.setTimeout(() => {
      stopTimers();
      const { sanityDrain } = onInvokeDom(talent, potency, finalDice);
      setInvocation({
        talentName: talent.name,
        discipline: talent.discipline,
        stressCost: potency,
        overloadSanityDrain: sanityDrain,
        dice: finalDice,
        isRolling: false,
      });
    }, 420);
  };

  const invocationSuccesses = invocation
    ? invocation.dice.filter((d) => d === 6).length
    : 0;
  const invocationOnes = invocation
    ? invocation.dice.filter((d) => d === 1).length
    : 0;

  return (
    <div className="space-y-5">
      {/* Barra superior da seção */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-parchment-300 bg-parchment-50 p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 rounded-xl border border-parchment-300 bg-parchment-100/80 px-3 py-1.5 text-xs">
            <Shield className="h-3.5 w-3.5 text-argus-700" />
            <span className="text-stone-600">Especialidades:</span>
            <strong className="font-mono text-stone-900">
              {specialtiesList.length}
            </strong>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-brass-400/40 bg-brass-100/50 px-3 py-1.5 text-xs">
            <Sparkles className="h-3.5 w-3.5 text-brass-600" />
            <span className="text-stone-700">Dons:</span>
            <strong className="font-mono text-stone-900">
              {giftsList.length}
            </strong>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-parchment-300 bg-white px-3 py-1.5 text-xs">
            <span className="text-stone-500">Limite (⌊(INT+PRE)/2⌋):</span>
            <strong
              className={`font-mono ${
                isAtTalentCap ? 'text-amber-700' : 'text-argus-800'
              }`}
            >
              {talents.length} / {maxTalentsLimit}
            </strong>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-parchment-300 bg-white px-3 py-1.5 text-xs">
            <span className="text-stone-500">Estresse:</span>
            <strong
              className={`font-mono ${
                currentStress >= maxStress
                  ? 'text-red-700'
                  : currentStress >= 4
                  ? 'text-amber-700'
                  : 'text-stone-900'
              }`}
            >
              {currentStress} / {maxStress}
            </strong>
            <span className="text-stone-300">•</span>
            <span className="text-stone-500">Sanidade:</span>
            <strong className="font-mono text-argus-800">
              {currentSanity} / {maxSanity}
            </strong>
          </div>
        </div>

        <button
          type="button"
          disabled={isAtTalentCap}
          onClick={() => {
            setModalMode('catalog');
            setIsModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-argus-900 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-argus-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Plus className="h-4 w-4 text-brass-400" />
          <span>
            {isAtTalentCap
              ? `Limite atingido (${talents.length}/${maxTalentsLimit})`
              : 'Adicionar Especialidade ou Dom'}
          </span>
        </button>
      </div>

      {/* Painel de Resultado da Invocação de Dom */}
      {invocation && (
        <section
          aria-live="polite"
          className={`rounded-2xl border-2 p-4 shadow-sm transition ${
            !invocation.isRolling &&
            (invocationOnes > 0 || invocation.overloadSanityDrain > 0)
              ? 'border-red-400 bg-red-50/85'
              : 'border-brass-500/45 bg-parchment-50'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-parchment-200 pb-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles className="h-4 w-4 text-brass-600" />
              <h3 className="font-editorial text-lg font-semibold text-stone-900">
                Invocação: {invocation.talentName}
              </h3>
              {invocation.discipline && (
                <span className="rounded-full bg-argus-900 px-2 py-0.5 font-mono text-[10px] font-semibold text-brass-400">
                  {invocation.discipline}
                </span>
              )}
              <span className="rounded-full bg-brass-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-brass-600">
                +{invocation.stressCost} Estresse • Ocultismo ({occultPool}d6)
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="rounded-md border border-parchment-300 bg-white px-2 py-0.5 font-mono text-[10px] text-stone-500">
                Rolagem de Dom • Sem forçar
              </span>
              <button
                type="button"
                onClick={() => setInvocation(null)}
                aria-label="Fechar resultado de invocação"
                className="rounded-lg p-1 text-stone-400 hover:bg-parchment-200 hover:text-stone-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap gap-1.5">
              {invocation.dice.map((die, idx) => (
                <DieFace
                  key={`dom-die-${idx}`}
                  value={die}
                  isRolling={invocation.isRolling}
                />
              ))}
            </div>

            {!invocation.isRolling && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 font-mono text-xs font-bold text-stone-900 ring-1 ring-parchment-300">
                <Trophy className="h-3.5 w-3.5 text-argus-700" />
                {invocationSuccesses}{' '}
                {invocationSuccesses === 1 ? 'Sucesso (6)' : 'Sucessos (6)'}
              </span>
            )}
          </div>

          {!invocation.isRolling && invocation.overloadSanityDrain > 0 && (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#E5C16C] bg-red-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm">
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#E5C16C]" />
              <span>
                Sobrecarga Mental! −{invocation.overloadSanityDrain} Sanidade e
                role na Tabela de Pânico.
              </span>
            </div>
          )}

          {!invocation.isRolling && invocationOnes > 0 && (
            <div className="mt-2 flex items-center gap-2 rounded-xl border border-red-300 bg-red-100 px-3.5 py-2 text-xs font-semibold text-red-900">
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-700" />
              <span>
                Azar na Rolagem de Dom ({invocationOnes}× resultado 1): perda
                direta de −1 ponto de Sanidade!
              </span>
            </div>
          )}
        </section>
      )}

      {/* Grid: Dons / Paranormal & Especialidades Comuns adquiridas */}
      {talents.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-parchment-300 bg-parchment-50 p-10 text-center">
          <BookOpen className="mx-auto mb-2 h-8 w-8 text-stone-400" />
          <h3 className="font-editorial text-lg font-semibold text-stone-800">
            Nenhuma Especialidade ou Dom adquirido
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-stone-500">
            Adicione talentos do catálogo oficial de Epifania ou crie entradas
            personalizadas clicando em{' '}
            <strong>+ Adicionar Especialidade ou Dom</strong>.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Dons Adquiridos */}
          {giftsList.length > 0 && (
            <section
              aria-labelledby="heading-acquired-gifts"
              className="rounded-2xl border border-brass-500/35 bg-parchment-50 p-5 shadow-sm"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-parchment-200 pb-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-brass-600" />
                  <h2
                    id="heading-acquired-gifts"
                    className="font-editorial text-xl font-semibold text-stone-900"
                  >
                    Dons / Paranormal Adquiridos
                  </h2>
                </div>
                <span className="font-mono text-[11px] text-stone-500">
                  Parada de Ocultismo: INT ({intelecto}) + Ocultismo (
                  {occultSkillLevel}) ={' '}
                  <strong className="text-argus-800">{occultPool}d6</strong>
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {giftsList.map((gift) => (
                  <article
                    key={gift.instanceId}
                    className="flex flex-col justify-between rounded-2xl border border-brass-400/45 bg-gradient-to-b from-white to-brass-100/25 p-4 shadow-sm"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {gift.discipline && (
                              <span className="rounded-md bg-argus-900 px-2 py-0.5 font-mono text-[10px] font-semibold text-brass-400">
                                {gift.discipline}
                              </span>
                            )}
                            <span className="rounded-md bg-brass-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-brass-600">
                              {gift.costLabel ??
                                `${gift.minCost} a ${gift.maxCost} Estresse`}
                            </span>
                          </div>
                          <h3 className="mt-1.5 text-sm font-bold text-stone-900">
                            {gift.name}
                          </h3>
                        </div>

                        <button
                          type="button"
                          onClick={() => onRemoveTalent(gift.instanceId)}
                          aria-label={`Remover ${gift.name}`}
                          title="Remover da ficha"
                          className="rounded-lg p-1.5 text-stone-400 transition hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <p className="mt-2 text-xs leading-relaxed text-stone-600">
                        {gift.description}
                      </p>
                    </div>

                    {/* Seletor rápido de Potência (1, 2 ou 3) + Invocar (+X Estresse) */}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-brass-400/25 pt-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                          Potência:
                        </span>
                        <div className="flex items-center gap-1">
                          {[1, 2, 3].map((p) => {
                            const allowed =
                              p >= gift.minCost && p <= gift.maxCost;
                            const active = gift.selectedPotency === p;
                            return (
                              <button
                                key={p}
                                type="button"
                                disabled={!allowed}
                                onClick={() =>
                                  onUpdatePotency(gift.instanceId, p)
                                }
                                className={`rounded-lg px-2 py-1 font-mono text-[11px] font-bold transition ${
                                  active
                                    ? 'bg-argus-900 text-brass-400 shadow-sm'
                                    : allowed
                                    ? 'border border-parchment-300 bg-white text-stone-700 hover:bg-parchment-100'
                                    : 'cursor-not-allowed border border-parchment-200 bg-parchment-100/50 text-stone-300'
                                }`}
                              >
                                {p}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleTriggerInvokeDom(gift)}
                        title={`Soma +${gift.selectedPotency} Estresse (excedente drena Sanidade) e rola ${occultPool}d6`}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-argus-900 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-argus-800"
                      >
                        <Flame className="h-3.5 w-3.5 text-brass-400" />
                        <span>Invocar (+{gift.selectedPotency} Estresse)</span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* Especialidades Comuns Adquiridas */}
          {specialtiesList.length > 0 && (
            <section
              aria-labelledby="heading-acquired-specialties"
              className="rounded-2xl border border-parchment-300 bg-parchment-50 p-5 shadow-sm"
            >
              <div className="mb-4 flex items-center gap-2 border-b border-parchment-200 pb-3">
                <Shield className="h-4 w-4 text-argus-700" />
                <h2
                  id="heading-acquired-specialties"
                  className="font-editorial text-xl font-semibold text-stone-900"
                >
                  Especialidades Adquiridas
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {specialtiesList.map((spec) => (
                  <article
                    key={spec.instanceId}
                    className="flex flex-col justify-between rounded-xl border border-parchment-300 bg-white/90 p-3.5 shadow-sm"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-argus-100 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-argus-900">
                            Especialidade
                          </span>
                          {spec.isCustom && (
                            <span className="rounded-md bg-parchment-200 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-stone-600">
                              Personalizada
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveTalent(spec.instanceId)}
                          aria-label={`Remover ${spec.name}`}
                          title="Remover da ficha"
                          className="rounded-lg p-1 text-stone-400 transition hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <h3 className="mt-1.5 text-sm font-bold text-stone-900">
                        {spec.name}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-stone-600">
                        {spec.description}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Modal / Gaveta de Catálogo & Criação Personalizada */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-catalog-title"
        >
          <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-parchment-300 bg-parchment-50 shadow-2xl">
            <div className="flex items-center justify-between border-b border-parchment-300 bg-parchment-100 px-5 py-4">
              <div>
                <h2
                  id="modal-catalog-title"
                  className="font-editorial text-xl font-semibold text-stone-900"
                >
                  Adicionar Especialidade ou Dom
                </h2>
                <p className="text-xs text-stone-500">
                  Escolha do catálogo oficial de Epifania ou registre uma entrada
                  personalizada.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Fechar modal"
                className="rounded-xl p-1.5 text-stone-500 transition hover:bg-parchment-200 hover:text-stone-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex gap-2 border-b border-parchment-200 bg-parchment-50 px-5 py-3">
              <button
                type="button"
                onClick={() => setModalMode('catalog')}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  modalMode === 'catalog'
                    ? 'bg-argus-900 text-white shadow-sm'
                    : 'border border-parchment-300 bg-white text-stone-700 hover:bg-parchment-100'
                }`}
              >
                Catálogo Oficial ({activeCatalog.length})
              </button>
              <button
                type="button"
                onClick={() => setModalMode('custom')}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  modalMode === 'custom'
                    ? 'bg-argus-900 text-white shadow-sm'
                    : 'border border-parchment-300 bg-white text-stone-700 hover:bg-parchment-100'
                }`}
              >
                Criar Personalizada
              </button>
            </div>

            {modalMode === 'catalog' ? (
              <>
                <div className="flex flex-col gap-3 border-b border-parchment-200 bg-white/70 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'all', label: 'Todos' },
                        { id: 'especialidade', label: 'Especialidades' },
                        { id: 'dom', label: 'Dons / Paranormal' },
                      ] as { id: CatalogFilter; label: string }[]
                    ).map((btn) => (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => setFilter(btn.id)}
                        className={`rounded-lg px-3 py-1.5 font-mono text-[11px] font-semibold transition ${
                          filter === btn.id
                            ? 'bg-brass-500 text-white shadow-sm'
                            : 'border border-parchment-300 bg-parchment-50 text-stone-600 hover:bg-parchment-100'
                        }`}
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>

                  <div className="relative sm:w-64">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Buscar por nome ou palavra-chave..."
                      className="w-full rounded-xl border border-parchment-300 bg-white py-1.5 pl-8 pr-3 text-xs text-stone-800 outline-none focus:border-argus-700"
                    />
                  </div>
                </div>

                <div className="flex-1 space-y-2.5 overflow-y-auto p-5">
                  {filteredCatalog.length === 0 ? (
                    <p className="py-8 text-center text-xs text-stone-500">
                      Nenhum item encontrado para &ldquo;{searchQuery}&rdquo;.
                    </p>
                  ) : (
                    filteredCatalog.map((item) => {
                      const count = acquiredCounts[item.id] ?? 0;
                      const maxStacks = item.maxStacks ?? 1;
                      const isMaxed = count >= maxStacks;

                      return (
                        <div
                          key={item.id}
                          className="flex flex-col justify-between gap-3 rounded-xl border border-parchment-300 bg-white p-3.5 sm:flex-row sm:items-center"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                                  item.category === 'dom'
                                    ? 'bg-argus-900 text-brass-400'
                                    : 'bg-argus-100 text-argus-900'
                                }`}
                              >
                                {item.category === 'dom'
                                  ? item.discipline ?? 'Dom / Paranormal'
                                  : 'Especialidade'}
                              </span>

                              {item.costLabel && (
                                <span className="rounded-md bg-brass-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-brass-600">
                                  {item.costLabel}
                                </span>
                              )}

                              {count > 0 && (
                                <span className="rounded-md bg-emerald-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-800">
                                  {maxStacks > 1
                                    ? `Adquirida (${count}/${maxStacks === 99 ? '∞' : maxStacks})`
                                    : 'Na ficha'}
                                </span>
                              )}
                            </div>

                            <h3 className="mt-1 text-sm font-bold text-stone-900">
                              {item.name}
                            </h3>
                            <p className="mt-0.5 text-xs leading-relaxed text-stone-600">
                              {item.description}
                            </p>
                          </div>

                          <button
                            type="button"
                            disabled={isMaxed || isAtTalentCap}
                            onClick={() => handleAddFromCatalog(item)}
                            className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                              isMaxed || isAtTalentCap
                                ? 'cursor-not-allowed border border-parchment-300 bg-parchment-100 text-stone-400'
                                : 'bg-argus-900 text-white shadow-sm hover:bg-argus-800'
                            }`}
                          >
                            {isMaxed ? (
                              <>
                                <Check className="h-3.5 w-3.5" />
                                <span>Adicionada</span>
                              </>
                            ) : isAtTalentCap ? (
                              <span>Limite ({talents.length}/{maxTalentsLimit})</span>
                            ) : (
                              <>
                                <Plus className="h-3.5 w-3.5 text-brass-400" />
                                <span>Adicionar</span>
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            ) : (
              <form
                onSubmit={handleCreateCustom}
                className="flex-1 space-y-4 overflow-y-auto p-5"
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="custom-talent-name"
                      className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500"
                    >
                      Nome *
                    </label>
                    <input
                      id="custom-talent-name"
                      type="text"
                      required
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      placeholder="Ex.: Olhar do Véu, Veterano de Trincheira..."
                      className="w-full rounded-xl border border-parchment-300 bg-white px-3.5 py-2 text-sm text-stone-900 outline-none focus:border-argus-700"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="custom-talent-category"
                      className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500"
                    >
                      Categoria
                    </label>
                    <select
                      id="custom-talent-category"
                      value={customCategory}
                      onChange={(e) =>
                        setCustomCategory(e.target.value as TalentCategory)
                      }
                      className="w-full rounded-xl border border-parchment-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-900 outline-none focus:border-argus-700"
                    >
                      <option value="especialidade">Especialidade comum</option>
                      <option value="dom">Dom / Paranormal</option>
                    </select>
                  </div>
                </div>

                {customCategory === 'dom' && (
                  <div className="grid grid-cols-1 gap-4 rounded-xl border border-brass-400/35 bg-brass-100/30 p-3.5 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="custom-talent-discipline"
                        className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-600"
                      >
                        Disciplina Mística
                      </label>
                      <input
                        id="custom-talent-discipline"
                        type="text"
                        value={customDiscipline}
                        onChange={(e) => setCustomDiscipline(e.target.value)}
                        placeholder="Ex.: Clarividência, Cronomancia..."
                        className="w-full rounded-xl border border-parchment-300 bg-white px-3 py-2 text-xs text-stone-900 outline-none focus:border-argus-700"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="custom-talent-stress"
                        className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-600"
                      >
                        Custo em Estresse
                      </label>
                      <select
                        id="custom-talent-stress"
                        value={customStressRangeId}
                        onChange={(e) => setCustomStressRangeId(e.target.value)}
                        className="w-full rounded-xl border border-parchment-300 bg-white px-3 py-2 text-xs font-medium text-stone-900 outline-none focus:border-argus-700"
                      >
                        {STRESS_RANGE_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="custom-talent-desc"
                    className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500"
                  >
                    Descrição dos Efeitos *
                  </label>
                  <textarea
                    id="custom-talent-desc"
                    rows={4}
                    required
                    value={customDescription}
                    onChange={(e) => setCustomDescription(e.target.value)}
                    placeholder="Descreva os bônus mecânicos, alcance, gatilhos ou efeitos por Potência..."
                    className="w-full resize-y rounded-xl border border-parchment-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-stone-800 outline-none focus:border-argus-700"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="rounded-xl border border-parchment-300 bg-white px-4 py-2 text-xs font-medium text-stone-700 hover:bg-parchment-100"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-argus-900 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-argus-800"
                  >
                    <Dices className="h-3.5 w-3.5 text-brass-400" />
                    <span>Criar e Adicionar à Ficha</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
