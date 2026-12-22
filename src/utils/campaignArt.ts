/**
 * Arte procedural dos cards de campanha/personagem (sem imagens externas):
 * um gradiente cinematográfico escuro + padrão sutil, escolhidos de forma
 * determinística pelo id/nome. Usada nos cards do catálogo (Início, Campanha).
 */

interface ArtPalette {
  from: string;
  via: string;
  to: string;
  glow: string;
}

const PALETTES: ArtPalette[] = [
  { from: '#0f2e24', via: '#14382c', to: '#060a08', glow: 'rgba(212,168,83,0.22)' },
  { from: '#1b2438', via: '#111a2c', to: '#05070c', glow: 'rgba(125,165,220,0.18)' },
  { from: '#2a1a1a', via: '#1d1112', to: '#080505', glow: 'rgba(220,120,90,0.20)' },
  { from: '#1d2430', via: '#12181f', to: '#060809', glow: 'rgba(140,200,180,0.16)' },
  { from: '#26201a', via: '#191512', to: '#070605', glow: 'rgba(212,168,83,0.26)' },
  { from: '#182a26', via: '#0f1c1a', to: '#050908', glow: 'rgba(110,231,183,0.14)' },
];

function hashSeed(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function getArtIndex(seed: string, total: number): number {
  return seed ? hashSeed(seed) % total : 0;
}

export function getCampaignArt(seed: string): {
  gradient: string;
  overlay: string;
  glow: string;
} {
  const palette = PALETTES[getArtIndex(seed || 'epifania', PALETTES.length)];
  return {
    gradient: `linear-gradient(140deg, ${palette.from} 0%, ${palette.via} 42%, ${palette.to} 100%)`,
    overlay:
      'radial-gradient(circle at 18% 12%, rgba(255,255,255,0.06), transparent 42%), radial-gradient(circle at 85% 90%, rgba(0,0,0,0.55), transparent 60%), repeating-linear-gradient(115deg, rgba(255,255,255,0.025) 0px, rgba(255,255,255,0.025) 1px, transparent 1px, transparent 9px)',
    glow: palette.glow,
  };
}

export const CAMPAIGN_PALETTE_COUNT = PALETTES.length;
