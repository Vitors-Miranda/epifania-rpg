import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Backpack,
  Check,
  Coins,
  Minus,
  PackageOpen,
  Pencil,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { EQUIPMENT_CATALOG } from '../data/equipmentCatalog';
import type {
  EquipmentCategory,
  EquipmentItem,
  InventoryEntry,
} from '../types/character';
import { ItemArtwork } from './ItemArtwork';

interface EquipamentoTabProps {
  forca: number;
  catalogItems?: EquipmentItem[];
  customEquipment: EquipmentItem[];
  inventory: InventoryEntry[];
  moneyBalance: number;
  moneySpent: number;
  onBuyItem: (item: EquipmentItem, quantity: number) => void;
  onSellOrRemoveItem: (item: EquipmentItem, quantityToSell: number) => void;
  onAddCustomItem: (item: EquipmentItem) => void;
  onUpdateMoneyBalance: (nextBalance: number) => void;
}

type EquipmentSubTab = 'catalogo' | 'inventario';
type CategoryFilter = 'Todos os tipos' | EquipmentCategory;

const CATEGORY_OPTIONS: CategoryFilter[] = [
  'Todos os tipos',
  'Armas',
  'Equipamentos',
];
/** Armaduras ficam reservadas para reativação futura; fora da loja ativa. */
const ACTIVE_STORE_CATEGORIES = new Set(['Armas', 'Equipamentos']);

function formatWeight(w: number): string {
  return Number.isInteger(w) ? String(w) : w.toFixed(2).replace(/\.?0+$/, '');
}

export const EquipamentoTab: React.FC<EquipamentoTabProps> = ({
  forca,
  catalogItems = [],
  customEquipment = [],
  inventory = [],
  moneyBalance,
  moneySpent,
  onBuyItem,
  onSellOrRemoveItem,
  onAddCustomItem,
  onUpdateMoneyBalance,
}) => {
  const [subTab, setSubTab] = useState<EquipmentSubTab>('catalogo');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] =
    useState<CategoryFilter>('Todos os tipos');
  const [selectedItemId, setSelectedItemId] = useState<string>(
    EQUIPMENT_CATALOG[3]?.id ?? EQUIPMENT_CATALOG[0].id
  );
  const [detailQty, setDetailQty] = useState(1);

  // Edição de saldo pelo jogador ou Mestre
  const [isEditingMoney, setIsEditingMoney] = useState(false);
  const [draftMoney, setDraftMoney] = useState(String(moneyBalance));

  // Modal de criação personalizada de item
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customDesc, setCustomDesc] = useState('');
  const [customCategory, setCustomCategory] =
    useState<EquipmentCategory>('Equipamentos');
  const [customWeight, setCustomWeight] = useState('0.5');
  const [customPrice, setCustomPrice] = useState('50');
  const [customBonus, setCustomBonus] = useState('');
  const [customDamage, setCustomDamage] = useState('');
  const [customRange, setCustomRange] = useState('');
  const [customArmor, setCustomArmor] = useState('');
  const [customImageUrl, setCustomImageUrl] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const allCatalogItems = useMemo(() => {
    const base =
      catalogItems && catalogItems.length > 0
        ? catalogItems
        : EQUIPMENT_CATALOG;
    const map = new Map<string, EquipmentItem>();
    for (const item of base) map.set(item.id, item);
    for (const item of customEquipment) map.set(item.id, item);
    return Array.from(map.values());
  }, [catalogItems, customEquipment]);

  const itemById = useMemo(() => {
    const map = new Map<string, EquipmentItem>();
    for (const item of allCatalogItems) {
      map.set(item.id, item);
    }
    return map;
  }, [allCatalogItems]);

  const inventoryItems = useMemo(() => {
    return inventory
      .map((entry) => {
        const item = itemById.get(entry.itemId);
        return item ? { item, quantity: entry.quantity } : null;
      })
      .filter(
        (pair): pair is { item: EquipmentItem; quantity: number } =>
          pair !== null
      );
  }, [inventory, itemById]);

  const maxCarryLimit = forca * 2;
  const currentCarryWeight = useMemo(() => {
    return inventoryItems.reduce(
      (sum, pair) => sum + pair.item.weight * pair.quantity,
      0
    );
  }, [inventoryItems]);

  const totalOwnedCount = useMemo(
    () => inventoryItems.reduce((sum, pair) => sum + pair.quantity, 0),
    [inventoryItems]
  );

  const isOverloaded = currentCarryWeight > maxCarryLimit;
  const weightPct = Math.min(
    100,
    Math.round((currentCarryWeight / Math.max(1, maxCarryLimit)) * 100)
  );

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allCatalogItems.filter((item) => {
      if (!ACTIVE_STORE_CATEGORIES.has(item.category)) return false;
      if (
        categoryFilter !== 'Todos os tipos' &&
        item.category !== categoryFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q)
      );
    });
  }, [allCatalogItems, categoryFilter, searchQuery]);

  const selectedItem =
    itemById.get(selectedItemId) ?? filteredCatalog[0] ?? allCatalogItems[0];

  const handleSelectItem = (item: EquipmentItem) => {
    setSelectedItemId(item.id);
    setDetailQty(1);
  };

  const handleSaveMoney = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(draftMoney);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      onUpdateMoneyBalance(Math.round(parsed));
    }
    setIsEditingMoney(false);
  };

  const handleUploadImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 400;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setCustomImageUrl(canvas.toDataURL('image/jpeg', 0.82));
        } else if (typeof reader.result === 'string') {
          setCustomImageUrl(reader.result);
        }
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmitCustomItem = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = customTitle.trim();
    const trimmedDesc = customDesc.trim();
    if (!trimmedTitle || !trimmedDesc) return;

    const weightVal = Math.max(0, Number(customWeight) || 0);
    const priceVal = Math.max(0, Math.round(Number(customPrice) || 0));

    const summaryParts: string[] = [];
    if (customBonus.trim()) summaryParts.push(`Bônus ${customBonus.trim()}`);
    if (customDamage.trim()) summaryParts.push(`Dano ${customDamage.trim()}`);
    if (customArmor.trim()) summaryParts.push(`Armadura ${customArmor.trim()}`);
    if (customRange.trim()) summaryParts.push(customRange.trim());

    const newItem: EquipmentItem = {
      id: `custom-eq-${Date.now()}`,
      name: trimmedTitle,
      category: customCategory,
      price: priceVal,
      weight: weightVal,
      summary: summaryParts.join(' • ') || customCategory,
      description: trimmedDesc,
      stats: {
        bonus: customBonus.trim() || undefined,
        damage: customDamage.trim() || undefined,
        range: customRange.trim() || undefined,
        armor: customArmor.trim() || undefined,
      },
      imageUrl: customImageUrl.trim() || undefined,
      isCustom: true,
    };

    onAddCustomItem(newItem);
    setSelectedItemId(newItem.id);
    setCustomTitle('');
    setCustomDesc('');
    setCustomBonus('');
    setCustomDamage('');
    setCustomRange('');
    setCustomArmor('');
    setCustomImageUrl('');
    setIsCustomModalOpen(false);
  };

  return (
    <div className="space-y-3">
      {/* Cabeçalho Superior Compacto da Aba Itens + 2 Cards de Status */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-parchment-300 bg-[#F7F5EE] p-3 shadow-sm lg:flex-row lg:items-center">
        <div>
          <h2 className="font-editorial text-xl font-semibold tracking-tight text-stone-900">
            Equipamento e Suprimentos
          </h2>
          <p className="text-[11px] text-stone-500">
            Catálogo dos anos 1930, limite de carga e patrimônio do agente.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:w-auto">
          {/* Card 1: Peso / Carga */}
          <div
            className={`min-w-[215px] rounded-xl border p-3 transition ${
              isOverloaded
                ? 'border-red-300 bg-red-50/80'
                : 'border-parchment-300 bg-white/85'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-700">
                <Backpack
                  className={`h-3.5 w-3.5 ${
                    isOverloaded ? 'text-red-500' : 'text-[#E5C16C]'
                  }`}
                />
                Peso / Carga
              </span>
              <span
                className={`font-mono text-xs font-bold ${
                  isOverloaded ? 'text-red-700' : 'text-stone-900'
                }`}
              >
                {formatWeight(currentCarryWeight)} / {maxCarryLimit} itens
              </span>
            </div>

            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-parchment-200">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isOverloaded
                    ? 'bg-red-600'
                    : weightPct >= 80
                    ? 'bg-[#E5C16C]'
                    : 'bg-[#1D3126]'
                }`}
                style={{ width: `${weightPct}%` }}
              />
            </div>

            {isOverloaded ? (
              <p className="mt-1.5 flex items-center gap-1 font-mono text-[10px] font-semibold text-red-700">
                <AlertTriangle className="h-3 w-3 shrink-0" />
                Sobrecarga acima do limite de carga
              </p>
            ) : (
              <p className="mt-1 font-mono text-[10px] text-stone-400">
                Capacidade definida pela Força
              </p>
            )}
          </div>

          {/* Card 2: Dinheiro / Orçamento */}
          <div className="min-w-[235px] rounded-xl border border-parchment-300 bg-white/85 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-700">
                <Coins className="h-3.5 w-3.5 text-[#9A6F26]" />
                Orçamento
              </span>
              {!isEditingMoney && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftMoney(String(moneyBalance));
                    setIsEditingMoney(true);
                  }}
                  title="Ajustar saldo disponível"
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10px] text-stone-500 transition hover:bg-parchment-200 hover:text-stone-900"
                >
                  <Pencil className="h-2.5 w-2.5" />
                  Editar
                </button>
              )}
            </div>

            {!isEditingMoney ? (
              <>
                <p className="mt-1.5 font-mono text-xs font-semibold text-stone-900">
                  <span className="text-stone-500">${moneySpent} gastos</span> •{' '}
                  <span className="text-emerald-300">
                    ${moneyBalance} disponíveis
                  </span>
                </p>
                <p className="mt-1 font-mono text-[10px] text-stone-400">
                  Patrimônio em moeda de 1930
                </p>
              </>
            ) : (
              <form
                onSubmit={handleSaveMoney}
                className="mt-1.5 flex items-center gap-1.5"
              >
                <span className="font-mono text-xs font-bold text-stone-500">
                  $
                </span>
                <input
                  type="number"
                  min={0}
                  value={draftMoney}
                  onChange={(e) => setDraftMoney(e.target.value)}
                  autoFocus
                  className="w-24 rounded-lg border border-parchment-300 bg-white px-2 py-1 font-mono text-xs font-semibold text-stone-900 outline-none focus:border-[#1D3126]"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[#1D3126] px-2 py-1 text-[10px] font-semibold text-[#E5C16C]"
                >
                  OK
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingMoney(false)}
                  className="rounded-lg border border-parchment-300 px-1.5 py-1 text-[10px] text-stone-500"
                >
                  <X className="h-3 w-3" />
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Sub-abas Horizontais Internas */}
      <nav
        aria-label="Sub-abas de Equipamento"
        className="flex gap-1.5 rounded-2xl border border-parchment-300 bg-[#F7F5EE] p-1.5 shadow-sm sm:w-fit"
      >
        <button
          type="button"
          onClick={() => setSubTab('catalogo')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            subTab === 'catalogo'
              ? 'bg-[#1D3126] text-[#F7F5EE] shadow-sm'
              : 'text-stone-600 hover:bg-parchment-200/70 hover:text-stone-900'
          }`}
        >
          <ShoppingBag
            className={`h-3.5 w-3.5 ${
              subTab === 'catalogo' ? 'text-[#E5C16C]' : 'text-stone-400'
            }`}
          />
          <span>Loja / Catálogo</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('inventario')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            subTab === 'inventario'
              ? 'bg-[#1D3126] text-[#F7F5EE] shadow-sm'
              : 'text-stone-600 hover:bg-parchment-200/70 hover:text-stone-900'
          }`}
        >
          <PackageOpen
            className={`h-3.5 w-3.5 ${
              subTab === 'inventario' ? 'text-[#E5C16C]' : 'text-stone-400'
            }`}
          />
          <span>Inventário</span>
          <span
            className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold ${
              subTab === 'inventario'
                ? 'bg-white/15 text-[#E5C16C]'
                : 'bg-parchment-200 text-stone-700'
            }`}
          >
            {totalOwnedCount}
          </span>
        </button>
      </nav>

      {/* SUB-ABA 1 — Loja / Catálogo */}
      {subTab === 'catalogo' && (
        <div className="grid grid-cols-1 items-start gap-3.5 lg:grid-cols-12">
          {/* Esquerda (2/3): Busca + Lista com Scroll (1,5 linhas visíveis) + Banner Fixo */}
          <div className="flex flex-col gap-2.5 lg:col-span-8">
            <div className="flex shrink-0 flex-col gap-2 rounded-2xl border border-parchment-300 bg-[#F7F5EE] p-2.5 shadow-sm sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar itens..."
                  className="w-full rounded-xl border border-parchment-300 bg-white py-1.5 pl-8 pr-3 text-xs text-stone-800 outline-none focus:border-[#1D3126]"
                />
              </div>

              <div className="flex flex-wrap gap-1">
                {CATEGORY_OPTIONS.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`rounded-lg px-2 py-1 font-mono text-[10px] font-semibold transition ${
                      categoryFilter === cat
                        ? 'bg-[#1D3126] text-[#E5C16C] shadow-sm'
                        : 'border border-parchment-300 bg-white text-stone-600 hover:bg-parchment-100'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Container do Grid dimensionado para exibir exatamente ~1 linha e meia com scroll interno */}
            <div className="h-[388px] max-h-[388px] overflow-y-auto rounded-2xl border border-parchment-300/80 bg-parchment-200/35 p-2.5">
              {filteredCatalog.length === 0 ? (
                <div className="rounded-xl border border-dashed border-parchment-300 bg-[#F7F5EE] p-6 text-center text-xs text-stone-500">
                  Nenhum item encontrado para &ldquo;{searchQuery}&rdquo;.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                  {filteredCatalog.map((item) => {
                    const isSelected = selectedItem?.id === item.id;
                    const cantAfford = moneyBalance < item.price;

                    return (
                      <article
                        key={item.id}
                        onClick={() => handleSelectItem(item)}
                        className={`group flex cursor-pointer flex-col justify-between overflow-hidden rounded-xl border transition ${
                          isSelected
                            ? 'border-[#1D3126] bg-white ring-2 ring-[#1D3126]/20 shadow-sm'
                            : 'border-parchment-300 bg-[#F7F5EE] hover:border-[#1D3126]/50 hover:bg-white'
                        }`}
                      >
                        <ItemArtwork item={item} size="xs" showPill={false} />

                        <div className="flex flex-1 flex-col justify-between p-2.5">
                          <div>
                            <span className="block truncate font-mono text-[9px] font-semibold uppercase tracking-wider text-stone-400">
                              {item.category}
                            </span>
                            <h3 className="mt-0.5 truncate text-xs font-bold text-stone-900">
                              {item.name}
                            </h3>
                          </div>

                          <div className="mt-2 flex items-center justify-between gap-1.5 border-t border-parchment-200 pt-1.5">
                            <div className="font-mono text-[10px]">
                              <span
                                className={`font-bold ${
                                  isSelected ? 'text-[#E5C16C]' : 'text-[#1D3126]'
                                }`}
                              >
                                ${item.price}
                              </span>
                              <span className="mx-1 text-stone-300">•</span>
                              <span className="text-stone-500">
                                P {formatWeight(item.weight)}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onBuyItem(item, 1);
                              }}
                              disabled={cantAfford}
                              title={
                                cantAfford
                                  ? 'Saldo insuficiente'
                                  : `Comprar 1× por $${item.price}`
                              }
                              className="inline-flex items-center gap-0.5 rounded-lg bg-[#1D3126] px-2 py-1 text-[10px] font-semibold text-[#F7F5EE] transition hover:bg-[#274032] disabled:cursor-not-allowed disabled:border disabled:border-stone-400/40 disabled:bg-stone-300 disabled:text-stone-700"
                            >
                              <Plus className="h-2.5 w-2.5 text-[#E5C16C]" />
                              <span>Adicionar</span>
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Banner/Card Fixo na Base da Loja */}
            <div className="flex shrink-0 flex-col items-start justify-between gap-2 rounded-2xl border border-dashed border-[#1D3126]/35 bg-[#F7F5EE] px-4 py-2.5 sm:flex-row sm:items-center">
              <div>
                <h3 className="font-editorial text-sm font-semibold text-stone-900">
                  Item sob medida ou artefato exclusivo?
                </h3>
                <p className="text-[11px] text-stone-500">
                  Cadastre equipamentos personalizados no catálogo e inventário.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsCustomModalOpen(true)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#1D3126] px-3 py-1.5 text-xs font-semibold text-[#F7F5EE] shadow-sm transition hover:bg-[#274032]"
              >
                <Plus className="h-3.5 w-3.5 text-[#E5C16C]" />
                <span>Adicionar Novo Item</span>
              </button>
            </div>
          </div>

          {/* Direita (1/3): Painel Lateral "Detalhes do Item" compacto */}
          <aside className="lg:col-span-4">
            {selectedItem && (
              <div className="overflow-hidden rounded-2xl border border-parchment-300 bg-[#F7F5EE] shadow-sm">
                <div className="border-b border-parchment-300 bg-parchment-100/80 px-3.5 py-1.5">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-stone-500">
                    Detalhes do Item
                  </span>
                </div>

                <ItemArtwork item={selectedItem} size="sm" />

                <div className="space-y-2.5 p-3.5">
                    <div>
                      <span className="inline-block rounded-md bg-[#1D3126]/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#1D3126]">
                        {selectedItem.category}
                      </span>
                      <h3 className="mt-1.5 font-editorial text-xl font-semibold text-stone-900">
                        {selectedItem.name}
                      </h3>
                      <div className="mt-1.5 flex items-center gap-3 font-mono text-xs">
                        <span className="font-bold text-[#1D3126]">
                          ${selectedItem.price}
                        </span>
                        <span className="text-stone-400">•</span>
                        <span className="text-stone-600">
                          Peso: {formatWeight(selectedItem.weight)}
                        </span>
                      </div>
                    </div>

                    {/* Estatísticas Mecânicas */}
                    {(selectedItem.stats?.bonus ||
                      selectedItem.stats?.damage ||
                      selectedItem.stats?.range ||
                      selectedItem.stats?.armor) && (
                      <div className="grid grid-cols-2 gap-2">
                        {selectedItem.stats?.bonus && (
                          <div className="rounded-xl border border-parchment-300 bg-white px-3 py-2">
                            <span className="block font-mono text-[9px] uppercase text-stone-400">
                              Bônus
                            </span>
                            <span className="font-mono text-xs font-bold text-stone-900">
                              {selectedItem.stats?.bonus}
                            </span>
                          </div>
                        )}
                        {selectedItem.stats?.damage && (
                          <div className="rounded-xl border border-parchment-300 bg-white px-3 py-2">
                            <span className="block font-mono text-[9px] uppercase text-stone-400">
                              Dano
                            </span>
                            <span className="font-mono text-xs font-bold text-stone-900">
                              {selectedItem.stats?.damage}
                            </span>
                          </div>
                        )}
                        {selectedItem.stats?.range && (
                          <div className="rounded-xl border border-parchment-300 bg-white px-3 py-2">
                            <span className="block font-mono text-[9px] uppercase text-stone-400">
                              Alcance
                            </span>
                            <span className="font-mono text-xs font-bold text-stone-900">
                              {selectedItem.stats?.range}
                            </span>
                          </div>
                        )}
                        {selectedItem.stats?.armor && (
                          <div className="rounded-xl border border-parchment-300 bg-white px-3 py-2">
                            <span className="block font-mono text-[9px] uppercase text-stone-400">
                              Armadura
                            </span>
                            <span className="font-mono text-xs font-bold text-stone-900">
                              {selectedItem.stats?.armor}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    <p className="text-xs leading-relaxed text-stone-600">
                      {selectedItem.description}
                    </p>

                    {/* Seletor de Quantidade + Botão Adicionar ao Inventário */}
                    <div className="space-y-2.5 border-t border-parchment-200 pt-3">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                          Quantidade
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setDetailQty((q) => Math.max(1, q - 1))
                            }
                            disabled={detailQty <= 1}
                            aria-label="Diminuir quantidade"
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-parchment-300 bg-white text-stone-700 hover:bg-parchment-100 disabled:opacity-40"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-6 text-center font-mono text-sm font-bold text-stone-900">
                            {detailQty}
                          </span>
                          <button
                            type="button"
                            onClick={() => setDetailQty((q) => q + 1)}
                            aria-label="Aumentar quantidade"
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-parchment-300 bg-white text-stone-700 hover:bg-parchment-100"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          onBuyItem(selectedItem, detailQty);
                          setDetailQty(1);
                        }}
                        disabled={moneyBalance < selectedItem.price * detailQty}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1D3126] px-4 py-2.5 text-xs font-semibold text-[#F7F5EE] shadow-sm transition hover:bg-[#274032] disabled:cursor-not-allowed disabled:border disabled:border-stone-400/40 disabled:bg-stone-300 disabled:text-stone-700"
                      >
                        <ShoppingBag className="h-3.5 w-3.5 text-[#E5C16C]" />
                        <span>
                          {moneyBalance < selectedItem.price * detailQty
                            ? `Saldo insuficiente ($${selectedItem.price * detailQty})`
                            : `Adicionar ao Inventário ($${selectedItem.price * detailQty})`}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </aside>
        </div>
      )}

      {/* SUB-ABA 2 — Inventário */}
      {subTab === 'inventario' && (
        <div>
          <p className="mb-3 rounded-xl border border-parchment-300 bg-parchment-50/80 px-3.5 py-2 text-[11px] text-stone-600">
            Esta sub-aba é o resumo de compras e carga da loja. Use{' '}
            <strong className="text-stone-800">Loja / Catálogo</strong> para
            comprar ou vender itens e ajustar o saldo.
          </p>
          {inventoryItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-parchment-300 bg-[#F7F5EE] p-10 text-center">
              <PackageOpen className="mx-auto mb-2 h-8 w-8 text-stone-400" />
              <h3 className="font-editorial text-lg font-semibold text-stone-800">
                Inventário vazio
              </h3>
              <p className="mx-auto mt-1 max-w-md text-xs text-stone-500">
                Adicione armas, armaduras ou suprimentos pela sub-aba{' '}
                <strong>Loja / Catálogo</strong>.
              </p>
              <button
                type="button"
                onClick={() => setSubTab('catalogo')}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#1D3126] px-4 py-2 text-xs font-semibold text-[#F7F5EE]"
              >
                <ShoppingBag className="h-3.5 w-3.5 text-[#E5C16C]" />
                <span>Ir para Loja / Catálogo</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {inventoryItems.map(({ item, quantity }) => (
                <article
                  key={item.id}
                  className="flex flex-col justify-between overflow-hidden rounded-2xl border border-parchment-300 bg-[#F7F5EE] shadow-sm transition hover:shadow-md"
                >
                  {/* Área Superior Visual */}
                  <ItemArtwork item={item} size="md" showPill />

                  {/* Área Inferior Clara */}
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <h3 className="text-sm font-bold leading-snug text-stone-900">
                        {item.name}
                      </h3>
                      <p className="mt-1 text-[11px] text-stone-500">
                        {item.summary}
                      </p>
                      <p className="mt-1.5 font-mono text-[11px] font-semibold text-stone-700">
                        Qtd: {quantity} • Peso:{' '}
                        {formatWeight(item.weight * quantity)} • $
                        {item.price * quantity}
                      </p>
                    </div>

                    <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-parchment-200 pt-3">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onSellOrRemoveItem(item, 1)}
                          aria-label={`Remover 1 unidade de ${item.name}`}
                          title={`Vender 1 unidade (+$${item.price})`}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-parchment-300 bg-white text-stone-700 hover:bg-parchment-100"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-6 text-center font-mono text-xs font-bold text-stone-900">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onBuyItem(item, 1)}
                          disabled={moneyBalance < item.price}
                          aria-label={`Comprar mais 1 unidade de ${item.name}`}
                          title={
                            moneyBalance < item.price
                              ? 'Saldo insuficiente'
                              : `Adicionar 1 unidade (-$${item.price})`
                          }
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#1D3126]/35 bg-[#1D3126]/15 text-[#1D3126] hover:bg-[#1D3126]/25 disabled:cursor-not-allowed disabled:border-stone-300 disabled:bg-stone-200 disabled:text-stone-500"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSellOrRemoveItem(item, quantity)}
                        title={`Vender tudo e devolver $${item.price * quantity} ao saldo`}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 transition hover:bg-red-100"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Vender (+${item.price * quantity})</span>
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal "+ Adicionar Novo Item" */}
      {isCustomModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-custom-item-title"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setIsCustomModalOpen(false);
          }}
        >
          <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-parchment-300 bg-[#F7F5EE] shadow-2xl">
            <div className="flex items-center justify-between border-b border-parchment-300 bg-parchment-100 px-5 py-4">
              <div>
                <h2
                  id="modal-custom-item-title"
                  className="font-editorial text-xl font-semibold text-stone-900"
                >
                  Adicionar Novo Item
                </h2>
                <p className="text-xs text-stone-500">
                  Cadastra o item no catálogo e adiciona 1 unidade ao inventário.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCustomModalOpen(false)}
                aria-label="Fechar modal"
                className="flex h-10 w-10 items-center justify-center rounded-xl text-stone-500 hover:bg-parchment-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleSubmitCustomItem}
              className="flex-1 space-y-4 overflow-y-auto p-5"
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="custom-item-title"
                    className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500"
                  >
                    Título *
                  </label>
                  <input
                    id="custom-item-title"
                    type="text"
                    required
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="Ex.: Relógio de Bolso Rúnico"
                    className="w-full rounded-xl border border-parchment-300 bg-white px-3 py-2 text-xs font-medium text-stone-900 outline-none focus:border-[#1D3126]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="custom-item-category"
                    className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500"
                  >
                    Categoria
                  </label>
                  <select
                    id="custom-item-category"
                    value={customCategory}
                    onChange={(e) =>
                      setCustomCategory(e.target.value as EquipmentCategory)
                    }
                    className="w-full rounded-xl border border-parchment-300 bg-white px-3 py-2 text-xs font-medium text-stone-900 outline-none focus:border-[#1D3126]"
                  >
                    <option value="Armas">Armas</option>
                    <option value="Equipamentos">Equipamentos</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="custom-item-weight"
                    className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500"
                  >
                    Peso (ex.: 0.25, 0.5, 1)
                  </label>
                  <input
                    id="custom-item-weight"
                    type="number"
                    step="0.25"
                    min="0"
                    value={customWeight}
                    onChange={(e) => setCustomWeight(e.target.value)}
                    className="w-full rounded-xl border border-parchment-300 bg-white px-3 py-2 font-mono text-xs text-stone-900 outline-none focus:border-[#1D3126]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="custom-item-price"
                    className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500"
                  >
                    Preço ($)
                  </label>
                  <input
                    id="custom-item-price"
                    type="number"
                    min="0"
                    value={customPrice}
                    onChange={(e) => setCustomPrice(e.target.value)}
                    className="w-full rounded-xl border border-parchment-300 bg-white px-3 py-2 font-mono text-xs text-stone-900 outline-none focus:border-[#1D3126]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <input
                  type="text"
                  value={customBonus}
                  onChange={(e) => setCustomBonus(e.target.value)}
                  placeholder="Bônus (ex. +1)"
                  className="rounded-xl border border-parchment-300 bg-white px-2.5 py-1.5 text-xs text-stone-800 outline-none focus:border-[#1D3126]"
                />
                <input
                  type="text"
                  value={customDamage}
                  onChange={(e) => setCustomDamage(e.target.value)}
                  placeholder="Dano (ex. 2)"
                  className="rounded-xl border border-parchment-300 bg-white px-2.5 py-1.5 text-xs text-stone-800 outline-none focus:border-[#1D3126]"
                />
                <input
                  type="text"
                  value={customRange}
                  onChange={(e) => setCustomRange(e.target.value)}
                  placeholder="Alcance"
                  className="rounded-xl border border-parchment-300 bg-white px-2.5 py-1.5 text-xs text-stone-800 outline-none focus:border-[#1D3126]"
                />
                <input
                  type="text"
                  value={customArmor}
                  onChange={(e) => setCustomArmor(e.target.value)}
                  placeholder="Armadura"
                  className="rounded-xl border border-parchment-300 bg-white px-2.5 py-1.5 text-xs text-stone-800 outline-none focus:border-[#1D3126]"
                />
              </div>

              <div>
                <label
                  htmlFor="custom-item-desc"
                  className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500"
                >
                  Descrição *
                </label>
                <textarea
                  id="custom-item-desc"
                  rows={3}
                  required
                  value={customDesc}
                  onChange={(e) => setCustomDesc(e.target.value)}
                  placeholder="Detalhes narrativos e efeitos mecânicos do equipamento..."
                  className="w-full resize-y rounded-xl border border-parchment-300 bg-white px-3 py-2 text-xs leading-relaxed text-stone-800 outline-none focus:border-[#1D3126]"
                />
              </div>

              <div>
                <label className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                  Foto (opcional: upload ou URL)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleUploadImage}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-parchment-300 bg-white px-3 py-2 text-xs font-medium text-stone-700 hover:bg-parchment-100"
                  >
                    <Upload className="h-3.5 w-3.5 text-[#1D3126]" />
                    <span>Enviar foto</span>
                  </button>
                  <input
                    type="url"
                    value={
                      customImageUrl.startsWith('data:') ? '' : customImageUrl
                    }
                    onChange={(e) => setCustomImageUrl(e.target.value)}
                    placeholder="Ou cole a URL da imagem..."
                    className="flex-1 rounded-xl border border-parchment-300 bg-white px-3 py-2 text-xs text-stone-700 outline-none focus:border-[#1D3126]"
                  />
                  {customImageUrl && (
                    <button
                      type="button"
                      onClick={() => setCustomImageUrl('')}
                      className="rounded-xl border border-red-200 bg-red-50 p-2 text-red-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-parchment-200 pt-3">
                <button
                  type="button"
                  onClick={() => setIsCustomModalOpen(false)}
                  className="rounded-xl border border-parchment-300 bg-white px-4 py-2 text-xs font-medium text-stone-700 hover:bg-parchment-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D3126] px-4 py-2 text-xs font-semibold text-[#F7F5EE] shadow-sm hover:bg-[#274032]"
                >
                  <Check className="h-3.5 w-3.5 text-[#E5C16C]" />
                  <span>Salvar no Catálogo e Inventário</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
