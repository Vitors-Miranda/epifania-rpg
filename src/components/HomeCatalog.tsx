import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Crown,
  KeyRound,
  Loader2,
  RefreshCw,
  Sparkles,
  TrainFront,
  UserRound,
  Users,
} from 'lucide-react';
import { campaignConfig } from '../config/campaignConfig';
import type { Campaign, CampaignRole } from '../types/campaign';
import type { CharacterSheetState } from '../types/character';
import { isLocalDraftId } from '../utils/localCatalog';
import { getCampaignArt } from '../utils/campaignArt';
import {
  calculateDerivedMaximums,
  getFullName,
  getInitials,
} from '../utils/yzeCalculations';
import { CatalogCarousel } from './CatalogCarousel';
import { CreateCampaignModal } from './CampaignHome';
import { HoverCard } from './motion/HoverCard';

interface HomeCatalogProps {
  campaigns: Campaign[];
  characters: CharacterSheetState[];
  isLoadingCampaigns: boolean;
  isLoadingCharacters: boolean;
  apiError: string | null;
  displayName: string;
  activeAgentId: string | null;
  onEnterCampaign: (campaign: Campaign) => Promise<void>;
  onOpenCampaigns: () => void;
  onOpenCharacters: () => void;
  onCreateCharacter: () => void;
  onEditCharacter: (char: CharacterSheetState) => void;
  onRetry: () => void;
  onCreateCampaign: (payload: {
    name: string;
    displayName: string;
    joinAs: CampaignRole;
  }) => Promise<void>;
}

/**
 * Tela "Início": catálogo editorial em trilhos horizontais (campanhas e
 * personagens) com card pontilhado de criação rápida no fim de cada trilho.
 */
export const HomeCatalog: React.FC<HomeCatalogProps> = ({
  campaigns,
  characters,
  isLoadingCampaigns,
  isLoadingCharacters,
  apiError,
  displayName,
  activeAgentId,
  onEnterCampaign,
  onOpenCampaigns,
  onOpenCharacters,
  onCreateCharacter,
  onEditCharacter,
  onRetry,
  onCreateCampaign,
}) => {
  const [createOpen, setCreateOpen] = useState(false);
  const [enteringId, setEnteringId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const catalogCharacters = characters.filter((c) => !c.isNpc);

  const handleEnter = async (camp: Campaign) => {
    if (enteringId) return;
    setActionError(null);
    setEnteringId(camp.id);
    try {
      await onEnterCampaign(camp);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Não foi possível entrar na campanha.'
      );
    } finally {
      setEnteringId(null);
    }
  };

  return (
    <div className="w-full">
      {/* Hero editorial */}
      <header className="relative overflow-hidden border-b border-white/[0.06]">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(160deg, #10241d 0%, #0b1310 45%, #080b0a 100%)',
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-70"
          style={{
            backgroundImage:
              'radial-gradient(circle at 22% 20%, rgba(212,168,83,0.16), transparent 40%), radial-gradient(circle at 78% 10%, rgba(65,104,83,0.35), transparent 45%), repeating-linear-gradient(115deg, rgba(255,255,255,0.02) 0px, rgba(255,255,255,0.02) 1px, transparent 1px, transparent 11px)',
          }}
        />
        <div className="relative mx-auto max-w-[1440px] px-5 pb-10 pt-8 sm:px-8 sm:pb-12 sm:pt-10">
          <nav
            aria-label="Trilha de navegação"
            className="font-mono text-[10px] font-semibold uppercase tracking-[0.24em] text-zinc-500"
          >
            <span className="text-zinc-500">Universo</span>
            <span className="mx-2 text-zinc-700">›</span>
            <span className="text-brass-400">Epifania</span>
          </nav>

          <div className="mt-6 text-center">
            <h1 className="font-editorial text-5xl font-semibold uppercase tracking-[0.14em] text-white drop-shadow-[0_2px_24px_rgba(0,0,0,0.6)] sm:text-7xl">
              Epifania
            </h1>
            <div className="mx-auto mt-4 flex max-w-xs items-center gap-3">
              <span className="h-px flex-1 bg-gradient-to-r from-transparent to-brass-400/50" />
              <span className="h-1.5 w-1.5 rounded-full bg-brass-400" />
              <span className="h-px flex-1 bg-gradient-to-l from-transparent to-brass-400/50" />
            </div>
            <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.34em] text-zinc-300/80">
              {campaignConfig.ERA} • Agência Argus
            </p>
            <p className="mx-auto mt-3 max-w-xl text-xs leading-relaxed text-zinc-400 sm:text-sm">
              {campaignConfig.SETTING_NAME}. Escolha uma campanha para entrar no
              Lobby ou abra o dossiê de um investigador para editar a ficha.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-2 rounded-full bg-brass-500 px-5 py-2.5 text-xs font-bold text-argus-950 shadow-lg shadow-black/30 transition hover:bg-brass-400"
            >
              <TrainFront className="h-4 w-4" />
              Nova Campanha
            </button>
            <button
              type="button"
              onClick={onCreateCharacter}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-5 py-2.5 text-xs font-semibold text-zinc-200 backdrop-blur transition hover:border-brass-400/50 hover:text-white"
            >
              <UserRound className="h-4 w-4 text-brass-400" />
              Novo Personagem
            </button>
            <span className="ml-1 inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 font-mono text-[10px] text-zinc-400">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  apiError ? 'bg-amber-400' : 'bg-emerald-400'
                }`}
              />
              {apiError ? 'PostgreSQL offline' : 'PostgreSQL conectado'}
            </span>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1440px] space-y-10 px-5 py-8 sm:px-8">
        {apiError && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-500/25 bg-amber-950/25 px-4 py-3.5 text-amber-100">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
              <div className="text-xs">
                <p className="text-sm font-semibold">
                  Não foi possível conectar à API local ({apiError})
                </p>
                <p className="mt-0.5 text-amber-200/80">
                  Suba o banco e o servidor backend para carregar campanhas e
                  personagens.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-white/[0.08]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Tentar novamente
            </button>
          </div>
        )}

        {actionError && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-950/40 px-4 py-2.5 text-xs font-medium text-rose-200">
            {actionError}
          </div>
        )}

        {/* Trilho 1: Campanhas */}
        <CatalogCarousel
          eyebrow="Mesas de investigação"
          title="Campanhas"
          subtitle="Retome uma mesa em andamento ou crie uma nova campanha para o grupo."
          actionLabel="Ver todas"
          onAction={onOpenCampaigns}
          cardWidthClass="w-[300px] sm:w-[340px]"
          endCard={{
            label: '+ Nova Campanha',
            description:
              'Abra uma nova mesa para 1 Mestre e até 7 Jogadores.',
            onClick: () => setCreateOpen(true),
            disabled: Boolean(apiError),
          }}
        >
          {isLoadingCampaigns && campaigns.length === 0
            ? Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={`camp-skeleton-${i}`}
                  className="flex min-h-[300px] w-full flex-col items-center justify-center gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.02] text-zinc-500"
                >
                  <Loader2 className="h-5 w-5 animate-spin text-brass-400" />
                  <span className="font-mono text-[10px] uppercase tracking-wider">
                    Carregando campanhas...
                  </span>
                </div>
              ))
            : campaigns.map((camp) => {
                const membership = camp.myMembership ?? null;
                const isMaster = membership?.role === 'MASTER';
                const isEntering = enteringId === camp.id;
                const art = getCampaignArt(camp.id || camp.name);

                return (
                  <HoverCard
                    key={camp.id}
                    disabled={enteringId !== null}
                    onClick={() => void handleEnter(camp)}
                    ariaLabel={`Entrar na campanha ${camp.name}`}
                    className={`group relative flex min-h-[300px] w-full flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0e1412] text-left shadow-xl disabled:cursor-wait disabled:opacity-70 ${enteringId !== null && !isEntering ? 'opacity-70' : ''}`}
                  >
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

                      <div className="relative flex items-center justify-between gap-2">
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[9px] font-bold uppercase backdrop-blur-sm ${
                            camp.status === 'ACTIVE'
                              ? 'bg-emerald-400/90 text-emerald-950'
                              : 'bg-brass-400/90 text-argus-950'
                          }`}
                        >
                          {camp.status === 'ACTIVE' ? 'Em Sessão' : 'Lobby'}
                        </span>
                        {membership && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-black/35 px-2.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-brass-300 backdrop-blur-sm">
                            {isMaster ? (
                              <Crown className="h-3 w-3" />
                            ) : (
                              <Users className="h-3 w-3" />
                            )}
                            {isMaster ? 'Mestre' : 'Jogador'}
                          </span>
                        )}
                      </div>

                      <div className="relative">
                        <h3
                          title={camp.name}
                          className="line-clamp-2 font-editorial text-2xl font-semibold leading-tight text-white drop-shadow-md"
                        >
                          {camp.name}
                        </h3>
                        <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-300/80">
                          {membership?.characterName
                            ? `Investigador: ${membership.characterName}`
                            : `Código ${camp.code}`}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col justify-between gap-3 px-5 py-4">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.025] px-2.5 py-1 font-mono text-[10px] text-zinc-300">
                          <Crown className="h-3 w-3 text-brass-400" />
                          Mestre {camp.masterCount}/1
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.025] px-2.5 py-1 font-mono text-[10px] text-zinc-300">
                          <Users className="h-3 w-3 text-emerald-400/80" />
                          Jogadores {camp.playerCount}/7
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-white/[0.07] pt-3 text-xs font-semibold text-zinc-200">
                        <span className="inline-flex items-center gap-1.5 truncate">
                          {isEntering ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-brass-400" />
                              Conectando...
                            </>
                          ) : membership ? (
                            isMaster ? (
                              <>
                                <KeyRound className="h-3.5 w-3.5 text-brass-400" />
                                Retomar como Mestre
                              </>
                            ) : (
                              <>
                                <ArrowRight className="h-3.5 w-3.5 text-brass-400" />
                                Retomar como Jogador
                              </>
                            )
                          ) : (
                            <>
                              <ArrowRight className="h-3.5 w-3.5 text-brass-400" />
                              Entrar no Lobby
                            </>
                          )}
                        </span>
                        <ArrowRight className="h-4 w-4 shrink-0 text-brass-400 transition group-hover:translate-x-0.5" />
                      </div>
                    </div>
                  </HoverCard>
                );
              })}
        </CatalogCarousel>

        {/* Trilho 2: Personagens */}
        <CatalogCarousel
          eyebrow="Dossiês de campo"
          title="Personagens"
          subtitle="Agentes e investigadores do catálogo. Abra um dossiê para editar a ficha completa."
          actionLabel="Gerenciar catálogo"
          onAction={onOpenCharacters}
          cardWidthClass="w-[260px] sm:w-[280px]"
          endCard={{
            label: '+ Novo Personagem',
            description:
              'Crie um agente em 5 etapas: identidade, atributos, perícias, dons e equipamento.',
            onClick: onCreateCharacter,
            disabled: Boolean(apiError),
          }}
        >
          {isLoadingCharacters && catalogCharacters.length === 0
            ? Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={`char-skeleton-${i}`}
                  className="flex min-h-[300px] w-full items-center justify-center rounded-2xl border border-white/[0.06] bg-white/[0.02] text-zinc-500"
                >
                  <Loader2 className="h-5 w-5 animate-spin text-brass-400" />
                </div>
              ))
            : catalogCharacters.map((char) => {
                const charId = char.id ?? '';
                const fullName = getFullName(
                  char.identity.firstName,
                  char.identity.lastName
                );
                const initials = getInitials(
                  char.identity.firstName,
                  char.identity.lastName
                );
                const derived = calculateDerivedMaximums(char.attributes);
                const isActive = Boolean(charId) && charId === activeAgentId;
                const isDraft = isLocalDraftId(charId);
                const art = getCampaignArt(charId || fullName);

                return (
                  <article
                    key={charId || fullName}
                    className="epi-hover-card group flex min-h-[300px] w-full flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0e1412] shadow-xl"
                  >
                    {/* Retrato / capa */}
                    <div
                      className="epi-art relative h-32 shrink-0 overflow-hidden"
                      style={{ backgroundImage: art.gradient }}
                    >
                      <div
                        aria-hidden
                        className="pointer-events-none absolute inset-0"
                        style={{ backgroundImage: art.overlay }}
                      />
                      {char.identity.portraitUrl ? (
                        <img
                          src={char.identity.portraitUrl}
                          alt={fullName}
                          className={`absolute inset-0 h-full w-full object-cover object-top opacity-90 ${
                            char.identity.portraitFilter === 'bw'
                              ? 'grayscale contrast-125'
                              : 'sepia-[0.55] contrast-110'
                          }`}
                        />
                      ) : (
                        <div className="absolute inset-0 flex items-center justify-center">
                          <span className="font-editorial text-5xl font-bold text-white/25">
                            {initials}
                          </span>
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0e1412] via-transparent to-black/20" />

                      <div className="absolute left-3 top-3 flex gap-1.5">
                        {isDraft && (
                          <span className="rounded-full bg-amber-400 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-argus-950">
                            Rascunho
                          </span>
                        )}
                        {isActive && (
                          <span className="rounded-full bg-emerald-400 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-emerald-950">
                            Ativo
                          </span>
                        )}
                      </div>
                      <span className="absolute right-3 top-3 rounded-full border border-white/10 bg-black/40 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-brass-300 backdrop-blur-sm">
                        Chave {char.keyAttribute}
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col justify-between gap-3 px-4 py-3.5">
                      <div className="min-w-0">
                        <h3 className="truncate font-editorial text-lg font-semibold leading-tight text-white">
                          {fullName}
                        </h3>
                        <p className="truncate text-[11px] text-zinc-400">
                          {char.identity.archetype || 'Agente de Campo'}
                          {char.identity.pride
                            ? ` • ${char.identity.pride}`
                            : ''}
                        </p>
                        <div className="mt-2.5 flex items-center gap-1.5 font-mono text-[10px] text-zinc-400">
                          <span className="inline-flex items-center gap-1 rounded-md border border-white/[0.07] bg-white/[0.025] px-1.5 py-0.5">
                            <Sparkles className="h-2.5 w-2.5 text-brass-400" />
                            {char.talents.length} dons
                          </span>
                          <span className="rounded-md border border-white/[0.07] bg-white/[0.025] px-1.5 py-0.5">
                            Vida {char.current.health}/{derived.maxHealth}
                          </span>
                          <span className="rounded-md border border-white/[0.07] bg-white/[0.025] px-1.5 py-0.5">
                            San {char.current.sanity}/{derived.maxSanity}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onEditCharacter(char)}
                        className="inline-flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-zinc-100 transition hover:border-brass-400/50 hover:bg-brass-500/10 hover:text-brass-200"
                      >
                        Abrir ficha
                        <ArrowRight className="h-3.5 w-3.5 text-brass-400 transition group-hover:translate-x-0.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
        </CatalogCarousel>
      </div>

      {createOpen && (
        <CreateCampaignModal
          displayName={displayName}
          apiOffline={Boolean(apiError)}
          onClose={() => setCreateOpen(false)}
          onCreate={onCreateCampaign}
        />
      )}
    </div>
  );
};
