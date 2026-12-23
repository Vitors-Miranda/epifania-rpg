import React from 'react';
import { AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  Crown,
  Database,
  FolderOpen,
  Gift,
  Map as MapIcon,
  Users,
} from 'lucide-react';
import { SendGrantModal, type GrantTarget } from './SendGrantModal';
import { AudioMixer } from './AudioMixer';
import { PageTransition } from './motion/PageTransition';
import type { EquipmentItem } from '../types/character';
import type { SendGrantRequest } from '../types/campaign';

export type MasterSection = 'characters' | 'map' | 'evidence';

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
  /** Overlay extra no canto superior esquerdo (ex.: pré-visualizar + avatares). */
  mapOverlay?: React.ReactNode;
  /** Renderiza o mapa em tela cheia (o menu do Mestre fica fixo no topo, desacoplado). */
  renderMap?: () => React.ReactNode;
  /** Renderiza o Quadro de Evidências em tela cheia (o menu do Mestre fica fixo no topo). */
  renderEvidence?: () => React.ReactNode;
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
  mapOverlay,
  renderMap,
  renderEvidence,
  children,
}) => {
  const [grantModalOpen, setGrantModalOpen] = React.useState(false);
  const [grantSubmitting, setGrantSubmitting] = React.useState(false);
  const [grantError, setGrantError] = React.useState<string | null>(null);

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
  if (section === 'map' || section === 'evidence') {
    /* Barra horizontal do Mestre: fixa no topo, centralizada, fora das toolbars. */
    const masterBar = (
      <div
        className="epifania-no-scrollbar pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto whitespace-nowrap rounded-xl border border-white/10 bg-zinc-900/90 p-1 text-[11px] text-zinc-100 shadow-2xl backdrop-blur-md"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onReturnToLobby}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold text-zinc-200 transition hover:bg-white/[0.08]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Painel do Mestre
        </button>

        <span aria-hidden className="h-5 w-px shrink-0 bg-white/10" />

        <span className="flex shrink-0 items-center gap-1.5 px-2 font-editorial text-xs font-semibold text-white">
          <Crown className="h-3.5 w-3.5 shrink-0 text-brass-400" />
          <span className="max-w-[180px] truncate">{campaignName}</span>
          {campaignCode && (
            <span className="font-mono text-[10px] font-normal text-brass-400/80">
              • {campaignCode}
            </span>
          )}
        </span>

        <span aria-hidden className="h-5 w-px shrink-0 bg-white/10" />

        <button
          type="button"
          onClick={() => onSectionChange('map')}
          aria-current={section === 'map' ? 'page' : undefined}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold transition ${
            section === 'map'
              ? 'bg-brass-500/25 text-brass-100'
              : 'text-zinc-200 hover:bg-white/[0.08]'
          }`}
        >
          <MapIcon className="h-3.5 w-3.5 text-brass-400" />
          Mapa Tático
        </button>

        <button
          type="button"
          onClick={() => onSectionChange('evidence')}
          aria-current={section === 'evidence' ? 'page' : undefined}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold transition ${
            section === 'evidence'
              ? 'bg-brass-500/25 text-brass-100'
              : 'text-zinc-200 hover:bg-white/[0.08]'
          }`}
        >
          <FolderOpen className="h-3.5 w-3.5 text-brass-400" />
          Evidências
        </button>

        <button
          type="button"
          onClick={() => onSectionChange('characters')}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold text-zinc-200 transition hover:bg-white/[0.08]"
        >
          <Users className="h-3.5 w-3.5 text-brass-400" />
          Personagens ({charactersCount})
        </button>

        {onSendGrants && (
          <button
            type="button"
            onClick={() => {
              setGrantError(null);
              setGrantModalOpen(true);
            }}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold text-brass-200 transition hover:bg-brass-500/15"
          >
            <Gift className="h-3.5 w-3.5 text-brass-400" />
            Enviar Recompensa
            {pendingGrantsCount > 0 && (
              <span className="rounded-md bg-brass-500 px-1.5 py-0.5 font-mono text-[10px] font-bold text-argus-950">
                {pendingGrantsCount}
              </span>
            )}
          </button>
        )}

        <AudioMixer variant="compact" className="border-white/10 bg-white/[0.04]" />

        <span aria-hidden className="h-5 w-px shrink-0 bg-white/10" />

        <span
          className={`inline-flex shrink-0 items-center gap-1.5 px-2 font-mono text-[10px] uppercase tracking-wider ${
            apiError ? 'text-amber-300' : 'text-zinc-400'
          }`}
            title={
              apiError
                ? `Sem conexão${typeof npcsCount === 'number' ? ` • ${npcsCount} NPC${npcsCount > 1 ? 's' : ''}` : ''}`
                : `Arquivos sincronizados${typeof npcsCount === 'number' ? ` • ${npcsCount} NPC${npcsCount > 1 ? 's' : ''}` : ''}`
            }
          >
            <Database className="h-3 w-3" />
            {apiError ? 'Sem conexão' : 'Sincronizado'}
          </span>
      </div>
    );

    return (
      <div className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-zinc-950 text-zinc-100">
        <div className="relative min-h-0 w-full flex-1 overflow-hidden">
          <PageTransition
            routeKey={`master-${section}`}
            variant="canvas"
            initial={false}
            className="h-full w-full"
          >
            {section === 'map'
              ? renderMap
                ? renderMap()
                : children
              : renderEvidence
                ? renderEvidence()
                : children}
          </PageTransition>
        </div>

        {/* Menu do Mestre grudado na borda superior, centralizado */}
        <div className="pointer-events-none absolute inset-x-0 top-2 z-50 flex justify-center px-3">
          {masterBar}
        </div>

        {mapOverlay && (
          <div className="pointer-events-none absolute left-4 top-16 z-40 flex flex-col items-start gap-2">
            {mapOverlay}
          </div>
        )}

        <AnimatePresence>
          {grantModalOpen && (
            <SendGrantModal
              key="send-grant-map"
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
        </AnimatePresence>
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
            {navButton(
              'evidence',
              'Evidências',
              <FolderOpen className="h-4 w-4" />
            )}
          </nav>

          <div className="flex items-center gap-2.5">
            <AudioMixer variant="compact" />
            <span
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] font-medium sm:inline-flex ${
                apiError
                  ? 'border-amber-400/40 bg-amber-500/10 text-amber-200'
                  : 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
              }`}
            >
              <Database className="h-3 w-3" />
              {apiError ? 'Sem conexão' : 'Arquivos sincronizados'}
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

      <AnimatePresence>
        {grantModalOpen && (
          <SendGrantModal
            key="send-grant-chars"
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
      </AnimatePresence>
    </div>
  );
};
