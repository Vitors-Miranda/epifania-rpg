import React from 'react';
import { ArrowRight, Loader2, RadioTower, RefreshCw, Users } from 'lucide-react';

interface TablePausedScreenProps {
  checking: boolean;
  onRetry: () => void;
  onGoCharacters: () => void;
}

/**
 * Ecrã mostrado quando a Mesa ao Vivo (backend/Tunnel) está offline.
 * O arquivo de investigadores continua disponível no serviço 24/7.
 */
export const TablePausedScreen: React.FC<TablePausedScreenProps> = ({
  checking,
  onRetry,
  onGoCharacters,
}) => {
  return (
    <div className="epi-atmos epi-min-h-dvh flex w-full items-center justify-center px-4 py-10 text-zinc-100 sm:px-5">
      <div className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-white/[0.08] bg-[#0d1411]/90 p-6 text-center shadow-2xl backdrop-blur sm:p-8">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 left-1/2 h-48 w-72 -translate-x-1/2 rounded-full bg-brass-400/10 blur-3xl"
        />
        <div className="relative">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-brass-400/35 bg-gradient-to-br from-argus-800 to-argus-950 text-brass-400 shadow-inner">
            <RadioTower className="h-5 w-5" />
          </div>
          <p className="mt-5 font-mono text-[10px] font-semibold uppercase tracking-[0.28em] text-brass-400">
            Agência Argus • Mesa ao Vivo
          </p>
          <h1 className="mt-2 font-editorial text-3xl font-semibold tracking-tight text-white">
            Sessão em pausa
          </h1>
          <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-zinc-300">
            O arquivo de investigadores segue aberto. O mapa tático, o quadro
            de evidências e a mesa do Mestre voltam quando o terminal da mesa
            estiver ligado.
          </p>

          <div className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={onRetry}
              disabled={checking}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-brass-450 px-5 py-3 text-xs font-bold text-argus-950 shadow-lg shadow-black/30 transition hover:bg-brass-400 disabled:opacity-60"
            >
              {checking ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              Verificar conexão novamente
            </button>
            <button
              type="button"
              onClick={onGoCharacters}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-5 py-3 text-xs font-semibold text-zinc-100 transition hover:border-brass-400/50 hover:text-white"
            >
              <Users className="h-4 w-4" />
              Ir para Personagens
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
