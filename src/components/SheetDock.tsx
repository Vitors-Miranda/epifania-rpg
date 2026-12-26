import React from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Backpack,
  Crown,
  FileText,
  GitBranch,
  IdCard,
  Map as MapIcon,
  Package,
  Shield,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { NAV_ITEMS } from '../data/mockSheetData';
import { SHOW_MASTER_SHEET_TAB } from '../config/featureFlags';
import type { CampaignRole } from '../types/campaign';
import type { CharacterIdentity, NavTabId } from '../types/character';
import { getFullName } from '../utils/yzeCalculations';

interface SheetDockProps {
  identity: CharacterIdentity;
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  onReturnToHub: () => void;
  usedPoints: number;
  totalPoints: number;
  talentsCount: number;
  equipmentCount: number;
  role?: CampaignRole | null;
}

const TAB_ICONS: Record<NavTabId, React.ComponentType<{ className?: string }>> = {
  ficha: FileText,
  atributos: Shield,
  especialidades: Sparkles,
  habilidades: GitBranch,
  equipamento: Backpack,
  inventario: Package,
  identidade: IdCard,
  mapa: MapIcon,
  gm: Crown,
};

/** Abas exibidas na Ficha de Mesa (Mapa Tático e Rolar dados vivem noutro fluxo). */
const SHEET_TAB_IDS: NavTabId[] = [
  'ficha',
  'atributos',
  'especialidades',
  'habilidades',
  'inventario',
  'identidade',
];

function getInitials(firstName: string, lastName: string): string {
  const f = firstName.trim()[0] ?? '';
  const l = lastName.trim()[0] ?? '';
  const combined = `${f}${l}`.toUpperCase();
  return combined || 'AG';
}

/**
 * Menu horizontal flutuante da Ficha de Mesa: dock em pílula glass com
 * backdrop-blur, botão "← Investigadores", mini-identificação do agente e
 * indicador ativo animado (layoutId). Rolagem horizontal em telas estreitas.
 */
export const SheetDock: React.FC<SheetDockProps> = ({
  identity,
  activeTab,
  onSelectTab,
  onReturnToHub,
  usedPoints,
  totalPoints,
  talentsCount,
  equipmentCount,
  role,
}) => {
  const visibleItems = NAV_ITEMS.filter((item) => {
    if (!SHEET_TAB_IDS.includes(item.id)) return false;
    if (item.id === 'gm') {
      return SHOW_MASTER_SHEET_TAB && role === 'MASTER';
    }
    return true;
  });

  const fullName = getFullName(identity.firstName, identity.lastName);
  const filterClass =
    identity.portraitFilter === 'bw'
      ? 'grayscale contrast-125'
      : 'sepia-[0.7] contrast-110';

  return (
    <div className="sticky top-0 z-30 px-4 pb-2 pt-2 sm:px-6 lg:pt-4">
      <div className="mx-auto flex max-w-[1440px] items-center gap-2">
        {/* Voltar */}
        <button
          type="button"
          onClick={onReturnToHub}
          title="Voltar à seleção de investigadores"
          aria-label="Voltar à seleção de investigadores"
          className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-white/10 bg-[#0c110f]/80 px-3.5 py-2 text-[11px] font-semibold text-zinc-300 shadow-[0_18px_40px_-24px_rgba(0,0,0,0.9)] backdrop-blur-md transition hover:border-brass-400/50 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brass-400/50 lg:min-h-0"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Investigadores</span>
        </button>

        {/* Dock levemente arredondado (rounded-xl) */}
        <div className="epifania-no-scrollbar flex min-w-0 flex-1 items-center gap-2 overflow-x-auto rounded-xl border border-white/10 bg-[#0c110f]/80 py-1.5 pl-2 pr-1.5 shadow-[0_18px_40px_-24px_rgba(0,0,0,0.9)] backdrop-blur-md">
          {/* Mini-identificação do agente */}
          <button
            type="button"
            onClick={() => onSelectTab('identidade')}
            title="Abrir dossiê de Identidade"
            className="epi-touch flex shrink-0 items-center gap-2 rounded-lg pr-2 text-left transition hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brass-400/50"
          >
            <span className="relative h-8 w-8 shrink-0 overflow-hidden rounded-lg border border-brass-400/35 bg-argus-900">
              {identity.portraitUrl ? (
                <img
                  src={identity.portraitUrl}
                  alt={fullName}
                  className={`h-full w-full object-cover ${filterClass}`}
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center font-mono text-[10px] font-bold text-brass-300">
                  {getInitials(identity.firstName, identity.lastName) || (
                    <UserRound className="h-3.5 w-3.5" />
                  )}
                </span>
              )}
            </span>
            <span className="hidden min-w-0 leading-tight xl:block">
              <span className="block max-w-[130px] truncate font-editorial text-[13px] font-semibold text-white">
                {fullName}
              </span>
              <span className="block max-w-[130px] truncate font-mono text-[9px] uppercase tracking-[0.14em] text-zinc-500">
                {identity.archetype || 'Investigador'}
              </span>
            </span>
          </button>

          <span aria-hidden className="h-6 w-px shrink-0 bg-white/10" />

          {/* Abas */}
          <nav
            role="tablist"
            aria-label="Seções da ficha"
            className="flex items-center gap-0.5"
          >
            {visibleItems.map((item) => {
              const Icon = TAB_ICONS[item.id];
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-hud-click="tab"
                  onClick={() => onSelectTab(item.id)}
                  className={`relative inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-[11px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brass-400/50 lg:min-h-0 lg:py-1.5 ${
                    isActive
                      ? 'text-argus-950'
                      : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="sheet-dock-pill"
                      className="absolute inset-0 rounded-lg bg-brass-450 shadow-[0_6px_18px_-8px_rgba(217,155,56,0.8)]"
                      transition={{
                        type: 'spring',
                        stiffness: 420,
                        damping: 34,
                        mass: 0.6,
                      }}
                    />
                  )}
                  <Icon
                    className={`relative z-10 h-3.5 w-3.5 shrink-0 ${
                      isActive ? 'text-argus-950' : 'text-zinc-500'
                    }`}
                  />
                  <span className="relative z-10">{item.label}</span>
                  {item.id === 'atributos' && (
                    <span
                      className={`relative z-10 rounded-md px-1.5 py-0.5 font-mono text-[9px] font-bold tabular-nums ${
                        isActive
                          ? 'bg-argus-950/15 text-argus-950'
                          : 'bg-white/[0.06] text-zinc-300'
                      }`}
                    >
                      {usedPoints}/{totalPoints}
                    </span>
                  )}
                  {item.id === 'especialidades' && talentsCount > 0 && (
                    <span
                      className={`relative z-10 rounded-md px-1.5 py-0.5 font-mono text-[9px] font-bold tabular-nums ${
                        isActive
                          ? 'bg-argus-950/15 text-argus-950'
                          : 'bg-white/[0.06] text-brass-300'
                      }`}
                    >
                      {talentsCount}
                    </span>
                  )}
                  {item.id === 'inventario' && equipmentCount > 0 && (
                    <span
                      className={`relative z-10 rounded-md px-1.5 py-0.5 font-mono text-[9px] font-bold tabular-nums ${
                        isActive
                          ? 'bg-argus-950/15 text-argus-950'
                          : 'bg-white/[0.06] text-zinc-300'
                      }`}
                    >
                      {equipmentCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </div>
    </div>
  );
};
