import React from 'react';
import { ArrowRight, Check, Pencil, Trash2 } from 'lucide-react';
import type { CatalogTalent } from '../../types/character';
import { normalizeTalentFixedCost } from '../../utils/yzeCalculations';

interface TalentHudCardProps {
  talent: CatalogTalent;
  selectedCount: number;
  disabled: boolean;
  alreadyMaxed: boolean;
  onSelect: () => void;
  /** Rótulo do botão quando selecionado (ex.: "Remover" na aba Selecionadas). */
  selectedActionLabel?: string;
  /** aria-label explícito do botão de ação (ex.: "Remover [QA] Dom Espectral"). */
  removeAriaLabel?: string;
  /** Ação discreta para editar talento personalizado. */
  onEdit?: () => void;
  className?: string;
}

function getMonogram(name: string): string {
  const words = name
    .replace(/[^a-zA-ZÀ-ÿ0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return '??';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

/**
 * Card HUD de Especialidade/Dom: banner com gradiente e pill de custo fixo,
 * título serifado, subtítulo, descrição em até 3 linhas, mini-chips e rodapé
 * com botão full-width. Altura fixa para carrosséis e grids.
 */
export const TalentHudCard: React.FC<TalentHudCardProps> = React.memo(
  function TalentHudCard({
    talent,
    selectedCount,
    disabled,
    alreadyMaxed,
    onSelect,
    selectedActionLabel,
    removeAriaLabel,
    onEdit,
    className = '',
  }) {
    const isDom = talent.category === 'dom';
    const selected = selectedCount > 0;
    const removeMode = selected && selectedActionLabel === 'Remover';
    const fixed = normalizeTalentFixedCost(talent);
    const stressCost = isDom ? Math.max(1, Math.round(Number(talent.minCost) || 1)) : 0;
    const costParts = (talent.costLabel ?? '')
      .split('•')
      .map((part) => part.trim())
      .filter(Boolean);
    const extraAction = isDom
      ? costParts.find((part) => !/estresse/i.test(part)) ?? ''
      : '';
    const monogram = getMonogram(talent.name);

    const chips = isDom
      ? [stressCost > 0 ? `${stressCost} Estresse` : fixed.costLabel ?? '1 Estresse', extraAction || 'Anomalia']
      : ['Sem custo', 'Passiva'];

    return (
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-pressed={selected}
        aria-disabled={disabled}
        data-qa={`talent-card-${talent.id}`}
        onClick={() => {
          if (!disabled) onSelect();
        }}
        onKeyDown={(event) => {
          if (disabled) return;
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onSelect();
          }
        }}
        className={`epi-hover-card epi-hover-card--sm group relative flex h-[200px] min-h-[160px] flex-col overflow-hidden rounded-xl border text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brass-400/50 ${
          selected
            ? 'border-brass-400/80 bg-brass-500/[0.08] ring-1 ring-brass-400/30'
            : isDom
              ? 'border-[#8b6bc7]/35 bg-gradient-to-br from-[#1a132a] via-[#121018] to-[#0e1614] shadow-[0_10px_28px_-16px_rgba(139,107,199,0.55)] hover:border-[#8b6bc7]/60'
              : 'border-white/[0.08] bg-[#101614] shadow-none hover:border-white/20'
        } ${disabled ? 'cursor-not-allowed opacity-45' : 'cursor-pointer'} ${className}`}
      >
        {/* Banner com gradiente / monograma */}
        <div
          className="relative h-8 shrink-0 overflow-hidden"
          style={{
            backgroundImage: isDom
              ? 'linear-gradient(135deg, #2a1e42 0%, #171126 58%, #0d1512 100%)'
              : 'linear-gradient(135deg, #1d2b26 0%, #121a17 60%, #0b100e 100%)',
          }}
        >
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                'radial-gradient(circle at 82% 20%, rgba(229,193,108,0.16), transparent 48%), repeating-linear-gradient(115deg, rgba(255,255,255,0.025) 0px, rgba(255,255,255,0.025) 1px, transparent 1px, transparent 9px)',
            }}
          />
          <span
            aria-hidden
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 select-none font-editorial text-[28px] font-bold text-white/[0.14]"
          >
            {monogram}
          </span>
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-transparent"
          />
          {talent.isCustom && onEdit && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onEdit();
              }}
              aria-label={`Editar ${talent.name}`}
              title="Editar talento personalizado"
              className="absolute left-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full border border-white/15 bg-black/45 text-zinc-200 backdrop-blur-sm transition hover:border-brass-400/60 hover:text-white"
            >
              <Pencil className="h-3 w-3" />
            </button>
          )}
          <span
            className={`absolute right-1.5 top-1.5 rounded-full border px-1.5 py-px font-mono text-[7.5px] font-semibold uppercase leading-[11px] tracking-wider backdrop-blur-sm ${
              isDom
                ? 'border-[#8b6bc7]/45 bg-[#120d1f]/70 text-[#d9c9ff]'
                : 'border-white/10 bg-black/35 text-brass-300'
            }`}
          >
            {isDom ? `${stressCost} ESTRESSE` : '0 ESTRESSE'}
          </span>
        </div>

        <div className="flex min-h-0 flex-1 flex-col px-3 pb-1 pt-0.5">
          <h3
            title={talent.name}
            className="shrink-0 truncate font-editorial text-[15px] font-semibold leading-[17px] text-white"
          >
            {talent.name}
          </h3>
          <p className="shrink-0 truncate text-[10px] leading-[12px] text-zinc-400">
            {isDom
              ? `Dom${talent.discipline ? ` • ${talent.discipline}` : ''}`
              : 'Especialidade • Treino'}
            {talent.isCustom ? ' • Personalizado' : ''}
          </p>
          <p
            title={talent.description}
            className="mt-0.5 line-clamp-4 min-h-0 flex-1 overflow-hidden text-[10.5px] leading-[14px] text-zinc-400"
          >
            {talent.description}
          </p>

          <div className="mt-1 flex shrink-0 items-center gap-1 overflow-hidden font-mono text-[8.5px] leading-[12px] text-zinc-400">
            {chips.map((chip) => (
              <span
                key={chip}
                className="shrink-0 rounded border border-white/[0.07] bg-white/[0.025] px-1"
              >
                {chip}
              </span>
            ))}
          </div>

          <div className="mt-auto shrink-0 border-t border-white/[0.07] pt-1">
            <button
              type="button"
              disabled={disabled}
              aria-label={removeAriaLabel}
              onClick={(event) => {
                event.stopPropagation();
                if (!disabled) onSelect();
              }}
              className={`inline-flex w-full items-center justify-between rounded-md border px-2.5 py-0.5 text-[10.5px] font-semibold leading-[15px] transition ${
                disabled
                  ? 'cursor-not-allowed border-white/10 bg-white/[0.03] text-stone-400'
                  : removeMode
                    ? 'border-rose-400/45 bg-rose-500/10 text-rose-100 hover:border-rose-400/70 hover:bg-rose-500/20'
                    : selected
                      ? 'border-brass-400/70 bg-brass-500/15 text-brass-100'
                      : 'border-white/10 bg-white/[0.04] text-zinc-100 hover:border-brass-400/50 hover:bg-brass-500/10 hover:text-brass-200'
              }`}
            >
              <span className="truncate">
                {selected
                  ? selectedActionLabel ??
                    (alreadyMaxed && selectedCount > 1
                      ? `Selecionado (${selectedCount}×)`
                      : 'Selecionado')
                  : 'Selecionar'}
              </span>
              {selected ? (
                removeMode ? (
                  <Trash2 className="h-3 w-3 shrink-0" />
                ) : (
                  <Check className="h-3 w-3 shrink-0 text-brass-300" />
                )
              ) : (
                <ArrowRight className="h-3 w-3 shrink-0 text-brass-400 transition group-hover:translate-x-0.5" />
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }
);
