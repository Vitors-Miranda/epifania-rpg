import React, { useState } from 'react';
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
  Users,
} from 'lucide-react';
import { campaignConfig } from '../config/campaignConfig';
import type { Campaign, CampaignRole } from '../types/campaign';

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
  onJoinByCode: (code: string, displayName: string) => Promise<void>;
  onEnterCampaign: (campaign: Campaign) => Promise<void>;
}

export const CampaignHome: React.FC<CampaignHomeProps> = ({
  campaigns,
  isLoading,
  apiError,
  displayName,
  onChangeDisplayName,
  onRetryConnection,
  onCreateCampaign,
  onJoinByCode,
  onEnterCampaign,
}) => {
  const [newCampaignName, setNewCampaignName] = useState('');
  const [createRole, setCreateRole] = useState<CampaignRole>('MASTER');
  const [inviteCode, setInviteCode] = useState('');
  const [submitting, setSubmitting] = useState<'create' | 'code' | string | null>(
    null
  );
  const [actionError, setActionError] = useState<string | null>(null);

  const effectiveName = displayName.trim() || 'Investigador Argus';

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setSubmitting('create');
    try {
      await onCreateCampaign({
        name: newCampaignName.trim() || 'Crônicas do Expresso Argus',
        displayName: effectiveName,
        joinAs: createRole,
      });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Erro ao criar campanha.'
      );
    } finally {
      setSubmitting(null);
    }
  };

  const handleJoinCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    setActionError(null);
    setSubmitting('code');
    try {
      await onJoinByCode(inviteCode.trim(), effectiveName);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Código de sala inválido.'
      );
    } finally {
      setSubmitting(null);
    }
  };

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
          </div>

          <div className="flex items-center gap-3">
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

      <main className="mx-auto max-w-6xl space-y-6 px-6 py-8">
        {apiError && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50/90 p-4 text-amber-950 shadow-sm">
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
          <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
            {actionError}
          </div>
        )}

        {/* Duas ações principais: Criar Campanha & Entrar por Código */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Criar Nova Campanha */}
          <form
            onSubmit={handleCreate}
            className="flex flex-col justify-between rounded-2xl border border-parchment-300 bg-white p-6 shadow-sm lg:col-span-7"
          >
            <div>
              <div className="flex items-center gap-2 text-brass-600">
                <Plus className="h-4 w-4" />
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em]">
                  Nova Mesa • 1 Mestre & até 7 Jogadores
                </span>
              </div>
              <h2 className="mt-1 font-editorial text-2xl font-semibold text-stone-900">
                Criar Nova Campanha
              </h2>
              <p className="mt-1 text-xs text-stone-600">
                Gera um código exclusivo de sala e prepara o Lobby, o Mapa Tático e os dossiês persistidos no PostgreSQL.
              </p>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="sm:col-span-7">
                  <label className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                    Título da Campanha
                  </label>
                  <input
                    type="text"
                    value={newCampaignName}
                    onChange={(e) => setNewCampaignName(e.target.value)}
                    placeholder="Ex.: O Mistério do Vagão 7"
                    className="mt-1 w-full rounded-xl border border-parchment-300 bg-parchment-50 px-3 py-2 text-sm focus:border-argus-700 focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-5">
                  <label className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                    Entrar inicialmente como
                  </label>
                  <div className="mt-1 grid grid-cols-2 gap-1.5 rounded-xl border border-parchment-300 bg-parchment-50 p-1">
                    <button
                      type="button"
                      onClick={() => setCreateRole('MASTER')}
                      className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
                        createRole === 'MASTER'
                          ? 'bg-argus-900 text-brass-300 shadow-sm'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      <Crown className="h-3.5 w-3.5" />
                      Mestre
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreateRole('PLAYER')}
                      className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
                        createRole === 'PLAYER'
                          ? 'bg-argus-900 text-parchment-50 shadow-sm'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      <Users className="h-3.5 w-3.5" />
                      Jogador
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="submit"
                disabled={submitting !== null || Boolean(apiError)}
                className="inline-flex items-center gap-2 rounded-xl bg-argus-900 px-5 py-2.5 text-xs font-semibold text-parchment-50 shadow-sm transition hover:bg-argus-800 disabled:opacity-50"
              >
                {submitting === 'create' ? (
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

          {/* Entrar com Código de Convite */}
          <form
            onSubmit={handleJoinCode}
            className="flex flex-col justify-between rounded-2xl border border-parchment-300 bg-argus-900 p-6 text-parchment-50 shadow-sm lg:col-span-5"
          >
            <div>
              <div className="flex items-center gap-2 text-brass-400">
                <KeyRound className="h-4 w-4" />
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em]">
                  Convite da Agência
                </span>
              </div>
              <h2 className="mt-1 font-editorial text-2xl font-semibold text-white">
                Entrar por Código
              </h2>
              <p className="mt-1 text-xs text-parchment-200/80">
                Informe o código da mesa compartilhado pelo Mestre (ex.: ARG-7K2A) para acessar o Lobby.
              </p>

              <div className="mt-4">
                <label className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-parchment-300">
                  Código da Campanha
                </label>
                <input
                  type="text"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="ARG-XXXX"
                  className="mt-1 w-full rounded-xl border border-argus-700 bg-argus-950/60 px-3.5 py-2.5 font-mono text-base font-bold uppercase tracking-[0.2em] text-brass-300 placeholder:text-parchment-300/30 focus:border-brass-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="submit"
                disabled={
                  !inviteCode.trim() || submitting !== null || Boolean(apiError)
                }
                className="inline-flex items-center gap-2 rounded-xl bg-brass-500 px-5 py-2.5 text-xs font-bold text-argus-950 shadow-sm transition hover:bg-brass-400 disabled:opacity-45"
              >
                {submitting === 'code' ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Buscando...
                  </>
                ) : (
                  <>
                    <span>Entrar no Lobby</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Lista de Campanhas Existentes */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="font-editorial text-xl font-semibold text-stone-900">
                Campanhas Registradas
              </h3>
              <p className="text-xs text-stone-500">
                Clique em uma campanha para entrar ou retornar ao Lobby com sua sessão atual.
              </p>
            </div>
            <button
              type="button"
              onClick={onRetryConnection}
              className="inline-flex items-center gap-1.5 rounded-lg border border-parchment-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-parchment-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Atualizar Lista
            </button>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center rounded-2xl border border-parchment-300 bg-white p-10 text-sm text-stone-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-argus-700" />
              Carregando campanhas...
            </div>
          ) : campaigns.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-parchment-300 bg-white/70 p-8 text-center text-xs text-stone-500">
              Nenhuma campanha criada ainda. Utilize o painel <strong>Criar Nova Campanha</strong> acima para iniciar a primeira mesa.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {campaigns.map((camp) => {
                const isEntering = submitting === camp.id;
                const myRole = camp.currentMember?.role;
                return (
                  <button
                    key={camp.id}
                    type="button"
                    disabled={submitting !== null}
                    onClick={() => void handleOpenCampaign(camp)}
                    className="group flex flex-col justify-between rounded-2xl border border-parchment-300 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-argus-700/60 hover:shadow-md disabled:opacity-60"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-md bg-parchment-100 px-2 py-0.5 font-mono text-[11px] font-bold tracking-wider text-brass-700 ring-1 ring-parchment-300">
                          {camp.code}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                            camp.status === 'ACTIVE'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {camp.status === 'ACTIVE' ? 'Em Sessão' : 'Lobby'}
                        </span>
                      </div>

                      <h4 className="mt-2.5 font-editorial text-lg font-semibold text-stone-900">
                        {camp.name}
                      </h4>

                      <div className="mt-3 flex items-center gap-3 font-mono text-[11px] text-stone-600">
                        <span className="inline-flex items-center gap-1">
                          <Crown className="h-3.5 w-3.5 text-brass-600" />
                          Mestre: {camp.masterCount}/1
                        </span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5 text-argus-700" />
                          Jogadores: {camp.playerCount}/7
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-parchment-200 pt-3 text-xs font-semibold text-argus-800">
                      <span>
                        {isEntering
                          ? 'Conectando...'
                          : myRole === 'MASTER'
                            ? 'Retomar como Mestre'
                            : myRole === 'PLAYER'
                              ? 'Retomar como Jogador'
                              : 'Entrar no Lobby'}
                      </span>
                      <ArrowRight className="h-4 w-4 text-brass-600 transition group-hover:translate-x-0.5" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
