import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Database,
  Heart,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  TrainFront,
  Trash2,
  UploadCloud,
  UserCheck,
} from 'lucide-react';
import { campaignConfig } from '../config/campaignConfig';
import type { Campaign } from '../types/campaign';
import type { CharacterSheetState } from '../types/character';
import { isLocalDraftId } from '../utils/localCatalog';
import {
  calculateDerivedMaximums,
  getFullName,
  getInitials,
} from '../utils/yzeCalculations';
import { HomeAreaTabs } from './HomeAreaTabs';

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
  onBack: () => void;
  onRetryConnection: () => void;
}

/**
 * Tela de Agentes (pré-lobby): o jogador cria ou seleciona o Agente antes de
 * entrar no Lobby. As fichas ficam no backend (agent_id); o localStorage guarda
 * apenas qual Agente está ativo neste navegador e um cache para reconexão.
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
  onBack,
  onRetryConnection,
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

  return (
    <div className="min-h-screen bg-parchment-100 text-stone-900">
      <header className="border-b border-parchment-300 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-4">
          <div className="flex items-center gap-3">
            {pendingCampaign ? (
              <button
                type="button"
                disabled={busyAgentId !== null}
                onClick={onBack}
                className="inline-flex items-center gap-1.5 rounded-xl border border-parchment-300 bg-parchment-50 px-3 py-1.5 text-xs font-semibold text-stone-700 transition hover:bg-parchment-200 disabled:opacity-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Voltar às Campanhas
              </button>
            ) : (
              <HomeAreaTabs area="catalog" onChange={(area) => {
                if (area === 'campaigns') onBack();
              }} />
            )}
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-argus-900 text-brass-400 shadow-sm">
              <TrainFront className="h-5 w-5" />
            </div>
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-brass-600">
                {pendingCampaign
                  ? `Lobby • ${pendingCampaign.name}`
                  : `${campaignConfig.SETTING_NAME} • ${campaignConfig.ERA}`}
              </p>
              <h1 className="font-editorial text-xl font-semibold text-stone-900">
                {pendingCampaign ? 'Agentes da Agência' : 'Personagens'}
              </h1>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-medium ${
              apiError
                ? 'border-amber-300 bg-amber-50 text-amber-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            {apiError
              ? usingLocalCache
                ? 'Cache local (PostgreSQL offline)'
                : 'PostgreSQL offline'
              : 'PostgreSQL conectado'}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="mb-6">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-brass-600">
            Dossiês de Campo • Expresso Argus
          </p>
          <h2 className="mt-1 font-editorial text-3xl font-semibold tracking-tight text-stone-900">
            {pendingCampaign ? 'Selecione seu Agente' : 'Catálogo de Personagens'}
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            {pendingCampaign
              ? `Escolha um Agente existente ou crie um novo para entrar no Lobby de "${pendingCampaign.name}". O nome do Agente aparece na lista de participantes.`
              : 'Crie, edite e liste personagens sem vínculo com uma campanha. Com o servidor disponível as fichas ficam salvas no backend; sem conexão, viram rascunhos locais neste navegador.'}
          </p>
        </div>

        {apiError && (
          <div className="mb-6 rounded-2xl border border-amber-300 bg-amber-50/90 p-4 text-amber-950 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <div className="space-y-1 text-xs">
                  <p className="text-sm font-semibold">
                    Não foi possível conectar à API local ({apiError})
                  </p>
                  <p className="text-amber-900">
                    {usingLocalCache
                      ? 'Mostrando os Agentes do cache local. Crie ou altere fichas quando o servidor voltar.'
                      : 'Suba o banco e o servidor backend para carregar e salvar Agentes.'}
                  </p>
                  <pre className="mt-2 overflow-x-auto rounded-lg bg-amber-950/90 px-3 py-2 font-mono text-[11px] text-amber-100">
                    docker compose up -d && npm --prefix server run db:setup && npm --prefix server run dev
                  </pre>
                </div>
              </div>
              <button
                type="button"
                onClick={onRetryConnection}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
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
            className="mb-6 flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {/* Criar novo Agente */}
          <button
            type="button"
            disabled={busyAgentId !== null || Boolean(apiError && usingLocalCache)}
            onClick={onCreateAgent}
            className="group flex min-h-[250px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-brass-400/70 bg-parchment-50/80 p-6 text-center transition hover:border-argus-700 hover:bg-white hover:shadow-md focus:outline-none focus:ring-2 focus:ring-argus-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-argus-900 text-brass-400 shadow-sm transition group-hover:scale-105">
              <Plus className="h-7 w-7" />
            </div>
            <span className="font-editorial text-xl font-semibold text-stone-900">
              + Criar Novo Agente
            </span>
            <p className="mt-2 max-w-xs text-xs leading-relaxed text-stone-600">
              Criação guiada em 5 etapas: Identificação, 14 pts de Atributos, até 10 pts de Perícias, Especialidades/Dons e Equipamento Inicial.
            </p>
          </button>

          {isLoading && agents.length === 0 && (
            <div className="flex min-h-[250px] items-center justify-center rounded-2xl border border-parchment-300 bg-white p-6 text-stone-500">
              <div className="flex items-center gap-2.5 text-sm">
                <Loader2 className="h-5 w-5 animate-spin text-argus-700" />
                <span>Consultando arquivos no PostgreSQL...</span>
              </div>
            </div>
          )}

          {!isLoading && agents.length === 0 && (
            <div className="flex min-h-[250px] flex-col items-center justify-center rounded-2xl border border-dashed border-parchment-300 bg-white/60 p-6 text-center">
              <p className="font-editorial text-lg font-semibold text-stone-700">
                Nenhum Agente registrado
              </p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-stone-500">
                Crie seu primeiro Agente no card ao lado para poder entrar nos
                lobbies das campanhas.
              </p>
            </div>
          )}

          {agents.map((agent) => {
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

            return (
              <div
                key={agentId || fullName}
                role="button"
                tabIndex={0}
                aria-busy={isBusy}
                onClick={() => {
                  if (busyAgentId !== null || isConfirming) return;
                  if (!pendingCampaign && isLocalDraftId(agentId)) {
                    onEditAgent(agent);
                    return;
                  }
                  void onSelectAgent(agent);
                }}
                onKeyDown={(event) => {
                  if (
                    event.target === event.currentTarget &&
                    (event.key === 'Enter' || event.key === ' ') &&
                    busyAgentId === null &&
                    !isConfirming
                  ) {
                    event.preventDefault();
                    if (!pendingCampaign && isLocalDraftId(agentId)) {
                      onEditAgent(agent);
                    } else {
                      void onSelectAgent(agent);
                    }
                  }
                }}
                className={`group relative flex min-h-[250px] cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-argus-700 ${
                  isActive
                    ? 'border-brass-500 ring-2 ring-brass-500/40'
                    : 'border-parchment-300 hover:border-argus-700/60'
                } ${busyAgentId !== null ? 'cursor-wait opacity-90' : ''}`}
              >
                {/* Cabeçalho escuro estilo dossiê Argus */}
                <div className="flex items-center gap-3.5 bg-argus-900 px-5 py-4 text-parchment-50">
                  {agent.identity.portraitUrl ? (
                    <img
                      src={agent.identity.portraitUrl}
                      alt={fullName}
                      className={`h-14 w-14 shrink-0 rounded-xl border border-brass-400/50 object-cover ${
                        agent.identity.portraitFilter === 'bw'
                          ? 'grayscale contrast-125'
                          : 'sepia-[0.75] contrast-110'
                      }`}
                    />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-brass-400/40 bg-argus-800 font-editorial text-xl font-bold text-brass-400">
                      {initials}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-brass-400">
                        Chave: {agent.keyAttribute}
                      </span>
                      {isDraft ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-argus-950">
                          Rascunho local
                        </span>
                      ) : isActive ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-brass-500 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-argus-950">
                          <UserCheck className="h-3 w-3" />
                          Ativo
                        </span>
                      ) : null}
                    </div>
                    <h3 className="truncate font-editorial text-lg font-semibold text-white">
                      {fullName}
                    </h3>
                    <p className="truncate text-xs text-parchment-200/85">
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
                              ? 'border-brass-400 bg-brass-400/10'
                              : 'border-parchment-200 bg-parchment-50'
                          }`}
                        >
                          <p className="font-mono text-[10px] font-semibold text-stone-500">
                            {attr}
                          </p>
                          <p className="font-mono text-base font-bold text-stone-900">
                            {agent.attributes[attr]}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="mt-3 flex items-center justify-between rounded-lg bg-parchment-50 px-3 py-1.5 font-mono text-[11px] text-stone-600">
                      <span className="inline-flex items-center gap-1">
                        <Heart className="h-3.5 w-3.5 text-rose-600" />
                        Vida {agent.current.health}/{derived.maxHealth}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ShieldAlert className="h-3.5 w-3.5 text-sky-700" />
                        San {agent.current.sanity}/{derived.maxSanity}
                      </span>
                      <span>Estresse {agent.current.stress}/6</span>
                    </div>
                  </div>

                  {/* Rodapé de ações */}
                  <div className="mt-4 flex items-center justify-between border-t border-parchment-200 pt-3">
                    {isConfirming ? (
                      <div
                        className="flex w-full items-center justify-between gap-2"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <span className="text-xs font-medium text-rose-700">
                          Excluir Agente?
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              setConfirmDeleteId(null);
                            }}
                            className="rounded-lg border border-parchment-300 px-2.5 py-1 text-[11px] font-medium text-stone-600 hover:bg-parchment-100"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={(event) => void handleConfirmDelete(event, agentId)}
                            className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                          >
                            {isDeleting ? 'Excluindo...' : 'Confirmar'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold text-argus-800 group-hover:text-argus-900">
                          {isBusy ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-brass-600" />
                              Entrando...
                            </>
                          ) : pendingCampaign ? (
                            <>
                              <TrainFront className="h-3.5 w-3.5 shrink-0 text-brass-600" />
                              <span className="truncate">Entrar no Lobby com este Agente</span>
                            </>
                          ) : isDraft ? (
                            <>
                              <Pencil className="h-3.5 w-3.5 shrink-0 text-brass-600" />
                              <span className="truncate">Rascunho local — clique para editar</span>
                            </>
                          ) : isActive ? (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                              <span className="truncate">Agente selecionado</span>
                            </>
                          ) : (
                            <>
                              <UserCheck className="h-3.5 w-3.5 shrink-0 text-brass-600" />
                              <span className="truncate">{pendingCampaign ? 'Selecionar' : 'Abrir Ficha'}</span>
                            </>
                          )}
                        </span>
                        {agentId && (
                          <div className="flex shrink-0 items-center gap-0.5">
                            {isDraft && onPublishDraft && !apiError && (
                              <button
                                type="button"
                                title="Enviar rascunho ao servidor"
                                disabled={busyAgentId !== null}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  void onPublishDraft(agent);
                                }}
                                className="rounded-lg p-1.5 text-stone-400 transition hover:bg-argus-900/10 hover:text-argus-900 disabled:opacity-40"
                              >
                                <UploadCloud className="h-4 w-4" />
                              </button>
                            )}
                            {!pendingCampaign && (
                              <button
                                type="button"
                                title="Editar personagem"
                                disabled={busyAgentId !== null}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  onEditAgent(agent);
                                }}
                                className="rounded-lg p-1.5 text-stone-400 transition hover:bg-argus-900/10 hover:text-argus-900 disabled:opacity-40"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              title="Excluir"
                              disabled={busyAgentId !== null}
                              onClick={(event) => {
                                event.stopPropagation();
                                setConfirmDeleteId(agentId);
                              }}
                              className="rounded-lg p-1.5 text-stone-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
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
            );
          })}
        </div>
      </main>
    </div>
  );
};
