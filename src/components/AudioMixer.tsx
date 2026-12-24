import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Music2,
  Settings2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  SOUND_MANIFEST,
  useHudSound,
  type SfxName,
} from '../sound/SoundProvider';
import {
  CURSOR_TRAIL_EVENT,
  isCursorTrailEnabled,
  setCursorTrailEnabled,
} from './CursorGoldTrail';
import { AnimatePresence } from 'framer-motion';
import { SoftScaleIn } from './motion/MotionPrimitives';
import { createPortal } from 'react-dom';
import { MasterMusicPanel } from './MasterMusicPanel';
import { fetchAdminMe } from '../lib/api/tableApi';
import { useTableStatus } from '../lib/TableConnectionProvider';

interface AudioMixerProps {
  /** `sidebar`: botão largo no rodapé do rail; `compact`: ícone em telas cheias. */
  variant?: 'sidebar' | 'compact';
  /** Sidebar expandida (mostra rótulo textual). */
  expanded?: boolean;
  className?: string;
}

const SFX_KEYS = Object.keys(SOUND_MANIFEST) as SfxName[];

/**
 * Mixer global de áudio (todos os usuários): música local, SFX, mute global,
 * ativação de autoplay e, para o Mestre, acesso ao gerenciador de músicas.
 */
export const AudioMixer: React.FC<AudioMixerProps> = ({
  variant = 'compact',
  expanded = true,
  className = '',
}) => {
  const {
    play,
    muted,
    toggleMuted,
    musicVolume,
    sfxVolume,
    musicMuted,
    sfxMuted,
    setMusicVolume,
    setSfxVolume,
    toggleMusicMuted,
    toggleSfxMuted,
    nowPlayingLabel,
    needsActivation,
    activateAudio,
  } = useHudSound();

  const { status: tableStatus } = useTableStatus();
  const [open, setOpen] = useState(false);
  const [cursorTrailOn, setCursorTrailOn] = useState<boolean>(() =>
    isCursorTrailEnabled()
  );
  const [isMaster, setIsMaster] = useState(false);
  const [musicPanelOpen, setMusicPanelOpen] = useState(false);
  const [sfxDrawerOpen, setSfxDrawerOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const syncTrail = () => setCursorTrailOn(isCursorTrailEnabled());
    window.addEventListener(CURSOR_TRAIL_EVENT, syncTrail);
    return () => window.removeEventListener(CURSOR_TRAIL_EVENT, syncTrail);
  }, []);

  useEffect(() => {
    if (!open) return;
    if (tableStatus !== 'online') {
      setIsMaster(false);
      return;
    }
    let cancelled = false;
    fetchAdminMe()
      .then((master) => {
        if (!cancelled) setIsMaster(master);
      })
      .catch(() => {
        if (!cancelled) setIsMaster(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, tableStatus]);

  useEffect(() => {
    const syncTrail = () => setCursorTrailOn(isCursorTrailEnabled());
    window.addEventListener(CURSOR_TRAIL_EVENT, syncTrail);
    return () => window.removeEventListener(CURSOR_TRAIL_EVENT, syncTrail);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (rootRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      // Não fecha se o clique veio do modal de músicas (portal fora do root).
      if (musicPanelOpen) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [open, musicPanelOpen]);

  const trigger =
    variant === 'sidebar' ? (
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={open}
        title="Configurações de Áudio / Mixer"
        aria-label="Configurações de Áudio / Mixer"
        className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2 transition hover:bg-white/[0.04] hover:text-zinc-200 ${
          open ? 'bg-white/[0.06] text-zinc-100' : 'text-zinc-500'
        }`}
      >
        {muted ? (
          <VolumeX className="h-[18px] w-[18px] shrink-0" />
        ) : (
          <Volume2 className="h-[18px] w-[18px] shrink-0 text-brass-400" />
        )}
        {expanded ? (
          <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
            <span className="truncate font-mono text-[10px] uppercase tracking-[0.16em]">
              Áudio / Mixer
            </span>
            {muted && (
              <span className="rounded-full bg-rose-500/20 px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase text-rose-300">
                mudo
              </span>
            )}
          </span>
        ) : (
          <span className="sr-only">Áudio / Mixer</span>
        )}
      </button>
    ) : (
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={open}
        title="Configurações de Áudio / Mixer"
        aria-label="Configurações de Áudio / Mixer"
        data-hud-click="click"
        className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-zinc-200 transition hover:border-brass-400/50 hover:text-white ${
          open ? 'border-brass-400/60 text-white' : ''
        } ${className}`}
      >
        {muted ? (
          <VolumeX className="h-4 w-4" />
        ) : (
          <Volume2 className="h-4 w-4" />
        )}
        {needsActivation && (
          <span
            aria-hidden
            className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-brass-400"
          />
        )}
      </button>
    );

  return (
    <div ref={rootRef} className={variant === 'sidebar' ? 'w-full' : 'relative'}>
      {trigger}

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <SoftScaleIn
                key="audio-mixer-popover"
                role="dialog"
                aria-label="Mixer de Áudio"
                className="fixed bottom-16 left-3 z-[90] w-[300px] max-w-[calc(100vw-1.5rem)] rounded-xl border border-white/10 bg-[#0d1210]/95 p-4 text-zinc-100 shadow-2xl backdrop-blur-md"
              >
                <div ref={popoverRef}>
                  <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.22em] text-brass-400/85">
                Configurações de áudio
              </p>
              <p className="mt-1 flex items-center gap-1.5 truncate text-xs font-semibold text-stone-100">
                <Music2 className="h-3.5 w-3.5 shrink-0 text-brass-400" />
                <span className="truncate" title={nowPlayingLabel}>
                  {nowPlayingLabel}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fechar mixer"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-zinc-400 transition hover:bg-white/[0.06] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {needsActivation && (
            <button
              type="button"
              onClick={() => {
                activateAudio();
                play('click');
              }}
              className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-brass-400/40 bg-brass-500/15 px-3 py-2 text-[11px] font-semibold text-brass-200 transition hover:bg-brass-500/25"
            >
              <Volume2 className="h-3.5 w-3.5" />
              Ativar som
            </button>
          )}

          {/* Música local */}
          <div className="mt-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Música (local)
              </span>
              <span className="font-mono text-[10px] tabular-nums text-zinc-300">
                {musicMuted ? 'Mudo' : `${Math.round(musicVolume * 100)}%`}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={Math.round(musicVolume * 100)}
                onChange={(e) => setMusicVolume(Number(e.target.value) / 100)}
                aria-label="Volume local da música"
                className="h-1.5 min-w-0 flex-1 cursor-pointer appearance-none rounded-full bg-white/10 accent-[#e5dec9]"
              />
              <button
                type="button"
                onClick={toggleMusicMuted}
                aria-pressed={musicMuted}
                aria-label={musicMuted ? 'Reativar música' : 'Mutar música'}
                title={musicMuted ? 'Reativar música' : 'Mutar música'}
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition ${
                  musicMuted
                    ? 'border-rose-500/50 bg-rose-950/40 text-rose-300'
                    : 'border-white/10 bg-white/[0.04] text-zinc-300 hover:text-white'
                }`}
              >
                {musicMuted ? (
                  <VolumeX className="h-3.5 w-3.5" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* SFX */}
          <div className="mt-3.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Efeitos (SFX)
              </span>
              <span className="font-mono text-[10px] tabular-nums text-zinc-300">
                {sfxMuted ? 'Mudo' : `${Math.round(sfxVolume * 100)}%`}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={Math.round(sfxVolume * 100)}
                onChange={(e) => setSfxVolume(Number(e.target.value) / 100)}
                aria-label="Volume dos efeitos sonoros"
                className="h-1.5 min-w-0 flex-1 cursor-pointer appearance-none rounded-full bg-white/10 accent-[#e5dec9]"
              />
              <button
                type="button"
                onClick={toggleSfxMuted}
                aria-pressed={sfxMuted}
                aria-label={sfxMuted ? 'Reativar efeitos' : 'Mutar efeitos'}
                title={sfxMuted ? 'Reativar efeitos' : 'Mutar efeitos'}
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition ${
                  sfxMuted
                    ? 'border-rose-500/50 bg-rose-950/40 text-rose-300'
                    : 'border-white/10 bg-white/[0.04] text-zinc-300 hover:text-white'
                }`}
              >
                {sfxMuted ? (
                  <VolumeX className="h-3.5 w-3.5" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Mute global */}
          <button
            type="button"
            onClick={toggleMuted}
            aria-pressed={muted}
            className={`mt-4 flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-semibold transition ${
              muted
                ? 'border-rose-500/50 bg-rose-950/40 text-rose-200 hover:bg-rose-900/50'
                : 'border-white/10 bg-white/[0.04] text-zinc-200 hover:bg-white/[0.07]'
            }`}
          >
            {muted ? (
              <>
                <VolumeX className="h-3.5 w-3.5" /> Mudo global ativo: reativar
              </>
            ) : (
              <>
                <Volume2 className="h-3.5 w-3.5" /> Silenciar tudo (mudo global)
              </>
            )}
          </button>

          {isMaster && (
            <button
              type="button"
              onClick={() => {
                setMusicPanelOpen(true);
                setOpen(false);
              }}
              className="mt-2 flex w-full items-center justify-between rounded-lg border border-brass-400/30 bg-brass-500/10 px-3 py-2 text-[11px] font-semibold text-brass-200 transition hover:border-brass-400/60 hover:bg-brass-500/20"
            >
              <span className="inline-flex items-center gap-1.5">
                <Settings2 className="h-3.5 w-3.5" />
                Gerenciar Músicas
              </span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          )}

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
            <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
              Poeira dourada no cursor
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={cursorTrailOn}
              onClick={() => setCursorTrailEnabled(!cursorTrailOn)}
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition ${
                cursorTrailOn
                  ? 'border-[#d99b38] bg-[#d99b38]'
                  : 'border-white/15 bg-white/10'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                  cursorTrailOn
                    ? 'translate-x-4 bg-[#0b0f0d]'
                    : 'translate-x-0.5 bg-stone-300'
                }`}
              />
            </button>
          </div>

          {import.meta.env.DEV && (
            <div className="mt-3 border-t border-white/5 pt-2.5">
              <button
                type="button"
                onClick={() => setSfxDrawerOpen((v) => !v)}
                aria-expanded={sfxDrawerOpen}
                className="flex w-full items-center justify-between rounded-md px-1 py-1 font-mono text-[9px] font-semibold uppercase tracking-wider text-zinc-500 transition hover:text-zinc-300"
              >
                <span>Testar SFX</span>
                <ChevronDown
                  className={`h-3 w-3 transition ${sfxDrawerOpen ? 'rotate-180' : ''}`}
                />
              </button>
              {sfxDrawerOpen && (
                <div className="mt-1.5 grid max-h-36 grid-cols-2 gap-1 overflow-y-auto pr-1">
                  {SFX_KEYS.map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => play(key)}
                      className="truncate rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 text-left text-[10px] text-zinc-300 transition hover:border-brass-400/40 hover:text-white"
                      title={`${SOUND_MANIFEST[key].label} • vol ${SOUND_MANIFEST[key].volume}`}
                    >
                      {SOUND_MANIFEST[key].label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
                </div>
              </SoftScaleIn>
            )}
          </AnimatePresence>,
          document.body
        )}

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {musicPanelOpen && (
              <MasterMusicPanel
                key="master-music-modal"
                onClose={() => setMusicPanelOpen(false)}
              />
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};

export default AudioMixer;
