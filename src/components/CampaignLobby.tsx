import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  KeyRound,
  Loader2,
  Lock,
  Play,
  Sparkles,
  UserPlus,
  UserRound,
  Users,
} from 'lucide-react';
import { GmAccessModal } from './GmAccessModal';
import type { Campaign, CampaignRole } from '../types/campaign';
import { getFullName, getInitials } from '../utils/yzeCalculations';

interface CampaignLobbyProps {
  campaign: Campaign;
  displayName: string;
  onChangeDisplayName: (name: string) => Promise<void>;
  onSwitchSlot: (role: CampaignRole, slotIndex?: number) => Promise<void>;
  onToggleReady: () => Promise<void>;
  onStartOrEnterTable: () => Promise<void>;
  onLeaveLobby: () => Promise<void>;
  /** Valida a chave/PIN do Mestre no backend e sobrescreve a sessão GM. */
  onRequestGmAccess: (pass: string) => Promise<void>;
  /** Abre a seleção de Agentes para trocar o Agente vinculado ao assento. */
  onChangeAgent?: () => void;
}

const PLAYER_SLOTS = [1, 2, 3, 4, 5, 6, 7];

export const CampaignLobby: React.FC<CampaignLobbyProps> = ({
  campaign,
  displayName,
  onChangeDisplayName,
  onSwitchSlot,
  onToggleReady,
  onStartOrEnterTable,
  onLeaveLobby,
  onRequestGmAccess,
  onChangeAgent,
}) => {
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showGmModal, setShowGmModal] = useState(false);

  const currentMember = campaign.currentMember;
  const masterMember =
    campaign.members.find((m) => m.role === 'MASTER') ?? null;
  const playerMembers = campaign.members.filter((m) => m.role === 'PLAYER');

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(campaign.code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore
    }
  };

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setErrorMsg(null);
    setBusyAction(key);
    try {
      await fn();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Operação não permitida.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const isMaster = currentMember?.role === 'MASTER';
  const isPlayer = currentMember?.role === 'PLAYER';
  const canPlayerEnter = isPlayer && campaign.status === 'ACTIVE';

  return (
    <div className="epi-app-h flex w-full flex-col overflow-hidden bg-parchment-100 text-stone-900">
      {/* Cabeçalho do Lobby */}
      <header className="shrink-0 border-b border-parchment-300 bg-white px-6 py-3">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void runAction('leave', onLeaveLobby)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-parchment-300 bg-parchment-50 px-3 py-1.5 text-xs font-semibold text-stone-700 transition hover:bg-parchment-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Sair da Sala
            </button>

            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-brass-600">
                Sala de Preparação • Agência Argus
              </p>
              <h1 className="font-editorial text-xl font-semibold text-stone-900">
                {campaign.name}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Nome do participante editável */}
            <div className="flex items-center gap-1.5 rounded-xl border border-parchment-300 bg-parchment-50 px-2.5 py-1">
              <span className="font-mono text-[10px] uppercase text-stone-500">
                Participante:
              </span>
              <input
                type="text"
                value={displayName}
                onChange={(e) => void onChangeDisplayName(e.target.value)}
                className="w-32 bg-transparent text-xs font-semibold text-stone-900 focus:outline-none"
              />
            </div>

            {/* Código de convite */}
            <button
              type="button"
              onClick={() => void handleCopyCode()}
              title="Copiar código da sala"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5C16C] bg-[#FBF6E8] px-3 py-1.5 font-mono text-xs font-bold text-stone-900 transition hover:bg-[#E5C16C]/25"
            >
              <span>Código: {campaign.code}</span>
              {copiedCode ? (
                <Check className="h-3.5 w-3.5 text-emerald-700" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-brass-600" />
              )}
            </button>

            <span
              className={`rounded-full px-3 py-1 font-mono text-[11px] font-bold uppercase ${
                campaign.status === 'ACTIVE'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {campaign.status === 'ACTIVE' ? 'Sessão Ativa' : 'Em Lobby'}
            </span>
          </div>
        </div>
      </header>

      {/* Conteúdo principal em 2 colunas (Esquerda: 7 Jogadores | Direita: 1 Mestre) */}
      <main className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col gap-3 px-6 py-4">
        {errorMsg && (
          <div className="shrink-0 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-800">
            {errorMsg}
          </div>
        )}

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 lg:grid-cols-12">
          {/* COLUNA ESQUERDA — JOGADORES (0/7) */}
          <section className="flex min-h-0 flex-col rounded-2xl border border-parchment-300 bg-white p-4 shadow-sm lg:col-span-7">
            <div className="mb-3 flex shrink-0 items-center justify-between border-b border-parchment-200 pb-2.5">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-argus-900 text-parchment-50">
                  <Users className="h-4 w-4 text-brass-400" />
                </div>
                <div>
                  <h2 className="font-editorial text-lg font-semibold text-stone-900">
                    JOGADORES ({playerMembers.length}/7)
                  </h2>
                  <p className="text-[11px] text-stone-500">
                    Clique em um slot vazio para ocupar ou trocar de assento como Jogador.
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-parchment-100 px-2.5 py-0.5 font-mono text-[11px] font-bold text-stone-700 ring-1 ring-parchment-300">
                Máx. 7 vagas
              </span>
            </div>

            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
              {PLAYER_SLOTS.map((slotNum) => {
                const occupant = playerMembers.find(
                  (m) => m.slotIndex === slotNum
                );
                const isMine =
                  Boolean(occupant) && occupant?.id === currentMember?.id;

                if (!occupant) {
                  return (
                    <button
                      key={`player-slot-${slotNum}`}
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() =>
                        void runAction(`slot-${slotNum}`, () =>
                          onSwitchSlot('PLAYER', slotNum)
                        )
                      }
                      className="flex w-full items-center justify-between rounded-xl border border-dashed border-parchment-300 bg-parchment-50/70 px-4 py-2.5 text-left transition hover:border-argus-700 hover:bg-parchment-100/80 disabled:opacity-50"
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-parchment-300 bg-white font-mono text-xs font-bold text-stone-400">
                          {slotNum}
                        </span>
                        <div>
                          <p className="text-xs font-semibold text-stone-600">
                            Slot de Jogador #{slotNum} • Disponível
                          </p>
                          <p className="text-[10px] text-stone-400">
                            Clique para assumir este assento como Jogador
                          </p>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-mono text-[10px] font-semibold text-argus-800 ring-1 ring-parchment-300">
                        <UserPlus className="h-3 w-3" />
                        Entrar
                      </span>
                    </button>
                  );
                }

                const char = occupant.character;
                const charName = char
                  ? getFullName(char.firstName, char.lastName)
                  : null;
                const charInitials = char
                  ? getInitials(char.firstName, char.lastName)
                  : occupant.displayName.slice(0, 2).toUpperCase();

                return (
                  <div
                    key={`player-slot-${slotNum}`}
                    className={`flex items-center justify-between rounded-xl border px-4 py-2.5 transition ${
                      isMine
                        ? 'border-argus-700 bg-argus-900/[0.04] ring-1 ring-argus-700/20'
                        : 'border-parchment-300 bg-white'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="font-mono text-xs font-bold text-stone-400">
                        #{slotNum}
                      </span>
                      {char?.portraitUrl ? (
                        <img
                          src={char.portraitUrl}
                          alt={charName ?? occupant.displayName}
                          className={`h-9 w-9 shrink-0 rounded-full border border-brass-400/60 object-cover ${
                            char.portraitFilter === 'bw'
                              ? 'grayscale contrast-125'
                              : 'sepia-[0.75]'
                          }`}
                        />
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-argus-900 font-editorial text-xs font-bold text-brass-400">
                          {charInitials}
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-semibold text-stone-900">
                            {occupant.displayName}
                          </p>
                          {isMine && (
                            <span className="rounded bg-argus-900 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-brass-300">
                              Você
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[11px] text-stone-500">
                          {charName
                            ? `Agente: ${charName} (${char?.archetype || 'Investigador'})`
                            : 'Sem Agente vinculado a este assento'}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {isMine && onChangeAgent && (
                        <button
                          type="button"
                          onClick={() => onChangeAgent()}
                          title="Escolher outro Agente para este assento"
                          className="inline-flex items-center gap-1 rounded-lg border border-parchment-300 bg-white px-2 py-1 text-[10px] font-semibold text-stone-600 transition hover:bg-parchment-100"
                        >
                          <UserRound className="h-3 w-3" />
                          Trocar Agente
                        </button>
                      )}
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[10px] font-bold uppercase ${
                          occupant.isReady
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {occupant.isReady ? (
                          <>
                            <CheckCircle2 className="h-3 w-3" />
                            Pronto
                          </>
                        ) : (
                          <>
                            <Clock className="h-3 w-3" />
                            Aguardando
                          </>
                        )}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* COLUNA DIREITA — MESTRE (0/1) */}
          <section className="flex min-h-0 flex-col justify-between rounded-2xl border border-parchment-300 bg-argus-900 p-5 text-parchment-50 shadow-sm lg:col-span-5">
            <div>
              <div className="mb-4 flex items-center justify-between border-b border-argus-700 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-brass-500/20 text-brass-400">
                    <Crown className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="font-editorial text-lg font-semibold text-white">
                      MESTRE ({masterMember ? 1 : 0}/1)
                    </h2>
                    <p className="text-[11px] text-parchment-300/80">
                      Slot exclusivo do Guardião / Diretor de Cena
                    </p>
                  </div>
                </div>
                <span className="rounded-full border border-brass-400/40 bg-brass-500/15 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-brass-300">
                  Exclusivo
                </span>
              </div>

              {!masterMember ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-brass-400/60 bg-argus-950/40 px-6 py-8 text-center">
                  <Crown className="mb-3 h-9 w-9 text-brass-400" />
                  <p className="font-editorial text-lg font-semibold text-white">
                    Nenhum Mestre conectado
                  </p>
                  <p className="mt-1 max-w-xs text-xs text-parchment-200/80">
                    O Mestre entra com a chave/PIN da campanha e controla o Mapa Tático (Tokens, Fog of War, Desenho, Régua), NPCs e as anotações secretas.
                  </p>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => setShowGmModal(true)}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#d99b38] px-4 py-2 text-xs font-semibold text-[#0b0f0d] transition hover:bg-[#e5a93c] disabled:cursor-not-allowed disabled:border disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400"
                  >
                    <KeyRound className="h-4 w-4" />
                    Entrar como Mestre
                  </button>
                </div>
              ) : (
                <div
                  className={`rounded-2xl border p-5 ${
                    isMaster
                      ? 'border-brass-400 bg-argus-800/80'
                      : 'border-argus-700 bg-argus-950/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brass-500/20 font-editorial text-lg font-bold text-brass-300 ring-1 ring-brass-400/40">
                        <Crown className="h-6 w-6" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-editorial text-lg font-semibold text-white">
                            {masterMember.displayName}
                          </h3>
                          {isMaster && (
                            <span className="rounded bg-brass-400 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-argus-950">
                              Você
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-parchment-300">
                          Mestre da Campanha
                        </p>
                      </div>
                    </div>

                    {!isMaster ? (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => setShowGmModal(true)}
                        title="Recuperar o cargo de Mestre com a chave da campanha"
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-brass-400/50 bg-argus-800 px-3 py-1.5 text-[11px] font-semibold text-brass-400 transition hover:bg-argus-700 disabled:opacity-50"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        Entrar como Mestre
                      </button>
                    ) : (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-1 font-mono text-[10px] font-semibold text-emerald-300">
                        <Lock className="h-3 w-3" />
                        Sessão ativa
                      </span>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-argus-700/80 pt-3 text-xs">
                    <span className="text-parchment-200/80">
                      Status de Preparação:
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                        masterMember.isReady
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {masterMember.isReady ? 'Pronto' : 'Aguardando'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Regras do Papel Selecionado */}
            <div className="mt-4 rounded-xl border border-argus-700 bg-argus-950/50 p-4 text-xs leading-relaxed text-parchment-200/85">
              <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-brass-400">
                <Sparkles className="h-3.5 w-3.5" />
                Permissões da Mesa
              </div>
              {isMaster ? (
                <p>
                  Como <strong>Mestre</strong>, você terá acesso completo à barra lateral, edição de todas as fichas e controle total do Mapa Tático (Tokens, Fog of War, Desenho, Texto e Grid).
                </p>
              ) : (
                <p>
                  Como <strong>Jogador</strong>, você entra na mesa com o Agente vinculado ao seu assento e vai direto ao Mapa Tático em modo visualização, com o menu flutuante de <strong>Ficha</strong>, <strong>Rolagem</strong> e <strong>Anotações</strong>. Um Agente só pode estar ativo em um dispositivo/aba por vez.
                </p>
              )}
            </div>
          </section>
        </div>
      </main>

      {/* Rodapé de Ações do Lobby */}
      <footer className="shrink-0 border-t border-parchment-300 bg-white px-6 py-3">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {currentMember && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void runAction('ready', onToggleReady)}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition ${
                  currentMember.isReady
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                    : 'border-parchment-300 bg-parchment-50 text-stone-700 hover:bg-parchment-200'
                }`}
              >
                <CheckCircle2 className="h-4 w-4" />
                {currentMember.isReady
                  ? 'Pronto para Jogar'
                  : 'Marcar como Pronto'}
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            {isMaster ? (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void runAction('start', onStartOrEnterTable)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#d99b38] px-6 py-2.5 text-xs font-semibold text-[#0b0f0d] shadow-sm transition hover:bg-[#e5a93c] disabled:cursor-not-allowed disabled:border disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400"
              >
                {busyAction === 'start' ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#0b0f0d]" />
                ) : (
                  <Play className="h-4 w-4 text-[#0b0f0d]" />
                )}
                <span>
                  {campaign.status === 'ACTIVE'
                    ? 'Entrar na Mesa do Mestre'
                    : 'Iniciar Campanha'}
                </span>
              </button>
            ) : isPlayer ? (
              <button
                type="button"
                disabled={!canPlayerEnter || busyAction !== null}
                onClick={() => void runAction('enter', onStartOrEnterTable)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#d99b38] px-6 py-2.5 text-xs font-semibold text-[#0b0f0d] shadow-sm transition hover:bg-[#e5a93c] disabled:cursor-not-allowed disabled:border disabled:border-white/10 disabled:bg-white/5 disabled:text-stone-400"
              >
                {busyAction === 'enter' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ArrowRight className="h-4 w-4" />
                )}
                <span>
                  {canPlayerEnter
                    ? currentMember?.characterId
                      ? 'Entrar na Mesa com meu Agente'
                      : 'Escolher Agente e Entrar na Mesa'
                    : 'Aguardando o Mestre iniciar a campanha...'}
                </span>
              </button>
            ) : null}
          </div>
        </div>
      </footer>

      {showGmModal && (
        <GmAccessModal
          campaignName={campaign.name}
          onClose={() => setShowGmModal(false)}
          onConfirm={onRequestGmAccess}
        />
      )}
    </div>
  );
};
