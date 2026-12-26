import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { StaggerGroup, StaggerItem } from './motion/MotionPrimitives';

interface CatalogCarouselProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  /** Ação no cabeçalho do trilho (ex.: "Ver todos"). */
  actionLabel?: string;
  onAction?: () => void;
  /** Card pontilhado no final do trilho (ex.: "+ Nova Campanha"). */
  endCard?: {
    label: string;
    description: string;
    onClick: () => void;
    disabled?: boolean;
  };
  /** Largura de cada card (classes Tailwind). */
  cardWidthClass?: string;
  children: React.ReactNode;
}

/**
 * Trilho horizontal reutilizável (estilo catálogo): rolagem com snap, setas
 * de navegação e card pontilhado opcional no final. A rolagem usa
 * `scrollBy({ behavior: 'smooth' })` e respeita a largura visível do trilho.
 */
export const CatalogCarousel: React.FC<CatalogCarouselProps> = ({
  eyebrow,
  title,
  subtitle,
  actionLabel,
  onAction,
  endCard,
  cardWidthClass = 'w-[288px] sm:w-[320px]',
  children,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const updateArrows = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 4);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateArrows();
    const el = trackRef.current;
    if (!el) return;
    const onScroll = () => updateArrows();
    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', updateArrows);
    return () => {
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', updateArrows);
    };
  }, [updateArrows, children]);

  const scrollByPage = (direction: 1 | -1) => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * Math.max(240, el.clientWidth * 0.82), behavior: 'smooth' });
  };

  const items = React.Children.toArray(children).filter(Boolean);

  return (
    <section className="relative">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          {eyebrow && (
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-brass-400/90">
              {eyebrow}
            </p>
          )}
          <h2 className="mt-1 font-editorial text-2xl font-semibold tracking-tight text-white">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-zinc-400">
              {subtitle}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="epi-touch inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-1.5 text-[11px] font-semibold text-zinc-300 transition hover:border-brass-400/50 hover:text-brass-300"
            >
              {actionLabel}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
          <div className="hidden items-center gap-1.5 md:flex">
            <button
              type="button"
              onClick={() => scrollByPage(-1)}
              disabled={!canLeft}
              aria-label={`Rolar ${title} para a esquerda`}
              className="epi-touch flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-zinc-300 transition hover:border-brass-400/50 hover:text-white disabled:cursor-default disabled:opacity-30"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollByPage(1)}
              disabled={!canRight && items.length > 0}
              aria-label={`Rolar ${title} para a direita`}
              className="epi-touch flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-zinc-300 transition hover:border-brass-400/50 hover:text-white disabled:cursor-default disabled:opacity-30"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <StaggerGroup
        className="epifania-no-scrollbar flex flex-col gap-4 md:snap-x md:snap-mandatory md:flex-row md:items-stretch md:overflow-x-auto md:scroll-smooth md:pb-2"
      >
        <div
          ref={trackRef}
          role="list"
          className="epifania-no-scrollbar flex w-full flex-col gap-4 md:snap-x md:snap-mandatory md:flex-row md:items-stretch md:overflow-x-auto md:scroll-smooth"
        >
          {items.map((child, index) => (
            <StaggerItem
              key={(child as React.ReactElement).key ?? index}
              index={index}
              className={`${cardWidthClass} flex shrink-0 snap-start`}
            >
              <div role="listitem" className="flex w-full">
                {child}
              </div>
            </StaggerItem>
          ))}

          {endCard && (
            <StaggerItem
              index={items.length}
              className={`${cardWidthClass} flex shrink-0 snap-start`}
            >
              <div role="listitem" className="flex w-full">
                <button
                  type="button"
                  onClick={endCard.onClick}
                  disabled={endCard.disabled}
                  className="epi-hover-card epi-hover-card--sm group flex min-h-[260px] w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-brass-400/35 bg-white/[0.015] p-6 text-center hover:border-brass-400/70 hover:bg-white/[0.04] focus:outline-none focus-visible:ring-2 focus-visible:ring-brass-400/40 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-brass-400/30 bg-brass-500/10 text-brass-300 transition group-hover:scale-105 group-hover:bg-brass-500/20">
                    <Plus className="h-6 w-6" />
                  </span>
                  <span className="font-editorial text-lg font-semibold text-white">
                    {endCard.label}
                  </span>
                  <span className="mt-2 max-w-[230px] text-xs leading-relaxed text-zinc-400">
                    {endCard.description}
                  </span>
                </button>
              </div>
            </StaggerItem>
          )}
        </div>
      </StaggerGroup>
    </section>
  );
};
