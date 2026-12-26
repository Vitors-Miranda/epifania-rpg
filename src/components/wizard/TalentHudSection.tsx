import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';

interface TalentHudSectionProps {
  title: string;
  subtitle: string;
  ariaLabel: string;
  onExpand: () => void;
  children: React.ReactNode;
}

/**
 * Seção HUD com cabeçalho limpo (título serifado + subtítulo de 1 linha) e
 * trilho horizontal sem setas sobre os cards. As setas ficam discretas ao
 * lado do botão "Ver mais →" no cabeçalho.
 */
export const TalentHudSection: React.FC<TalentHudSectionProps> = ({
  title,
  subtitle,
  ariaLabel,
  onExpand,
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

  const scrollByPage = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({
      left: direction * Math.max(260, el.clientWidth * 0.82),
      behavior: 'smooth',
    });
  };

  const items = React.Children.toArray(children).filter(Boolean);

  return (
    <section
      aria-label={ariaLabel}
      className="relative flex min-h-0 flex-col lg:flex-1"
    >
      <div className="mb-1 flex shrink-0 items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-editorial text-[19px] font-semibold leading-[22px] tracking-tight text-white">
            {title}
          </h2>
          <p
            title={subtitle}
            className="max-w-2xl truncate text-[10.5px] leading-[12px] text-zinc-400"
          >
            {subtitle}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <div className="hidden items-center gap-1 sm:flex">
            <button
              type="button"
              onClick={() => scrollByPage(-1)}
              disabled={!canLeft}
              aria-label={`Rolar ${ariaLabel} para a esquerda`}
              className="flex h-6 w-6 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-zinc-300 transition hover:border-brass-400/50 hover:text-white disabled:cursor-default disabled:opacity-30"
            >
              <ChevronLeft className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => scrollByPage(1)}
              disabled={!canRight && items.length > 0}
              aria-label={`Rolar ${ariaLabel} para a direita`}
              className="flex h-6 w-6 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-zinc-300 transition hover:border-brass-400/50 hover:text-white disabled:cursor-default disabled:opacity-30"
            >
              <ChevronRight className="h-3 w-3" />
            </button>
          </div>
          <button
            type="button"
            data-qa={`expand-${ariaLabel.toLowerCase()}`}
            onClick={onExpand}
            className="inline-flex min-h-[28px] items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-0.5 text-[10.5px] font-semibold text-zinc-300 transition hover:border-brass-400/50 hover:text-brass-300"
          >
            Ver mais
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      </div>

      <div
        ref={trackRef}
        role="list"
        className="epifania-no-scrollbar epi-stagger flex min-h-0 flex-1 snap-x snap-mandatory items-stretch gap-3 overflow-x-auto scroll-smooth"
      >
        {items.map((child, index) => (
          <div
            key={(child as React.ReactElement).key ?? index}
            role="listitem"
            className="flex w-[82%] shrink-0 snap-start sm:w-[calc(40%_-_12px)]"
          >
            {child}
          </div>
        ))}
      </div>
    </section>
  );
};
