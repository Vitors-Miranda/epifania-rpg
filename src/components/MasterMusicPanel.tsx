import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Disc3,
  Loader2,
  Music2,
  Pencil,
  Play,
  Trash2,
  Upload,
  VolumeX,
  X,
} from 'lucide-react';
import {
  deleteMusicTrack,
  fetchMusicTracks,
  reorderMusicTracks,
  updateAudioState,
  updateMusicTrack,
  uploadMusicTracks,
  type MusicUploadMeta,
} from '../services/api';
import {
  formatDuration,
  MUSIC_CATEGORY_LABELS,
  MUSIC_CATEGORY_ORDER,
  type MusicCategory,
  type MusicTrackInfo,
} from '../types/audio';
import { useHudSound } from '../sound/SoundProvider';
import { SoftScaleIn, StaggerItem } from './motion/MotionPrimitives';
import { SkeletonGroup } from './ui/Skeleton';
import { MusicRowSkeleton } from './ui/LoadingSkeletons';

interface MasterMusicPanelProps {
  /** Embutido no painel /mestre (sem moldura de modal). */
  embedded?: boolean;
  onClose?: () => void;
}

type FilterId = 'ALL' | MusicCategory;

const FILTERS: Array<{ id: FilterId; label: string }> = [
  { id: 'ALL', label: 'Todas' },
  ...MUSIC_CATEGORY_ORDER.map((category) => ({
    id: category as FilterId,
    label:
      category === 'OTHER' ? 'Outras' : MUSIC_CATEGORY_LABELS[category],
  })),
];

const CATEGORY_STYLE: Record<
  MusicCategory,
  { gradient: string; icon: React.ComponentType<{ className?: string }> }
> = {
  THEME: {
    gradient: 'from-[#8a6330] via-[#4a3319] to-[#14100b]',
    icon: Disc3,
  },
  INVESTIGATION: {
    gradient: 'from-[#2f6b5e] via-[#183a33] to-[#0b1311]',
    icon: Music2,
  },
  TENSION: {
    gradient: 'from-[#9a6420] via-[#4f2f12] to-[#120c08]',
    icon: Music2,
  },
  COMBAT: {
    gradient: 'from-[#8a2b27] via-[#4a1512] to-[#120808]',
    icon: Music2,
  },
  OTHER: {
    gradient: 'from-[#5b4a7a] via-[#2e2540] to-[#0f0c14]',
    icon: Music2,
  },
};

function stripExtension(name: string): string {
  return name.replace(/\.[^.]+$/, '').trim() || 'Faixa sem título';
}

function readAudioDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    let settled = false;
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    const done = (value: number | null) => {
      if (settled) return;
      settled = true;
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
      resolve(value);
    };
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      const d = audio.duration;
      done(Number.isFinite(d) && d > 0 ? Math.round(d) : null);
    };
    audio.onerror = () => done(null);
    window.setTimeout(() => done(null), 4000);
    audio.src = url;
  });
}

/**
 * Interface exclusiva do Mestre: seleção e organização das músicas da mesa.
 * Container escuro minimalista inspirado em player: cabeçalho "Tocando agora",
 * opções fixas (Silêncio / Padrão do Sistema), lista organizável, upload
 * múltiplo com duração automática e volume da mesa com debounce.
 */
export const MasterMusicPanel: React.FC<MasterMusicPanelProps> = ({
  embedded = false,
  onClose,
}) => {
  const {
    systemAudio,
    nowPlayingLabel,
    refreshAudioState,
  } = useHudSound();

  const [tracks, setTracks] = useState<MusicTrackInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterId>('ALL');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<MusicCategory>('THEME');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);

  const [volumeLocal, setVolumeLocal] = useState<number>(
    systemAudio.tableVolume
  );
  const volumeTimerRef = useRef<number | null>(null);
  const volumeInitRef = useRef(false);

  const loadTracks = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchMusicTracks();
      setTracks(list);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar músicas.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTracks();
  }, [loadTracks]);

  // Sincroniza o slider da mesa apenas quando o valor remoto mudar.
  useEffect(() => {
    if (volumeTimerRef.current !== null) return;
    setVolumeLocal(systemAudio.tableVolume);
    volumeInitRef.current = true;
  }, [systemAudio.tableVolume]);

  useEffect(
    () => () => {
      if (volumeTimerRef.current !== null) {
        window.clearTimeout(volumeTimerRef.current);
      }
    },
    []
  );

  const applyState = useCallback(
    async (
      patch: {
        activeMode?: 'DEFAULT' | 'TRACK' | 'NONE';
        activeTrackId?: string | null;
        tableVolume?: number;
      },
      busyKey?: string
    ) => {
      if (busyKey) setBusy(busyKey);
      setError(null);
      try {
        await updateAudioState(patch);
        await refreshAudioState();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Falha ao alterar a música da mesa.'
        );
      } finally {
        if (busyKey) setBusy(null);
      }
    },
    [refreshAudioState]
  );

  const handleVolumeChange = (value: number) => {
    const next = Math.max(0, Math.min(1, value));
    setVolumeLocal(next);
    if (volumeTimerRef.current !== null) {
      window.clearTimeout(volumeTimerRef.current);
    }
    volumeTimerRef.current = window.setTimeout(() => {
      volumeTimerRef.current = null;
      void applyState({ tableVolume: next }, 'table-volume');
    }, 260);
  };

  const handleUpload = async (fileList: FileList | null) => {
    const files = Array.from(fileList ?? []);
    if (files.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      const durations = await Promise.all(files.map((f) => readAudioDuration(f)));
      const defaultCategory: MusicCategory =
        filter === 'ALL' ? 'THEME' : filter;
      const meta: MusicUploadMeta[] = files.map((file, index) => ({
        title: stripExtension(file.name),
        category: defaultCategory,
        durationSec: durations[index],
      }));
      await uploadMusicTracks(files, meta);
      await loadTracks();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha no upload das músicas.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const startEdit = (track: MusicTrackInfo) => {
    setEditingId(track.id);
    setEditTitle(track.title);
    setEditCategory(track.category);
    setConfirmDeleteId(null);
  };

  const saveEdit = async (trackId: string) => {
    const title = editTitle.trim();
    if (!title) return;
    setBusy(`edit-${trackId}`);
    setError(null);
    try {
      const updated = await updateMusicTrack(trackId, {
        title,
        category: editCategory,
      });
      setTracks((prev) =>
        prev.map((t) => (t.id === trackId ? updated : t))
      );
      setEditingId(null);
      await refreshAudioState();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao salvar a faixa.');
    } finally {
      setBusy(null);
    }
  };

  const removeTrack = async (trackId: string) => {
    setBusy(`del-${trackId}`);
    setError(null);
    try {
      await deleteMusicTrack(trackId);
      setTracks((prev) => prev.filter((t) => t.id !== trackId));
      setConfirmDeleteId(null);
      await refreshAudioState();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao excluir a faixa.');
    } finally {
      setBusy(null);
    }
  };

  const persistOrder = async (next: MusicTrackInfo[]) => {
    setTracks(next);
    setError(null);
    try {
      const saved = await reorderMusicTracks(next.map((t) => t.id));
      setTracks(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao reordenar.');
      void loadTracks();
    }
  };

  const moveTrack = (trackId: string, direction: -1 | 1) => {
    const index = tracks.findIndex((t) => t.id === trackId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= tracks.length) return;
    const next = [...tracks];
    [next[index], next[target]] = [next[target], next[index]];
    void persistOrder(next);
  };

  const handleDropOn = (targetId: string) => {
    if (!dragId || dragId === targetId) {
      setDragId(null);
      return;
    }
    const fromIndex = tracks.findIndex((t) => t.id === dragId);
    const toIndex = tracks.findIndex((t) => t.id === targetId);
    setDragId(null);
    if (fromIndex < 0 || toIndex < 0) return;
    const next = [...tracks];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    void persistOrder(next);
  };

  const filteredTracks = useMemo(
    () =>
      filter === 'ALL'
        ? tracks
        : tracks.filter((t) => t.category === filter),
    [tracks, filter]
  );

  const activeMode = systemAudio.activeMode;
  const activeTrackId = systemAudio.activeTrackId;
  const activeTrack = systemAudio.activeTrack;
  const headerCategory = activeMode === 'TRACK' ? activeTrack?.category : null;
  const HeaderIcon =
    activeMode === 'NONE'
      ? VolumeX
      : activeMode === 'DEFAULT' || !headerCategory
        ? Disc3
        : CATEGORY_STYLE[headerCategory].icon;
  const headerGradient =
    activeMode === 'NONE'
      ? 'from-[#2a2f2d] via-[#181c1b] to-[#0c100f]'
      : activeMode === 'DEFAULT' || !headerCategory
        ? CATEGORY_STYLE.THEME.gradient
        : CATEGORY_STYLE[headerCategory].gradient;
  const headerBadge =
    activeMode === 'NONE'
      ? 'Silencioso'
      : activeMode === 'DEFAULT'
        ? 'Tema · Padrão'
        : `${MUSIC_CATEGORY_LABELS[activeTrack?.category ?? 'THEME']}`;

  const card = (
    <div className="flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#0c100f] text-zinc-100 shadow-2xl">
      {/* Cabeçalho: Tocando agora */}
      <div className="relative border-b border-white/5 p-4">
        <div className="flex items-start gap-3.5">
          <div
            className={`relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-gradient-to-br ${headerGradient}`}
          >
            <div
              aria-hidden
              className="absolute inset-0 opacity-40"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(90deg, rgba(255,255,255,0.08) 0px, rgba(255,255,255,0.08) 1px, transparent 1px, transparent 5px)',
              }}
            />
            <HeaderIcon className="relative h-6 w-6 text-[#e5dec9]" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.22em] text-brass-400/85">
              Tocando agora para a mesa
            </p>
            <h3 className="mt-1 truncate font-semibold text-stone-100">
              {activeMode === 'NONE'
                ? 'Nenhuma música (Silêncio)'
                : activeMode === 'DEFAULT'
                  ? 'Música Padrão (Sistema)'
                  : activeTrack?.title ?? nowPlayingLabel}
            </h3>
            <span className="mt-1.5 inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-zinc-300">
              {headerBadge}
            </span>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar gerenciador de músicas"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 text-zinc-400 transition hover:bg-white/[0.06] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="mx-4 mt-3 rounded-lg border border-rose-500/30 bg-rose-950/40 px-3 py-2 text-[11px] text-rose-200"
        >
          {error}
        </p>
      )}

      {/* Opções fixas */}
      <div className="space-y-0.5 border-b border-white/5 p-2">
        <button
          type="button"
          onClick={() => void applyState({ activeMode: 'NONE', activeTrackId: null }, 'mode-none')}
          disabled={busy === 'mode-none'}
          className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition ${
            activeMode === 'NONE'
              ? 'bg-white/[0.04] text-stone-100'
              : 'text-zinc-300 hover:bg-white/[0.03] hover:text-white'
          }`}
        >
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/10 bg-white/[0.03] font-mono text-[10px] text-zinc-400">
            <VolumeX className="h-3.5 w-3.5" />
          </span>
          <span className="flex-1 font-medium">Nenhuma (Silêncio)</span>
          <span className="font-mono text-[9px] uppercase tracking-wider text-zinc-500">
            pausa geral
          </span>
        </button>
        <button
          type="button"
          onClick={() => void applyState({ activeMode: 'DEFAULT', activeTrackId: null }, 'mode-default')}
          disabled={busy === 'mode-default'}
          className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition ${
            activeMode === 'DEFAULT'
              ? 'bg-white/[0.04] text-stone-100'
              : 'text-zinc-300 hover:bg-white/[0.03] hover:text-white'
          }`}
        >
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/10 bg-white/[0.03] text-[#e5dec9]">
            <Disc3 className="h-3.5 w-3.5" />
          </span>
          <span className="flex-1 font-medium">
            Música Padrão do Sistema
          </span>
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-zinc-400">
            Padrão
          </span>
        </button>
      </div>

      {/* Filtros + upload */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/5 px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-1">
          {FILTERS.map((item) => {
            const active = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`rounded-md px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider transition ${
                  active
                    ? 'bg-[#e5dec9] text-[#14120d]'
                    : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept=".mp3,.ogg,.wav,.m4a,audio/mpeg,audio/ogg,audio/wav,audio/mp4"
          multiple
          className="hidden"
          onChange={(e) => void handleUpload(e.target.files)}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-semibold text-stone-100 transition hover:border-brass-400/50 hover:bg-white/[0.07] disabled:opacity-60"
        >
          {uploading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Upload className="h-3.5 w-3.5" />
          )}
          {uploading ? 'Enviando...' : '+ Subir músicas'}
        </button>
      </div>

      {/* Lista de músicas */}
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {loading ? (
          <SkeletonGroup label="Carregando músicas..." className="space-y-1">
            {Array.from({ length: 5 }).map((_, i) => (
              <MusicRowSkeleton key={i} />
            ))}
          </SkeletonGroup>
        ) : filteredTracks.length === 0 ? (
          <p className="rounded-lg border border-dashed border-white/10 px-3 py-6 text-center text-[11px] text-zinc-500">
            {tracks.length === 0
              ? 'Nenhuma música enviada ainda. Use "+ Subir músicas".'
              : 'Nenhuma música nesta categoria.'}
          </p>
        ) : (
          <ul className="space-y-0.5">
            {filteredTracks.map((track, idx) => {
              const active = activeMode === 'TRACK' && activeTrackId === track.id;
              const isEditing = editingId === track.id;
              const isBusy = busy === `edit-${track.id}` || busy === `del-${track.id}`;
              const trackIndex = tracks.findIndex((t) => t.id === track.id);
              return (
                <li
                  key={track.id}
                  draggable={!isEditing}
                  onDragStart={() => setDragId(track.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleDropOn(track.id);
                  }}
                  onDragEnd={() => setDragId(null)}
                  className={`group rounded-lg transition ${
                    active ? 'bg-white/[0.04]' : 'hover:bg-white/[0.03]'
                  } ${dragId === track.id ? 'opacity-50' : ''}`}
                >
                  <StaggerItem index={idx}>
                  {isEditing ? (
                    <div className="space-y-2 px-2.5 py-2">
                      <input
                        autoFocus
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="w-full rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 text-xs text-stone-100 focus:border-brass-400/60 focus:outline-none"
                      />
                      <div className="flex items-center gap-2">
                        <select
                          value={editCategory}
                          onChange={(e) =>
                            setEditCategory(e.target.value as MusicCategory)
                          }
                          className="flex-1 rounded-lg border border-white/10 bg-[#0c100f] px-2 py-1.5 text-[11px] text-stone-200 focus:border-brass-400/60 focus:outline-none"
                        >
                          {MUSIC_CATEGORY_ORDER.map((category) => (
                            <option key={category} value={category}>
                              {MUSIC_CATEGORY_LABELS[category]}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={isBusy || !editTitle.trim()}
                          onClick={() => void saveEdit(track.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#e5dec9] px-2.5 py-1.5 text-[11px] font-bold text-[#14120d] transition hover:bg-white disabled:opacity-50"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Check className="h-3 w-3" />
                          )}
                          Salvar
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setEditingId(null)}
                          aria-label="Cancelar edição"
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 text-zinc-400 hover:text-white"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void applyState({ activeMode: 'TRACK', activeTrackId: track.id }, `play-${track.id}`)}
                        disabled={busy === `play-${track.id}`}
                        className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-2 text-left"
                      >
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[11px] ${
                            active
                              ? 'bg-brass-500/20 text-brass-300'
                              : 'text-zinc-500'
                          }`}
                        >
                          {busy === `play-${track.id}` ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : active ? (
                            <Play className="h-3.5 w-3.5 fill-current" />
                          ) : (
                            <Music2 className="h-3.5 w-3.5" />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span
                            className={`block truncate text-xs ${
                              active
                                ? 'font-semibold text-stone-100'
                                : 'font-medium text-zinc-300'
                            }`}
                          >
                            {track.title}
                          </span>
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-zinc-500">
                          {MUSIC_CATEGORY_LABELS[track.category]} ·{' '}
                          {formatDuration(track.durationSec)}
                        </span>
                      </button>

                      <div className="flex shrink-0 items-center gap-0.5 pr-1.5 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                        {confirmDeleteId === track.id ? (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void removeTrack(track.id)}
                              className="rounded-md border border-rose-500/50 bg-rose-950/50 px-2 py-1 text-[10px] font-bold text-rose-200 hover:bg-rose-900/60 disabled:opacity-50"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              aria-label="Cancelar exclusão"
                              className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-400 hover:bg-white/[0.06] hover:text-white"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={trackIndex <= 0}
                              onClick={() => moveTrack(track.id, -1)}
                              title="Mover para cima"
                              aria-label={`Mover ${track.title} para cima`}
                              className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-500 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-25"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={trackIndex >= tracks.length - 1}
                              onClick={() => moveTrack(track.id, 1)}
                              title="Mover para baixo"
                              aria-label={`Mover ${track.title} para baixo`}
                              className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-500 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-25"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => startEdit(track)}
                              title="Editar título e categoria"
                              aria-label={`Editar ${track.title}`}
                              className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-500 transition hover:bg-white/[0.06] hover:text-white"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(track.id);
                                setEditingId(null);
                              }}
                              title="Excluir música"
                              aria-label={`Excluir ${track.title}`}
                              className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-500 transition hover:bg-rose-950/50 hover:text-rose-300"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                  </StaggerItem>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Rodapé: volume da mesa + fade */}
      <div className="flex items-center gap-3 border-t border-white/5 px-4 py-3">
        <span className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-zinc-400">
          Volume da mesa
        </span>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={Math.round(volumeLocal * 100)}
          onChange={(e) => handleVolumeChange(Number(e.target.value) / 100)}
          aria-label="Volume da mesa"
          className="h-1.5 min-w-0 flex-1 cursor-pointer appearance-none rounded-full bg-white/10 accent-[#e5dec9]"
        />
        <span className="w-9 shrink-0 text-right font-mono text-[10px] tabular-nums text-zinc-300">
          {Math.round(volumeLocal * 100)}%
        </span>
        <span className="shrink-0 font-mono text-[9px] uppercase tracking-wider text-zinc-500">
          Fade 2,5 s
        </span>
      </div>
    </div>
  );

  if (embedded) {
    return <div className="mx-auto w-full max-w-3xl">{card}</div>;
  }

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <SoftScaleIn className="flex max-h-[88vh] w-full max-w-2xl flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto">{card}</div>
      </SoftScaleIn>
    </div>
  );
};

export default MasterMusicPanel;
