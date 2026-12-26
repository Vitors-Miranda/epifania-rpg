import React from 'react';
import { AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  Crown,
  Database,
  FolderOpen,
  Gift,
  Map as MapIcon,
  Sparkles,
  Users,
} from 'lucide-react';
import { SendGrantModal, type GrantTarget } from './SendGrantModal';
import { AudioMixer } from './AudioMixer';
import { PageTransition } from './motion/PageTransition';
import type { EquipmentItem } from '../types/character';
import type { SendGrantRequest } from '../types/campaign';

export type MasterSection = 'characters' | 'map' | 'evidence' | 'skills';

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
  /** Renderiza o editor da Arvore de Habilidades em tela cheia. */
  renderSkills?: () => React.ReactNode;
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
  renderSkills,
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

  /* Barra horizontal do Mestre: fixa no topo, centralizada, reutilizada em todas as secoes. */
  const masterBar = (
      <div
        className="master-bar epifania-no-scrollbar pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto whitespace-nowrap rounded-xl border border-white/10 bg-zinc-900/90 p-1 text-[11px] text-zinc-100 shadow-2xl backdrop-blur-md"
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
          onClick={() => onSectionChange('skills')}
          aria-current={section === 'skills' ? 'page' : undefined}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold transition ${
            section === 'skills'
              ? 'bg-brass-500/25 text-brass-100'
              : 'text-zinc-200 hover:bg-white/[0.08]'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5 text-brass-400" />
          Habilidades
        </button>

        <button
          type="button"
          onClick={() => onSectionChange('characters')}
          aria-current={section === 'characters' ? 'page' : undefined}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold transition ${
            section === 'characters'
              ? 'bg-brass-500/25 text-brass-100'
              : 'text-zinc-200 hover:bg-white/[0.08]'
          }`}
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

  /* MAPA, EVIDENCIAS E HABILIDADES: full-bleed (100vw x 100vh) com a barra fixa no topo. */
  if (section === 'map' || section === 'evidence' || section === 'skills') {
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
              : section === 'evidence'
                ? renderEvidence
                  ? renderEvidence()
                  : children
                : renderSkills
                  ? renderSkills()
                  : children}
          </PageTransition>
        </div>

        {/* Menu do Mestre grudado na borda superior, centralizado */}
        <div className="pointer-events-none absolute inset-x-0 top-2 z-50 flex justify-center px-3">
          {masterBar}
        </div>

        {(section === 'map' || section === 'evidence') && mapOverlay && (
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

  /* PERSONAGENS: mesmo shell e mesma barra fixa do Mestre das demais telas. */
  return (
    <div className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-[#080b0a] text-zinc-100">
      <div className="epifania-scroll relative min-h-0 flex-1 overflow-y-auto">
        <div className="min-h-full w-full px-3 pb-8 pt-16 sm:px-5">
          {children}
        </div>
      </div>

      {/* Menu do Mestre grudado na borda superior, centralizado */}
      <div className="pointer-events-none absolute inset-x-0 top-2 z-50 flex justify-center px-3">
        {masterBar}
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
