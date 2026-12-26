import React from 'react';
import { Map as MapIcon } from 'lucide-react';
import { Skeleton, SkeletonGroup } from './Skeleton';

const MAP_GRID_STYLE: React.CSSProperties = {
  backgroundImage:
    'linear-gradient(rgba(217, 155, 56, 0.10) 1px, transparent 1px), linear-gradient(90deg, rgba(217, 155, 56, 0.10) 1px, transparent 1px)',
  backgroundSize: '48px 48px',
};

const BOARD_DOTS_STYLE: React.CSSProperties = {
  backgroundImage:
    'radial-gradient(rgba(212, 168, 83, 0.18) 1px, transparent 1px)',
  backgroundSize: '26px 26px',
};

/* -------------------------------------------------------------------------- */
/*  MAPA TÁTICO                                                               */
/* -------------------------------------------------------------------------- */

export const TacticalMapSkeleton: React.FC<{
  variant?: 'master' | 'player';
  label?: string;
  className?: string;
}> = ({
  variant = 'player',
  label = 'Carregando mapa tático...',
  className = '',
}) => (
  <SkeletonGroup
    label={label}
    className={`relative h-full min-h-0 w-full flex-1 overflow-hidden bg-[#080b0a] text-zinc-100 ${className}`}
  >
    <div aria-hidden="true" className="absolute inset-0 flex flex-col">
      {/* Barra superior compacta */}
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-amber-500/10 bg-[#0b110e]/85 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Skeleton className="h-8 w-8 shrink-0 rounded-lg" />
          <div className="space-y-1.5">
            <Skeleton className="h-2 w-24 rounded-full" />
            <Skeleton className="h-2.5 w-36 max-w-[42vw] rounded-full" />
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Skeleton className="hidden h-8 w-24 rounded-lg sm:block" />
          <Skeleton className="h-8 w-8 rounded-lg" />
          <Skeleton className="h-8 w-8 rounded-lg" />
        </div>
      </div>

      {/* Faixa de cenas (Mestre) */}
      {variant === 'master' && (
        <div className="flex shrink-0 items-center gap-2 border-b border-amber-500/10 bg-[#0a0f0d]/70 px-3 py-2">
          <Skeleton className="h-9 w-20 rounded-lg sm:w-24" />
          <Skeleton className="hidden h-9 w-24 rounded-lg sm:block" />
          <Skeleton className="hidden h-9 w-24 rounded-lg md:block" />
          <Skeleton className="ml-auto h-6 w-20 rounded-full" />
        </div>
      )}

      {/* Moldura central do mapa */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center p-4 pb-20 sm:p-8 sm:pb-24">
        <div className="epi-skeleton relative h-full max-h-[760px] w-full max-w-[1200px] overflow-hidden rounded-lg border border-amber-500/15 bg-[#0b1310]/70">
          <div
            className="absolute inset-0 opacity-50"
            style={MAP_GRID_STYLE}
          />
          {/* Cantoneiras douradas (mapa sendo estendido na mesa) */}
          <span className="absolute left-3 top-3 h-6 w-6 rounded-tl border-l-2 border-t-2 border-amber-400/60" />
          <span className="absolute right-3 top-3 h-6 w-6 rounded-tr border-r-2 border-t-2 border-amber-400/60" />
          <span className="absolute bottom-3 left-3 h-6 w-6 rounded-bl border-b-2 border-l-2 border-amber-400/60" />
          <span className="absolute bottom-3 right-3 h-6 w-6 rounded-br border-b-2 border-r-2 border-amber-400/60" />
          <div className="absolute inset-4 rounded-md border border-dashed border-amber-500/15 sm:inset-6" />
          <Skeleton className="absolute left-1/2 top-1/2 h-32 w-48 -translate-x-1/2 -translate-y-1/2 rounded-xl border-amber-500/10 bg-emerald-950/30 sm:h-44 sm:w-72" />
        </div>
      </div>
    </div>

    {/* Legenda discreta central */}
    <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center px-4 pb-8">
      <p className="inline-flex items-center gap-2 rounded-full border border-amber-500/25 bg-[#0b1310]/95 px-4 py-2 text-[11px] font-medium tracking-wide text-amber-100/85 shadow-lg">
        <MapIcon className="h-3.5 w-3.5 text-amber-400/80" />
        {label}
      </p>
    </div>

    {/* Barra de ferramentas flutuante na base */}
    <div
      aria-hidden="true"
      className="absolute inset-x-0 bottom-3 z-10 flex justify-center px-3"
    >
      <div className="flex items-center gap-1 rounded-xl border border-amber-500/10 bg-[#0d1411]/92 p-1.5 shadow-2xl backdrop-blur-md">
        {Array.from({ length: 7 }).map((_, i) => (
          <Skeleton
            key={i}
            className={`h-8 rounded-lg ${i > 4 ? 'hidden w-8 sm:block' : 'w-8'}`}
          />
        ))}
      </div>
    </div>
  </SkeletonGroup>
);

/* -------------------------------------------------------------------------- */
/*  QUADRO DE EVIDÊNCIAS                                                      */
/* -------------------------------------------------------------------------- */

export const EvidenceBoardSkeleton: React.FC<{
  label?: string;
  className?: string;
}> = ({
  label = 'Organizando quadro de evidências...',
  className = '',
}) => {
  const cards = [
    'sm:mt-0',
    'sm:mt-6',
    'sm:mt-0',
    'sm:mt-4',
    'sm:mt-0',
    'sm:mt-5',
  ];
  return (
    <SkeletonGroup
      label={label}
      className={`relative h-full min-h-0 w-full flex-1 overflow-hidden bg-[#080b0a] text-zinc-100 ${className}`}
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-60"
        style={BOARD_DOTS_STYLE}
      />

      {/* Linhas tracejadas douradas ligando os cards */}
      <svg
        aria-hidden="true"
        className="absolute inset-0 hidden h-full w-full opacity-70 sm:block"
        viewBox="0 0 1000 600"
        preserveAspectRatio="none"
      >
        <path
          d="M 200 190 C 260 300, 340 300, 410 200"
          fill="none"
          stroke="rgba(217, 155, 56, 0.30)"
          strokeWidth="1.5"
          strokeDasharray="5 7"
        />
        <path
          d="M 470 200 C 530 300, 600 310, 660 205"
          fill="none"
          stroke="rgba(217, 155, 56, 0.26)"
          strokeWidth="1.5"
          strokeDasharray="5 7"
        />
        <path
          d="M 310 370 C 400 460, 500 460, 590 375"
          fill="none"
          stroke="rgba(217, 155, 56, 0.24)"
          strokeWidth="1.5"
          strokeDasharray="5 7"
        />
      </svg>

      {/* Cards skeleton escalonados */}
      <div
        aria-hidden="true"
        className="relative z-10 flex h-full items-center justify-center overflow-hidden p-4 pb-28 sm:p-8 sm:pb-32"
      >
        <div className="grid w-full max-w-4xl grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5">
          {cards.map((offset, i) => (
            <div
              key={i}
              className={`rounded-[3px] border border-amber-500/10 bg-[#111c17]/75 p-2.5 shadow-[0_10px_24px_-12px_rgba(0,0,0,0.8)] ${offset} ${
                i > 3 ? 'hidden sm:block' : ''
              }`}
            >
              <Skeleton className="h-2.5 w-12 rounded-full" />
              <Skeleton className="mt-2 h-[86px] w-full rounded-[2px] border-amber-500/10 sm:h-[104px]" />
              <Skeleton className="mt-2.5 h-3 w-3/4 rounded-full" />
              <Skeleton className="mt-1.5 h-2 w-full rounded-full" />
              <Skeleton className="mt-1 h-2 w-2/3 rounded-full" />
            </div>
          ))}
        </div>
      </div>

      {/* Legenda discreta */}
      <div className="pointer-events-none absolute inset-x-0 bottom-20 z-20 flex justify-center px-4">
        <p className="rounded-full border border-amber-500/25 bg-[#0b1310]/95 px-4 py-2 text-[11px] font-medium tracking-wide text-amber-100/85 shadow-lg">
          {label}
        </p>
      </div>

      {/* Placeholder da toolbar inferior */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-3 z-20 flex justify-center px-3"
      >
        <div className="flex items-center gap-1 rounded-xl border border-amber-500/10 bg-[#0d1411]/92 p-1.5 shadow-2xl backdrop-blur-md">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton
              key={i}
              className={`h-7 rounded-lg ${i > 2 ? 'hidden w-20 sm:block' : 'w-16'}`}
            />
          ))}
        </div>
      </div>
    </SkeletonGroup>
  );
};

/* -------------------------------------------------------------------------- */
/*  FICHA DE MESA                                                             */
/* -------------------------------------------------------------------------- */

export const SheetSkeleton: React.FC<{
  label?: string;
  className?: string;
}> = ({ label = 'Carregando ficha de mesa...', className = '' }) => (
  <SkeletonGroup
    label={label}
    className={`epifania-dark epi-atmos min-h-full text-zinc-100 ${className}`}
  >
    <div aria-hidden="true" className="px-4 pb-12 pt-3 sm:px-6">
      <div className="mx-auto max-w-[1440px] space-y-4 pt-14">
        {/* Cabeçalho */}
        <div className="space-y-2">
          <Skeleton className="h-2.5 w-56 max-w-[70vw] rounded-full" />
          <Skeleton className="h-7 w-64 max-w-[80vw] rounded-lg" />
        </div>

        {/* Resumo de atributos */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="rounded-2xl border border-amber-500/10 bg-[#111c17]/60 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-2.5 w-10 rounded-full" />
                <Skeleton className="h-2.5 w-6 rounded-full" />
              </div>
              <Skeleton className="mt-3 h-6 w-12 rounded-md" />
              <Skeleton className="mt-2 h-2 w-full rounded-full" />
            </div>
          ))}
        </div>

        {/* Trackers */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="rounded-2xl border border-amber-500/10 bg-[#111c17]/60 p-4"
            >
              <div className="flex items-center justify-between">
                <Skeleton className="h-2.5 w-16 rounded-full" />
                <Skeleton className="h-5 w-14 rounded-full" />
              </div>
              <Skeleton className="mt-3 h-2 w-full rounded-full" />
              <div className="mt-3 flex gap-1.5">
                <Skeleton className="h-8 w-8 rounded-lg" />
                <Skeleton className="h-8 w-8 rounded-lg" />
                <Skeleton className="h-8 w-8 rounded-lg" />
              </div>
            </div>
          ))}
        </div>

        {/* Conteúdo da aba ativa */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-amber-500/10 bg-[#111c17]/60 p-4 lg:col-span-3">
            <div className="flex items-center justify-between gap-2 border-b border-amber-500/10 pb-3">
              <Skeleton className="h-4 w-40 rounded-md" />
              <Skeleton className="h-6 w-24 rounded-full" />
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/10 bg-[#0e1613]/70 px-3 py-2.5"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <Skeleton className="h-2.5 w-2/3 rounded-full" />
                    <Skeleton className="h-2 w-1/3 rounded-full" />
                  </div>
                  <Skeleton className="h-6 w-12 shrink-0 rounded-full" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  </SkeletonGroup>
);

/* -------------------------------------------------------------------------- */
/*  CARDS DE CATÁLOGO / CAMPANHA / LISTAS                                     */
/* -------------------------------------------------------------------------- */

export const CatalogCardSkeleton: React.FC<{ className?: string }> = ({
  className = '',
}) => (
  <div
    aria-hidden="true"
    className={`flex min-h-[290px] flex-col overflow-hidden rounded-2xl border border-amber-500/10 bg-[#111c17]/70 shadow-xl ${className}`}
  >
    {/* Cabeçalho com retrato */}
    <div className="flex h-28 shrink-0 items-end gap-3 border-b border-amber-500/10 bg-emerald-950/55 px-4 pb-3">
      <Skeleton className="h-16 w-16 shrink-0 rounded-xl border-amber-500/15" />
      <div className="min-w-0 flex-1 space-y-1.5 pb-0.5">
        <Skeleton className="h-2 w-20 rounded-full" />
        <Skeleton className="h-4 w-4/5 rounded-md" />
        <Skeleton className="h-2.5 w-3/5 rounded-full" />
      </div>
    </div>
    {/* Corpo */}
    <div className="flex flex-1 flex-col justify-between p-4">
      <div>
        <div className="grid grid-cols-4 gap-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-12 rounded-lg border-amber-500/10" />
          ))}
        </div>
        <Skeleton className="mt-3 h-7 w-full rounded-lg border-amber-500/10" />
      </div>
      <div className="mt-4 flex items-center justify-between border-t border-amber-500/10 pt-3">
        <Skeleton className="h-3 w-36 rounded-full" />
        <Skeleton className="h-6 w-6 rounded-lg" />
      </div>
    </div>
  </div>
);

export const CampaignCardSkeleton: React.FC<{ className?: string }> = ({
  className = '',
}) => (
  <div
    aria-hidden="true"
    className={`flex min-h-[210px] flex-col justify-between rounded-2xl border border-amber-500/10 bg-[#111c17]/70 p-5 shadow-xl ${className}`}
  >
    <div>
      <div className="flex items-center justify-between gap-2">
        <Skeleton className="h-5 w-16 rounded-full" />
        <Skeleton className="h-5 w-20 rounded-full" />
      </div>
      <Skeleton className="mt-3 h-5 w-4/5 rounded-md" />
      <Skeleton className="mt-2 h-2.5 w-24 rounded-full" />
    </div>
    <div className="mt-4 space-y-2">
      <Skeleton className="h-8 w-full rounded-xl" />
      <Skeleton className="h-8 w-full rounded-xl" />
      <div className="flex items-center gap-2">
        <Skeleton className="h-7 flex-1 rounded-xl" />
        <Skeleton className="h-7 flex-1 rounded-xl" />
      </div>
    </div>
  </div>
);

export const MusicRowSkeleton: React.FC = () => (
  <div
    aria-hidden="true"
    className="flex items-center gap-2.5 rounded-lg border border-amber-500/10 bg-[#111c17]/60 px-2.5 py-2"
  >
    <Skeleton className="h-9 w-9 shrink-0 rounded-md" />
    <div className="min-w-0 flex-1 space-y-1.5">
      <Skeleton className="h-2.5 w-1/2 rounded-full" />
      <Skeleton className="h-2 w-1/4 rounded-full" />
    </div>
    <Skeleton className="h-6 w-6 shrink-0 rounded-md" />
    <Skeleton className="h-6 w-6 shrink-0 rounded-md" />
  </div>
);

export const SceneRowSkeleton: React.FC = () => (
  <div
    aria-hidden="true"
    className="rounded-lg border border-amber-500/10 bg-[#111c17]/60 p-2"
  >
    <div className="flex items-center gap-2">
      <Skeleton className="h-10 w-14 shrink-0 rounded-md border-amber-500/15" />
      <div className="min-w-0 flex-1 space-y-1.5">
        <Skeleton className="h-2.5 w-3/4 rounded-full" />
        <Skeleton className="h-2 w-1/2 rounded-full" />
      </div>
    </div>
    <div className="mt-2 flex items-center gap-1">
      <Skeleton className="h-7 w-7 rounded-lg" />
      <Skeleton className="h-7 w-7 rounded-lg" />
      <Skeleton className="h-7 w-7 rounded-lg" />
      <Skeleton className="h-7 w-7 rounded-lg" />
    </div>
  </div>
);

export const DocumentRowSkeleton: React.FC = () => (
  <div
    aria-hidden="true"
    className="rounded-lg border border-amber-500/10 bg-[#111c17]/60 p-2.5"
  >
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0 flex-1 space-y-1.5">
        <Skeleton className="h-3 w-3/4 rounded-full" />
        <Skeleton className="h-2 w-1/3 rounded-full" />
      </div>
      <Skeleton className="h-4 w-14 shrink-0 rounded-md" />
    </div>
    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
      <Skeleton className="h-6 w-12 rounded-md" />
      <Skeleton className="h-6 w-28 rounded-md" />
      <Skeleton className="h-6 w-16 rounded-md" />
    </div>
  </div>
);

export const MasterPanelSkeleton: React.FC<{
  label?: string;
}> = ({ label = 'Carregando painel do Mestre...' }) => (
  <SkeletonGroup label={label} className="space-y-6">
    <header aria-hidden="true" className="flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-2">
        <Skeleton className="h-2.5 w-48 rounded-full" />
        <Skeleton className="h-9 w-64 max-w-[70vw] rounded-lg" />
        <Skeleton className="h-2.5 w-72 max-w-[80vw] rounded-full" />
      </div>
      <div className="flex items-center gap-2">
        <Skeleton className="h-9 w-9 rounded-full" />
        <Skeleton className="h-9 w-24 rounded-full" />
        <Skeleton className="h-9 w-20 rounded-full" />
      </div>
    </header>
    <div aria-hidden="true" className="flex items-center gap-2 border-b border-amber-500/10 pb-3">
      <Skeleton className="h-9 w-28 rounded-xl" />
      <Skeleton className="h-9 w-32 rounded-xl" />
    </div>
    <div aria-hidden="true" className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 3 }).map((_, i) => (
        <CampaignCardSkeleton key={i} />
      ))}
    </div>
  </SkeletonGroup>
);

/* -------------------------------------------------------------------------- */
/*  ARVORE DE HABILIDADES                                                     */
/* -------------------------------------------------------------------------- */

export const SkillTreeSkeleton: React.FC<{
  label?: string;
  className?: string;
}> = ({ label = 'Revelando a arvore de habilidades...', className = '' }) => {
  const ghostNodes = [
    { left: '12%', top: '48%' },
    { left: '34%', top: '28%' },
    { left: '34%', top: '68%' },
    { left: '58%', top: '44%' },
    { left: '78%', top: '26%' },
    { left: '78%', top: '66%' },
  ];
  return (
    <SkeletonGroup
      label={label}
      className={`relative h-full min-h-0 w-full flex-1 overflow-hidden bg-[#080b0a] text-zinc-100 ${className}`}
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-60"
        style={BOARD_DOTS_STYLE}
      />
      <div aria-hidden="true" className="absolute inset-0 flex flex-col">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-amber-500/10 bg-[#0b110e]/85 px-3 py-2.5">
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-9 w-9 rounded-lg" />
            <div className="space-y-1.5">
              <Skeleton className="h-2 w-24 rounded-full" />
              <Skeleton className="h-3 w-40 max-w-[45vw] rounded-full" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-9 w-24 rounded-full border-amber-500/20" />
            <Skeleton className="hidden h-9 w-24 rounded-lg sm:block" />
          </div>
        </div>
        <div className="relative min-h-0 flex-1 overflow-hidden p-4 sm:p-8">
          <svg
            aria-hidden="true"
            className="absolute inset-0 h-full w-full"
            viewBox="0 0 1000 520"
            preserveAspectRatio="none"
          >
            <path d="M 140 260 C 220 200, 260 170, 340 148" fill="none" stroke="rgba(217,155,56,0.32)" strokeWidth="1.5" strokeDasharray="5 7" />
            <path d="M 140 260 C 220 320, 260 350, 340 356" fill="none" stroke="rgba(217,155,56,0.22)" strokeWidth="1.5" strokeDasharray="5 7" />
            <path d="M 420 148 C 500 200, 520 230, 580 230" fill="none" stroke="rgba(217,155,56,0.28)" strokeWidth="1.5" strokeDasharray="5 7" />
            <path d="M 420 356 C 500 320, 520 290, 580 230" fill="none" stroke="rgba(111,191,155,0.22)" strokeWidth="1.5" strokeDasharray="5 7" />
            <path d="M 660 230 C 720 210, 740 180, 790 140" fill="none" stroke="rgba(217,155,56,0.22)" strokeWidth="1.5" strokeDasharray="5 7" />
            <path d="M 660 230 C 720 270, 740 300, 790 348" fill="none" stroke="rgba(111,191,155,0.20)" strokeWidth="1.5" strokeDasharray="5 7" />
          </svg>
          {ghostNodes.map((pos, i) => (
            <div
              key={i}
              className="epi-skeleton absolute w-[118px] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-amber-500/15 bg-[#0e1613]/80 p-2.5 shadow-[0_12px_30px_-18px_rgba(0,0,0,0.9)] sm:w-[140px]"
              style={{ left: pos.left, top: pos.top }}
            >
              <div className="flex items-center gap-2">
                <Skeleton className="h-8 w-8 shrink-0 rounded-lg border-amber-500/15 bg-emerald-950/40" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className="h-2.5 w-4/5 rounded-full" />
                  <Skeleton className="h-2 w-1/2 rounded-full" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center px-4">
        <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/25 bg-[#0b1310]/95 px-4 py-2 text-[11px] font-medium tracking-wide text-amber-100/85 shadow-lg">
          <Skeleton className="h-3.5 w-3.5 rounded-full border-amber-500/30" />
          <span>{label}</span>
        </div>
      </div>
    </SkeletonGroup>
  );
};

export const MapErrorFallback: React.FC<{
  onRetry: () => void;
  message?: string;
}> = ({ onRetry, message = 'Não foi possível carregar o mapa desta cena.' }) => (
  <div
    role="alert"
    className="epi-fade-in absolute inset-0 z-20 flex items-center justify-center bg-[#080b0a]/95 p-4 text-center"
  >
    <div className="w-full max-w-sm rounded-2xl border border-amber-500/20 bg-[#111c17]/95 p-5 text-zinc-100 shadow-2xl">
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-amber-500/25 bg-emerald-950/60 text-amber-300">
        <MapIcon className="h-5 w-5" />
      </div>
      <p className="mt-3 font-editorial text-lg font-semibold text-white">
        Mapa indisponível
      </p>
      <p className="mt-1 text-xs leading-relaxed text-zinc-400">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex min-h-[40px] items-center justify-center rounded-full bg-[#d99b38] px-4 py-2 text-xs font-bold text-[#0b0f0d] transition hover:bg-[#e5a93c]"
      >
        Tentar novamente
      </button>
    </div>
  </div>
);
