import React, { useState } from 'react';
import {
  ArrowRight,
  Crown,
  KeyRound,
  Loader2,
  Lock,
  FolderOpen,
  LogOut,
  Map as MapIcon,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import type { Campaign } from '../types/campaign';
import { AudioMixer } from './AudioMixer';
import { MasterMusicPanel } from './MasterMusicPanel';
import { BrassRule, FadeUp, SoftScaleIn, StaggerGroup, StaggerItem } from './motion/MotionPrimitives';
import { MasterPanelSkeleton } from './ui/LoadingSkeletons';
import { AnimatePresence } from 'framer-motion';

interface MasterPanelProps {
  isMaster: boolean;
  checking: boolean;
  campaigns: Campaign[];
  onLogin: (password: string) => Promise<void>;
  onLogout: () => Promise<void>;
  onCreateCampaign: (name: string) => Promise<void>;
  onRenameCampaign: (id: string, name: string) => Promise<void>;
  onDeleteCampaign: (id: string) => Promise<void>;
  onOpenMap: (id: string) => void;
  onOpenSheets: (id: string) => void;
  onOpenEvidence?: (id: string) => void;
  onOpenSkills?: (id: string) => void;
  onRefresh: () => void;
}

/**
 * Área isolada do Mestre (Admin Universal) em /mestre.
 * Sem cookie HttpOnly válido mostra apenas o login por senha global.
 * Autenticado mostra a gestão de campanhas, biblioteca de fichas/NPCs e logout.
 */
export const MasterPanel: React.FC<MasterPanelProps> = ({
  isMaster,
  checking,
  campaigns,
  onLogin,
  onLogout,
  onCreateCampaign,
  onRenameCampaign,
  onDeleteCampaign,
  onOpenMap,
  onOpenSheets,
  onOpenEvidence,
  onOpenSkills,
  onRefresh,
}) => {
  const [password, setPassword] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [createBusy, setCreateBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [rowBusy, setRowBusy] = useState<string | null>(null);
  const [panelTab, setPanelTab] = useState<'campaigns' | 'music'>('campaigns');

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoginError(null);
    if (!password) {
      setLoginError('Informe a senha do Mestre.');
      return;
    }
    setLoginBusy(true);
    try {
      await onLogin(password);
      setPassword('');
    } catch (err) {
      setLoginError(
        err instanceof Error ? err.message : 'Não foi possível entrar.'
      );
    } finally {
      setLoginBusy(false);
    }
  };

  const runRow = async (id: string, fn: () => Promise<void>) => {
    setActionError(null);
    setRowBusy(id);
    try {
      await fn();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Operação não permitida.'
      );
    } finally {
      setRowBusy(null);
    }
  };

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    const name = newName.trim();
    if (!name) return;
    setCreateBusy(true);
    setActionError(null);
    try {
      await onCreateCampaign(name);
      setNewName('');
      setCreateOpen(false);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Falha ao criar campanha.'
      );
    } finally {
      setCreateBusy(false);
    }
  };

  const shell = (content: React.ReactNode) => (
    <div className="epi-atmos epi-min-h-dvh w-full overflow-x-clip text-zinc-100">
      <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8">
        <nav
          aria-label="Trilha de navegação"
          className="font-mono text-[10px] font-semibold uppercase tracking-[0.24em] text-zinc-500"
        >
          <span>Epifania</span>
          <span className="mx-2 text-zinc-700">›</span>
          <span className="text-brass-400">Mesa do Mestre</span>
        </nav>
        {content}
      </div>
    </div>
  );

  if (checking) {
    return shell(
      <div className="mt-8">
        <MasterPanelSkeleton label="Verificando sessão do Mestre..." />
      </div>
    );
  }

  if (!isMaster) {
    return shell(
      <div className="mx-auto mt-16 w-full max-w-md">
        <div className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-[#0d1411]/90 p-8 shadow-2xl backdrop-blur">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-24 left-1/2 h-48 w-72 -translate-x-1/2 rounded-full bg-emerald-500/15 blur-3xl"
          />
          <div className="relative text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-brass-400/35 bg-gradient-to-br from-argus-800 to-argus-950 text-brass-400 shadow-inner">
              <Lock className="h-5 w-5" />
            </div>
            <p className="mt-5 font-mono text-[10px] font-semibold uppercase tracking-[0.28em] text-brass-400">
              Agência Argus • Acesso Restrito
            </p>
            <h1 className="mt-2 font-editorial text-3xl font-semibold tracking-tight text-white">
              Mesa do Mestre
            </h1>
            <p className="mx-auto mt-2 max-w-xs text-xs leading-relaxed text-zinc-400">
              Área do Admin Universal. Informe a senha global do Mestre para
              gerenciar campanhas, NPCs e Mapas Táticos.
            </p>
          </div>

          <form onSubmit={handleLogin} className="relative mt-7 space-y-3">
            <label className="block">
              <span className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-brass-400/90">
                Senha do Mestre
              </span>
              <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-black/30 px-3.5 py-2.5 focus-within:border-brass-400/60">
                <KeyRound className="h-4 w-4 shrink-0 text-brass-400/80" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  placeholder="••••••••••"
                  className="w-full bg-transparent text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
                />
              </div>
            </label>
            {loginError && (
              <p
                role="alert"
                className="rounded-xl border border-rose-500/30 bg-rose-950/40 px-3 py-2 text-xs font-medium text-rose-200"
              >
                {loginError}
              </p>
            )}
            <button
              type="submit"
              disabled={loginBusy}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-brass-450 px-5 py-3 text-xs font-bold text-argus-950 shadow-lg shadow-black/30 transition hover:bg-brass-400 disabled:opacity-60"
            >
              {loginBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Crown className="h-4 w-4" />
              )}
              Entrar como Mestre
            </button>
          </form>
        </div>
      </div>
    );
  }

  return shell(
    <>
      <header className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.28em] text-brass-400">
            Admin Universal • Agência Argus
          </p>
          <h1 className="mt-1.5 font-editorial text-4xl font-semibold tracking-tight text-white">
            Painel do Mestre
          </h1>
          <p className="mt-1.5 text-xs text-zinc-400">
            Crie e gerencie campanhas, abra o Mapa Tático completo e edite
            fichas de investigadores e NPCs.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <AudioMixer variant="compact" />
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-semibold text-zinc-200 transition hover:border-brass-400/50 hover:text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Atualizar
          </button>
          <button
            type="button"
            onClick={() => void onLogout()}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-semibold text-zinc-300 transition hover:border-rose-400/50 hover:text-rose-200"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sair
          </button>
        </div>
      </header>

      <nav
        role="tablist"
        aria-label="Seções do painel do Mestre"
        className="mt-6 flex items-center gap-2 border-b border-white/[0.07] pb-3"
      >
        {(
          [
            ['campaigns', 'Campanhas'],
            ['music', 'Trilha Sonora'],
          ] as const
        ).map(([id, label]) => {
          const active = panelTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setPanelTab(id)}
              className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? 'border-brass-400 bg-brass-500 text-argus-950 shadow-sm'
                  : 'border-white/15 bg-white/5 text-parchment-100 hover:border-brass-400/60 hover:bg-white/10'
              }`}
            >
              {label}
            </button>
          );
        })}
      </nav>

      {actionError && (
        <p
          role="alert"
          className="mt-5 rounded-xl border border-rose-500/30 bg-rose-950/40 px-4 py-2.5 text-xs font-medium text-rose-200"
        >
          {actionError}
        </p>
      )}

      {panelTab === 'music' ? (
        <section className="mt-8">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.24em] text-brass-400/90">
            Trilha sonora da mesa
          </p>
          <h2 className="mt-1 mb-5 font-editorial text-2xl font-semibold text-white">
            Seleção e organização de músicas
          </h2>
          <MasterMusicPanel embedded />
        </section>
      ) : (
      <section className="mt-8">
        <FadeUp distance={10} duration={0.3}>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.24em] text-brass-400/90">
            Mesas de investigação
          </p>
          <h2 className="mt-1 font-editorial text-2xl font-semibold text-white">
            Campanhas
          </h2>
          <BrassRule className="mt-2 max-w-[140px]" delay={0.08} />
        </FadeUp>

        <StaggerGroup className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <StaggerItem index={0} liftOnHover>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="group flex min-h-[210px] w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-brass-400/50 bg-white/[0.02] p-6 text-center transition hover:border-brass-400 hover:bg-white/[0.04]"
            >
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-brass-400/30 bg-argus-900 text-brass-400 transition group-hover:scale-105">
                <Plus className="h-5 w-5" />
              </div>
              <span className="font-editorial text-lg font-semibold text-white">
                + Criar Nova Campanha
              </span>
              <p className="mt-1 max-w-[220px] text-[11px] leading-relaxed text-zinc-400">
                Abre uma mesa ativa na hora para até 7 jogadores.
              </p>
            </button>
          </StaggerItem>

          {campaigns.map((camp, idx) => {
            const busy = rowBusy === camp.id;
            return (
              <StaggerItem key={camp.id} index={idx + 1} liftOnHover>
              <article
                className="flex min-h-[210px] flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#0e1412] p-5 shadow-xl"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-black/30 px-2.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-brass-300">
                      {camp.code}
                    </span>
                    <span className="rounded-full bg-emerald-400/90 px-2.5 py-0.5 font-mono text-[9px] font-bold uppercase text-emerald-950">
                      {camp.status === 'ACTIVE' ? 'Em Sessão' : camp.status}
                    </span>
                  </div>
                  {renamingId === camp.id ? (
                    <form
                      className="mt-3 flex items-center gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const value = renameValue.trim();
                        if (!value) return;
                        void runRow(camp.id, async () => {
                          await onRenameCampaign(camp.id, value);
                          setRenamingId(null);
                        });
                      }}
                    >
                      <input
                        autoFocus
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        className="min-w-0 flex-1 rounded-lg border border-brass-400/50 bg-black/40 px-2 py-1.5 text-sm text-white focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="rounded-lg bg-brass-450 px-2.5 py-1.5 text-[11px] font-bold text-argus-950 disabled:opacity-50"
                      >
                        Salvar
                      </button>
                    </form>
                  ) : (
                    <h3 className="mt-3 line-clamp-2 font-editorial text-xl font-semibold leading-tight text-white">
                      {camp.name}
                    </h3>
                  )}
                  <p className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-[10px] text-zinc-400">
                    <Users className="h-3 w-3 text-brass-400" />
                    {camp.playerCount} jogador{camp.playerCount === 1 ? '' : 'es'}
                  </p>
                </div>

                <div className="mt-4 space-y-2">
                  <button
                    type="button"
                    onClick={() => onOpenMap(camp.id)}
                    className="inline-flex w-full items-center justify-between rounded-xl bg-brass-450 px-3 py-2 text-xs font-bold text-argus-950 transition hover:bg-brass-400"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <MapIcon className="h-3.5 w-3.5" />
                      Abrir Mapa do Mestre
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenSheets(camp.id)}
                    className="inline-flex w-full items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:border-brass-400/50 hover:text-white"
                  >
                    <Users className="h-3.5 w-3.5 text-brass-400" />
                    Fichas & NPCs
                  </button>
                  {onOpenEvidence && (
                    <button
                      type="button"
                      onClick={() => onOpenEvidence(camp.id)}
                      className="inline-flex w-full items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:border-brass-400/50 hover:text-white"
                    >
                      <FolderOpen className="h-3.5 w-3.5 text-brass-400" />
                      Quadro de Evidências
                    </button>
                  )}
                  {onOpenSkills && (
                    <button
                      type="button"
                      onClick={() => onOpenSkills(camp.id)}
                      className="inline-flex w-full items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:border-brass-400/50 hover:text-white"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-brass-400" />
                      Arvore de Habilidades
                    </button>
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setRenamingId(camp.id);
                        setRenameValue(camp.name);
                        setConfirmDeleteId(null);
                      }}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[11px] font-semibold text-zinc-300 transition hover:border-brass-400/40 hover:text-white disabled:opacity-50"
                    >
                      <Pencil className="h-3 w-3" />
                      Renomear
                    </button>
                    {confirmDeleteId === camp.id ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runRow(camp.id, async () => {
                            await onDeleteCampaign(camp.id);
                            setConfirmDeleteId(null);
                          })
                        }
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-950/50 px-3 py-1.5 text-[11px] font-bold text-rose-200 transition hover:bg-rose-900/60 disabled:opacity-50"
                      >
                        {busy ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Trash2 className="h-3 w-3" />
                        )}
                        Confirmar exclusão
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setConfirmDeleteId(camp.id);
                          setRenamingId(null);
                        }}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[11px] font-semibold text-zinc-300 transition hover:border-rose-400/40 hover:text-rose-200 disabled:opacity-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        Excluir
                      </button>
                    )}
                  </div>
                </div>
              </article>
              </StaggerItem>
            );
          })}
        </StaggerGroup>

        {campaigns.length === 0 && (
          <p className="mt-4 text-xs text-zinc-500">
            Nenhuma campanha ainda. Use o card pontilhado para criar a primeira.
          </p>
        )}
      </section>
      )}

      <AnimatePresence>
        {createOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !createBusy) setCreateOpen(false);
            }}
          >
            <SoftScaleIn className="w-full max-w-md">
              <form
                onSubmit={handleCreate}
                className="w-full rounded-3xl border border-white/10 bg-[#0d1411] p-6 shadow-2xl"
              >
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.24em] text-brass-400">
              Nova Mesa
            </p>
            <h3 className="mt-1 font-editorial text-2xl font-semibold text-white">
              Criar Nova Campanha
            </h3>
            <p className="mt-1 text-xs text-zinc-400">
              A campanha já nasce ativa (status ACTIVE), sem lobby e sem chave
              por campanha.
            </p>
            <label className="mt-5 block">
              <span className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-brass-400/90">
                Nome da campanha
              </span>
              <input
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ex.: O Mistério do Farol"
                className="w-full rounded-2xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-brass-400/60 focus:outline-none"
              />
            </label>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={createBusy}
                onClick={() => setCreateOpen(false)}
                className="rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-zinc-300 transition hover:bg-white/[0.06]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={createBusy || !newName.trim()}
                className="inline-flex items-center gap-2 rounded-full bg-brass-450 px-5 py-2 text-xs font-bold text-argus-950 shadow-lg transition hover:bg-brass-400 disabled:opacity-60"
              >
                {createBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Criar Campanha
              </button>
            </div>
              </form>
            </SoftScaleIn>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
