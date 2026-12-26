import React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Database,
  Heart,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  TrainFront,
  UserCheck,
  Wifi,
} from 'lucide-react';
import type { Campaign } from '../types/campaign';
import type { CharacterSheetState } from '../types/character';
import {
  calculateDerivedMaximums,
  getFullName,
  getInitials,
} from '../utils/yzeCalculations';

interface InvestigatorPickerProps {
  campaign: Campaign;
  /** Fichas editáveis do catálogo (backend), sem duplicatas. */
  catalog: CharacterSheetState[];
  isLoading: boolean;
  apiError: string | null;
  busyKey: string | null;
  actionError: string | null;
  onPick: (catalogChar: CharacterSheetState) => Promise<void>;
  onCreateNew: () => void;
  onBack: () => void;
  onRetry: () => void;
  /** IDs do catálogo em uso por OUTRA sessão online agora. */
  inUseIds?: string[];
  /** IDs do catálogo com sessão online ativa (inclui a própria, se houver). */
  onlineIds?: string[];
}

/**
 * Escolha de investigador ao entrar na campanha. Lista diretamente as fichas
 * do catálogo (fonte única da verdade) e exige seleção manual a cada entrada.
 * O status ONLINE/EM USO vem de travas de presença com TTL curto.
 */
export const InvestigatorPicker: React.FC<InvestigatorPickerProps> = ({
  campaign,
  catalog,
  isLoading,
  apiError,
  busyKey,
  actionError,
  onPick,
  onCreateNew,
  onBack,
  onRetry,
  inUseIds = [],
  onlineIds = [],
}) => {
  const uniqueCatalog = Array.from(
    new Map(
      catalog
        .filter((char) => !char.isNpc && Boolean(char.id))
        .map((char) => [char.id as string, char])
    ).values()
  );

  return (
    <div className="epi-min-h-dvh bg-parchment-100 text-stone-900">
      <header className="border-b border-parchment-300 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={onBack}
              className="inline-flex items-center gap-1.5 rounded-xl border border-parchment-300 bg-parchment-50 px-3 py-1.5 text-xs font-semibold text-stone-700 transition hover:bg-parchment-200 disabled:opacity-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar ao Início
            </button>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-argus-900 text-brass-400 shadow-sm">
              <TrainFront className="h-5 w-5" />
            </div>
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-brass-600">
                Seleção de Agente • {campaign.name}
              </p>
              <h1 className="font-editorial text-xl font-semibold text-stone-900">
                Investigadores da Campanha
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 font-mono text-[10px] font-medium uppercase text-emerald-800">
              <Wifi className="h-3.5 w-3.5" />
              Presença online
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-medium ${
                apiError
                  ? 'border-amber-300 bg-amber-50 text-amber-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              <Database className="h-3.5 w-3.5" />
              {apiError ? 'Sem conexão' : 'Arquivos sincronizados'}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="mb-6">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-brass-600">
            Dossiês de Campanha • Expresso Argus
          </p>
          <h2 className="mt-1 font-editorial text-3xl font-semibold tracking-tight text-stone-900">
            Escolha seu Investigador
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-stone-600">
            Selecione uma ficha do catálogo ou crie um novo investigador. As
            alterações de vida, estresse, sanidade e inventário são
            compartilhadas diretamente com a ficha principal.
          </p>
        </div>

        {actionError && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {apiError && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50/90 px-4 py-3 text-xs text-amber-950">
            <span>
              Não foi possível acessar os arquivos da Agência. Verifique sua
              conexão e tente novamente.
            </span>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Tentar novamente
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          <button
            type="button"
            disabled={busyKey !== null}
            onClick={onCreateNew}
            className="group flex min-h-[240px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-brass-400/70 bg-parchment-50/80 p-6 text-center transition hover:border-argus-700 hover:bg-white hover:shadow-md focus:outline-none focus:ring-2 focus:ring-argus-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-argus-900 text-brass-400 shadow-sm transition group-hover:scale-105">
              <Plus className="h-6 w-6" />
            </div>
            <span className="font-editorial text-lg font-semibold text-stone-900">
              + Novo Investigador
            </span>
            <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-stone-600">
              Cria um investigador novo direto no catálogo, pelo fluxo guiado
              de 6 etapas, e o disponibiliza nesta lista.
            </p>
          </button>

          {isLoading && uniqueCatalog.length === 0 && (
            <div className="flex min-h-[240px] items-center justify-center rounded-2xl border border-parchment-300 bg-white p-6 text-stone-500 md:col-span-2">
              <div className="flex items-center gap-2.5 text-sm">
                <Loader2 className="h-5 w-5 animate-spin text-argus-700" />
                Carregando investigadores do catálogo...
              </div>
            </div>
          )}

          {uniqueCatalog.map((char) => {
            const charId = char.id ?? '';
            const key = `pick:${charId}`;
            const isBusy = busyKey === key || busyKey === '__create__';
            const inUse = inUseIds.includes(charId);
            const online = !inUse && onlineIds.includes(charId);
            const fullName = getFullName(
              char.identity.firstName,
              char.identity.lastName
            );
            const initials = getInitials(
              char.identity.firstName,
              char.identity.lastName
            );
            const derived = calculateDerivedMaximums(char.attributes);
            const disabled = inUse || busyKey !== null;
            return (
              <div
                key={key}
                role="button"
                tabIndex={0}
                aria-busy={isBusy}
                aria-disabled={disabled}
                data-qa={`picker-card-${charId}`}
                onClick={() => {
                  if (busyKey !== null || inUse) return;
                  void onPick(char);
                }}
                onKeyDown={(event) => {
                  if (
                    event.target === event.currentTarget &&
                    (event.key === 'Enter' || event.key === ' ') &&
                    busyKey === null &&
                    !inUse
                  ) {
                    event.preventDefault();
                    void onPick(char);
                  }
                }}
                className={`group relative flex min-h-[240px] flex-col justify-between overflow-hidden rounded-2xl border bg-white shadow-sm transition focus:outline-none focus:ring-2 focus:ring-argus-700 ${
                  inUse
                    ? 'cursor-not-allowed border-parchment-300 opacity-70 saturate-50'
                    : 'cursor-pointer border-parchment-300 hover:-translate-y-0.5 hover:border-argus-700/60 hover:shadow-md'
                } ${busyKey !== null && !inUse ? 'cursor-wait opacity-90' : ''}`}
              >
                <div>
                  <div className="flex items-center gap-3 bg-argus-900 px-4 py-3 text-parchment-50">
                    {char.identity.portraitUrl ? (
                      <img
                        src={char.identity.portraitUrl}
                        alt={fullName}
                        className={`h-12 w-12 shrink-0 rounded-xl border border-brass-400/50 object-cover ${
                          char.identity.portraitFilter === 'bw'
                            ? 'grayscale contrast-125'
                            : 'sepia-[0.75] contrast-110'
                        }`}
                      />
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-brass-400/40 bg-argus-800 font-editorial text-lg font-bold text-brass-400">
                        {initials}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-brass-400">
                          Catálogo
                        </span>
                        {inUse ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-white">
                            Em uso
                          </span>
                        ) : online ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-emerald-950">
                            <UserCheck className="h-3 w-3" />
                            Online
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/40 bg-emerald-400/10 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-emerald-200">
                            Disponível
                          </span>
                        )}
                      </div>
                      <h3 className="truncate font-editorial text-base font-semibold text-white">
                        {fullName}
                      </h3>
                      <p className="truncate text-[11px] text-parchment-200/85">
                        {char.identity.archetype || 'Agente de Campo'}
                      </p>
                    </div>
                  </div>

                  <div className="p-4">
                    <div className="grid grid-cols-4 gap-1.5">
                      {(['FOR', 'AGI', 'INT', 'PRE'] as const).map((attr) => (
                        <div
                          key={attr}
                          className={`rounded-lg border px-1.5 py-1 text-center ${
                            char.keyAttribute === attr
                              ? 'border-brass-400 bg-brass-400/10'
                              : 'border-parchment-200 bg-parchment-50'
                          }`}
                        >
                          <p className="font-mono text-[9px] font-semibold text-stone-500">
                            {attr}
                          </p>
                          <p className="font-mono text-sm font-bold text-stone-900">
                            {char.attributes[attr]}
                          </p>
                        </div>
                      ))}
                    </div>
                    <div className="mt-2.5 flex items-center justify-between rounded-lg bg-parchment-50 px-2.5 py-1 font-mono text-[10px] text-stone-600">
                      <span className="inline-flex items-center gap-1">
                        <Heart className="h-3 w-3 text-rose-600" />
                        Vida {char.current.health}/{derived.maxHealth}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ShieldAlert className="h-3 w-3 text-sky-700" />
                        San {char.current.sanity}/{derived.maxSanity}
                      </span>
                      <span>Estr. {char.current.stress}/6</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-parchment-200 px-4 py-2.5 text-xs font-semibold text-argus-800">
                  <span className="truncate">
                    {inUse
                      ? 'Em uso por outro jogador online agora'
                      : isBusy
                        ? 'Entrando na mesa...'
                        : 'Entrar na mesa com este investigador'}
                  </span>
                  {isBusy && (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-brass-600" />
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {!isLoading && uniqueCatalog.length === 0 && (
          <p className="mt-3 text-xs text-stone-500">
            Nenhum investigador no catálogo ainda. Crie um novo pelo card acima
            ou pelo menu Personagens.
          </p>
        )}
      </main>
    </div>
  );
};
