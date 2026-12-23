import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Gift,
  Loader2,
  Package,
  Send,
  Shield,
  Sparkles,
  X,
} from 'lucide-react';
import { ATTRIBUTE_DEFINITIONS, SKILL_DEFINITIONS } from '../config/campaignConfig';
import type { EquipmentItem } from '../types/character';
import type {
  PendingGrantPayload,
  PendingGrantType,
  SendGrantRequest,
} from '../types/campaign';
import { SoftScaleIn } from './motion/MotionPrimitives';

export interface GrantTarget {
  id: string;
  name: string;
}

interface SendGrantModalProps {
  campaignName: string;
  targets: GrantTarget[];
  catalogItems: EquipmentItem[];
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (body: SendGrantRequest) => Promise<void>;
}

const TYPE_OPTIONS: Array<{
  id: PendingGrantType;
  label: string;
  description: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'attribute',
    label: 'Atributo',
    description: 'Ajuste (+/-) em FOR, AGI, INT ou PRE',
    icon: <Shield className="h-4 w-4" />,
  },
  {
    id: 'skill',
    label: 'Perícia',
    description: 'Ajuste (+/-) em uma perícia do agente',
    icon: <Sparkles className="h-4 w-4" />,
  },
  {
    id: 'item',
    label: 'Item',
    description: 'Vai direto para o Inventário do personagem',
    icon: <Package className="h-4 w-4" />,
  },
];

/** Modal do Mestre: envia atributo, perícia ou item para um ou mais personagens. */
export const SendGrantModal: React.FC<SendGrantModalProps> = ({
  campaignName,
  targets,
  catalogItems,
  submitting,
  error,
  onClose,
  onSubmit,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [type, setType] = useState<PendingGrantType>('attribute');
  const [attrKey, setAttrKey] = useState<'FOR' | 'AGI' | 'INT' | 'PRE'>('FOR');
  const [attrDelta, setAttrDelta] = useState(1);
  const [skillId, setSkillId] = useState(SKILL_DEFINITIONS[0]?.id ?? '');
  const [skillDelta, setSkillDelta] = useState(1);
  const [itemMode, setItemMode] = useState<'catalog' | 'custom'>('catalog');
  const [itemId, setItemId] = useState('');
  const [itemQty, setItemQty] = useState(1);
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState(
    'Investigação e Sobrevivência'
  );
  const [customWeight, setCustomWeight] = useState(0);
  const [customDescription, setCustomDescription] = useState('');
  const [message, setMessage] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const itemChoices = useMemo(() => {
    if (catalogItems.length > 0) return catalogItems;
    return [];
  }, [catalogItems]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, submitting]);

  const toggleTarget = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const allSelected = targets.length > 0 && selectedIds.length === targets.length;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLocalError(null);
    if (selectedIds.length === 0) {
      setLocalError('Selecione ao menos um personagem alvo.');
      return;
    }
    let payload: PendingGrantPayload;
    if (type === 'attribute') {
      if (!attrDelta || attrDelta === 0) {
        setLocalError('Informe um ajuste diferente de zero.');
        return;
      }
      payload = { key: attrKey, delta: attrDelta };
    } else if (type === 'skill') {
      if (!skillId) {
        setLocalError('Escolha a perícia.');
        return;
      }
      if (!skillDelta || skillDelta === 0) {
        setLocalError('Informe um ajuste diferente de zero.');
        return;
      }
      payload = { skillId, delta: skillDelta };
    } else {
      if (itemMode === 'catalog') {
        if (!itemId) {
          setLocalError('Escolha um item do catálogo.');
          return;
        }
        payload = { itemId, quantity: Math.max(1, itemQty) };
      } else {
        if (!customName.trim()) {
          setLocalError('Informe o nome do item.');
          return;
        }
        payload = {
          quantity: Math.max(1, itemQty),
          customItem: {
            name: customName.trim(),
            category: customCategory,
            weight: customWeight,
            description: customDescription.trim(),
          },
        };
      }
    }
    await onSubmit({
      campaignCharacterIds: selectedIds,
      type,
      payload,
      message: message.trim() || undefined,
    });
  };

  const deltaButton = (
    value: number,
    onChange: (next: number) => void,
    min = -5,
    max = 5
  ) => (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - 1))}
        className="h-8 w-8 rounded-lg border border-parchment-300 bg-white font-mono text-base font-bold text-stone-700 hover:bg-parchment-100"
      >
        −
      </button>
      <span
        className={`w-12 rounded-lg border px-2 py-1.5 text-center font-mono text-sm font-bold ${
          value > 0
            ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
            : value < 0
              ? 'border-rose-300 bg-rose-50 text-rose-800'
              : 'border-parchment-300 bg-white text-stone-700'
        }`}
      >
        {value > 0 ? `+${value}` : value}
      </span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + 1))}
        className="h-8 w-8 rounded-lg border border-parchment-300 bg-white font-mono text-base font-bold text-stone-700 hover:bg-parchment-100"
      >
        +
      </button>
    </div>
  );

  return (
    <div
      className="epifania-dark fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-stone-950/60 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}
    >
      <SoftScaleIn className="my-6 w-full max-w-2xl">
      <form
        role="dialog"
        aria-modal="true"
        aria-label="Enviar recompensa"
        onSubmit={handleSubmit}
        className="w-full overflow-hidden rounded-2xl border border-brass-500/40 bg-parchment-50 text-stone-900 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 bg-argus-900 px-5 py-3.5 text-parchment-50">
          <div className="flex items-center gap-2.5">
            <Gift className="h-5 w-5 text-brass-400" />
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-brass-400">
                {campaignName}
              </p>
              <h3 className="font-editorial text-lg font-semibold">
                Enviar recompensa ao jogador
              </h3>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-lg p-1.5 text-parchment-200 hover:bg-white/10 disabled:opacity-50"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[72vh] space-y-4 overflow-y-auto p-5">
          {/* Alvos */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                Destinatários (lote)
              </span>
              {targets.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedIds(allSelected ? [] : targets.map((t) => t.id))
                  }
                  className="text-[11px] font-semibold text-argus-800 underline decoration-brass-500 underline-offset-2"
                >
                  {allSelected ? 'Limpar seleção' : 'Selecionar todos'}
                </button>
              )}
            </div>
            {targets.length === 0 ? (
              <p className="rounded-xl border border-dashed border-parchment-300 bg-white/70 px-3 py-3 text-xs text-stone-500">
                Nenhum investigador jogável nesta campanha ainda.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {targets.map((target) => {
                  const checked = selectedIds.includes(target.id);
                  return (
                    <label
                      key={target.id}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                        checked
                          ? 'border-argus-800 bg-argus-900/[0.06] text-stone-900'
                          : 'border-parchment-300 bg-white text-stone-700 hover:bg-parchment-100'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleTarget(target.id)}
                        className="h-4 w-4 accent-argus-900"
                      />
                      <span className="truncate">{target.name}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Tipo */}
          <div>
            <span className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
              Tipo de recompensa
            </span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setType(opt.id)}
                  className={`flex flex-col items-start gap-1 rounded-xl border px-3 py-2 text-left transition ${
                    type === opt.id
                      ? 'border-argus-900 bg-argus-900 text-parchment-50'
                      : 'border-parchment-300 bg-white text-stone-700 hover:bg-parchment-100'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                    {opt.icon}
                    {opt.label}
                  </span>
                  <span
                    className={`text-[10px] leading-snug ${
                      type === opt.id ? 'text-parchment-200/80' : 'text-stone-500'
                    }`}
                  >
                    {opt.description}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Payload */}
          {type === 'attribute' && (
            <div className="flex flex-wrap items-end gap-4 rounded-xl border border-parchment-300 bg-white p-3.5">
              <label className="block">
                <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                  Atributo
                </span>
                <select
                  value={attrKey}
                  onChange={(e) =>
                    setAttrKey(e.target.value as 'FOR' | 'AGI' | 'INT' | 'PRE')
                  }
                  className="mt-1 rounded-lg border border-parchment-300 bg-white px-3 py-2 text-sm focus:border-argus-700 focus:outline-none"
                >
                  {ATTRIBUTE_DEFINITIONS.map((attr) => (
                    <option key={attr.key} value={attr.key}>
                      {attr.key} — {attr.name}
                    </option>
                  ))}
                </select>
              </label>
              <div>
                <span className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                  Ajuste
                </span>
                {deltaButton(attrDelta, setAttrDelta, -5, 5)}
              </div>
            </div>
          )}

          {type === 'skill' && (
            <div className="flex flex-wrap items-end gap-4 rounded-xl border border-parchment-300 bg-white p-3.5">
              <label className="block min-w-[200px] flex-1">
                <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                  Perícia
                </span>
                <select
                  value={skillId}
                  onChange={(e) => setSkillId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-parchment-300 bg-white px-3 py-2 text-sm focus:border-argus-700 focus:outline-none"
                >
                  {SKILL_DEFINITIONS.map((skill) => (
                    <option key={skill.id} value={skill.id}>
                      {skill.name}
                    </option>
                  ))}
                </select>
              </label>
              <div>
                <span className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                  Ajuste
                </span>
                {deltaButton(skillDelta, setSkillDelta, -5, 5)}
              </div>
            </div>
          )}

          {type === 'item' && (
            <div className="space-y-3 rounded-xl border border-parchment-300 bg-white p-3.5">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setItemMode('catalog')}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    itemMode === 'catalog'
                      ? 'border-argus-900 bg-argus-900 text-parchment-50'
                      : 'border-parchment-300 bg-white text-stone-700'
                  }`}
                >
                  Item do catálogo
                </button>
                <button
                  type="button"
                  onClick={() => setItemMode('custom')}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    itemMode === 'custom'
                      ? 'border-argus-900 bg-argus-900 text-parchment-50'
                      : 'border-parchment-300 bg-white text-stone-700'
                  }`}
                >
                  Item novo / personalizado
                </button>
              </div>

              {itemMode === 'catalog' ? (
                <div className="flex flex-wrap items-end gap-4">
                  <label className="block min-w-[220px] flex-1">
                    <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                      Item
                    </span>
                    <select
                      value={itemId}
                      onChange={(e) => setItemId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-parchment-300 bg-white px-3 py-2 text-sm focus:border-argus-700 focus:outline-none"
                    >
                      <option value="">Selecione...</option>
                      {itemChoices.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} ({item.category})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block w-24">
                    <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                      Quantidade
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={itemQty}
                      onChange={(e) =>
                        setItemQty(Math.max(1, Math.min(99, Number(e.target.value) || 1)))
                      }
                      className="mt-1 w-full rounded-lg border border-parchment-300 bg-white px-3 py-2 font-mono text-sm focus:border-argus-700 focus:outline-none"
                    />
                  </label>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block sm:col-span-2">
                    <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                      Nome do item
                    </span>
                    <input
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      placeholder="Ex.: Chave de bronze da Capela"
                      className="mt-1 w-full rounded-lg border border-parchment-300 bg-white px-3 py-2 text-sm focus:border-argus-700 focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                      Categoria
                    </span>
                    <select
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-parchment-300 bg-white px-3 py-2 text-sm focus:border-argus-700 focus:outline-none"
                    >
                      <option>Investigacão e Sobrevivência</option>
                      <option>Investigação e Sobrevivência</option>
                      <option>Armas</option>
                      <option>Armaduras</option>
                    </select>
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block">
                      <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                        Peso
                      </span>
                      <input
                        type="number"
                        min={0}
                        step={0.1}
                        value={customWeight}
                        onChange={(e) =>
                          setCustomWeight(Math.max(0, Number(e.target.value) || 0))
                        }
                        className="mt-1 w-full rounded-lg border border-parchment-300 bg-white px-3 py-2 font-mono text-sm focus:border-argus-700 focus:outline-none"
                      />
                    </label>
                    <label className="block">
                      <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                        Quantidade
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={99}
                        value={itemQty}
                        onChange={(e) =>
                          setItemQty(Math.max(1, Math.min(99, Number(e.target.value) || 1)))
                        }
                        className="mt-1 w-full rounded-lg border border-parchment-300 bg-white px-3 py-2 font-mono text-sm focus:border-argus-700 focus:outline-none"
                      />
                    </label>
                  </div>
                  <label className="block sm:col-span-2">
                    <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                      Notas / descrição
                    </span>
                    <textarea
                      value={customDescription}
                      onChange={(e) => setCustomDescription(e.target.value)}
                      rows={2}
                      className="mt-1 w-full resize-y rounded-lg border border-parchment-300 bg-white px-3 py-2 text-sm focus:border-argus-700 focus:outline-none"
                    />
                  </label>
                </div>
              )}
            </div>
          )}

          <label className="block">
            <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
              Mensagem para o jogador (opcional)
            </span>
            <input
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Ex.: Achado no porão da capela."
              className="mt-1 w-full rounded-lg border border-parchment-300 bg-white px-3 py-2 text-sm focus:border-argus-700 focus:outline-none"
            />
          </label>

          {(localError || error) && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{localError || error}</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-parchment-200 bg-white px-5 py-3.5">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-xl border border-parchment-300 bg-white px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-parchment-100 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting || targets.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-argus-900 px-4 py-2 text-xs font-semibold text-parchment-50 shadow-sm transition hover:bg-argus-800 disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin text-brass-400" />
            ) : (
              <Send className="h-3.5 w-3.5 text-brass-400" />
            )}
            Enviar pendência{selectedIds.length > 1 ? `s (${selectedIds.length})` : ''}
          </button>
        </div>
      </form>
      </SoftScaleIn>
    </div>
  );
};
