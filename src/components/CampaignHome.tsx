import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Crown,
  Database,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  TrainFront,
  User,
  Users,
  X,
} from 'lucide-react';
import { campaignConfig } from '../config/campaignConfig';
import { GmAccessModal } from './GmAccessModal';
import { HomeAreaTabs } from './HomeAreaTabs';
import type {
  Campaign,
  CampaignMyMembership,
  CampaignRole,
} from '../types/campaign';

interface CampaignHomeProps {
  campaigns: Campaign[];
  isLoading: boolean;
  apiError: string | null;
  displayName: string;
  onChangeDisplayName: (name: string) => void;
  onRetryConnection: () => void;
  onCreateCampaign: (payload: {
    name: string;
    displayName: string;
    joinAs: CampaignRole;
  }) => Promise<void>;
  onEnterCampaign: (campaign: Campaign) => Promise<void>;
  /** Abre a tela de Agentes (criação/seleção pré-lobby). */
  onOpenAgents: () => void;
  /** Valida a chave/PIN do Mestre no backend e sobrescreve a sessão GM. */
  onRequestGmAccess: (campaign: Campaign, pass: string) => Promise<void>;
}

/** Usa `myMembership` (servidor novo) ou cai para `currentMember` (compatibilidade). */
function resolveMembership(camp: Campaign): CampaignMyMembership | null {
  if (camp.myMembership) return camp.myMembership;
  const member = camp.currentMember;
  if (!member) return null;
  const fullName = member.character
    ? `${member.character.firstName} ${member.character.lastName}`.trim()
    : '';
  return {
    role: member.role,
    slotIndex: member.slotIndex,
    isReady: member.isReady,
    displayName: member.displayName,
    characterId: member.characterId,
    characterName: fullName || null,
  };
}

function resumeLabel(
  membership: CampaignMyMembership | null,
  isEntering: boolean
): string {
  if (isEntering) return 'Conectando...';
  if (!membership) return 'Entrar no Lobby';
  if (membership.role === 'MASTER') return 'Retomar como Mestre';
  return membership.characterName
    ? `Retomar como Jogador (${membership.characterName})`
    : 'Retomar como Jogador';
}

/* -------------------------------------------------------------------------- */
/*  Modal de criação de campanha                                              */
/* -------------------------------------------------------------------------- */

interface CreateCampaignModalProps {
  displayName: string;
  apiOffline: boolean;
  onClose: () => void;
  onCreate: (payload: {
    name: string;
    displayName: string;
    joinAs: CampaignRole;
  }) => Promise<void>;
}

const CreateCampaignModal: React.FC<CreateCampaignModalProps> = ({
  displayName,
  apiOffline,
  onClose,
  onCreate,
}) => {
  const [name, setName] = useState('');
  const [role, setRole] = useState<CampaignRole>('MASTER');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, submitting]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting || apiOffline) return;
    setError(null);
    setSubmitting(true);
    try {
      await onCreate({
        name: name.trim() || 'Crônicas do Expresso Argus',
        displayName: displayName.trim() || 'Investigador Argus',
        joinAs: role,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar campanha.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-stone-950/60 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-create-campaign-title"
        className="w-full max-w-md overflow-hidden rounded-2xl border border-brass-500/40 bg-parchment-50 text-stone-900 shadow-2xl"
      >
        {/* Cabeçalho do modal */}
        <div className="flex items-start justify-between gap-3 bg-argus-900 px-5 py-4 text-parchment-50">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-brass-400/40 bg-argus-800 text-brass-400">
              <TrainFront className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-brass-400">
                Nova Mesa • 1 Mestre &amp; até 7 Jogadores
              </p>
              <h2
                id="modal-create-campaign-title"
                className="font-editorial text-xl font-semibold leading-tight text-white"
              >
                Criar Nova Campanha
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Fechar"
            title="Fechar"
            className="shrink-0 rounded-lg p-1 text-parchment-200 transition hover:bg-argus-800 hover:text-white disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="space-y-4 px-5 py-5">
            <div>
              <label
                htmlFor="create-campaign-name"
                className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500"
              >
                Título da Campanha
              </label>
              <input
                ref={inputRef}
                id="create-campaign-name"
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Ex.: O Mistério do Vagão 7"
                maxLength={80}
                className="mt-1.5 w-full rounded-xl border border-parchment-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-argus-700 focus:outline-none focus:ring-2 focus:ring-argus-700/15"
              />
              <p className="mt-1.5 text-[11px] text-stone-500">
                Prepara o Lobby, o Mapa Tático e os dossiês persistidos no PostgreSQL.
              </p>
            </div>

            <div>
              <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                Entrar inicialmente como
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-xl border border-parchment-300 bg-parchment-100/70 p-1">
                <button
                  type="button"
                  onClick={() => setRole('MASTER')}
                  aria-pressed={role === 'MASTER'}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition ${
                    role === 'MASTER'
                      ? 'bg-argus-900 text-brass-400 shadow-sm'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  <Crown className="h-3.5 w-3.5" />
                  Mestre
                </button>
                <button
                  type="button"
                  onClick={() => setRole('PLAYER')}
                  aria-pressed={role === 'PLAYER'}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition ${
                    role === 'PLAYER'
                      ? 'bg-argus-900 text-parchment-50 shadow-sm'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  Jogador
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-800">
                {error}
              </div>
            )}
            {apiOffline && !error && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900">
                Servidor local desconectado. Reconecte antes de criar uma mesa.
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-parchment-200 bg-parchment-100/50 px-5 py-3.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-parchment-300 bg-white px-4 py-2 text-xs font-semibold text-stone-700 transition hover:bg-parchment-100 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || apiOffline}
              className="inline-flex items-center gap-2 rounded-xl bg-argus-900 px-5 py-2 text-xs font-semibold text-parchment-50 shadow-sm transition hover:bg-argus-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-brass-400" />
                  Criando Sala...
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4 text-brass-400" />
                  Criar e Abrir Lobby
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*  Tela de Campanhas                                                         */
/* -------------------------------------------------------------------------- */

export const CampaignHome: React.FC<CampaignHomeProps> = ({
  campaigns,
  isLoading,
  apiError,
  displayName,
  onChangeDisplayName,
  onRetryConnection,
  onCreateCampaign,
  onEnterCampaign,
  onOpenAgents,
  onRequestGmAccess,
}) => {
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [gmCampaign, setGmCampaign] = useState<Campaign | null>(null);

  const handleOpenCampaign = async (campaign: Campaign) => {
    setActionError(null);
    setSubmitting(campaign.id);
    try {
      await onEnterCampaign(campaign);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Não foi possível entrar na sala.'
      );
    } finally {
      setSubmitting(null);
    }
  };

  const showEmptySlot = !isLoading && campaigns.length === 0;

  return (
    <div className="min-h-screen bg-parchment-100 text-stone-900">
      {/* Cabeçalho editorial */}
      <header className="border-b border-parchment-300 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-argus-900 text-brass-400 shadow-sm">
              <TrainFront className="h-5 w-5" />
            </div>
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-brass-600">
                {campaignConfig.SETTING_NAME} • {campaignConfig.ERA}
              </p>
              <h1 className="font-editorial text-xl font-semibold text-stone-900">
                Salas de Campanha — Agência Argus
              </h1>
            </div>
            <div className="ml-2 hidden sm:block">
              <HomeAreaTabs
                area="campaigns"
                onChange={(area) => {
                  if (area === 'catalog') onOpenAgents();
                }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-xl border border-parchment-300 bg-parchment-50 px-3 py-1.5">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                Seu Nome:
              </span>
              <input
                type="text"
                value={displayName}
                onChange={(e) => onChangeDisplayName(e.target.value)}
                placeholder="Ex.: Inspetor Vance"
                className="w-40 bg-transparent text-xs font-semibold text-stone-900 focus:outline-none"
              />
            </div>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-medium ${
                apiError
                  ? 'border-amber-300 bg-amber-50 text-amber-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              <Database className="h-3.5 w-3.5" />
              {apiError ? 'PostgreSQL offline' : 'PostgreSQL conectado'}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        {/* Título no mesmo padrão da Seleção de Investigadores */}
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-brass-600">
              Mesas de Investigação • Expresso Argus
            </p>
            <h2 className="mt-1 font-editorial text-3xl font-semibold tracking-tight text-stone-900">
              Campanhas Registradas
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              Crie uma nova mesa ou retome uma campanha: seu papel e investigador
              vinculados são reconhecidos automaticamente neste navegador.
            </p>
          </div>
          <button
            type="button"
            onClick={onRetryConnection}
            className="inline-flex items-center gap-1.5 rounded-lg border border-parchment-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-parchment-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Atualizar Lista
          </button>
        </div>

        {/* Alerta de conexão */}
        {apiError && (
          <div className="mb-6 rounded-2xl border border-amber-300 bg-amber-50/90 p-4 text-amber-950 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <div className="text-xs">
                  <p className="text-sm font-semibold">
                    Servidor local desconectado ({apiError})
                  </p>
                  <p className="mt-0.5 text-amber-900">
                    Inicie o banco e a API com{' '}
                    <code className="rounded bg-amber-900/10 px-1.5 py-0.5 font-mono">
                      npm --prefix server run dev
                    </code>
                    .
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onRetryConnection}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reconectar
              </button>
            </div>
          </div>
        )}

        {actionError && (
          <div className="mb-6 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
            {actionError}
          </div>
        )}

        {/* Grid de Campanhas: card pontilhado + cards registrados */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {/* Card pontilhado: + Criar Nova Campanha */}
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="group flex min-h-[250px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-brass-400/70 bg-parchment-50/80 p-6 text-center transition hover:border-argus-700 hover:bg-white hover:shadow-md focus:outline-none focus:ring-2 focus:ring-argus-700"
          >
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-argus-900 text-brass-400 shadow-sm transition group-hover:scale-105">
              <Plus className="h-7 w-7" />
            </div>
            <span className="font-editorial text-xl font-semibold text-stone-900">
              + Criar Nova Campanha
            </span>
            <p className="mt-2 max-w-xs text-xs leading-relaxed text-stone-600">
              Configure uma nova mesa para 1 Mestre e até 7 Jogadores com Lobby,
              Mapa Tático e dossiês.
            </p>
          </button>

          {isLoading && campaigns.length === 0 && (
            <div className="flex min-h-[250px] items-center justify-center rounded-2xl border border-parchment-300 bg-white p-6 text-stone-500">
              <div className="flex items-center gap-2.5 text-sm">
                <Loader2 className="h-5 w-5 animate-spin text-argus-700" />
                <span>Consultando arquivos no PostgreSQL...</span>
              </div>
            </div>
          )}

          {showEmptySlot && (
            <div className="flex min-h-[250px] flex-col items-center justify-center rounded-2xl border border-dashed border-parchment-300 bg-white/60 p-6 text-center">
              <p className="max-w-xs text-xs leading-relaxed text-stone-500">
                Nenhuma campanha registrada ainda. Use o card{' '}
                <strong className="text-stone-700">
                  + Criar Nova Campanha
                </strong>{' '}
                para abrir a primeira mesa.
              </p>
            </div>
          )}

          {campaigns.map((camp) => {
            const isEntering = submitting === camp.id;
            const membership = resolveMembership(camp);
            const isMasterMember = membership?.role === 'MASTER';

            return (
              <div
                key={camp.id}
                role="button"
                tabIndex={0}
                aria-disabled={submitting !== null}
                onClick={() => {
                  if (submitting === null) void handleOpenCampaign(camp);
                }}
                onKeyDown={(event) => {
                  if (
                    event.target === event.currentTarget &&
                    (event.key === 'Enter' || event.key === ' ') &&
                    submitting === null
                  ) {
                    event.preventDefault();
                    void handleOpenCampaign(camp);
                  }
                }}
                className={`group relative flex min-h-[250px] cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border border-parchment-300 bg-white text-left shadow-sm transition hover:-translate-y-0.5 hover:border-argus-700/60 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-argus-700 ${
                  submitting !== null ? 'cursor-wait opacity-70' : ''
                }`}
              >
                <div>
                  {/* Cabeçalho verde-escuro */}
                  <div className="flex items-center justify-between gap-2 bg-argus-900 px-5 py-3.5 text-parchment-50">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-brass-400/40 bg-argus-800 text-brass-400">
                        {isMasterMember ? (
                          <Crown className="h-5 w-5" />
                        ) : (
                          <TrainFront className="h-5 w-5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-brass-400/85">
                          Agência Argus
                        </p>
                        <h3
                          title={camp.name}
                          className="line-clamp-2 font-editorial text-lg font-semibold leading-tight text-parchment-50"
                        >
                          {camp.name}
                        </h3>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                        camp.status === 'ACTIVE'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {camp.status === 'ACTIVE' ? 'Em Sessão' : 'Lobby'}
                    </span>
                  </div>

                  {/* Vagas */}
                  <div className="grid grid-cols-2 gap-2 px-5 pt-4">
                    <div className="rounded-xl border border-parchment-200 bg-parchment-50 px-3 py-2">
                      <p className="flex items-center gap-1.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-stone-500">
                        <Crown className="h-3 w-3 text-brass-600" />
                        Mestre
                      </p>
                      <p className="mt-0.5 font-mono text-sm font-bold text-stone-900">
                        {camp.masterCount}/1
                      </p>
                    </div>
                    <div className="rounded-xl border border-parchment-200 bg-parchment-50 px-3 py-2">
                      <p className="flex items-center gap-1.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-stone-500">
                        <Users className="h-3 w-3 text-argus-700" />
                        Jogadores
                      </p>
                      <p className="mt-0.5 font-mono text-sm font-bold text-stone-900">
                        {camp.playerCount}/7
                      </p>
                    </div>
                  </div>

                  {membership?.characterName && (
                    <p className="mt-3 flex items-center gap-1.5 truncate px-5 font-mono text-[10px] text-stone-600">
                      <User className="h-3 w-3 shrink-0 text-argus-700" />
                      <span className="truncate">
                        Investigador:{' '}
                        <strong className="text-argus-900">
                          {membership.characterName}
                        </strong>
                      </span>
                    </p>
                  )}
                </div>

                {/* Rodapé contextual */}
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-parchment-200 px-5 py-2.5 text-xs font-semibold text-argus-800">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate">
                      {resumeLabel(membership, isEntering)}
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-brass-600 transition group-hover:translate-x-0.5" />
                  </span>
                  <button
                    type="button"
                    disabled={submitting !== null}
                    onClick={(event) => {
                      event.stopPropagation();
                      setGmCampaign(camp);
                    }}
                    title="Entrar como Mestre com a chave da campanha"
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-parchment-300 bg-parchment-50 px-2 py-1 text-[10px] font-semibold text-argus-800 transition hover:border-argus-700 hover:bg-white disabled:opacity-50"
                  >
                    <KeyRound className="h-3 w-3 text-brass-600" />
                    Entrar como Mestre
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {isCreateOpen && (
        <CreateCampaignModal
          displayName={displayName}
          apiOffline={Boolean(apiError)}
          onClose={() => setIsCreateOpen(false)}
          onCreate={onCreateCampaign}
        />
      )}

      {gmCampaign && (
        <GmAccessModal
          campaignName={gmCampaign.name}
          onClose={() => setGmCampaign(null)}
          onConfirm={(pass) => onRequestGmAccess(gmCampaign, pass)}
        />
      )}
    </div>
  );
};
