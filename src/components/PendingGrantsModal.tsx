import React from 'react';
import {
  Check,
  Gift,
  Loader2,
  Package,
  Shield,
  Sparkles,
  X,
} from 'lucide-react';
import { ATTRIBUTE_DEFINITIONS, SKILL_DEFINITIONS } from '../config/campaignConfig';
import { EQUIPMENT_CATALOG } from '../data/equipmentCatalog';
import type { PendingGrant } from '../types/campaign';
import { SoftScaleIn } from './motion/MotionPrimitives';

interface PendingGrantsModalProps {
  grant: PendingGrant;
  /** Total de pendências ainda abertas (para o contador "1 de N"). */
  totalPending: number;
  busy: boolean;
  error: string | null;
  onAccept: () => void;
  onDismiss: () => void;
  onLater: () => void;
}

function describeGrant(grant: PendingGrant): {
  eyebrow: string;
  title: string;
  detail: string;
  icon: React.ReactNode;
} {
  const p = grant.payload;
  if (grant.type === 'attribute') {
    const attr = ATTRIBUTE_DEFINITIONS.find((a) => a.key === p.key);
    const delta = p.delta ?? 0;
    return {
      eyebrow: 'Atributo pendente',
      title: `${delta > 0 ? '+' : ''}${delta} em ${p.key ?? '?'} • ${attr?.name ?? 'Atributo'}`,
      detail:
        'Ao aceitar, o ajuste é aplicado na sua ficha nesta campanha e salvo automaticamente.',
      icon: <Shield className="h-5 w-5 text-brass-400" />,
    };
  }
  if (grant.type === 'skill') {
    const skill = SKILL_DEFINITIONS.find((s) => s.id === p.skillId);
    const delta = p.delta ?? 0;
    return {
      eyebrow: 'Perícia pendente',
      title: `${delta > 0 ? '+' : ''}${delta} em ${skill?.name ?? p.skillId ?? 'Perícia'}`,
      detail:
        'Ao aceitar, o ajuste é aplicado nas perícias da sua ficha nesta campanha e salvo automaticamente.',
      icon: <Sparkles className="h-5 w-5 text-brass-400" />,
    };
  }
  const qty = p.quantity ?? 1;
  const catalogItem = p.itemId
    ? EQUIPMENT_CATALOG.find((i) => i.id === p.itemId)
    : undefined;
  const name = p.customItem?.name || catalogItem?.name || p.itemId || 'Item';
  return {
    eyebrow: 'Item novo no inventário',
    title: `${name}${qty > 1 ? ` ×${qty}` : ''}`,
    detail:
      'Ao aceitar, o item entra direto no Inventário do seu agente nesta campanha e é salvo automaticamente.',
    icon: <Package className="h-5 w-5 text-brass-400" />,
  };
}

/** Pop-up do jogador para aceitar ou descartar uma pendência enviada pelo Mestre. */
export const PendingGrantsModal: React.FC<PendingGrantsModalProps> = ({
  grant,
  totalPending,
  busy,
  error,
  onAccept,
  onDismiss,
  onLater,
}) => {
  const info = describeGrant(grant);

  return (
    <div className="epifania-dark fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4 backdrop-blur-sm">
      <SoftScaleIn
        role="dialog"
        aria-modal="true"
        aria-label={info.eyebrow}
        className="w-full max-w-md overflow-hidden rounded-2xl border border-brass-500/50 bg-parchment-50 text-stone-900 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 bg-argus-900 px-5 py-3.5 text-parchment-50">
          <div className="flex items-center gap-2.5">
            <Gift className="h-5 w-5 text-brass-400" />
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-brass-400">
                {info.eyebrow}
                {totalPending > 1 ? ` • 1 de ${totalPending}` : ''}
              </p>
              <h3 className="font-editorial text-lg font-semibold">
                Recompensa do Mestre
              </h3>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onLater}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-parchment-200 hover:bg-white/10 disabled:opacity-50"
            aria-label="Ver depois"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-5">
          <div className="flex items-start gap-3 rounded-xl border border-brass-500/40 bg-brass-400/10 px-4 py-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-argus-900">
              {info.icon}
            </div>
            <div className="min-w-0">
              <p className="font-editorial text-lg font-semibold leading-tight text-stone-900">
                {info.title}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-stone-600">
                {info.detail}
              </p>
            </div>
          </div>

          {grant.message && (
            <p className="rounded-xl border border-parchment-300 bg-white px-3.5 py-2.5 text-xs italic text-stone-700">
              “{grant.message}”
            </p>
          )}

          {error && (
            <p className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={onLater}
              className="rounded-xl border border-parchment-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-parchment-100 disabled:opacity-50"
            >
              Ver depois
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onDismiss}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <X className="h-3.5 w-3.5" />
              )}
              Descartar
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onAccept}
              className="inline-flex items-center gap-1.5 rounded-xl bg-argus-900 px-4 py-2 text-xs font-semibold text-parchment-50 shadow-sm hover:bg-argus-800 disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-brass-400" />
              ) : (
                <Check className="h-3.5 w-3.5 text-brass-400" />
              )}
              Aceitar e aplicar
            </button>
          </div>
        </div>
      </SoftScaleIn>
    </div>
  );
};
