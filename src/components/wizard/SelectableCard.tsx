import React from 'react';
import { Check } from 'lucide-react';

interface SelectableCardProps {
  selected?: boolean;
  disabled?: boolean;
  /** Diferencia visualmente Dons (glow/roxo-escuro) de Especialidades (neutro). */
  tone?: 'default' | 'especialidade' | 'dom';
  onSelect: () => void;
  /** Rótulo principal do card (título). */
  title: string;
  /** Linha de metadados/eyebrow acima do título. */
  eyebrow?: string;
  description?: string;
  /** Conteúdo extra (preço, custo, tags). */
  meta?: React.ReactNode;
  /** Ação à direita no rodapé (ex.: botão "Selecionar"). */
  actionLabel?: string;
  className?: string;
}

/**
 * Card selecionável reutilizável (especialidades, dons, itens): borda fina,
 * hover com elevação contida (CSS .epi-hover-card), destaque âmbar quando
 * selecionado e micro-pulso na seleção.
 */
export const SelectableCard: React.FC<SelectableCardProps> = React.memo(function SelectableCard({
  selected = false,
  disabled = false,
  tone = 'default',
  onSelect,
  title,
  eyebrow,
  description,
  meta,
  actionLabel,
  className = '',
}) {
  const toneClasses =
    tone === 'dom'
      ? 'border-[#8b6bc7]/40 bg-gradient-to-br from-[#1c1430]/90 via-[#151021]/90 to-[#100d18]/90 shadow-[0_0_22px_-8px_rgba(139,107,199,0.55)] hover:border-[#8b6bc7]/65'
      : tone === 'especialidade'
        ? 'border-white/[0.08] bg-white/[0.02] shadow-none hover:bg-white/[0.04]'
        : 'border-white/[0.07] bg-white/[0.025] hover:bg-white/[0.04]';

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-pressed={selected}
      aria-disabled={disabled}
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
      className={`epi-hover-card epi-hover-card--sm group relative flex h-auto min-h-fit shrink-0 flex-col justify-between overflow-hidden rounded-xl border p-3 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brass-400/50 ${
        selected
          ? 'border-brass-400/70 bg-brass-500/[0.08] ring-1 ring-brass-400/25'
          : toneClasses
      } ${disabled ? 'cursor-not-allowed opacity-45' : 'cursor-pointer'} ${
        selected ? 'epi-pulse' : ''
      } ${className}`}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            {eyebrow && (
              <span className="inline-flex items-center gap-1 rounded-full border border-brass-400/25 bg-brass-500/10 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-brass-200">
                {eyebrow}
              </span>
            )}
            <h3 className="mt-1 truncate font-editorial text-sm font-semibold text-white">
              {title}
            </h3>
          </div>
          {selected && (
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#d99b38] text-[#0b0f0d]">
              <Check className="h-3 w-3" />
            </span>
          )}
        </div>
        {description && (
          <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
            {description}
          </p>
        )}
        {meta && <div className="mt-2">{meta}</div>}
      </div>

      {actionLabel && (
        <div className="mt-2.5 flex justify-end">
          <span
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
              disabled
                ? 'border border-white/10 bg-white/5 text-stone-400'
                : selected
                  ? 'bg-[#d99b38] text-[#0b0f0d]'
                  : 'border border-white/10 bg-white/10 text-stone-100 group-hover:bg-[#e5a93c] group-hover:text-[#0b0f0d]'
            }`}
          >
            {actionLabel}
          </span>
        </div>
      )}
    </div>
  );
});
