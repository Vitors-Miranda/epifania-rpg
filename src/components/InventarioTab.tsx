import React, { useMemo, useState } from 'react';
import {
  Backpack,
  Check,
  Minus,
  Package,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { EQUIPMENT_CATALOG } from '../data/equipmentCatalog';
import type { EquipmentItem, InventoryEntry } from '../types/character';

interface InventarioTabProps {
  inventory: InventoryEntry[];
  customEquipment: EquipmentItem[];
  catalogItems?: EquipmentItem[];
  /** Marca/desmarca o item como "Em cena" (equipado). */
  onToggleEquipped: (itemId: string) => void;
  /** Remove uma unidade do item (ou a entrada, se for a última). */
  onRemoveItem: (itemId: string) => void;
  /** Ajusta a quantidade (+1/-1) sem mexer no saldo. */
  onAdjustQuantity: (item: EquipmentItem, delta: number) => void;
  onGoToEquipment: () => void;
}

function formatWeight(w: number): string {
  return Number.isInteger(w) ? String(w) : w.toFixed(2).replace(/\.?0+$/, '');
}

/**
 * Aba "Inventário": o que o agente carrega agora (nome, quantidade, peso,
 * notas/descrição e status Em cena/Guardado), com ações de usar/guardar e
 * remover. A aba "Equipamento" continua sendo a loja/catálogo, armadura e
 * carga máxima; aqui é a lista direta do que está em posse na ficha.
 */
export const InventarioTab: React.FC<InventarioTabProps> = ({
  inventory,
  customEquipment,
  catalogItems = [],
  onToggleEquipped,
  onRemoveItem,
  onAdjustQuantity,
  onGoToEquipment,
}) => {
  const [onlyInPlay, setOnlyInPlay] = useState(false);

  const itemById = useMemo(() => {
    const map = new Map<string, EquipmentItem>();
    for (const item of EQUIPMENT_CATALOG) map.set(item.id, item);
    for (const item of catalogItems) map.set(item.id, item);
    for (const item of customEquipment) map.set(item.id, item);
    return map;
  }, [catalogItems, customEquipment]);

  const rows = useMemo(() => {
    return inventory
      .map((entry) => {
        const item = itemById.get(entry.itemId);
        return item ? { entry, item } : null;
      })
      .filter((row): row is { entry: InventoryEntry; item: EquipmentItem } => row !== null);
  }, [inventory, itemById]);

  const visibleRows = onlyInPlay
    ? rows.filter((row) => row.entry.equipped)
    : rows;

  const totalUnits = rows.reduce((sum, r) => sum + r.entry.quantity, 0);
  const totalWeight = rows.reduce(
    (sum, r) => sum + (r.item.weight ?? 0) * r.entry.quantity,
    0
  );
  const equippedCount = rows.filter((r) => r.entry.equipped).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-brass-600">
            Posse do Agente • Em cena / Guardado
          </p>
          <h2 className="mt-1 font-editorial text-2xl font-semibold tracking-tight text-stone-900">
            Inventário ({totalUnits} {totalUnits === 1 ? 'item' : 'itens'})
          </h2>
          <p className="mt-1 text-xs text-stone-600">
            Itens que o agente carrega agora. Marque{' '}
            <strong className="text-stone-800">Em cena</strong> para o que está à
            mão (arma, lanterna, item equipado). Para comprar, ver carga máxima
            ou ajustar armadura, use a aba{' '}
            <button
              type="button"
              onClick={onGoToEquipment}
              className="font-semibold text-argus-800 underline decoration-brass-500 underline-offset-2 hover:text-argus-900"
            >
              Equipamento
            </button>
            .
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-parchment-300 bg-white px-3 py-1 font-mono text-[11px] text-stone-600">
            Peso total {formatWeight(totalWeight)}
          </span>
          <button
            type="button"
            onClick={() => setOnlyInPlay((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              onlyInPlay
                ? 'border-argus-900 bg-argus-900 text-parchment-50'
                : 'border-parchment-300 bg-white text-stone-700 hover:bg-parchment-50'
            }`}
          >
            <Check className="h-3.5 w-3.5" />
            Só em cena ({equippedCount})
          </button>
        </div>
      </div>

      {visibleRows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-parchment-300 bg-white/70 p-10 text-center">
          <Package className="mx-auto mb-2 h-8 w-8 text-stone-400" />
          <h3 className="font-editorial text-lg font-semibold text-stone-800">
            {rows.length === 0 ? 'Inventário vazio' : 'Nenhum item em cena'}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-stone-500">
            {rows.length === 0
              ? 'Adicione itens pela aba Equipamento (loja) ou aguarde o envio de itens pelo Mestre.'
              : 'Marque itens como "Em cena" no inventário para vê-los aqui.'}
          </p>
          {rows.length === 0 && (
            <button
              type="button"
              onClick={onGoToEquipment}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-argus-900 px-4 py-2 text-xs font-semibold text-parchment-50"
            >
              <Backpack className="h-3.5 w-3.5 text-brass-400" />
              Abrir Equipamento
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visibleRows.map(({ entry, item }) => {
            const isEquipped = Boolean(entry.equipped);
            return (
              <article
                key={entry.itemId}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-sm transition ${
                  isEquipped
                    ? 'border-brass-500 ring-1 ring-brass-500/40'
                    : 'border-parchment-300'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate font-editorial text-base font-semibold text-stone-900">
                        {item.name}
                      </h3>
                      <p className="truncate font-mono text-[10px] uppercase tracking-wider text-stone-500">
                        {item.category}
                        {item.isCustom ? ' • Personalizado' : ''}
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

                  <dl className="mt-3 grid grid-cols-3 gap-1.5 text-center">
                    <div className="rounded-lg border border-parchment-200 bg-parchment-50 px-1.5 py-1">
                      <dt className="font-mono text-[9px] uppercase text-stone-500">Qtd.</dt>
                      <dd className="font-mono text-sm font-bold text-stone-900">
                        {entry.quantity}
                      </dd>
                    </div>
                    <div className="rounded-lg border border-parchment-200 bg-parchment-50 px-1.5 py-1">
                      <dt className="font-mono text-[9px] uppercase text-stone-500">Peso</dt>
                      <dd className="font-mono text-sm font-bold text-stone-900">
                        {formatWeight((item.weight ?? 0) * entry.quantity)}
                      </dd>
                    </div>
                    <div className="rounded-lg border border-parchment-200 bg-parchment-50 px-1.5 py-1">
                      <dt className="font-mono text-[9px] uppercase text-stone-500">Unit.</dt>
                      <dd className="font-mono text-sm font-bold text-stone-900">
                        {formatWeight(item.weight ?? 0)}
                      </dd>
                    </div>
                  </dl>

                  {(item.summary || item.description) && (
                    <p className="mt-2.5 line-clamp-3 text-xs leading-relaxed text-stone-600">
                      {item.summary || item.description}
                    </p>
                  )}
                  {item.stats?.damage || item.stats?.armor || item.stats?.bonus ? (
                    <p className="mt-1.5 font-mono text-[10px] text-argus-800">
                      {[
                        item.stats.damage ? `Dano: ${item.stats.damage}` : null,
                        item.stats.armor ? `Armadura: ${item.stats.armor}` : null,
                        item.stats.bonus ? `Bônus: ${item.stats.bonus}` : null,
                      ]
                        .filter(Boolean)
                        .join(' • ')}
                    </p>
                  ) : null}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-parchment-200 pt-3">
                  <button
                    type="button"
                    onClick={() => onToggleEquipped(entry.itemId)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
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
                        <Check className="h-3 w-3" /> Usar em cena
                      </>
                    )}
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Diminuir quantidade de ${item.name}`}
                      onClick={() => onAdjustQuantity(item, -1)}
                      className="rounded-lg border border-parchment-300 bg-white p-1.5 text-stone-600 hover:bg-parchment-100"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Aumentar quantidade de ${item.name}`}
                      onClick={() => onAdjustQuantity(item, 1)}
                      className="rounded-lg border border-parchment-300 bg-white p-1.5 text-stone-600 hover:bg-parchment-100"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(entry.itemId)}
                      className="ml-1 inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3 w-3" />
                      Remover
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
