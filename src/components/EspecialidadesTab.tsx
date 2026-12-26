import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Plus,
  Search,
  Shield,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { SPECIALTIES_CATALOG } from '../data/specialtiesCatalog';
import type {
  AcquiredTalent,
  CatalogTalent,
  TalentCategory,
} from '../types/character';

interface EspecialidadesTabProps {
  talents: AcquiredTalent[];
  catalogAbilities?: CatalogTalent[];
  maxTalentsLimit: number;
  onAddTalent: (talent: AcquiredTalent) => void;
  onRemoveTalent: (instanceId: string) => void;
}

type ModalMode = 'catalog' | 'custom';
type CatalogFilter = 'all' | 'especialidade' | 'dom';

/**
 * Gestao de Especialidades e Dons da ficha. O foco mecanico e narrativo
 * completo vive na Arvore de Habilidades; aqui apenas adicionamos ou removemos
 * talentos com nome, tipo e descricao curta, sem vinculo com rolagens de dados.
 */
export const EspecialidadesTab: React.FC<EspecialidadesTabProps> = ({
  talents,
  catalogAbilities,
  maxTalentsLimit,
  onAddTalent,
  onRemoveTalent,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<ModalMode>('catalog');
  const [filter, setFilter] = useState<CatalogFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] =
    useState<TalentCategory>('especialidade');
  const [customDiscipline, setCustomDiscipline] = useState('');
  const [customDescription, setCustomDescription] = useState('');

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
    const newEntry: AcquiredTalent = {
      instanceId: `${item.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      catalogId: item.id,
      name: item.name,
      category: item.category,
      discipline: item.discipline,
      costLabel: item.costLabel,
      minCost: 0,
      maxCost: 0,
      selectedPotency: 0,
      slotCost: item.slotCost,
      description: item.description,
    };
    onAddTalent(newEntry);
  };

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = customName.trim();
    const trimmedDesc = customDescription.trim();
    if (!trimmedName || !trimmedDesc) return;

    const isDom = customCategory === 'dom';
    const newEntry: AcquiredTalent = {
      instanceId: `custom-${Date.now()}`,
      name: trimmedName,
      category: customCategory,
      discipline: isDom
        ? customDiscipline.trim() || 'Disciplina Personalizada'
        : undefined,
      costLabel: isDom ? '1 Estresse' : undefined,
      minCost: isDom ? 1 : 0,
      maxCost: isDom ? 1 : 0,
      selectedPotency: 0,
      slotCost: 1,
      description: trimmedDesc,
      isCustom: true,
    };

    onAddTalent(newEntry);
    setCustomName('');
    setCustomDiscipline('');
    setCustomDescription('');
    setIsModalOpen(false);
  };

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
            <span className="text-stone-500">Capacidade máxima:</span>
            <strong
              className={`font-mono ${
                isAtTalentCap ? 'text-amber-700' : 'text-argus-800'
              }`}
            >
              {talents.length} / {maxTalentsLimit}
            </strong>
          </div>

          <p className="text-[11px] text-stone-500">
            A evolução narrativa fica na Árvore de Habilidades.
          </p>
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

      {/* Grid: Dons & Especialidades Comuns adquiridas */}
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
                    Dons Adquiridos
                  </h2>
                </div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-stone-500">
                  {giftsList.length} {giftsList.length === 1 ? 'dom' : 'dons'}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {giftsList.map((gift) => (
                  <article
                    key={gift.instanceId}
                    className="flex flex-col rounded-2xl border border-brass-400/45 bg-gradient-to-b from-white to-brass-100/25 p-4 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-argus-900 px-2 py-0.5 font-mono text-[10px] font-semibold text-brass-400">
                            Dom
                          </span>
                          {gift.discipline && (
                            <span className="rounded-md bg-brass-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-brass-600">
                              {gift.discipline}
                            </span>
                          )}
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

                    <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-stone-600">
                      {gift.description}
                    </p>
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
                    className="flex flex-col rounded-xl border border-parchment-300 bg-white/90 p-3.5 shadow-sm"
                  >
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
                    <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-stone-600">
                      {spec.description}
                    </p>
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
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setIsModalOpen(false);
          }}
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
                        { id: 'dom', label: 'Dons' },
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
                                  ? item.discipline ?? 'Dom'
                                  : 'Especialidade'}
                              </span>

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
                            <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-stone-600">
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
                      <option value="dom">Dom</option>
                    </select>
                  </div>
                </div>

                {customCategory === 'dom' && (
                  <div className="rounded-xl border border-brass-400/35 bg-brass-100/30 p-3.5">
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
                )}

                <div>
                  <label
                    htmlFor="custom-talent-desc"
                    className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500"
                  >
                    Descrição narrativa *
                  </label>
                  <textarea
                    id="custom-talent-desc"
                    rows={4}
                    required
                    value={customDescription}
                    onChange={(e) => setCustomDescription(e.target.value)}
                    placeholder="Descreva o efeito narrativo e as evoluções possíveis na Árvore de Habilidades..."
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
                    <Plus className="h-3.5 w-3.5 text-brass-400" />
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
