import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Copy,
  Database,
  Heart,
  Import,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  TrainFront,
  UserCheck,
} from 'lucide-react';
import type { Campaign } from '../types/campaign';
import type { CharacterSheetState } from '../types/character';
import { isLocalDraftId } from '../utils/localCatalog';
import {
  calculateDerivedMaximums,
  getFullName,
  getInitials,
} from '../utils/yzeCalculations';

interface InvestigatorPickerProps {
  campaign: Campaign;
  /** Instâncias de personagem já existentes nesta campanha (jogáveis). */
  instances: CharacterSheetState[];
  /** Personagens do catálogo global (backend + rascunhos locais). */
  catalog: CharacterSheetState[];
  isLoading: boolean;
  apiError: string | null;
  selectedInstanceId: string | null;
  busyKey: string | null;
  actionError: string | null;
  onPick: (instance: CharacterSheetState) => Promise<void>;
  onImport: (catalogChar: CharacterSheetState) => Promise<void>;
  onCreateNew: () => void;
  onBack: () => void;
  onRetry: () => void;
  /** Instâncias já vinculadas a outro jogador (selo "Em uso"). */
  inUseIds?: string[];
  /** Instância vinculada a este jogador (para o selo "Seu investigador"). */
  myCharacterId?: string | null;
}

/**
 * Escolha de investigador dentro da campanha (Lobby / pré-lobby):
 * - investigador já vinculado à campanha;
 * - + Novo Investigador (cria instância nesta campanha pelo wizard);
 * - Importar do catálogo (cria uma cópia própria da campanha, por snapshot).
 */
export const InvestigatorPicker: React.FC<InvestigatorPickerProps> = ({
  campaign,
  instances,
  catalog,
  isLoading,
  apiError,
  selectedInstanceId,
  busyKey,
  actionError,
  onPick,
  onImport,
  onCreateNew,
  onBack,
  onRetry,
  inUseIds = [],
  myCharacterId = null,
}) => {
  const [showCatalog, setShowCatalog] = useState(false);

  const playableInstances = instances.filter((i) => !i.isNpc);

  const renderCard = (
    char: CharacterSheetState,
    key: string,
    opts: {
      selected: boolean;
      busy: boolean;
      footer: React.ReactNode;
      badge?: React.ReactNode;
      disabled?: boolean;
      onActivate: () => void;
    }
  ) => {
    const charId = char.id ?? '';
    const fullName = getFullName(char.identity.firstName, char.identity.lastName);
    const initials = getInitials(char.identity.firstName, char.identity.lastName);
    const derived = calculateDerivedMaximums(char.attributes);
    return (
      <div
        key={key}
        role="button"
        tabIndex={0}
        aria-busy={opts.busy}
        onClick={() => {
          if (busyKey !== null || opts.disabled) return;
          opts.onActivate();
        }}
        onKeyDown={(event) => {
          if (
            event.target === event.currentTarget &&
            (event.key === 'Enter' || event.key === ' ') &&
            busyKey === null &&
            !opts.disabled
          ) {
            event.preventDefault();
            opts.onActivate();
          }
        }}
        className={`group relative flex min-h-[220px] cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-argus-700 ${
          opts.selected
            ? 'border-brass-500 ring-2 ring-brass-500/40'
            : 'border-parchment-300 hover:border-argus-700/60'
        } ${busyKey !== null ? 'cursor-wait opacity-90' : ''} ${opts.disabled ? 'cursor-not-allowed opacity-70 saturate-50' : ''}`}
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
                  {opts.badge ?? 'Investigador'}
                </span>
                {opts.disabled ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-white">
                    Em uso
                  </span>
                ) : opts.selected ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-brass-500 px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-argus-950">
                    <UserCheck className="h-3 w-3" />
                    Seu investigador
                  </span>
                ) : null}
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
          {opts.footer}
          {charId && opts.busy && (
            <Loader2 className="h-4 w-4 animate-spin text-brass-600" />
          )}
        </div>
      </div>
    );
  };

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
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="mb-6">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-brass-600">
            Dossiês de Campanha • Expresso Argus
          </p>
          <h2 className="mt-1 font-editorial text-3xl font-semibold tracking-tight text-stone-900">
            Escolha seu Investigador
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            Use um investigador já vinculado a esta campanha, crie um novo no
            mesmo fluxo ou importe uma cópia de um personagem do catálogo. A
            cópia da campanha guarda HP, estresse, sanidade, itens e anotações
            separados do catálogo e de outras mesas.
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
              Não foi possível acessar os arquivos da Agência. Verifique sua conexão e tente novamente.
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

        {/* Investigadores já vinculados à campanha */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          <button
            type="button"
            disabled={busyKey !== null}
            onClick={onCreateNew}
            className="group flex min-h-[220px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-brass-400/70 bg-parchment-50/80 p-6 text-center transition hover:border-argus-700 hover:bg-white hover:shadow-md focus:outline-none focus:ring-2 focus:ring-argus-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-argus-900 text-brass-400 shadow-sm transition group-hover:scale-105">
              <Plus className="h-6 w-6" />
            </div>
            <span className="font-editorial text-lg font-semibold text-stone-900">
              + Novo Investigador
            </span>
            <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-stone-600">
              Cria um investigador novo direto nesta campanha, pelo fluxo guiado
              de 5 etapas.
            </p>
          </button>

          {isLoading && playableInstances.length === 0 && (
            <div className="flex min-h-[220px] items-center justify-center rounded-2xl border border-parchment-300 bg-white p-6 text-stone-500">
              <div className="flex items-center gap-2.5 text-sm">
                <Loader2 className="h-5 w-5 animate-spin text-argus-700" />
                Carregando investigadores da campanha...
              </div>
            </div>
          )}

          {playableInstances.map((instance) => {
            const key = `pick:${instance.id}`;
            const isBusy = busyKey === key || busyKey === '__create__';
            const selected = Boolean(
              (selectedInstanceId && instance.id === selectedInstanceId) ||
                (myCharacterId && instance.id === myCharacterId)
            );
            const inUse = Boolean(instance.id && inUseIds.includes(instance.id));
            return renderCard(instance, instance.id ?? key, {
              selected,
              busy: isBusy,
              disabled: inUse,
              badge: 'Investigador desta campanha',
              footer: (
                <span className="truncate">
                  {inUse
                    ? 'Em uso por outro jogador nesta campanha'
                    : isBusy
                      ? 'Entrando na mesa...'
                      : selected
                        ? 'Seu investigador atual'
                        : 'Entrar na mesa com este investigador'}
                </span>
              ),
              onActivate: () => {
                if (!isBusy && !inUse) void onPick(instance);
              },
            });
          })}
        </div>

        {!isLoading && playableInstances.length === 0 && (
          <p className="mt-3 text-xs text-stone-500">
            Nenhum investigador vinculado ainda. Crie um novo ou importe do
            catálogo abaixo.
          </p>
        )}

        {/* Importar do catálogo */}
        <section className="mt-8 rounded-2xl border border-parchment-300 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-argus-900 text-brass-400">
                <Import className="h-4 w-4" />
              </div>
              <div>
                <h3 className="font-editorial text-lg font-semibold text-stone-900">
                  Importar do catálogo
                </h3>
                <p className="text-[11px] text-stone-500">
                  Cria uma cópia própria para esta campanha. O personagem original
                  do catálogo não é alterado.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowCatalog((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-parchment-300 bg-parchment-50 px-3 py-1.5 text-xs font-semibold text-stone-700 transition hover:bg-parchment-100"
            >
              <Copy className="h-3.5 w-3.5 text-brass-600" />
              {showCatalog ? 'Ocultar catálogo' : `Importar do catálogo (${catalog.length})`}
            </button>
          </div>

          {showCatalog && (
            <div className="mt-4">
              {catalog.length === 0 ? (
                <div className="rounded-xl border border-dashed border-parchment-300 bg-parchment-50/70 px-4 py-6 text-center text-xs text-stone-500">
                  Nenhum personagem no catálogo ainda. Crie personagens na área{' '}
                  <strong className="text-stone-700">Personagens</strong> do menu
                  inicial para importá-los depois.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {catalog.map((cat) => {
                    const catId = cat.id ?? '';
                    const key = `import:${catId}`;
                    const isBusy = busyKey === key;
                    const isDraft = isLocalDraftId(catId);
                    return renderCard(cat, `catalog-${catId}`, {
                      selected: false,
                      busy: isBusy,
                      badge: isDraft ? 'Rascunho local' : 'Catálogo',
                      footer: (
                        <span className="truncate">
                          {isBusy
                            ? 'Importando cópia...'
                            : 'Importar para a campanha (cópia)'}
                        </span>
                      ),
                      onActivate: () => {
                        if (!isBusy) void onImport(cat);
                      },
                    });
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
