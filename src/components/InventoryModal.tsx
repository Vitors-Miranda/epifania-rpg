import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Loader2, PackageOpen, Plus, X } from 'lucide-react';
import { EQUIPMENT_CATALOG } from '../data/equipmentCatalog';
import type { EquipmentItem, CharacterSheetState } from '../types/character';
import { ItemArtwork } from './ItemArtwork';
import type { CampaignInventoryItemInput } from '../lib/api/tableApi';

interface InventoryModalProps {
  open: boolean;
  onClose: () => void;
  sheet: CharacterSheetState;
  catalogItems: EquipmentItem[];
  /** Busca a ficha atualizada no backend sempre que o modal abre. */
  onRefresh?: () => Promise<void> | void;
  /** Adiciona um item na ficha real do backend (campanha/mapa tático). */
  onAddItem?: (input: CampaignInventoryItemInput) => Promise<void>;
}

const EMPTY_FORM = {
  name: '',
  weight: '0',
  quantity: '1',
  description: '',
  category: 'Equipamentos',
  imageUrl: '',
};

function formatWeight(w: number): string {
  return Number.isFinite(w)
    ? w.toFixed(2).replace(/\.?0+$/, '') || '0'
    : '0';
}

/**
 * Inventário separado da Ficha/Dossiê. Renderizado em portal próprio, fora
 * da árvore do livro, com leitura da ficha real e adição de itens em campanha.
 */
export const InventoryModal: React.FC<InventoryModalProps> = ({
  open,
  onClose,
  sheet,
  catalogItems,
  onRefresh,
  onAddItem,
}) => {
  const reduced = useReducedMotion();
  const [isAdding, setIsAdding] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  // Atualiza a cada abertura do modal, sem depender da identidade do callback
  // (que muda a cada render do App e causaria loop de refresh).
  useEffect(() => {
    if (!open) {
      setIsAdding(false);
      setForm(EMPTY_FORM);
      setFormError(null);
      setRefreshing(false);
      return;
    }
    let cancelled = false;
    const refresh = onRefreshRef.current;
    if (refresh) {
      setRefreshing(true);
      Promise.resolve(refresh())
        .catch(() => undefined)
        .finally(() => {
          if (!cancelled) setRefreshing(false);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [open]);

  // Esc fecha somente este modal (não há livro/dossiê aberto junto).
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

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
      .filter((entry) => entry.quantity > 0)
      .map((entry) => {
        const found = byId.get(entry.itemId);
        const item: EquipmentItem =
          found ??
          ({
            id: entry.itemId,
            name: entry.itemId,
            category: 'Equipamentos',
            price: 0,
            weight: 0,
            description: 'Item registrado na ficha.',
            summary: 'Item registrado na ficha.',
            stats: {},
          } as EquipmentItem);
        return { entry, item };
      });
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

  if (typeof document === 'undefined') return null;

  const startAdding = (event: React.MouseEvent) => {
    event.stopPropagation();
    setForm(EMPTY_FORM);
    setFormError(null);
    setIsAdding(true);
  };

  const submitItem = async (event: React.FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (!onAddItem || isSaving) return;
    const name = form.name.trim();
    if (!name) {
      setFormError('Informe o nome do item.');
      return;
    }
    const weight = Number(form.weight.replace(',', '.'));
    const quantity = Number(form.quantity);
    setFormError(null);
    setIsSaving(true);
    try {
      await onAddItem({
        name,
        weight: Number.isFinite(weight) && weight >= 0 ? weight : 0,
        quantity:
          Number.isFinite(quantity) && quantity >= 1
            ? Math.min(99, Math.round(quantity))
            : 1,
        description: form.description.trim(),
        category: form.category.trim() || 'Equipamentos',
        imageUrl: form.imageUrl.trim() || undefined,
      });
      setIsAdding(false);
      setForm(EMPTY_FORM);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Não foi possível salvar o item.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="inventory-modal"
          className="epifania-dark fixed inset-0 z-[95] flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.18 }}
          onMouseDown={(event) => {
            event.stopPropagation();
            if (event.target === event.currentTarget) onClose();
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Inventário do investigador"
            data-qa="journal-inventory-modal"
            initial={reduced ? false : { opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.99 }}
            transition={{
              duration: reduced ? 0 : 0.22,
              ease: [0.22, 1, 0.36, 1],
            }}
            onMouseDown={(event) => event.stopPropagation()}
            className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#b9a57e] bg-[#efe5cf] text-[#241b12] shadow-[0_36px_80px_-24px_rgba(0,0,0,0.9)]"
          >
            <header className="flex shrink-0 items-start justify-between gap-3 border-b border-[#b9a57e]/70 bg-[#132a21] px-4 py-3 text-[#f1e4c6] sm:px-5">
              <div className="min-w-0">
                <p className="font-mono text-[9px] font-bold uppercase tracking-[0.24em] text-[#d4a853]">
                  Inventário de campo • Agência Argus
                </p>
                <h2 className="mt-0.5 font-editorial text-2xl font-semibold leading-tight">
                  Inventário
                </h2>
                <p
                  data-qa="inventory-modal-summary"
                  className="mt-0.5 font-mono text-[10px] text-[#f1e4c6]/80"
                >
                  {totalItems} {totalItems === 1 ? 'item' : 'itens'} • carga{' '}
                  {formatWeight(totalWeight)}/{capacity}
                </p>
              </div>
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onClose();
                }}
                aria-label="Fechar inventário"
                title="Fechar (Esc)"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#d4a853]/35 bg-black/25 text-[#f1e4c6] transition hover:border-[#d4a853]/80 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            <div className="epifania-book-scroll min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
              {onAddItem && isAdding && (
                <form
                  onSubmit={submitItem}
                  onMouseDown={(event) => event.stopPropagation()}
                  data-qa="inventory-add-form"
                  className="mb-4 rounded-xl border border-[#9a6f26]/60 bg-[#f7f1e2] p-4 shadow-sm"
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h3 className="font-editorial text-base font-semibold text-[#3a2c1d]">
                      Adicionar item encontrado
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAdding(false);
                        setFormError(null);
                      }}
                      className="text-[11px] font-semibold text-[#7a6a52] hover:text-[#3a2c1d]"
                    >
                      Cancelar
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="sm:col-span-2 text-[11px] font-semibold text-[#5a452a]">
                      Nome do item *
                      <input
                        data-qa="inventory-add-name"
                        value={form.name}
                        onChange={(event) =>
                          setForm((prev) => ({
                            ...prev,
                            name: event.target.value,
                          }))
                        }
                        placeholder="Ex.: Chave de bronze da capela"
                        autoFocus
                        className="mt-1 w-full rounded-lg border border-[#b9a57e] bg-white/80 px-2.5 py-1.5 text-sm text-[#221910] outline-none focus:border-[#9a6f26]"
                      />
                    </label>
                    <label className="text-[11px] font-semibold text-[#5a452a]">
                      Peso{' '}
                      <span className="font-normal text-[#7a6a52]">(opcional)</span>
                      <input
                        data-qa="inventory-add-weight"
                        type="number"
                        min="0"
                        step="0.1"
                        value={form.weight}
                        onChange={(event) =>
                          setForm((prev) => ({
                            ...prev,
                            weight: event.target.value,
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-[#b9a57e] bg-white/80 px-2.5 py-1.5 text-sm text-[#221910] outline-none focus:border-[#9a6f26]"
                      />
                    </label>
                    <label className="text-[11px] font-semibold text-[#5a452a]">
                      Quantidade{' '}
                      <span className="font-normal text-[#7a6a52]">(opcional)</span>
                      <input
                        data-qa="inventory-add-quantity"
                        type="number"
                        min="1"
                        step="1"
                        value={form.quantity}
                        onChange={(event) =>
                          setForm((prev) => ({
                            ...prev,
                            quantity: event.target.value,
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-[#b9a57e] bg-white/80 px-2.5 py-1.5 text-sm text-[#221910] outline-none focus:border-[#9a6f26]"
                      />
                    </label>
                    <label className="text-[11px] font-semibold text-[#5a452a]">
                      Categoria{' '}
                      <span className="font-normal text-[#7a6a52]">(opcional)</span>
                      <input
                        data-qa="inventory-add-category"
                        value={form.category}
                        onChange={(event) =>
                          setForm((prev) => ({
                            ...prev,
                            category: event.target.value,
                          }))
                        }
                        placeholder="Equipamentos"
                        className="mt-1 w-full rounded-lg border border-[#b9a57e] bg-white/80 px-2.5 py-1.5 text-sm text-[#221910] outline-none focus:border-[#9a6f26]"
                      />
                    </label>
                    <label className="text-[11px] font-semibold text-[#5a452a]">
                      URL da foto{' '}
                      <span className="font-normal text-[#7a6a52]">(opcional)</span>
                      <input
                        data-qa="inventory-add-image"
                        type="url"
                        value={form.imageUrl}
                        onChange={(event) =>
                          setForm((prev) => ({
                            ...prev,
                            imageUrl: event.target.value,
                          }))
                        }
                        placeholder="https://..."
                        className="mt-1 w-full rounded-lg border border-[#b9a57e] bg-white/80 px-2.5 py-1.5 text-sm text-[#221910] outline-none focus:border-[#9a6f26]"
                      />
                    </label>
                    <label className="sm:col-span-2 text-[11px] font-semibold text-[#5a452a]">
                      Descrição / efeito{' '}
                      <span className="font-normal text-[#7a6a52]">(opcional)</span>
                      <textarea
                        data-qa="inventory-add-description"
                        value={form.description}
                        onChange={(event) =>
                          setForm((prev) => ({
                            ...prev,
                            description: event.target.value,
                          }))
                        }
                        rows={2}
                        placeholder="O que o item faz ou onde foi encontrado..."
                        className="mt-1 w-full resize-none rounded-lg border border-[#b9a57e] bg-white/80 px-2.5 py-1.5 text-sm text-[#221910] outline-none focus:border-[#9a6f26]"
                      />
                    </label>
                  </div>
                  {formError && (
                    <p role="alert" className="mt-2 text-[11px] font-semibold text-rose-700">
                      {formError}
                    </p>
                  )}
                  <div className="mt-3 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsAdding(false);
                        setFormError(null);
                      }}
                      className="rounded-lg border border-[#b9a57e] bg-white/70 px-3 py-1.5 text-xs font-semibold text-[#5a452a] hover:bg-white"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      data-qa="inventory-add-submit"
                      disabled={isSaving}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#132a21] px-3.5 py-1.5 text-xs font-semibold text-[#f1e4c6] transition hover:bg-[#1b3a2e] disabled:opacity-60"
                    >
                      {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Salvar item
                    </button>
                  </div>
                </form>
              )}

              {inventoryRows.length === 0 && (
                <div className="mb-3 rounded-xl border border-dashed border-[#b9a57e] bg-[#f7f1e2]/70 px-4 py-6 text-center">
                  <PackageOpen className="mx-auto mb-2 h-8 w-8 text-[#9a8a70]" />
                  <p className="font-editorial text-lg font-semibold text-[#3a2c1d]">
                    Inventário vazio
                  </p>
                  <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#7a6a52]">
                    Itens comprados na loja ou obtidos na missão aparecerão aqui.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {inventoryRows.map(({ entry, item }) => {
                  const isEquipped = Boolean(entry.equipped);
                  return (
                    <article
                      key={entry.itemId}
                      data-qa={`journal-inventory-item-${item.id}`}
                      className="flex flex-col overflow-hidden rounded-xl border border-[#b9a57e]/80 bg-[#f7f1e2] shadow-sm"
                    >
                      <ItemArtwork item={item} size="sm" showPill />
                      <div className="flex flex-1 flex-col p-3">
                        <div className="flex items-start justify-between gap-2">
                          <h3
                            title={item.name}
                            className="min-w-0 truncate text-sm font-bold text-[#221910]"
                          >
                            {item.name}
                          </h3>
                          {isEquipped && (
                            <span className="shrink-0 rounded-full bg-[#132a21] px-2 py-0.5 font-mono text-[8px] font-bold uppercase text-[#f1e4c6]">
                              Em cena
                            </span>
                          )}
                        </div>
                        <p className="mt-1 font-mono text-[10px] font-semibold text-[#5a452a]">
                          Peso: {formatWeight(item.weight)}
                          {entry.quantity > 1 ? ` • Qtd: ${entry.quantity}` : ''}
                        </p>
                        <p className="mt-1.5 line-clamp-3 text-[11px] leading-snug text-[#6b5a44]">
                          {item.summary || item.description}
                        </p>
                      </div>
                    </article>
                  );
                })}

                {onAddItem && (
                  <button
                    type="button"
                    data-qa="inventory-add-item-card"
                    aria-label="Adicionar item ao inventário"
                    onClick={startAdding}
                    disabled={isSaving}
                    className="group flex min-h-[190px] flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#9a6f26]/60 bg-[#f7f1e2]/50 p-4 text-center transition hover:border-[#9a6f26] hover:bg-[#f7f1e2] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9a6f26]/50 disabled:cursor-wait disabled:opacity-60"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#9a6f26]/50 bg-[#ead9b3]/70 text-[#7a4b1e] transition group-hover:scale-105">
                      <Plus className="h-5 w-5" />
                    </span>
                    <span className="font-editorial text-base font-semibold text-[#3a2c1d]">
                      Adicionar item
                    </span>
                    <span className="text-[11px] leading-snug text-[#7a6a52]">
                      Registre um item encontrado ou obtido na sessão, sem custo.
                    </span>
                  </button>
                )}
              </div>

              {refreshing && (
                <p className="mt-3 inline-flex items-center gap-1.5 font-mono text-[10px] text-[#7a6a52]">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Atualizando inventário...
                </p>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
