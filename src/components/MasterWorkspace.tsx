import React from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Crown,
  Database,
  Gift,
  Map as MapIcon,
  NotebookPen,
  Users,
} from 'lucide-react';
import { SendGrantModal, type GrantTarget } from './SendGrantModal';
import type { EquipmentItem } from '../types/character';
import type { SendGrantRequest } from '../types/campaign';

export type MasterSection = 'characters' | 'map';

interface MasterWorkspaceProps {
  campaignName: string;
  campaignCode: string;
  section: MasterSection;
  onSectionChange: (section: MasterSection) => void;
  onReturnToLobby: () => void;
  /** Quantidade de investigadores da campanha (badge da aba Personagens). */
  charactersCount: number;
  /** Quantidade de NPCs da campanha (badge secundário). */
  npcsCount?: number;
  apiError: string | null;
  /** Investigadores jogáveis que podem receber recompensas. */
  grantTargets?: GrantTarget[];
  catalogItems?: EquipmentItem[];
  /** Pendências ainda abertas (badge do botão Enviar Recompensa). */
  pendingGrantsCount?: number;
  onSendGrants?: (body: SendGrantRequest) => Promise<void>;
  /** Conteúdo da aba de anotações secretas do Mestre (drawer flutuante no mapa). */
  notesPanel?: React.ReactNode;
  /** Overlay extra no canto superior esquerdo do mapa (ex.: pré-visualizar + avatares). */
  mapOverlay?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Menu principal do Mestre: duas seções — Personagens e Mapa Tático.
 * - Personagens: cabeçalho editorial + lista de investigadores/NPCs.
 * - Mapa Tático: mapa em tela cheia (100vw x 100vh, sem navbar no topo).
 *   As ferramentas da mesa ficam em um painel flutuante e retrátil no canto
 *   superior direito, e as anotações do Mestre em um drawer flutuante.
 * A troca de seção é só de exibição: o estado do mapa (useMapEngine), dos
 * personagens e das anotações vive no App/backend (campaign_id).
 */
export const MasterWorkspace: React.FC<MasterWorkspaceProps> = ({
  campaignName,
  campaignCode,
  section,
  onSectionChange,
  onReturnToLobby,
  charactersCount,
  npcsCount,
  apiError,
  grantTargets = [],
  catalogItems = [],
  pendingGrantsCount = 0,
  onSendGrants,
  notesPanel,
  mapOverlay,
  children,
}) => {
  const [grantModalOpen, setGrantModalOpen] = React.useState(false);
  const [grantSubmitting, setGrantSubmitting] = React.useState(false);
  const [grantError, setGrantError] = React.useState<string | null>(null);
  const [controlsOpen, setControlsOpen] = React.useState(true);
  const [notesOpen, setNotesOpen] = React.useState(false);

  const handleSubmitGrants = async (body: SendGrantRequest) => {
    if (!onSendGrants) return;
    setGrantSubmitting(true);
    setGrantError(null);
    try {
      await onSendGrants(body);
      setGrantModalOpen(false);
    } catch (err) {
      setGrantError(
        err instanceof Error ? err.message : 'Falha ao enviar recompensa.'
      );
    } finally {
      setGrantSubmitting(false);
    }
  };

  const navButton = (
    id: MasterSection,
    label: string,
    icon: React.ReactNode,
    badge?: number
  ) => {
    const active = section === id;
    return (
      <button
        type="button"
        role="tab"
        aria-selected={active}
        onClick={() => onSectionChange(id)}
        className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
          active
            ? 'border-brass-400 bg-brass-500 text-argus-950 shadow-sm'
            : 'border-white/15 bg-white/5 text-parchment-100 hover:border-brass-400/60 hover:bg-white/10'
        }`}
      >
        {icon}
        <span>{label}</span>
        {typeof badge === 'number' && (
          <span
            className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold ${
              active
                ? 'bg-argus-950/15 text-argus-950'
                : 'bg-white/10 text-parchment-100'
            }`}
          >
            {badge}
          </span>
        )}
      </button>
    );
  };

  /* ---------------------------------------------------------------------- */
  /*  MAPA TÁTICO: full-bleed (100vw x 100vh), sem navbar no topo           */
  /* ---------------------------------------------------------------------- */
  if (section === 'map') {
    return (
      <div className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-zinc-950 text-zinc-100">
        <div className="relative min-h-0 w-full flex-1 overflow-hidden">
          {children}
        </div>

        {mapOverlay && (
          <div className="pointer-events-none absolute left-4 top-4 z-40 flex flex-col items-start gap-2">
            {mapOverlay}
          </div>
        )}

        {/* Painel flutuante e retrátil da mesa */}
        <div
          className="pointer-events-none absolute right-4 top-4 z-40 flex flex-col items-end gap-2"
          onMouseDown={(e) => e.stopPropagation()}
        >
          {!controlsOpen ? (
            <button
              type="button"
              onClick={() => setControlsOpen(true)}
              title="Abrir ferramentas da mesa"
              className="epi-popover pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-brass-500/40 bg-zinc-900/95 px-3.5 py-2 text-xs font-semibold text-brass-200 shadow-2xl backdrop-blur-md transition hover:bg-zinc-800"
            >
              <Crown className="h-4 w-4 text-brass-400" />
              <span>Mesa do Mestre</span>
              <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
            </button>
          ) : (
            <div className="epi-popover pointer-events-auto w-[218px] overflow-hidden rounded-2xl border border-brass-500/30 bg-zinc-900/95 shadow-2xl backdrop-blur-md">
              <div className="flex items-center gap-2 border-b border-white/[0.07] px-3 py-2">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-brass-400/30 bg-brass-500/10 text-brass-400">
                  <Crown className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-[9px] uppercase tracking-[0.16em] text-brass-400/85">
                    Mesa {campaignCode ? `• ${campaignCode}` : ''}
                  </p>
                  <p className="truncate font-editorial text-xs font-semibold text-white">
                    {campaignName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setControlsOpen(false)}
                  title="Recolher ferramentas da mesa"
                  aria-label="Recolher ferramentas da mesa"
                  className="rounded-lg p-1 text-zinc-400 transition hover:bg-white/10 hover:text-white"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-col gap-1 p-1.5">
                <button
                  type="button"
                  onClick={() => onSectionChange('characters')}
                  className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-zinc-200 transition hover:bg-white/[0.06]"
                >
                  <Users className="h-4 w-4 text-brass-400" />
                  <span className="flex-1">Personagens</span>
                  <span className="rounded-full bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-zinc-200">
                    {charactersCount}
                  </span>
                </button>

                {onSendGrants && (
                  <button
                    type="button"
                    onClick={() => {
                      setGrantError(null);
                      setGrantModalOpen(true);
                    }}
                    className="relative flex items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-brass-200 transition hover:bg-brass-500/15"
                  >
                    <Gift className="h-4 w-4 text-brass-400" />
                    <span className="flex-1">Enviar Recompensa</span>
                    {pendingGrantsCount > 0 && (
                      <span className="rounded-full bg-brass-500 px-1.5 py-0.5 font-mono text-[10px] font-bold text-argus-950">
                        {pendingGrantsCount}
                      </span>
                    )}
                  </button>
                )}

                {notesPanel && (
                  <button
                    type="button"
                    onClick={() => setNotesOpen((v) => !v)}
                    className={`flex items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold transition ${
                      notesOpen
                        ? 'bg-white/[0.08] text-white'
                        : 'text-zinc-200 hover:bg-white/[0.06]'
                    }`}
                  >
                    <NotebookPen className="h-4 w-4 text-brass-400" />
                    <span className="flex-1">Anotações do Mestre</span>
                  </button>
                )}

                <div className="mx-1 my-1 flex items-center gap-1.5 px-1 font-mono text-[9px] uppercase tracking-wider text-zinc-500">
                  <Database className="h-3 w-3" />
                  {apiError ? 'PostgreSQL offline' : 'PostgreSQL conectado'}
                  {typeof npcsCount === 'number' && npcsCount > 0
                    ? ` • ${npcsCount} NPC${npcsCount > 1 ? 's' : ''}`
                    : ''}
                </div>

                <button
                  type="button"
                  onClick={onReturnToLobby}
                  className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-zinc-200 transition hover:bg-white/[0.06]"
                >
                  <ArrowLeft className="h-4 w-4 text-zinc-400" />
                  Painel do Mestre
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Drawer flutuante de anotações secretas */}
        {notesPanel && notesOpen && (
          <div
            className="epifania-scroll epi-drawer-in absolute bottom-4 right-4 z-40 max-h-[62vh] w-[min(430px,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-white/10 bg-[#0d1210]/97 p-4 text-zinc-100 shadow-2xl backdrop-blur-md"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="inline-flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-brass-400">
                <NotebookPen className="h-3.5 w-3.5" />
                Anotações do Mestre
              </p>
              <button
                type="button"
                onClick={() => setNotesOpen(false)}
                className="rounded-lg border border-white/10 px-2 py-1 text-[10px] font-semibold text-zinc-300 transition hover:bg-white/10"
              >
                Fechar
              </button>
            </div>
            {notesPanel}
          </div>
        )}

        {grantModalOpen && (
          <SendGrantModal
            campaignName={campaignName}
            targets={grantTargets}
            catalogItems={catalogItems}
            submitting={grantSubmitting}
            error={grantError}
            onClose={() => {
              if (!grantSubmitting) setGrantModalOpen(false);
            }}
            onSubmit={handleSubmitGrants}
          />
        )}
      </div>
    );
  }

  /* ---------------------------------------------------------------------- */
  /*  PERSONAGENS: cabeçalho do Mestre + lista                              */
  /* ---------------------------------------------------------------------- */
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[#080b0a] text-zinc-100">
      <header className="shrink-0 border-b border-white/[0.07] bg-[#0c100e]">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-brass-400/30 bg-gradient-to-br from-argus-800 to-argus-950 text-brass-400">
              <Crown className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-brass-400">
                Mesa do Mestre {campaignCode ? `• ${campaignCode}` : ''}
              </p>
              <h1 className="truncate font-editorial text-lg font-semibold text-white">
                {campaignName}
              </h1>
            </div>
          </div>

          <nav
            role="tablist"
            aria-label="Seções do Mestre"
            className="flex items-center gap-2"
          >
            {navButton(
              'characters',
              'Personagens',
              <Users className="h-4 w-4" />,
              charactersCount
            )}
            {navButton('map', 'Mapa Tático', <MapIcon className="h-4 w-4" />)}
          </nav>

          <div className="flex items-center gap-2.5">
            <span
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] font-medium sm:inline-flex ${
                apiError
                  ? 'border-amber-400/40 bg-amber-500/10 text-amber-200'
                  : 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
              }`}
            >
              <Database className="h-3 w-3" />
              {apiError ? 'PostgreSQL offline' : 'PostgreSQL conectado'}
              {typeof npcsCount === 'number' && npcsCount > 0
                ? ` • ${npcsCount} NPC${npcsCount > 1 ? 's' : ''}`
                : ''}
            </span>
            {onSendGrants && (
              <button
                type="button"
                onClick={() => {
                  setGrantError(null);
                  setGrantModalOpen(true);
                }}
                className="relative inline-flex items-center gap-1.5 rounded-xl border border-brass-400/50 bg-brass-500/15 px-3 py-1.5 text-xs font-semibold text-brass-200 transition hover:bg-brass-500/25"
              >
                <Gift className="h-3.5 w-3.5" />
                Enviar Recompensa
                {pendingGrantsCount > 0 && (
                  <span className="rounded-full bg-brass-500 px-1.5 py-0.5 font-mono text-[10px] font-bold text-argus-950">
                    {pendingGrantsCount}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onReturnToLobby}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-zinc-200 transition hover:bg-white/[0.08]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Painel do Mestre
            </button>
          </div>
        </div>
      </header>

      <div className="epifania-scroll flex min-h-0 flex-1 flex-col overflow-y-auto">
        {children}
      </div>

      {grantModalOpen && (
        <SendGrantModal
          campaignName={campaignName}
          targets={grantTargets}
          catalogItems={catalogItems}
          submitting={grantSubmitting}
          error={grantError}
          onClose={() => {
            if (!grantSubmitting) setGrantModalOpen(false);
          }}
          onSubmit={handleSubmitGrants}
        />
      )}
    </div>
  );
};
