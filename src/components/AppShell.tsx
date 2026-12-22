import React, { useEffect, useState } from 'react';
import {
  Home,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  TrainFront,
  UserRound,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { campaignConfig } from '../config/campaignConfig';
import { useHudSound } from '../sound/SoundProvider';

export type HomeSection = 'inicio' | 'personagem';

interface AppShellProps {
  active: HomeSection;
  onChange: (section: HomeSection) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: HomeSection;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'inicio', label: 'Início', hint: 'Campanhas ativas e catálogo', icon: Home },
  { id: 'personagem', label: 'Personagens', hint: 'Criar e gerenciar agentes', icon: UserRound },
];

const RAIL_STORAGE_KEY = 'argus_nav_rail_expanded';

/**
 * Shell global do Epifania: rail lateral escuro fixo à esquerda (100vh) com
 * exatamente três abas (Início, Personagem, Campanha). O conteúdo ocupa o
 * restante da largura via flex, então expandir/recolher o rail nunca quebra
 * o cálculo de largura do conteúdo.
 */
export const AppShell: React.FC<AppShellProps> = ({ active, onChange, children }) => {
  const [expanded, setExpanded] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(RAIL_STORAGE_KEY) !== '0';
    } catch {
      return true;
    }
  });

  const { muted, toggleMuted } = useHudSound();

  useEffect(() => {
    try {
      window.localStorage.setItem(RAIL_STORAGE_KEY, expanded ? '1' : '0');
    } catch {
      // armazenamento indisponível: mantém estado em memória
    }
  }, [expanded]);

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#080b0a] text-zinc-100">
      <aside
        aria-label="Menu principal"
        className={`relative z-40 flex h-screen shrink-0 flex-col border-r border-white/[0.07] bg-[#0c100e] transition-[width] duration-200 ease-out ${
          expanded ? 'w-[216px]' : 'w-[68px]'
        }`}
      >
        {/* Marca */}
        <div className="flex h-[68px] shrink-0 items-center gap-3 border-b border-white/[0.06] px-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-brass-400/30 bg-gradient-to-br from-argus-800 to-argus-950 text-brass-400 shadow-inner">
            <TrainFront className="h-4 w-4" />
          </div>
          {expanded && (
            <div className="min-w-0">
              <p className="truncate font-editorial text-base font-semibold leading-none tracking-wide text-white">
                EPIFANIA
              </p>
              <p className="mt-1 truncate font-mono text-[9px] uppercase tracking-[0.22em] text-brass-400/80">
                {campaignConfig.ERA}
              </p>
            </div>
          )}
        </div>

        {/* Abas principais */}
        <nav className="flex flex-1 flex-col gap-1 px-2.5 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChange(item.id)}
                aria-current={isActive ? 'page' : undefined}
                title={expanded ? undefined : `${item.label} — ${item.hint}`}
                className={`group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                  isActive
                    ? 'bg-white/[0.07] text-white'
                    : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
                }`}
              >
                {/* Indicador sutil de estado ativo */}
                <span
                  className={`absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-brass-400 transition-opacity ${
                    isActive ? 'opacity-100' : 'opacity-0'
                  }`}
                />
                <Icon
                  className={`h-[18px] w-[18px] shrink-0 transition ${
                    isActive ? 'text-brass-400' : 'text-zinc-500 group-hover:text-zinc-200'
                  }`}
                />
                {expanded ? (
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold">
                      {item.label}
                    </span>
                    <span className="block truncate text-[10px] text-zinc-500">
                      {item.hint}
                    </span>
                  </span>
                ) : (
                  <span className="pointer-events-none absolute left-full top-1/2 z-50 ml-2 hidden -translate-y-1/2 whitespace-nowrap rounded-lg border border-white/10 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-100 shadow-xl group-hover:block">
                    {item.label}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Som do HUD + Recolher / expandir */}
        <div className="space-y-0.5 border-t border-white/[0.06] p-2.5">
          {/* Acesso discreto à área isolada do Mestre (sem texto chamativo) */}
          <a
            href="/mestre"
            title="Acesso restrito"
            aria-label="Acesso restrito"
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-zinc-600 transition hover:bg-white/[0.04] hover:text-zinc-300"
          >
            <Lock className="h-[15px] w-[15px] shrink-0" />
            {expanded ? (
              <span className="truncate font-mono text-[9px] uppercase tracking-[0.16em]">
                Acesso restrito
              </span>
            ) : (
              <span className="sr-only">Acesso restrito</span>
            )}
          </a>
          <button
            type="button"
            onClick={toggleMuted}
            aria-pressed={muted}
            title={muted ? 'Ativar som do HUD' : 'Silenciar som do HUD'}
            aria-label={muted ? 'Ativar som do HUD' : 'Silenciar som do HUD'}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-zinc-500 transition hover:bg-white/[0.04] hover:text-zinc-200"
          >
            {muted ? (
              <VolumeX className="h-[18px] w-[18px] shrink-0" />
            ) : (
              <Volume2 className="h-[18px] w-[18px] shrink-0 text-brass-400" />
            )}
            {expanded ? (
              <span className="truncate font-mono text-[10px] uppercase tracking-[0.16em]">
                {muted ? 'Som do HUD: mudo' : 'Som do HUD: ligado'}
              </span>
            ) : (
              <span className="sr-only">{muted ? 'Mudo' : 'Som ligado'}</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            title={expanded ? 'Recolher menu' : 'Expandir menu'}
            aria-label={expanded ? 'Recolher menu lateral' : 'Expandir menu lateral'}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-zinc-500 transition hover:bg-white/[0.04] hover:text-zinc-200"
          >
            {expanded ? (
              <>
                <PanelLeftClose className="h-[18px] w-[18px] shrink-0" />
                <span className="truncate font-mono text-[10px] uppercase tracking-[0.16em]">
                  Recolher
                </span>
              </>
            ) : (
              <PanelLeftOpen className="mx-auto h-[18px] w-[18px] shrink-0" />
            )}
          </button>
        </div>
      </aside>

      {/* Área útil: largura automática pelo flex, sem cálculo manual */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <main className="epifania-scroll min-h-0 min-w-0 flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
