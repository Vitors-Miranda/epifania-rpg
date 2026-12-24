import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Heart,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  UploadCloud,
  UserCheck,
} from 'lucide-react';
import { campaignConfig } from '../config/campaignConfig';
import type { Campaign } from '../types/campaign';
import type { CharacterSheetState } from '../types/character';
import { isLocalDraftId } from '../utils/localCatalog';
import { getCampaignArt } from '../utils/campaignArt';
import { BrassRule, FadeUp, StaggerGroup, StaggerItem } from './motion/MotionPrimitives';
import { SkeletonGroup, SkeletonImage } from './ui/Skeleton';
import { CatalogCardSkeleton } from './ui/LoadingSkeletons';
import {
  calculateDerivedMaximums,
  getFullName,
  getInitials,
} from '../utils/yzeCalculations';

interface AgentHubProps {
  agents: CharacterSheetState[];
  isLoading: boolean;
  apiError: string | null;
  usingLocalCache: boolean;
  activeAgentId: string | null;
  /** Quando definida, selecionar um Agente leva direto ao Lobby desta campanha. */
  pendingCampaign: Campaign | null;
  busyAgentId: string | null;
  actionError: string | null;
  onSelectAgent: (agent: CharacterSheetState) => Promise<void>;
  /** Abre a ficha do personagem no catálogo para edição. */
  onEditAgent: (agent: CharacterSheetState) => void;
  /** Envia um rascunho local para o backend. */
  onPublishDraft?: (agent: CharacterSheetState) => Promise<void>;
  onCreateAgent: () => void;
  onDeleteAgent: (id: string) => Promise<void>;
  onDeleteCharacter?: (id: string) => Promise<void>;
  onBack?: () => void;
  onRetryConnection: () => void;
  /** Catálogo somente consulta (jogador): sem criar/editar/excluir/selecionar. */
  readOnly?: boolean;
}

/**
 * Aba "Personagem": catálogo/gerenciador de agentes desacoplado de campanha.
 * Cria, edita, ativa, publica rascunhos locais e remove fichas. Visual dark
 * editorial; a navegação global fica no AppShell.
 */
export const AgentHub: React.FC<AgentHubProps> = ({
  agents,
  isLoading,
  apiError,
  usingLocalCache,
  activeAgentId,
  pendingCampaign,
  busyAgentId,
  actionError,
  onSelectAgent,
  onEditAgent,
  onPublishDraft,
  onCreateAgent,
  onDeleteAgent,
  onRetryConnection,
  readOnly = false,
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleConfirmDelete = async (
    event: React.MouseEvent,
    id: string
  ): Promise<void> => {
    event.stopPropagation();
    setDeletingId(id);
    try {
      await onDeleteAgent(id);
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  };

  const draftsCount = agents.filter((a) => isLocalDraftId(a.id ?? '')).length;

  return (
    <div className="mx-auto w-full max-w-[1440px] overflow-x-clip px-4 py-6 sm:px-8 sm:py-9">
      {/* Cabeçalho editorial */}
      <FadeUp distance={12} duration={0.32} className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-brass-400/90">
            {campaignConfig.SETTING_NAME} • {campaignConfig.ERA}
          </p>
          <h1 className="mt-1.5 font-editorial text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            Personagens
          </h1>
          <BrassRule className="mt-2 max-w-[180px]" delay={0.1} />
          <p className="mt-1.5 max-w-2xl text-sm text-zinc-400">
            Crie, edite e gerencie personagens sem vínculo com uma campanha.
            Suas fichas ficam salvas automaticamente para todas as sessões; sem
            conexão, os rascunhos permanecem guardados neste navegador.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[10px] font-medium ${
              apiError
                ? 'border-amber-500/30 bg-amber-950/30 text-amber-200'
                : 'border-emerald-500/25 bg-emerald-950/30 text-emerald-200'
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            {apiError
              ? usingLocalCache
                ? 'Salvos neste navegador (sem conexão)'
                : 'Sem conexão'
              : 'Arquivos sincronizados'}
          </span>
          <button
            type="button"
            onClick={onRetryConnection}
            title="Atualizar catálogo"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs font-semibold text-zinc-300 transition hover:bg-white/[0.07]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Atualizar</span>
          </button>
          <button
            type="button"
            disabled={busyAgentId !== null || Boolean(apiError && usingLocalCache)}
            onClick={onCreateAgent}
            className={`${readOnly ? 'hidden' : 'inline-flex'} min-h-[40px] items-center gap-1.5 rounded-xl bg-[#d99b38] px-4 py-2 text-xs font-semibold text-[#0b0f0d] shadow-sm transition hover:bg-[#e5a93c] disabled:cursor-not-allowed disabled:border disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400`}
          >
            <Plus className="h-4 w-4" />
            Novo Personagem
          </button>
        </div>
      </FadeUp>

      {/* Resumo do arquivo */}
      <div className="mb-6 flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
        <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1">
          {agents.length} {agents.length === 1 ? 'dossiê' : 'dossiês'}
        </span>
        {draftsCount > 0 && (
          <span className="rounded-full border border-amber-500/25 bg-amber-950/25 px-2.5 py-1 text-amber-300">
            {draftsCount} {draftsCount === 1 ? 'rascunho local' : 'rascunhos locais'}
          </span>
        )}
      </div>

      {apiError && (
        <div className="mb-6 rounded-2xl border border-amber-500/25 bg-amber-950/25 p-4 text-amber-100 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
              <div className="space-y-1 text-xs">
                <p className="text-sm font-semibold">
                  Não foi possível acessar os arquivos da Agência
                </p>
                <p className="text-amber-200/80">
                  {usingLocalCache
                    ? 'Mostrando os agentes guardados neste navegador. Crie ou altere fichas quando a conexão retornar.'
                    : 'Verifique sua conexão e tente novamente em alguns instantes para carregar e salvar agentes.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onRetryConnection}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-amber-100 transition hover:bg-white/[0.08]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Tentar novamente
            </button>
          </div>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-950/40 px-4 py-3 text-xs font-medium text-rose-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      <FadeUp distance={14} duration={0.34}>
      <StaggerGroup className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {/* Criar novo Agente (card pontilhado) */}
        {!readOnly && (
          <StaggerItem index={0} liftOnHover>
            <button
              type="button"
              disabled={busyAgentId !== null || Boolean(apiError && usingLocalCache)}
              onClick={onCreateAgent}
              className="epi-hover-card epi-hover-card--sm group flex min-h-[290px] w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-brass-400/35 bg-white/[0.015] p-6 text-center hover:border-brass-400/70 hover:bg-white/[0.04] focus:outline-none focus-visible:ring-2 focus-visible:ring-brass-400/40 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-brass-400/30 bg-brass-500/10 text-brass-300 shadow-sm transition group-hover:scale-105 group-hover:bg-brass-500/20">
                <Plus className="h-7 w-7" />
              </div>
              <span className="font-editorial text-xl font-semibold text-white">
                + Criar Novo Investigador
              </span>
              <p className="mt-2 max-w-xs text-xs leading-relaxed text-zinc-400">
                Criação guiada em 6 etapas: Identificação, 14 pts de Atributos, até
                10 pts de Perícias, Especialidades/Dons, Equipamento e Revisão.
              </p>
            </button>
          </StaggerItem>
        )}

        {isLoading && agents.length === 0 && (
          <SkeletonGroup
            label="Consultando os arquivos da Agência..."
            className="col-span-full"
          >
            <div
              aria-hidden="true"
              className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3"
            >
              {Array.from({ length: 3 }).map((_, i) => (
                <CatalogCardSkeleton key={i} />
              ))}
            </div>
          </SkeletonGroup>
        )}

        {!isLoading && agents.length === 0 && (
          <div className="flex min-h-[290px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/[0.015] p-6 text-center">
            <p className="font-editorial text-lg font-semibold text-zinc-300">
              Nenhum Agente registrado
            </p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-zinc-500">
              Crie seu primeiro Agente no card ao lado para poder entrar nos
              lobbies das campanhas.
            </p>
          </div>
        )}

        {agents.map((agent, idx) => {
          const agentId = agent.id ?? '';
          const fullName = getFullName(
            agent.identity.firstName,
            agent.identity.lastName
          );
          const initials = getInitials(
            agent.identity.firstName,
            agent.identity.lastName
          );
          const derived = calculateDerivedMaximums(agent.attributes);
          const isActive = Boolean(agentId) && agentId === activeAgentId;
          const isConfirming = confirmDeleteId === agentId;
          const isBusy = busyAgentId === agentId || busyAgentId === '__creating__';
          const isDeleting = deletingId === agentId;
          const isDraft = isLocalDraftId(agentId);
          const art = getCampaignArt(agentId || fullName);

          return (
            <StaggerItem
              key={agentId || fullName}
              index={idx + 1}
              liftOnHover
            >
            <div
              role="button"
              tabIndex={0}
              aria-busy={isBusy}
              onClick={() => {
                if (readOnly) return;
                if (busyAgentId !== null || isConfirming) return;
                if (!pendingCampaign && isDraft) {
                  onEditAgent(agent);
                  return;
                }
                void onSelectAgent(agent);
              }}
              onKeyDown={(event) => {
                if (readOnly) return;
                if (
                  event.target === event.currentTarget &&
                  (event.key === 'Enter' || event.key === ' ') &&
                  busyAgentId === null &&
                  !isConfirming
                ) {
                  event.preventDefault();
                  if (!pendingCampaign && isDraft) {
                    onEditAgent(agent);
                  } else {
                    void onSelectAgent(agent);
                  }
                }
              }}
              className={`epi-hover-card group relative flex min-h-[290px] cursor-pointer flex-col overflow-hidden rounded-2xl border bg-[#0e1412] text-left shadow-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-brass-400/40 ${
                isActive
                  ? 'border-brass-400/70 ring-1 ring-brass-400/30'
                  : 'border-white/[0.08] hover:border-brass-400/40'
              } ${busyAgentId !== null ? 'cursor-wait opacity-90' : ''}`}
            >
              {/* Cabeçalho com retrato */}
              <div
                className="epi-art relative flex h-28 shrink-0 items-end gap-3 overflow-hidden px-4 pb-3"
                style={{ backgroundImage: art.gradient }}
              >
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0"
                  style={{ backgroundImage: art.overlay }}
                />
                <div
                  aria-hidden
                  className="pointer-events-none absolute -right-6 -top-6 h-28 w-28 rounded-full blur-2xl"
                  style={{ background: art.glow }}
                />
                {agent.identity.portraitUrl ? (
                  <SkeletonImage
                    src={agent.identity.portraitUrl}
                    alt={fullName}
                    wrapperClassName="epi-art relative h-16 w-16 shrink-0 rounded-xl border border-brass-400/40 shadow-lg"
                    imgClassName={`h-full w-full object-cover ${
                      agent.identity.portraitFilter === 'bw'
                        ? 'grayscale contrast-125'
                        : 'sepia-[0.6] contrast-110'
                    }`}
                  />
                ) : (
                  <div className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-brass-400/30 bg-black/40 font-editorial text-xl font-bold text-brass-300 backdrop-blur">
                    {initials}
                  </div>
                )}
                <div className="relative min-w-0 flex-1 pb-0.5">
                  <div className="mb-1 flex items-center gap-1.5">
                    <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-brass-300">
                      Chave {agent.keyAttribute}
                    </span>
                    {isDraft ? (
                      <span className="rounded-full bg-amber-400 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-argus-950">
                        Rascunho
                      </span>
                    ) : isActive ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-emerald-950">
                        <UserCheck className="h-2.5 w-2.5" />
                        Ativo
                      </span>
                    ) : null}
                  </div>
                  <h3 className="truncate font-editorial text-lg font-semibold text-white">
                    {fullName}
                  </h3>
                  <p className="truncate text-[11px] text-zinc-300/80">
                    {agent.identity.archetype || 'Agente de Campo'}
                  </p>
                </div>
              </div>

              {/* Corpo do card */}
              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <div className="grid grid-cols-4 gap-2">
                    {(['FOR', 'AGI', 'INT', 'PRE'] as const).map((attr) => (
                      <div
                        key={attr}
                        className={`rounded-lg border px-2 py-1.5 text-center ${
                          agent.keyAttribute === attr
                            ? 'border-brass-400/50 bg-brass-500/10'
                            : 'border-white/[0.07] bg-white/[0.025]'
                        }`}
                      >
                        <p className="font-mono text-[9px] font-semibold text-zinc-500">
                          {attr}
                        </p>
                        <p className="font-mono text-base font-bold text-zinc-100">
                          {agent.attributes[attr]}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-3 flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.025] px-3 py-1.5 font-mono text-[10px] text-zinc-400">
                    <span className="inline-flex items-center gap-1">
                      <Heart className="h-3 w-3 text-rose-400" />
                      Vida {agent.current.health}/{derived.maxHealth}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ShieldAlert className="h-3 w-3 text-sky-400" />
                      San {agent.current.sanity}/{derived.maxSanity}
                    </span>
                    <span className="hidden items-center gap-1 sm:inline-flex">
                      <Sparkles className="h-3 w-3 text-brass-400" />
                      {agent.talents.length}
                    </span>
                  </div>
                </div>

                {/* Rodapé de ações */}
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/[0.07] pt-3">
                  {isConfirming ? (
                    <div
                      className="flex w-full items-center justify-between gap-2"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <span className="text-xs font-medium text-rose-300">
                        Excluir Agente?
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setConfirmDeleteId(null);
                          }}
                          className="min-h-[40px] rounded-lg border border-white/10 px-3 py-1 text-[11px] font-medium text-zinc-300 hover:bg-white/[0.06]"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={(event) => void handleConfirmDelete(event, agentId)}
                          className="min-h-[40px] rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                        >
                          {isDeleting ? 'Excluindo...' : 'Confirmar'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold text-zinc-300 group-hover:text-white">
                        {isBusy ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-brass-400" />
                            Carregando...
                          </>
                        ) : isDraft ? (
                          <>
                            <Pencil className="h-3.5 w-3.5 shrink-0 text-brass-400" />
                            <span className="truncate">Rascunho • clique para editar</span>
                          </>
                        ) : isActive ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                            <span className="truncate">Agente selecionado</span>
                          </>
                        ) : (
                          <>
                            <UserCheck className="h-3.5 w-3.5 shrink-0 text-brass-400" />
                            <span className="truncate">Selecionar agente</span>
                          </>
                        )}
                      </span>
                      {!readOnly && agentId && (
                        <div className="flex shrink-0 items-center gap-0.5">
                          {isDraft && onPublishDraft && !apiError && (
                            <button
                              type="button"
                              title="Enviar rascunho aos arquivos da Agência"
                              disabled={busyAgentId !== null}
                              onClick={(event) => {
                                event.stopPropagation();
                                void onPublishDraft(agent);
                              }}
                              className="flex h-10 w-10 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-white/[0.07] hover:text-brass-300 disabled:opacity-40 sm:h-8 sm:w-8"
                            >
                              <UploadCloud className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            title="Abrir ficha / editar personagem"
                            disabled={busyAgentId !== null}
                            onClick={(event) => {
                              event.stopPropagation();
                              onEditAgent(agent);
                            }}
                            className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-white/[0.07] hover:text-brass-300 disabled:opacity-40"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            title="Excluir"
                            disabled={busyAgentId !== null}
                            onClick={(event) => {
                              event.stopPropagation();
                              setConfirmDeleteId(agentId);
                            }}
                            className="flex h-10 w-10 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-rose-500/15 hover:text-rose-300 disabled:opacity-40 sm:h-8 sm:w-8"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
            </StaggerItem>
          );
        })}
      </StaggerGroup>
      </FadeUp>
    </div>
  );
};
