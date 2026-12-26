import React, { useEffect } from 'react';
import { ArrowRight, Loader2, RadioTower, RefreshCw, Users, X } from 'lucide-react';

interface TablePausedScreenProps {
  checking: boolean;
  onRetry: () => void;
  onClose: () => void;
  onGoCharacters: () => void;
}

/**
 * Modal mostrado quando a Mesa ao Vivo (backend/Tunnel) está offline.
 * Fecha com X, botão Fechar, Escape ou clique fora; o arquivo 24/7 continua
 * acessível em Personagens, Fichas e Habilidades.
 */
export const TablePausedScreen: React.FC<TablePausedScreenProps> = ({
  checking,
  onRetry,
  onClose,
  onGoCharacters,
}) => {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="epi-atmos epi-min-h-dvh fixed inset-0 z-[70] flex w-full items-center justify-center overflow-y-auto px-4 py-10 text-zinc-100 sm:px-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="table-paused-title"
        className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-brass-400/30 bg-[#0d1411]/95 p-6 text-center shadow-2xl sm:p-8"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 left-1/2 h-48 w-72 -translate-x-1/2 rounded-full bg-brass-400/10 blur-3xl"
        />
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar aviso da mesa offline"
          title="Fechar"
          className="absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-zinc-300 transition hover:border-brass-400/50 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brass-400/50"
        >
          <X className="h-5 w-5" />
        </button>
        <div className="relative">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-brass-400/35 bg-gradient-to-br from-argus-800 to-argus-950 text-brass-400 shadow-inner">
            <RadioTower className="h-5 w-5" />
          </div>
          <p className="mt-5 font-mono text-[10px] font-semibold uppercase tracking-[0.28em] text-brass-400">
            Agência Argus • Mesa ao Vivo
          </p>
          <h1
            id="table-paused-title"
            className="mt-2 font-editorial text-3xl font-semibold tracking-tight text-white"
          >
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
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-brass-450 px-5 py-3 text-xs font-bold text-argus-950 shadow-lg shadow-black/30 transition hover:bg-brass-400 disabled:opacity-60"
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
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-5 py-3 text-xs font-semibold text-zinc-100 transition hover:border-brass-400/50 hover:text-white"
            >
              <Users className="h-4 w-4" />
              Ir para Personagens
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="mt-3 inline-flex min-h-[44px] items-center justify-center rounded-full px-5 py-2 text-xs font-semibold text-zinc-400 underline-offset-4 transition hover:text-white hover:underline"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
