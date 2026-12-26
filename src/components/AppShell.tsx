import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Home,
  Lock,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  TrainFront,
  UserRound,
  X,
} from 'lucide-react';
import { campaignConfig } from '../config/campaignConfig';
import { MOTION_EASE } from './motion/MotionPrimitives';
import { AudioMixer } from './AudioMixer';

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

const PILL_TRANSITION = { type: 'spring', stiffness: 420, damping: 34, mass: 0.6 } as const;

/**
 * Shell global do Epifania:
 * - Desktop (lg+): rail lateral escuro fixo à esquerda (1 viewport) com três
 *   abas (Início, Personagem, Campanha) e indicador ativo deslizante.
 * - Mobile/tablet: barra superior compacta (menu, marca e áudio) que abre a
 *   mesma navegação como gaveta lateral com backdrop. Fecha ao escolher uma
 *   aba, clicar fora, trocar de rota ou pressionar Escape.
 */
export const AppShell: React.FC<AppShellProps> = ({ active, onChange, children }) => {
  const location = useLocation();
  const [expanded, setExpanded] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(RAIL_STORAGE_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(RAIL_STORAGE_KEY, expanded ? '1' : '0');
    } catch {
      // armazenamento indisponível: mantém estado em memória
    }
  }, [expanded]);

  // Fecha a gaveta ao trocar de aba ou de rota.
  useEffect(() => {
    setDrawerOpen(false);
  }, [active, location.pathname]);

  // Trava o scroll do fundo e fecha com Escape apenas enquanto a gaveta está aberta.
  useEffect(() => {
    if (!drawerOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [drawerOpen]);

  const handleSelect = (id: HomeSection) => {
    onChange(id);
    setDrawerOpen(false);
  };

  const renderSidebarBody = (isDrawer: boolean) => {
    const showLabels = isDrawer ? true : expanded;
    // IDs distintos por variante: o rail desktop fica montado (hidden lg:flex)
    // enquanto a gaveta mobile existe, e layoutId duplicado anula o deslize.
    const pillLayoutId = isDrawer ? 'appshell-nav-pill-mobile' : 'appshell-nav-pill-desktop';
    const barLayoutId = isDrawer ? 'appshell-nav-bar-mobile' : 'appshell-nav-bar-desktop';
    return (
      <>
        {/* Marca */}
        <div className="flex h-[68px] shrink-0 items-center gap-3 border-b border-white/[0.06] px-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-brass-400/30 bg-gradient-to-br from-argus-800 to-argus-950 text-brass-400 shadow-inner">
            <TrainFront className="h-4 w-4" />
          </div>
          {showLabels && (
            <div className="min-w-0 flex-1">
              <p className="truncate font-editorial text-base font-semibold leading-none tracking-wide text-white">
                EPIFANIA
              </p>
              <p className="mt-1 font-mono text-[8px] uppercase leading-[1.35] tracking-[0.12em] text-brass-400/80">
                Agência Argus • {campaignConfig.ERA}
              </p>
            </div>
          )}
          {isDrawer && (
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Fechar menu"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-400 transition hover:bg-white/[0.06] hover:text-white"
            >
              <X className="h-[18px] w-[18px]" />
            </button>
          )}
        </div>

        {/* Abas principais */}
        <nav className="epifania-scroll flex flex-1 flex-col gap-1 overflow-y-auto px-2.5 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={isActive ? 'page' : undefined}
                title={showLabels ? undefined : `${item.label}: ${item.hint}`}
                className={`group relative flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                  isActive
                    ? 'text-white'
                    : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
                }`}
              >
                {/* Indicador deslizante de estado ativo */}
                {isActive && (
                  <motion.span
                    layoutId={pillLayoutId}
                    className="absolute inset-0 rounded-xl bg-white/[0.07]"
                    transition={PILL_TRANSITION}
                  />
                )}
                {isActive && (
                  <motion.span
                    layoutId={barLayoutId}
                    className="absolute bottom-3 left-0 top-3 w-[3px] rounded-r-full bg-brass-400"
                    transition={PILL_TRANSITION}
                  />
                )}
                <Icon
                  className={`relative z-10 h-[18px] w-[18px] shrink-0 transition ${
                    isActive ? 'text-brass-400' : 'text-zinc-500 group-hover:text-zinc-200'
                  }`}
                />
                {showLabels ? (
                  <span className="relative z-10 min-w-0 flex-1">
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

        {/* Mixer de áudio + Recolher / expandir */}
        <div className="space-y-0.5 border-t border-white/[0.06] p-2.5">
          <AudioMixer variant="sidebar" expanded={showLabels} />
          {/* Acesso discreto à área isolada do Mestre (sem texto chamativo) */}
          <a
            href="/mestre"
            title="Acesso restrito"
            aria-label="Acesso restrito"
            className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2 text-zinc-600 transition hover:bg-white/[0.04] hover:text-zinc-300"
          >
            <Lock className="h-[15px] w-[15px] shrink-0" />
            {showLabels ? (
              <span className="truncate font-mono text-[9px] uppercase tracking-[0.16em]">
                Acesso restrito
              </span>
            ) : (
              <span className="sr-only">Acesso restrito</span>
            )}
          </a>
          {!isDrawer && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              title={expanded ? 'Recolher menu' : 'Expandir menu'}
              aria-label={expanded ? 'Recolher menu lateral' : 'Expandir menu lateral'}
              className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2 text-zinc-500 transition hover:bg-white/[0.04] hover:text-zinc-200"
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
          )}
        </div>
      </>
    );
  };

  return (
    <div className="epi-app-h flex w-full flex-col overflow-hidden bg-[#080b0a] text-zinc-100 lg:flex-row">
      {/* Barra superior compacta (mobile/tablet) */}
      <header className="epi-safe-top relative z-30 shrink-0 border-b border-white/[0.07] bg-[#0c100e]/95 backdrop-blur-md lg:hidden">
        <div className="flex h-14 items-center gap-1 px-2">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Abrir menu"
            aria-expanded={drawerOpen}
            aria-controls="epi-mobile-drawer"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-200 transition hover:bg-white/[0.06] active:bg-white/10"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1 px-1">
            <p className="truncate font-editorial text-sm font-semibold leading-none tracking-wide text-white">
              EPIFANIA
            </p>
            <p className="mt-1 truncate font-mono text-[8px] uppercase tracking-[0.2em] text-brass-400/80">
              Agência Argus • {campaignConfig.ERA}
            </p>
          </div>
          <AudioMixer variant="compact" />
        </div>
      </header>

      {/* Rail lateral fixo (desktop) */}
      <aside
        aria-label="Menu principal"
        className={`relative z-40 hidden h-full shrink-0 flex-col border-r border-white/[0.07] bg-[#0c100e] transition-[width] duration-200 ease-out lg:flex ${
          expanded ? 'w-[216px]' : 'w-[68px]'
        }`}
      >
        {renderSidebarBody(false)}
      </aside>

      {/* Gaveta lateral (mobile/tablet) */}
      <AnimatePresence>
        {drawerOpen && (
          <>
            <motion.div
              key="appshell-drawer-backdrop"
              aria-hidden="true"
              onClick={() => setDrawerOpen(false)}
              className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm lg:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: MOTION_EASE }}
            />
            <motion.aside
              key="appshell-drawer"
              id="epi-mobile-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Menu principal"
              className="fixed inset-y-0 left-0 z-50 flex w-[272px] max-w-[84vw] flex-col border-r border-white/[0.07] bg-[#0c100e] shadow-2xl lg:hidden"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.26, ease: MOTION_EASE }}
            >
              <div className="epi-safe-top epi-safe-bottom flex h-full min-h-0 flex-col">
                {renderSidebarBody(true)}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Área útil: largura automática pelo flex, sem cálculo manual */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <main className="epifania-scroll min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-clip">
          {children}
        </main>
      </div>
    </div>
  );
};
