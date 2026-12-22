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
import { getCampaignArt } from '../utils/campaignArt';
import { GmAccessModal } from './GmAccessModal';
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
  /** Mantido por compatibilidade; a navegação agora vive no menu lateral. */
  onOpenAgents?: () => void;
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
/*  Modal de criação de campanha (dark editorial)                             */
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

export const CreateCampaignModal: React.FC<CreateCampaignModalProps> = ({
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
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-create-campaign-title"
        className="w-full max-w-md overflow-hidden rounded-2xl border border-brass-500/30 bg-[#0d1210] text-zinc-100 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.07] bg-gradient-to-r from-argus-900 to-[#0d1210] px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-brass-400/30 bg-argus-800 text-brass-400">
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
            className="shrink-0 rounded-lg p-1 text-zinc-400 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="space-y-4 px-5 py-5">
            <div>
              <label
                htmlFor="create-campaign-name"
                className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500"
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
                className="mt-1.5 w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-brass-400/70 focus:outline-none focus:ring-2 focus:ring-brass-400/15"
              />
              <p className="mt-1.5 text-[11px] text-zinc-500">
                Prepara o Lobby, o Mapa Tático e os dossiês persistidos no PostgreSQL.
              </p>
            </div>

            <div>
              <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Entrar inicialmente como
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-black/30 p-1">
                <button
                  type="button"
                  onClick={() => setRole('MASTER')}
                  aria-pressed={role === 'MASTER'}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition ${
                    role === 'MASTER'
                      ? 'bg-brass-500 text-argus-950 shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-100'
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
                      ? 'bg-brass-500 text-argus-950 shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  Jogador
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-950/40 px-3.5 py-2 text-xs font-medium text-rose-200">
                {error}
              </div>
            )}
            {apiOffline && !error && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-950/30 px-3.5 py-2 text-xs font-medium text-amber-200">
                Servidor local desconectado. Reconecte antes de criar uma mesa.
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-white/[0.07] bg-black/20 px-5 py-3.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold text-stone-100 transition hover:bg-white/20 disabled:cursor-not-allowed disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || apiOffline}
              className="inline-flex items-center gap-2 rounded-xl bg-[#d99b38] px-5 py-2 text-xs font-semibold text-[#0b0f0d] shadow-sm transition hover:bg-[#e5a93c] disabled:cursor-not-allowed disabled:border disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Criando Sala...
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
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
/*  Tela de Campanhas (aba Campanha • dark editorial)                         */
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
    <div className="mx-auto w-full max-w-[1440px] px-5 py-7 sm:px-8 sm:py-9">
      {/* Cabeçalho editorial */}
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-brass-400/90">
            {campaignConfig.SETTING_NAME} • {campaignConfig.ERA}
          </p>
          <h1 className="mt-1.5 font-editorial text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            Campanhas
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-zinc-400">
            Crie uma nova mesa ou retome uma campanha: seu papel e investigador
            vinculados são reconhecidos automaticamente neste navegador. Para
            entrar como Mestre, use a chave da campanha.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              Seu Nome
            </span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => onChangeDisplayName(e.target.value)}
              placeholder="Ex.: Inspetor Vance"
              className="w-36 bg-transparent text-xs font-semibold text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
            />
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[10px] font-medium ${
              apiError
                ? 'border-amber-500/30 bg-amber-950/30 text-amber-200'
                : 'border-emerald-500/25 bg-emerald-950/30 text-emerald-200'
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            {apiError ? 'PostgreSQL offline' : 'PostgreSQL conectado'}
          </span>

          <button
            type="button"
            onClick={onRetryConnection}
            title="Atualizar lista de campanhas"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs font-semibold text-zinc-300 transition hover:bg-white/[0.07]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Atualizar</span>
          </button>

          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brass-500 px-4 py-2 text-xs font-bold text-argus-950 shadow-sm transition hover:bg-brass-400"
          >
            <Plus className="h-4 w-4" />
            Nova Campanha
          </button>
        </div>
      </div>

      {/* Alerta de conexão */}
      {apiError && (
        <div className="mb-6 rounded-2xl border border-amber-500/25 bg-amber-950/25 p-4 text-amber-100 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
              <div className="text-xs">
                <p className="text-sm font-semibold">
                  Servidor local desconectado ({apiError})
                </p>
                <p className="mt-0.5 text-amber-200/80">
                  Inicie o banco e a API com{' '}
                  <code className="rounded bg-black/30 px-1.5 py-0.5 font-mono">
                    npm --prefix server run dev
                  </code>
                  .
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onRetryConnection}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-white/[0.08]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reconectar
            </button>
          </div>
        </div>
      )}

      {actionError && (
        <div className="mb-6 rounded-xl border border-rose-500/30 bg-rose-950/40 px-4 py-2.5 text-xs font-medium text-rose-200">
          {actionError}
        </div>
      )}

      {/* Grid de Campanhas: card pontilhado + cards registrados */}
      <div className="epi-stagger grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {/* Card pontilhado: + Criar Nova Campanha */}
        <button
          type="button"
          onClick={() => setIsCreateOpen(true)}
          className="epi-hover-card epi-hover-card--sm group flex min-h-[290px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-brass-400/35 bg-white/[0.015] p-6 text-center hover:border-brass-400/70 hover:bg-white/[0.04] focus:outline-none focus-visible:ring-2 focus-visible:ring-brass-400/40"
        >
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-brass-400/30 bg-brass-500/10 text-brass-300 shadow-sm transition group-hover:scale-105 group-hover:bg-brass-500/20">
            <Plus className="h-7 w-7" />
          </div>
          <span className="font-editorial text-xl font-semibold text-white">
            + Criar Nova Campanha
          </span>
          <p className="mt-2 max-w-xs text-xs leading-relaxed text-zinc-400">
            Configure uma nova mesa para 1 Mestre e até 7 Jogadores com Lobby,
            Mapa Tático e dossiês.
          </p>
        </button>

        {isLoading && campaigns.length === 0 && (
          <div className="flex min-h-[290px] items-center justify-center rounded-2xl border border-white/10 bg-white/[0.02] p-6 text-zinc-400">
            <div className="flex items-center gap-2.5 text-sm">
              <Loader2 className="h-5 w-5 animate-spin text-brass-400" />
              <span>Consultando arquivos no PostgreSQL...</span>
            </div>
          </div>
        )}

        {showEmptySlot && (
          <div className="flex min-h-[290px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/[0.015] p-6 text-center">
            <p className="max-w-xs text-xs leading-relaxed text-zinc-500">
              Nenhuma campanha registrada ainda. Use o card{' '}
              <strong className="text-zinc-300">+ Criar Nova Campanha</strong>{' '}
              para abrir a primeira mesa.
            </p>
          </div>
        )}

        {campaigns.map((camp) => {
          const isEntering = submitting === camp.id;
          const membership = resolveMembership(camp);
          const isMasterMember = membership?.role === 'MASTER';
          const art = getCampaignArt(camp.id || camp.name);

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
              className={`epi-hover-card group relative flex min-h-[290px] cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0e1412] text-left shadow-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-brass-400/40 ${
                submitting !== null ? 'cursor-wait opacity-70' : ''
              }`}
            >
              <div>
                {/* Capa cinematográfica procedural */}
                <div
                  className="epi-art relative flex h-36 flex-col justify-between overflow-hidden px-5 pb-4 pt-4"
                  style={{ backgroundImage: art.gradient }}
                >
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-0"
                    style={{ backgroundImage: art.overlay }}
                  />
                  <div
                    aria-hidden
                    className="pointer-events-none absolute -right-8 top-1/2 h-36 w-36 -translate-y-1/2 rounded-full blur-3xl"
                    style={{ background: art.glow }}
                  />

                  <div className="relative flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/35 px-2.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-brass-300 backdrop-blur-sm">
                      {isMasterMember ? (
                        <Crown className="h-3 w-3" />
                      ) : (
                        <TrainFront className="h-3 w-3" />
                      )}
                      Agência Argus
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[9px] font-bold uppercase backdrop-blur-sm ${
                        camp.status === 'ACTIVE'
                          ? 'bg-emerald-400/90 text-emerald-950'
                          : 'bg-brass-400/90 text-argus-950'
                      }`}
                    >
                      {camp.status === 'ACTIVE' ? 'Em Sessão' : 'Lobby'}
                    </span>
                  </div>

                  <div className="relative">
                    <h3
                      title={camp.name}
                      className="line-clamp-2 font-editorial text-2xl font-semibold leading-tight text-white drop-shadow-md"
                    >
                      {camp.name}
                    </h3>
                    <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-300/80">
                      Código {camp.code}
                    </p>
                  </div>
                </div>

                {/* Vagas e vínculo */}
                <div className="grid grid-cols-2 gap-2 px-5 pt-4">
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2">
                    <p className="flex items-center gap-1.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-zinc-500">
                      <Crown className="h-3 w-3 text-brass-400" />
                      Mestre
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold text-zinc-100">
                      {camp.masterCount}/1
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2">
                    <p className="flex items-center gap-1.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-zinc-500">
                      <Users className="h-3 w-3 text-emerald-400/80" />
                      Jogadores
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold text-zinc-100">
                      {camp.playerCount}/7
                    </p>
                  </div>
                </div>

                {membership?.characterName && (
                  <p className="mt-3 flex items-center gap-1.5 px-5 font-mono text-[10px] text-zinc-400">
                    <User className="h-3 w-3 shrink-0 text-brass-400/80" />
                    <span className="truncate">
                      Investigador:{' '}
                      <strong className="text-zinc-200">
                        {membership.characterName}
                      </strong>
                    </span>
                  </p>
                )}
              </div>

              {/* Rodapé contextual */}
              <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/[0.07] bg-black/20 px-5 py-3 text-xs font-semibold text-zinc-200">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate">
                    {resumeLabel(membership, isEntering)}
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-brass-400 transition group-hover:translate-x-0.5" />
                </span>
                <button
                  type="button"
                  disabled={submitting !== null}
                  onClick={(event) => {
                    event.stopPropagation();
                    setGmCampaign(camp);
                  }}
                  title="Entrar como Mestre com a chave da campanha"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] font-semibold text-zinc-200 transition hover:border-brass-400/50 hover:bg-brass-500/10 hover:text-brass-200 disabled:opacity-50"
                >
                  <KeyRound className="h-3 w-3 text-brass-400" />
                  Entrar como Mestre
                </button>
              </div>
            </div>
          );
        })}
      </div>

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
