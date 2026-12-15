import React from 'react';
import {
  Backpack,
  FileText,
  IdCard,
  Shield,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { NAV_ITEMS } from '../data/mockSheetData';
import type { CharacterIdentity, NavTabId } from '../types/character';
import { getFullName } from '../utils/yzeCalculations';

interface SidebarProps {
  identity: CharacterIdentity;
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  usedPoints: number;
  totalPoints: number;
  talentsCount: number;
  equipmentCount: number;
}

const TAB_ICONS: Record<NavTabId, React.ComponentType<{ className?: string }>> = {
  ficha: FileText,
  atributos: Shield,
  especialidades: Sparkles,
  equipamento: Backpack,
  identidade: IdCard,
};

function getInitials(firstName: string, lastName: string): string {
  const f = firstName.trim()[0] ?? '';
  const l = lastName.trim()[0] ?? '';
  const combined = `${f}${l}`.toUpperCase();
  return combined || 'AG';
}

export const Sidebar: React.FC<SidebarProps> = ({
  identity,
  activeTab,
  onSelectTab,
  usedPoints,
  totalPoints,
  talentsCount,
  equipmentCount,
}) => {
  const remainingPoints = Math.max(0, totalPoints - usedPoints);
  const progressPercent = Math.min(100, Math.round((usedPoints / totalPoints) * 100));
  const fullName = getFullName(identity.firstName, identity.lastName);

  const filterClass =
    identity.portraitFilter === 'bw'
      ? 'grayscale contrast-125'
      : 'sepia-[0.82] contrast-110 brightness-95';

  return (
    <aside className="flex w-full shrink-0 flex-col justify-between border-b border-parchment-300 bg-parchment-100/90 lg:w-64 lg:border-b-0 lg:border-r">
      <div>
        {/* Card do Personagem no Topo */}
        <div className="border-b border-parchment-300/80 p-4">
          <button
            type="button"
            onClick={() => onSelectTab('identidade')}
            title="Abrir dossiê de Identidade"
            className="flex w-full items-center gap-3 rounded-xl border border-parchment-300 bg-parchment-50 p-3 text-left shadow-sm transition hover:border-parchment-400"
          >
            <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full border border-parchment-300 bg-parchment-200/80">
              {identity.portraitUrl ? (
                <img
                  src={identity.portraitUrl}
                  alt={fullName}
                  className={`h-full w-full object-cover ${filterClass}`}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center font-mono text-xs font-semibold text-argus-900">
                  {getInitials(identity.firstName, identity.lastName) || (
                    <UserRound className="h-4 w-4" />
                  )}
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-stone-900">
                {fullName}
              </p>
              <p className="truncate text-xs text-stone-500">
                {identity.affiliation === 'agente'
                  ? 'Agente da Agência Argus'
                  : 'Civil Envolvido'}
              </p>
              {identity.hasGift && (
                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-brass-100 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-brass-600">
                  <Sparkles className="h-2.5 w-2.5" />
                  Portador de Dom
                </span>
              )}
            </div>
          </button>
        </div>

        {/* Navegação Principal em 3 Abas */}
        <div className="p-3">
          <p className="mb-2 px-2.5 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-stone-400">
            Navegação Principal
          </p>
          <nav className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-1">
            {NAV_ITEMS.map((item) => {
              const Icon = TAB_ICONS[item.id];
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-left transition ${
                    isActive
                      ? 'bg-argus-900 text-parchment-50 shadow-sm'
                      : 'text-stone-600 hover:bg-parchment-200/70 hover:text-stone-900'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive ? 'text-brass-400' : 'text-stone-400'
                      }`}
                    />
                    <span className="truncate text-xs font-semibold">
                      {item.label}
                    </span>
                  </span>
                  {item.id === 'atributos' && (
                    <span
                      className={`hidden rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold lg:inline-block ${
                        isActive
                          ? 'bg-argus-800 text-parchment-200'
                          : 'bg-parchment-200 text-stone-600'
                      }`}
                    >
                      {usedPoints}/{totalPoints}
                    </span>
                  )}
                  {item.id === 'especialidades' && talentsCount > 0 && (
                    <span
                      className={`hidden rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold lg:inline-block ${
                        isActive
                          ? 'bg-argus-800 text-brass-400'
                          : 'bg-brass-100 text-brass-600'
                      }`}
                    >
                      {talentsCount}
                    </span>
                  )}
                  {item.id === 'equipamento' && equipmentCount > 0 && (
                    <span
                      className={`hidden rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold lg:inline-block ${
                        isActive
                          ? 'bg-argus-800 text-brass-400'
                          : 'bg-parchment-200 text-stone-700'
                      }`}
                    >
                      {equipmentCount}
                    </span>
                  )}
                  {item.id === 'identidade' && identity.hasGift && (
                    <span
                      className={`hidden rounded-full px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase lg:inline-block ${
                        isActive
                          ? 'bg-brass-500/30 text-brass-300'
                          : 'bg-brass-100 text-brass-600'
                      }`}
                    >
                      Dom
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Rodapé Lateral: Orçamento de Atributos */}
      <div className="border-t border-parchment-300/80 p-4">
        <div className="rounded-xl border border-parchment-300 bg-parchment-200/55 p-3.5">
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-xs font-semibold text-stone-700">
              Atributos Base
            </span>
            <span className="font-mono text-xs font-bold text-stone-900">
              {usedPoints} / {totalPoints}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-parchment-300">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                remainingPoints === 0 ? 'bg-argus-700' : 'bg-brass-500'
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-stone-500">
            <span>
              {remainingPoints === 0
                ? 'Orçamento completo'
                : `${remainingPoints} ${
                    remainingPoints === 1 ? 'ponto disponível' : 'pontos disponíveis'
                  }`}
            </span>
            <span className="font-mono text-[10px] uppercase text-stone-400">
              YZE d6
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
};
