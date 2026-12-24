import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CloudFog,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LockOpen,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { MasterScenesController } from './useMasterScenes';
import type { SceneMusicMode } from '../../types/scene';
import { DeskSlide } from '../motion/MotionPrimitives';
import { SkeletonGroup, SkeletonImage } from '../ui/Skeleton';
import { SceneRowSkeleton } from '../ui/LoadingSkeletons';

interface MasterSceneDrawerProps {
  controller: MasterScenesController;
  tab: 'scenes' | 'tokens';
  onChangeTab: (tab: 'scenes' | 'tokens') => void;
  onClose: () => void;
}

const MUSIC_MODE_LABEL: Record<SceneMusicMode, string> = {
  KEEP: 'Manter música atual',
  DEFAULT: 'Música padrão do sistema',
  TRACK: 'Faixa específica',
  NONE: 'Silêncio',
};

const inputClass =
  'w-full rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 text-[11px] text-zinc-100 placeholder:text-zinc-600 focus:border-brass-400/50 focus:outline-none';

const iconButton =
  'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-zinc-300 transition hover:border-brass-400/50 hover:text-white disabled:cursor-not-allowed disabled:opacity-40';

export const MasterSceneDrawer: React.FC<MasterSceneDrawerProps> = ({
  controller,
  tab,
  onChangeTab,
  onClose,
}) => {
  const {
    scenes,
    activeSceneId,
    editingSceneId,
    isBusy,
    tracks,
    campaignChars,
    tokens,
    selectScene,
    activateScene,
    createScene,
    duplicateScene,
    deleteScene,
    updateSceneMeta,
    resetFog,
    addCharacterToken,
    summonParty,
    updateToken,
    removeToken,
  } = controller;

  const editingScene = useMemo(
    () => scenes.find((s) => s.id === editingSceneId) ?? null,
    [scenes, editingSceneId]
  );

  const [titleDraft, setTitleDraft] = useState('');
  const [groupDraft, setGroupDraft] = useState('');
  useEffect(() => {
    setTitleDraft(editingScene?.title ?? '');
    setGroupDraft(editingScene?.groupName ?? '');
  }, [editingScene?.id, editingScene?.title, editingScene?.groupName]);

  const [newTitle, setNewTitle] = useState('');
  const [newGroup, setNewGroup] = useState('');
  const [newFullFog, setNewFullFog] = useState(false);
  const [newFromCurrent, setNewFromCurrent] = useState(true);

  const players = campaignChars.filter((c) => !c.isNpc);
  const npcs = campaignChars.filter((c) => c.isNpc);

  const labelOf = (c: (typeof campaignChars)[number]) =>
    [c.identity.firstName, c.identity.lastName].filter(Boolean).join(' ').trim() ||
    c.identity.archetype ||
    'Sem nome';

  return (
    <DeskSlide
      direction="right"
      distance={24}
      duration={0.24}
      className="pointer-events-auto fixed bottom-24 right-3 top-20 z-40 flex w-[340px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-xl border border-white/10 bg-[#0e1210]/95 text-zinc-100 shadow-2xl backdrop-blur-md"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <aside
        aria-label="Cenas e Tokens do Mapa"
        className="flex h-full min-h-0 flex-col"
      >
      <header className="flex items-center justify-between border-b border-white/10 px-3.5 py-3">
        <div className="min-w-0">
          <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.2em] text-brass-400/85">
            Preparação em bastidores
          </p>
          <h3 className="truncate font-editorial text-base font-semibold text-white">
            {tab === 'scenes' ? 'Cenas do Mapa' : 'Gaveta de Tokens'}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar painel"
          className={iconButton}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </header>

      <div className="flex items-center gap-1 border-b border-white/10 px-3 py-2">
        {(
          [
            ['scenes', 'Cenas'],
            ['tokens', 'Tokens'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => onChangeTab(id)}
            className={`flex-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition ${
              tab === id
                ? 'bg-brass-500/20 text-brass-200 ring-1 ring-brass-400/40'
                : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
            }`}
          >
            {label}
          </button>
        ))}
        {isBusy && (
          <Loader2 className="ml-1 h-3.5 w-3.5 animate-spin text-brass-400" />
        )}
      </div>

      {tab === 'scenes' ? (
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
          {/* Nova cena */}
          <section className="rounded-lg border border-white/10 bg-white/[0.02] p-2.5">
            <p className="mb-2 font-mono text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
              Nova cena
            </p>
            <div className="space-y-1.5">
              <input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Título (ex.: Salão Principal)"
                className={inputClass}
              />
              <input
                value={newGroup}
                onChange={(e) => setNewGroup(e.target.value)}
                placeholder="Grupo (ex.: Mansão, Ato I)"
                className={inputClass}
              />
              <label className="flex items-center gap-2 text-[11px] text-zinc-300">
                <input
                  type="checkbox"
                  checked={newFullFog}
                  onChange={(e) => setNewFullFog(e.target.checked)}
                  className="accent-brass-400"
                />
                Nascer com Fog 100% coberto
              </label>
              <label className="flex items-center gap-2 text-[11px] text-zinc-300">
                <input
                  type="checkbox"
                  checked={newFromCurrent}
                  onChange={(e) => setNewFromCurrent(e.target.checked)}
                  className="accent-brass-400"
                />
                Copiar mapa/grid/desenhos da cena atual
              </label>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  void createScene({
                    title: newTitle,
                    groupName: newGroup,
                    startsWithFullFog: newFullFog,
                    includeCurrentMap: newFromCurrent,
                  }).then(() => {
                    setNewTitle('');
                    setNewGroup('');
                    setNewFullFog(false);
                  });
                }}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-brass-400/40 bg-brass-500/15 px-3 py-1.5 text-[11px] font-semibold text-brass-200 transition hover:bg-brass-500/25 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" /> Criar cena
              </button>
            </div>
          </section>

          {/* Lista de cenas */}
          <section className="space-y-1.5">
            {isBusy && scenes.length === 0 ? (
              <SkeletonGroup label="Carregando cenas..." className="space-y-1.5">
                {Array.from({ length: 3 }).map((_, i) => (
                  <SceneRowSkeleton key={i} />
                ))}
              </SkeletonGroup>
            ) : (
              <>
            {scenes.length === 0 && (
              <p className="text-[11px] text-zinc-500">Nenhuma cena ainda.</p>
            )}
            {scenes.map((scene) => {
              const isEditing = scene.id === editingSceneId;
              const isActive = scene.id === activeSceneId;
              return (
                <div
                  key={scene.id}
                  className={`rounded-lg border p-2 transition ${
                    isEditing
                      ? 'border-brass-400/50 bg-brass-500/[0.08]'
                      : 'border-white/10 bg-white/[0.02] hover:border-white/20'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void selectScene(scene.id)}
                    className="flex w-full items-center gap-2 text-left"
                    title="Inspecionar/editar esta cena (não muda a visão dos jogadores)"
                  >
                    <span className="flex h-10 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md border border-white/10 bg-black/40">
                      {scene.thumbnailUrl ? (
                        <SkeletonImage
                          src={scene.thumbnailUrl}
                          alt=""
                          wrapperClassName="h-full w-full"
                          imgClassName="h-full w-full object-cover"
                          fallback={<CloudFog className="h-4 w-4 text-zinc-600" />}
                        />
                      ) : (
                        <CloudFog className="h-4 w-4 text-zinc-600" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-semibold text-zinc-100">
                          {scene.title}
                        </span>
                        {isActive && (
                          <span className="shrink-0 rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase tracking-wider text-emerald-300">
                            Ao vivo
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 block truncate font-mono text-[9px] uppercase tracking-wider text-zinc-500">
                        {scene.groupName || 'Sem grupo'} • {scene.tokenCount}{' '}
                        tokens
                      </span>
                    </span>
                  </button>
                  <div className="mt-2 flex items-center gap-1">
                    <button
                      type="button"
                      disabled={isBusy || isActive}
                      onClick={() => void activateScene(scene.id)}
                      title={
                        isActive
                          ? 'Já está ao vivo para os jogadores'
                          : 'Ativar para a mesa (troca ao vivo para os jogadores)'
                      }
                      className={`${iconButton} ${!isActive ? 'border-emerald-500/30 text-emerald-300 hover:border-emerald-400/60' : ''}`}
                    >
                      <Play className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void duplicateScene(scene.id)}
                      title="Duplicar cena inteira (mapa, fog, desenhos e tokens)"
                      className={iconButton}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void resetFog(scene.id, 'cover')}
                      title="Cobrir todo o Fog desta cena"
                      className={iconButton}
                    >
                      <CloudFog className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void resetFog(scene.id, 'reveal')}
                      title="Revelar todo o Fog desta cena"
                      className={iconButton}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy || scenes.length <= 1}
                      onClick={() => {
                        if (
                          window.confirm(
                            `Excluir a cena "${scene.title}"? Os tokens dela também serão removidos (fichas não são apagadas).`
                          )
                        ) {
                          void deleteScene(scene.id);
                        }
                      }}
                      title="Excluir cena"
                      className={`${iconButton} ml-auto hover:border-rose-400/60 hover:text-rose-300`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
              </>
            )}
          </section>

          {/* Ajustes da cena em edição */}
          {editingScene && (
            <section className="rounded-lg border border-white/10 bg-white/[0.02] p-2.5">
              <p className="mb-2 font-mono text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
                Ajustes da cena em edição
              </p>
              <div className="space-y-2">
                <input
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onBlur={() => {
                    const value = titleDraft.trim();
                    if (value && value !== editingScene.title) {
                      void updateSceneMeta(editingScene.id, { title: value });
                    }
                  }}
                  placeholder="Título"
                  className={inputClass}
                />
                <input
                  value={groupDraft}
                  onChange={(e) => setGroupDraft(e.target.value)}
                  onBlur={() => {
                    const value = groupDraft.trim();
                    if (value !== (editingScene.groupName ?? '')) {
                      void updateSceneMeta(editingScene.id, {
                        groupName: value || null,
                      });
                    }
                  }}
                  placeholder="Grupo (ex.: Ato I, Mansão)"
                  className={inputClass}
                />
                <label className="flex items-center gap-2 text-[11px] text-zinc-300">
                  <input
                    type="checkbox"
                    checked={editingScene.startsWithFullFog}
                    onChange={(e) =>
                      void updateSceneMeta(editingScene.id, {
                        startsWithFullFog: e.target.checked,
                      })
                    }
                    className="accent-brass-400"
                  />
                  Fog 100% coberto ao iniciar
                </label>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Música ao ativar
                  <select
                    value={editingScene.defaultMusicMode}
                    onChange={(e) =>
                      void updateSceneMeta(editingScene.id, {
                        defaultMusicMode: e.target.value,
                        ...(e.target.value === 'TRACK'
                          ? {}
                          : { defaultTrackId: null }),
                      })
                    }
                    className={`${inputClass} mt-1`}
                  >
                    {(Object.keys(MUSIC_MODE_LABEL) as SceneMusicMode[]).map(
                      (mode) => (
                        <option key={mode} value={mode} className="bg-zinc-900">
                          {MUSIC_MODE_LABEL[mode]}
                        </option>
                      )
                    )}
                  </select>
                </label>
                {editingScene.defaultMusicMode === 'TRACK' && (
                  <select
                    value={editingScene.defaultTrackId ?? ''}
                    onChange={(e) =>
                      void updateSceneMeta(editingScene.id, {
                        defaultTrackId: e.target.value || null,
                      })
                    }
                    className={inputClass}
                    aria-label="Faixa padrão da cena"
                  >
                    <option value="" className="bg-zinc-900">
                      Selecione uma faixa…
                    </option>
                    {tracks.map((track) => (
                      <option
                        key={track.id}
                        value={track.id}
                        className="bg-zinc-900"
                      >
                        {track.title}
                      </option>
                    ))}
                  </select>
                )}
                <p className="text-[10px] leading-snug text-zinc-500">
                  Editar uma cena não muda a visão dos jogadores até você clicar
                  em <span className="text-emerald-300">Ativar</span>.
                </p>
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
          <button
            type="button"
            onClick={() => void summonParty()}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-[11px] font-semibold text-emerald-200 transition hover:bg-emerald-500/20"
          >
            <Users className="h-3.5 w-3.5" /> Trazer Grupo para o centro da
            câmera
          </button>

          <section className="rounded-lg border border-white/10 bg-white/[0.02] p-2.5">
            <p className="mb-2 font-mono text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
              Investigadores jogáveis
            </p>
            <div className="flex flex-wrap gap-1.5">
              {players.length === 0 && (
                <p className="text-[11px] text-zinc-500">
                  Nenhum investigador na campanha.
                </p>
              )}
              {players.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => void addCharacterToken(c)}
                  title="Adicionar token no centro da câmera"
                  className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-white/10 bg-black/30 px-2 py-1 text-[11px] text-zinc-200 transition hover:border-brass-400/50 hover:text-white"
                >
                  <Plus className="h-3 w-3 shrink-0 text-brass-400" />
                  <span className="truncate">{labelOf(c)}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-lg border border-white/10 bg-white/[0.02] p-2.5">
            <p className="mb-2 font-mono text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
              NPCs e criaturas
            </p>
            <div className="flex flex-wrap gap-1.5">
              {npcs.length === 0 && (
                <p className="text-[11px] text-zinc-500">
                  Cadastre NPCs na aba de fichas da campanha.
                </p>
              )}
              {npcs.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => void addCharacterToken(c)}
                  title="Adicionar nova instância numerada (ex.: Cultista 1, Cultista 2)"
                  className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-white/10 bg-black/30 px-2 py-1 text-[11px] text-zinc-200 transition hover:border-brass-400/50 hover:text-white"
                >
                  <Plus className="h-3 w-3 shrink-0 text-brass-400" />
                  <span className="truncate">{labelOf(c)}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-1.5">
            <p className="font-mono text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
              Tokens nesta cena ({tokens.length})
            </p>
            {tokens.length === 0 && (
              <p className="text-[11px] text-zinc-500">
                Nenhum token na cena. Use “Trazer Grupo” ou adicione fichas
                acima.
              </p>
            )}
            {tokens.map((token) => (
              <div
                key={token.id}
                className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.02] px-2 py-1.5"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-md border border-white/10 bg-black/40">
                  {token.imageUrl ? (
                    <SkeletonImage
                      src={token.imageUrl}
                      alt=""
                      wrapperClassName="h-full w-full"
                      imgClassName="h-full w-full object-cover"
                      fallback={<Users className="h-3.5 w-3.5 text-zinc-500" />}
                    />
                  ) : (
                    <Users className="h-3.5 w-3.5 text-zinc-500" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[11px] font-semibold text-zinc-100">
                    {token.name}
                  </span>
                  <span className="font-mono text-[8px] uppercase tracking-wider text-zinc-500">
                    {token.kind ?? 'NPC'}
                    {token.isHidden ? ' • oculto' : ''}
                    {token.isLocked ? ' • travado' : ''}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updateToken(token.id, { isHidden: !token.isHidden })
                  }
                  title={
                    token.isHidden
                      ? 'Mostrar token para os jogadores'
                      : 'Ocultar token dos jogadores'
                  }
                  className={iconButton}
                >
                  {token.isHidden ? (
                    <EyeOff className="h-3.5 w-3.5 text-rose-300" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateToken(token.id, { isLocked: !token.isLocked })
                  }
                  title={
                    token.isLocked
                      ? 'Destravar arraste do token'
                      : 'Travar token (evita arraste acidental)'
                  }
                  className={iconButton}
                >
                  {token.isLocked ? (
                    <Lock className="h-3.5 w-3.5 text-brass-300" />
                  ) : (
                    <LockOpen className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => removeToken(token.id)}
                  title="Remover token da cena (a ficha é preservada)"
                  className={`${iconButton} hover:border-rose-400/60 hover:text-rose-300`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <p className="flex items-center gap-1 pt-1 text-[10px] text-zinc-500">
              <Check className="h-3 w-3 shrink-0 text-emerald-400" />
              Remover um token nunca apaga a ficha do personagem.
            </p>
          </section>
        </div>
      )}
      </aside>
    </DeskSlide>
  );
};
