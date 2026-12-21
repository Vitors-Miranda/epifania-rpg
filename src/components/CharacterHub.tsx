import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Database,
  FolderOpen,
  Heart,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { campaignConfig } from '../config/campaignConfig';
import type { CampaignRole } from '../types/campaign';
import type { CharacterSheetState } from '../types/character';
import {
  calculateDerivedMaximums,
  getFullName,
  getInitials,
} from '../utils/yzeCalculations';

interface CharacterHubProps {
  characters: CharacterSheetState[];
  isLoading: boolean;
  apiError: string | null;
  campaignName?: string;
  campaignCode?: string;
  memberRole?: CampaignRole | null;
  /** Mostra filtro Investigadores / NPCs e o botão "+ Novo NPC / Criatura". */
  showNpcFilter?: boolean;
  onCreateNpc?: () => void;
  /** Embutido no MasterWorkspace (sem cabeçalho/tela cheia próprios). */
  embedded?: boolean;
  onReturnToLobby?: () => void;
  onRetryConnection: () => void;
  onSelectCharacter: (character: CharacterSheetState) => void;
  onStartOnboarding: () => void;
  onDeleteCharacter: (id: string) => Promise<void>;
}

export const CharacterHub: React.FC<CharacterHubProps> = ({
  characters,
  isLoading,
  apiError,
  campaignName,
  campaignCode,
  memberRole,
  embedded = false,
  showNpcFilter = false,
  onCreateNpc,
  onReturnToLobby,
  onRetryConnection,
  onSelectCharacter,
  onStartOnboarding,
  onDeleteCharacter,
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [npcFilter, setNpcFilter] = useState<'all' | 'playable' | 'npc'>('all');

  const npcCount = characters.filter((c) => c.isNpc).length;
  const playableCount = characters.length - npcCount;
  const visibleCharacters = !showNpcFilter
    ? characters
    : npcFilter === 'npc'
      ? characters.filter((c) => c.isNpc)
      : npcFilter === 'playable'
        ? characters.filter((c) => !c.isNpc)
        : characters;

  const handleConfirmDelete = async (
    e: React.MouseEvent,
    id: string
  ): Promise<void> => {
    e.stopPropagation();
    setDeletingId(id);
    try {
      await onDeleteCharacter(id);
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  };

  return (
    <div
      className={
        embedded
          ? 'min-h-0 flex-1 overflow-y-auto bg-parchment-100 text-stone-900'
          : 'min-h-screen bg-parchment-100 text-stone-900'
      }
    >
      {/* Barra superior editorial da Agência */}
      {!embedded && (
      <header className="border-b border-parchment-300 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            {onReturnToLobby && (
              <button
                type="button"
                onClick={onReturnToLobby}
                className="inline-flex items-center gap-1.5 rounded-xl border border-parchment-300 bg-parchment-50 px-3 py-1.5 text-xs font-semibold text-stone-700 transition hover:bg-parchment-200"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Voltar ao Lobby
              </button>
            )}
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-argus-900 font-editorial text-lg font-bold text-brass-400 shadow-sm">
              EA
            </div>
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-brass-600">
                {campaignName
                  ? `${campaignName}${campaignCode ? ` • ${campaignCode}` : ''}`
                  : `${campaignConfig.SETTING_NAME} • ${campaignConfig.ERA}`}
              </p>
              <h1 className="font-editorial text-xl font-semibold text-stone-900">
                Arquivo Confidencial da Agência Argus
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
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
      )}

      <main className="mx-auto max-w-6xl px-6 py-6">
        <div className="mb-6">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-brass-600">
            {campaignName ? 'Personagens da Campanha • Expresso Argus' : 'Dossiês de Campo • Expresso Argus'}
          </p>
          <h2 className="mt-1 font-editorial text-3xl font-semibold tracking-tight text-stone-900">
            {campaignName ? 'Investigadores da Campanha' : 'Seleção de Investigadores'}
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            {memberRole === 'PLAYER'
              ? 'Escolha um dossiê existente ou crie um novo investigador para vincular ao seu slot e entrar diretamente no Mapa Tático.'
              : campaignName
                ? 'Abra um investigador para editar a ficha de mesa ou crie um novo no mesmo fluxo guiado. As alterações ficam salvas nesta campanha (cópia por snapshot).'
                : 'Abra um dossiê salvo no banco local para ir direto à Ficha de Mesa ou crie um novo investigador abaixo.'}
          </p>
        </div>

        {/* Alerta caso a API/PostgreSQL ainda não tenha sido iniciada */}
        {apiError && (
          <div className="mb-6 rounded-2xl border border-amber-300 bg-amber-50/90 p-4 text-amber-950 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <div className="space-y-1 text-xs">
                  <p className="text-sm font-semibold">
                    Não foi possível conectar à API local ({apiError})
                  </p>
                  <p className="text-amber-900">
                    Para persistir personagens no PostgreSQL local, suba o banco e o servidor backend:
                  </p>
                  <pre className="mt-2 overflow-x-auto rounded-lg bg-amber-950/90 px-3 py-2 font-mono text-[11px] text-amber-100">
                    docker compose up -d && npm --prefix server run db:setup && npm --prefix server run dev
                  </pre>
                </div>
              </div>
              <button
                type="button"
                onClick={onRetryConnection}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Tentar novamente
              </button>
            </div>
          </div>
        )}

        {/* Filtro de NPCs + criação de NPC (visão do Mestre) */}
        {showNpcFilter && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-parchment-300 bg-white px-4 py-3 shadow-sm">
            <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filtro de personagens">
              {(
                [
                  ['all', `Todos (${characters.length})`],
                  ['playable', `Investigadores (${playableCount})`],
                  ['npc', `NPCs / Criaturas (${npcCount})`],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={npcFilter === value}
                  onClick={() => setNpcFilter(value)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    npcFilter === value
                      ? 'border-argus-900 bg-argus-900 text-parchment-50'
                      : 'border-parchment-300 bg-parchment-50 text-stone-700 hover:bg-parchment-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {onCreateNpc && (
              <button
                type="button"
                onClick={onCreateNpc}
                className="inline-flex items-center gap-1.5 rounded-xl border border-argus-900/20 bg-argus-900 px-3.5 py-2 text-xs font-semibold text-parchment-50 shadow-sm transition hover:bg-argus-800"
              >
                <Plus className="h-4 w-4 text-brass-400" />
                Novo NPC / Criatura
              </button>
            )}
          </div>
        )}

        {/* Grade de Dossiês + Card de Novo Investigador */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {/* Card em destaque: + Criar Novo Investigador */}
          <button
            type="button"
            onClick={onStartOnboarding}
            className="group flex min-h-[250px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-brass-400/70 bg-parchment-50/80 p-6 text-center transition hover:border-argus-700 hover:bg-white hover:shadow-md"
          >
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-argus-900 text-brass-400 shadow-sm transition group-hover:scale-105">
              <Plus className="h-7 w-7" />
            </div>
            <span className="font-editorial text-xl font-semibold text-stone-900">
              + Criar Novo Investigador
            </span>
            <p className="mt-2 max-w-xs text-xs leading-relaxed text-stone-600">
              Criação guiada em 5 etapas: Identificação, 14 pts de Atributos, até 10 pts de Perícias, Especialidades/Dons e Equipamento Inicial.
            </p>
          </button>

          {isLoading ? (
            <div className="flex min-h-[250px] items-center justify-center rounded-2xl border border-parchment-300 bg-white p-6 text-stone-500">
              <div className="flex items-center gap-2.5 text-sm">
                <Loader2 className="h-5 w-5 animate-spin text-argus-700" />
                <span>Consultando arquivos no PostgreSQL...</span>
              </div>
            </div>
          ) : (
            visibleCharacters.map((char) => {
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
              const isConfirming = confirmDeleteId === charId;
              const isDeleting = deletingId === charId;

              return (
                <div
                  key={charId || fullName}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectCharacter(char)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectCharacter(char);
                    }
                  }}
                  className={`group relative flex min-h-[250px] cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-argus-700/60 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-argus-700 ${
                    char.isNpc ? 'border-rose-300' : 'border-parchment-300'
                  }`}
                >
                  {/* Cabeçalho escuro estilo dossiê Argus */}
                  <div className="flex items-center gap-3.5 bg-argus-900 px-5 py-4 text-parchment-50">
                    {char.identity.portraitUrl ? (
                      <img
                        src={char.identity.portraitUrl}
                        alt={fullName}
                        className={`h-14 w-14 shrink-0 rounded-xl border border-brass-400/50 object-cover ${
                          char.identity.portraitFilter === 'bw'
                            ? 'grayscale contrast-125'
                            : 'sepia-[0.75] contrast-110'
                        }`}
                      />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-brass-400/40 bg-argus-800 font-editorial text-xl font-bold text-brass-400">
                        {initials}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-brass-400">
                          {char.isNpc ? 'NPC • não jogável' : `Chave: ${char.keyAttribute}`}
                        </span>
                        {char.isNpc ? (
                          <span className="rounded-full border border-rose-400/50 bg-rose-500/20 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-rose-200">
                            NPC
                          </span>
                        ) : (
                          <span className="font-mono text-[10px] text-parchment-300/80">
                            ${char.moneyBalance}
                          </span>
                        )}
                      </div>
                      <h3 className="truncate font-editorial text-lg font-semibold text-white">
                        {fullName}
                      </h3>
                      <p className="truncate text-xs text-parchment-200/85">
                        {char.identity.archetype || 'Investigador de Campo'}
                      </p>
                    </div>
                  </div>

                  {/* Corpo do card: Atributos & Estado */}
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="grid grid-cols-4 gap-2">
                        {(['FOR', 'AGI', 'INT', 'PRE'] as const).map((attr) => (
                          <div
                            key={attr}
                            className={`rounded-lg border px-2 py-1.5 text-center ${
                              char.keyAttribute === attr
                                ? 'border-brass-400 bg-brass-400/10'
                                : 'border-parchment-200 bg-parchment-50'
                            }`}
                          >
                            <p className="font-mono text-[10px] font-semibold text-stone-500">
                              {attr}
                            </p>
                            <p className="font-mono text-base font-bold text-stone-900">
                              {char.attributes[attr]}
                            </p>
                          </div>
                        ))}
                      </div>

                      <div className="mt-3 flex items-center justify-between rounded-lg bg-parchment-50 px-3 py-1.5 font-mono text-[11px] text-stone-600">
                        <span className="inline-flex items-center gap-1">
                          <Heart className="h-3.5 w-3.5 text-rose-600" />
                          Vida {char.current.health}/{derived.maxHealth}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <ShieldAlert className="h-3.5 w-3.5 text-sky-700" />
                          San {char.current.sanity}/{derived.maxSanity}
                        </span>
                        <span>Estresse {char.current.stress}/6</span>
                      </div>
                    </div>

                    {/* Rodapé de ações */}
                    <div className="mt-4 flex items-center justify-between border-t border-parchment-200 pt-3">
                      {isConfirming ? (
                        <div
                          className="flex w-full items-center justify-between gap-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="text-xs font-medium text-rose-700">
                            Excluir dossiê?
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteId(null);
                              }}
                              className="rounded-lg border border-parchment-300 px-2.5 py-1 text-[11px] font-medium text-stone-600 hover:bg-parchment-100"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={(e) => handleConfirmDelete(e, charId)}
                              className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                            >
                              {isDeleting ? 'Excluindo...' : 'Confirmar'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-argus-800 group-hover:text-argus-900">
                            <FolderOpen className="h-3.5 w-3.5 text-brass-600" />
                            Abrir Ficha de Mesa
                          </span>
                          {charId && (
                            <button
                              type="button"
                              title="Excluir investigador"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteId(charId);
                              }}
                              className="rounded-lg p-1.5 text-stone-400 transition hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </main>
    </div>
  );
};
