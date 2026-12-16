import React from 'react';
import type { EquipmentItem } from '../types/character';

const STOP_WORDS = new Set([
  'de',
  'da',
  'do',
  'das',
  'dos',
  'e',
  'em',
  'com',
  'a',
  'o',
  'para',
  'por',
]);

export function getItemInitials(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes('revólver') || lower.includes('revolver')) return 'RV';
  if (lower.includes('maleta médica')) return 'MP';

  const words = name
    .replace(/[^a-zA-ZÀ-ÿ0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0 && !STOP_WORDS.has(w.toLowerCase()));

  if (words.length === 0) return 'IT';
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function getItemTopPill(item: EquipmentItem): string {
  const { stats, weight } = item;
  if (stats?.bonus && stats?.damage) {
    return `${stats.bonus} D6 • DANO ${stats.damage}`.toUpperCase();
  }
  if (stats?.armor) {
    return `ARMADURA ${stats.armor}`.toUpperCase();
  }
  if (stats?.bonus) {
    return `${stats.bonus} • PESO ${weight}`.toUpperCase();
  }
  if (stats?.damage) {
    return `DANO ${stats.damage} • PESO ${weight}`.toUpperCase();
  }
  return `${item.category === 'Investigação e Sobrevivência' ? 'SUPRIMENTO' : item.category} • PESO ${weight}`.toUpperCase();
}

interface ItemArtworkProps {
  item: EquipmentItem;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showPill?: boolean;
}

export const ItemArtwork: React.FC<ItemArtworkProps> = ({
  item,
  size = 'md',
  showPill = true,
}) => {
  const initials = getItemInitials(item.name);
  const pillText = getItemTopPill(item);

  const heightClass =
    size === 'xs'
      ? 'h-14'
      : size === 'sm'
      ? 'h-24'
      : size === 'lg'
      ? 'h-40'
      : 'h-28';
  const initialsSize =
    size === 'xs'
      ? 'text-xl'
      : size === 'sm'
      ? 'text-2xl'
      : size === 'lg'
      ? 'text-4xl'
      : 'text-3xl';

  if (item.imageUrl) {
    return (
      <div
        className={`relative w-full overflow-hidden bg-[#1D3126] ${heightClass}`}
      >
        <img
          src={item.imageUrl}
          alt={item.name}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1D3126]/65 via-transparent to-[#1D3126]/35" />
        {showPill && (
          <span className="absolute left-3 top-3 max-w-[85%] truncate rounded-full border border-[#E5C16C]/40 bg-[#1D3126]/85 px-2.5 py-0.5 font-mono text-[9px] font-semibold tracking-wider text-[#E5C16C] backdrop-blur-xs">
            {pillText}
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      className={`relative flex w-full items-center justify-center overflow-hidden bg-[#1D3126] ${heightClass}`}
    >
      {/* Círculos sutis decorativos no fundo */}
      <div className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full border border-[#E5C16C]/15 bg-[#E5C16C]/[0.04]" />
      <div className="pointer-events-none absolute -bottom-8 -left-6 h-28 w-28 rounded-full border border-white/10 bg-white/[0.02]" />
      <div className="pointer-events-none absolute h-20 w-20 rounded-full border border-[#E5C16C]/10" />

      {showPill && (
        <span className="absolute left-3 top-3 max-w-[85%] truncate rounded-full border border-[#E5C16C]/35 bg-black/25 px-2.5 py-0.5 font-mono text-[9px] font-semibold tracking-wider text-[#E5C16C]">
          {pillText}
        </span>
      )}

      {/* Duas iniciais em destaque centralizado com tipografia serifada dourada */}
      <span
        className={`relative z-10 select-none font-editorial font-semibold tracking-wider text-[#E5C16C] ${initialsSize}`}
      >
        {initials}
      </span>
    </div>
  );
};
