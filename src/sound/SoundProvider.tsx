import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { SystemAudioState } from '../types/audio';
import { TABLE_API_BASE } from '../lib/env';
import { useTableStatus } from '../lib/TableConnectionProvider';

/* -------------------------------------------------------------------------- */
/*  Catálogo tipado de SFX                                                    */
/* -------------------------------------------------------------------------- */

export type SfxName =
  | 'hover'
  | 'click'
  | 'tab'
  | 'confirm'
  | 'diceRoll'
  | 'dicePush'
  | 'diceSuccess'
  | 'diceBane'
  | 'vitalCritical'
  | 'stressOverload'
  | 'sanityLoss'
  | 'pinDrop'
  | 'stringStretch'
  | 'envelopeOpen'
  | 'clueReveal'
  | 'playerJoin'
  | 'fogSwitch';

/** Alias mantido para compatibilidade com o código existente. */
export type HudSoundName = SfxName;

export interface SoundManifestEntry {
  src: string;
  /** Volume individual (multiplicado pelo volume global de SFX). */
  volume: number;
  /** Intervalo mínimo entre disparos do mesmo som (ms). */
  cooldown: number;
  /** Variação leve de playbackRate (0.94–1.06) apenas em sons táteis. */
  pitchVary: boolean;
  label: string;
}

export const SOUND_MANIFEST: Record<SfxName, SoundManifestEntry> = {
  hover: {
    src: '/sounds/hover.mp3',
    volume: 0.06,
    cooldown: 350,
    pitchVary: false,
    label: 'Hover',
  },
  click: {
    src: '/sounds/click.mp3',
    volume: 0.24,
    cooldown: 90,
    pitchVary: false,
    label: 'Click',
  },
  tab: {
    src: '/sounds/tab_switch.mp3',
    volume: 0.24,
    cooldown: 120,
    pitchVary: false,
    label: 'Tab',
  },
  confirm: {
    src: '/sounds/confirm.mp3',
    volume: 0.3,
    cooldown: 250,
    pitchVary: false,
    label: 'Confirm',
  },
  diceRoll: {
    src: '/sounds/dice-roll.mp3',
    volume: 0.32,
    cooldown: 200,
    pitchVary: true,
    label: 'Rolar dados',
  },
  dicePush: {
    src: '/sounds/dice-push.mp3',
    volume: 0.35,
    cooldown: 250,
    pitchVary: true,
    label: 'Forçar rolagem',
  },
  diceSuccess: {
    src: '/sounds/dice-success.mp3',
    volume: 0.26,
    cooldown: 400,
    pitchVary: false,
    label: 'Sucesso (6)',
  },
  diceBane: {
    src: '/sounds/dice-bane.mp3',
    volume: 0.28,
    cooldown: 400,
    pitchVary: false,
    label: 'Azar (1)',
  },
  vitalCritical: {
    src: '/sounds/vital-critical.mp3',
    volume: 0.32,
    cooldown: 2500,
    pitchVary: false,
    label: 'Vida crítica',
  },
  stressOverload: {
    src: '/sounds/stress-overload.mp3',
    volume: 0.26,
    cooldown: 2500,
    pitchVary: false,
    label: 'Sobrecarga de estresse',
  },
  sanityLoss: {
    src: '/sounds/sanity-loss.mp3',
    volume: 0.25,
    cooldown: 1200,
    pitchVary: false,
    label: 'Perda de sanidade',
  },
  pinDrop: {
    src: '/sounds/pin-drop.mp3',
    volume: 0.28,
    cooldown: 150,
    pitchVary: true,
    label: 'Fixar cartão',
  },
  stringStretch: {
    src: '/sounds/string-stretch.mp3',
    volume: 0.22,
    cooldown: 200,
    pitchVary: true,
    label: 'Esticar fio',
  },
  envelopeOpen: {
    src: '/sounds/envelope-open.mp3',
    volume: 0.26,
    cooldown: 200,
    pitchVary: true,
    label: 'Abrir documento',
  },
  clueReveal: {
    src: '/sounds/clue-reveal.mp3',
    volume: 0.3,
    cooldown: 800,
    pitchVary: false,
    label: 'Revelar pista',
  },
  playerJoin: {
    src: '/sounds/player-join.mp3',
    volume: 0.2,
    cooldown: 2000,
    pitchVary: false,
    label: 'Jogador entrou',
  },
  fogSwitch: {
    src: '/sounds/fog-switch.mp3',
    volume: 0.28,
    cooldown: 150,
    pitchVary: true,
    label: 'Fog of War',
  },
};

/** Par encadeado usado quando /sounds/clue-reveal.mp3 não está disponível. */
const CLUE_FALLBACK_CHAIN: Array<{ src: string; delayMs: number }> = [
  { src: '/sounds/stamp-thud.mp3', delayMs: 0 },
  { src: '/sounds/typewriter-bell.mp3', delayMs: 180 },
];

const SYSTEM_DEFAULT_SOURCES = [
  '/sounds/music/system-default.mp3',
  '/sounds/system-default.mp3',
];

const CROSSFADE_MS = 2500;
const AUDIO_POLL_MS = 6000;
const PITCH_MIN = 0.94;
const PITCH_MAX = 1.06;

const AUDIO_PREFS_KEY = 'argus_audio_prefs';
const LEGACY_MUTE_KEY = 'argus_hud_muted_v1';

const AUDIO_API_BASE = TABLE_API_BASE;

const HOVER_SELECTOR = '[data-hud="hover"]';
const CLICK_SELECTOR = '[data-hud-click]';
const HOVER_INTENT_MS = 80;

/* -------------------------------------------------------------------------- */
/*  Preferências locais                                                       */
/* -------------------------------------------------------------------------- */

interface AudioPrefs {
  muted: boolean;
  /** Volume local da música (0–1). Padrão baixo: 15%. */
  musicVolume: number;
  /** Volume local dos SFX (0–1). Padrão: 100%. */
  sfxVolume: number;
  musicMuted: boolean;
  sfxMuted: boolean;
}

const DEFAULT_PREFS: AudioPrefs = {
  muted: false,
  musicVolume: 0.15,
  sfxVolume: 1,
  musicMuted: false,
  sfxMuted: false,
};

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function readPrefs(): AudioPrefs {
  try {
    const raw = window.localStorage.getItem(AUDIO_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AudioPrefs>;
      return {
        muted: Boolean(parsed.muted),
        musicVolume:
          typeof parsed.musicVolume === 'number'
            ? clamp01(parsed.musicVolume)
            : DEFAULT_PREFS.musicVolume,
        sfxVolume:
          typeof parsed.sfxVolume === 'number'
            ? clamp01(parsed.sfxVolume)
            : DEFAULT_PREFS.sfxVolume,
        musicMuted: Boolean(parsed.musicMuted),
        sfxMuted: Boolean(parsed.sfxMuted),
      };
    }
    // Migração da chave antiga de mute do HUD.
    if (window.localStorage.getItem(LEGACY_MUTE_KEY) === '1') {
      return { ...DEFAULT_PREFS, muted: true };
    }
    return DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

const DEFAULT_SYSTEM_AUDIO: SystemAudioState = {
  activeMode: 'DEFAULT',
  activeTrackId: null,
  activeTrack: null,
  tableVolume: 0.8,
};

/* -------------------------------------------------------------------------- */
/*  Contexto                                                                  */
/* -------------------------------------------------------------------------- */

interface HudSoundContextValue {
  play: (name: SfxName) => void;
  playClueReveal: () => void;
  /** Pulso curto de bloqueio gerado via Web Audio API (sem arquivo externo). */
  playBlocked: () => void;
  muted: boolean;
  toggleMuted: () => void;
  musicVolume: number;
  sfxVolume: number;
  musicMuted: boolean;
  sfxMuted: boolean;
  setMusicVolume: (value: number) => void;
  setSfxVolume: (value: number) => void;
  toggleMusicMuted: () => void;
  toggleSfxMuted: () => void;
  systemAudio: SystemAudioState;
  nowPlayingLabel: string;
  needsActivation: boolean;
  activateAudio: () => void;
  refreshAudioState: () => void;
}

const HudSoundContext = createContext<HudSoundContextValue>({
  play: () => {},
  playClueReveal: () => {},
  playBlocked: () => {},
  muted: true,
  toggleMuted: () => {},
  musicVolume: DEFAULT_PREFS.musicVolume,
  sfxVolume: DEFAULT_PREFS.sfxVolume,
  musicMuted: false,
  sfxMuted: false,
  setMusicVolume: () => {},
  setSfxVolume: () => {},
  toggleMusicMuted: () => {},
  toggleSfxMuted: () => {},
  systemAudio: DEFAULT_SYSTEM_AUDIO,
  nowPlayingLabel: 'Música Padrão (Sistema)',
  needsActivation: false,
  activateAudio: () => {},
  refreshAudioState: () => {},
});

interface Deck {
  audio: HTMLAudioElement;
  gain: number;
  target: number;
}

interface DeckFallback {
  key: string;
  list: string[];
  index: number;
}

/**
 * Provider global de áudio:
 *  - SFX diegéticos centralizados em SOUND_MANIFEST (volume e cooldown por som);
 *  - Música do sistema em loop com crossfade de 2,5 s entre dois decks;
 *  - Preferências locais (mixer, mute global) em `argus_audio_prefs`;
 *  - Sincronização do estado da mesa por polling leve a cada 6 s.
 */
export const SoundProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { status: tableStatus } = useTableStatus();
  const [prefs, setPrefs] = useState<AudioPrefs>(() => readPrefs());
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  const [systemAudio, setSystemAudio] =
    useState<SystemAudioState>(DEFAULT_SYSTEM_AUDIO);
  const systemAudioRef = useRef(systemAudio);
  systemAudioRef.current = systemAudio;

  const [unlocked, setUnlocked] = useState(false);
  const unlockedRef = useRef(false);

  /* ------------------------------ Persistência ---------------------------- */

  useEffect(() => {
    try {
      window.localStorage.setItem(AUDIO_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // armazenamento indisponível: mantém em memória
    }
  }, [prefs]);

  /* --------------------------------- SFX ---------------------------------- */

  const lastPlayedRef = useRef<Record<string, number>>({});
  const blockedCtxRef = useRef<AudioContext | null>(null);
  const lastBlockedRef = useRef(0);

  const startAudio = useCallback(
    (src: string, volume: number, rate: number, onFail?: () => void) => {
      try {
        const audio = new Audio(src);
        audio.preload = 'auto';
        audio.volume = clamp01(volume);
        audio.playbackRate = rate;
        audio.addEventListener('error', () => {});
        const promise = audio.play();
        if (promise && typeof promise.then === 'function') {
          promise.then(
            () => {
              /* tocando */
            },
            () => {
              onFail?.();
            }
          );
        }
      } catch {
        onFail?.();
      }
    },
    []
  );

  const play = useCallback(
    (name: SfxName) => {
      const entry = SOUND_MANIFEST[name];
      if (!entry) return;
      const p = prefsRef.current;
      if (p.muted || p.sfxMuted || p.sfxVolume <= 0) return;
      const now =
        typeof performance !== 'undefined' ? performance.now() : Date.now();
      const last = lastPlayedRef.current[name] ?? 0;
      if (now - last < entry.cooldown) return;
      lastPlayedRef.current[name] = now;

      const volume = clamp01(entry.volume * p.sfxVolume);
      const rate = entry.pitchVary
        ? PITCH_MIN + Math.random() * (PITCH_MAX - PITCH_MIN)
        : 1;

      if (name === 'clueReveal') {
        let fellBack = false;
        const runFallback = () => {
          if (fellBack) return;
          fellBack = true;
          CLUE_FALLBACK_CHAIN.forEach((step) => {
            const fire = () => startAudio(step.src, volume, 1);
            if (step.delayMs > 0) {
              window.setTimeout(fire, step.delayMs);
            } else {
              fire();
            }
          });
        };
        startAudio(entry.src, volume, 1, runFallback);
        return;
      }

      startAudio(entry.src, volume, rate);
    },
    [startAudio]
  );

  const playClueReveal = useCallback(() => {
    play('clueReveal');
  }, [play]);

  const playBlocked = useCallback(() => {
    const p = prefsRef.current;
    if (p.muted || p.sfxMuted || p.sfxVolume <= 0) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - lastBlockedRef.current < 160) return;
    lastBlockedRef.current = now;
    try {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      let ctx = blockedCtxRef.current;
      if (!ctx || ctx.state === 'closed') {
        ctx = new Ctor();
        blockedCtxRef.current = ctx;
      }
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => undefined);
      }
      const t0 = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(196, t0);
      osc.frequency.exponentialRampToValueAtTime(110, t0 + 0.15);
      const peak = Math.max(0.0002, 0.07 * clamp01(p.sfxVolume));
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.17);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.18);
      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // contexto já encerrado
        }
      };
    } catch {
      // Web Audio bloqueado ou indisponível: segue sem som
    }
  }, []);

  // Delegação global de HUD (hover intent + cliques explícitos).
  useEffect(() => {
    let hoverTimer: number | null = null;
    let pendingHoverEl: Element | null = null;

    const cancelHover = () => {
      if (hoverTimer !== null) {
        window.clearTimeout(hoverTimer);
        hoverTimer = null;
      }
      pendingHoverEl = null;
    };

    const onPointerOver = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const hit = target.closest(HOVER_SELECTOR);
      if (!hit) return;
      if (hit.matches(':disabled, [aria-disabled="true"]')) return;
      const related =
        event.relatedTarget instanceof Element
          ? event.relatedTarget.closest(HOVER_SELECTOR)
          : null;
      if (related === hit) return;

      cancelHover();
      pendingHoverEl = hit;
      hoverTimer = window.setTimeout(() => {
        hoverTimer = null;
        if (pendingHoverEl === hit && document.contains(hit)) {
          play('hover');
        }
        pendingHoverEl = null;
      }, HOVER_INTENT_MS);
    };

    const onPointerOut = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const hit = target.closest(HOVER_SELECTOR);
      if (!hit || hit !== pendingHoverEl) return;
      const related =
        event.relatedTarget instanceof Element ? event.relatedTarget : null;
      if (related && hit.contains(related)) return;
      cancelHover();
    };

    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const hit = target.closest(CLICK_SELECTOR);
      if (!hit) return;
      if (hit.matches(':disabled, [aria-disabled="true"]')) return;
      const kind = hit.getAttribute('data-hud-click');
      if (kind === 'click' || kind === 'tab' || kind === 'confirm') {
        play(kind);
      }
    };

    document.addEventListener('pointerover', onPointerOver, true);
    document.addEventListener('pointerout', onPointerOut, true);
    document.addEventListener('click', onClick, true);
    return () => {
      cancelHover();
      document.removeEventListener('pointerover', onPointerOver, true);
      document.removeEventListener('pointerout', onPointerOut, true);
      document.removeEventListener('click', onClick, true);
    };
  }, [play]);

  /* ------------------------ Desbloqueio de autoplay ----------------------- */

  const activateAudio = useCallback(() => {
    if (unlockedRef.current) return;
    unlockedRef.current = true;
    setUnlocked(true);
  }, []);

  useEffect(() => {
    const onGesture = () => activateAudio();
    window.addEventListener('pointerdown', onGesture, {
      capture: true,
      passive: true,
    });
    window.addEventListener('keydown', onGesture, {
      capture: true,
      passive: true,
    });
    return () => {
      window.removeEventListener('pointerdown', onGesture, true);
      window.removeEventListener('keydown', onGesture, true);
    };
  }, [activateAudio]);

  /* ------------------------------ Música global --------------------------- */

  const decksRef = useRef<Deck[]>([]);
  const fallbackRef = useRef<DeckFallback[]>([]);
  const activeDeckRef = useRef(0);
  const musicKeyRef = useRef('');
  const fadeTimerRef = useRef<number | null>(null);

  const effectiveMusicVolume = useCallback(() => {
    const p = prefsRef.current;
    if (p.muted || p.musicMuted) return 0;
    return clamp01(p.musicVolume * clamp01(systemAudioRef.current.tableVolume));
  }, []);

  const initDecks = useCallback(() => {
    if (decksRef.current.length > 0) return;
    const decks: Deck[] = [];
    for (let i = 0; i < 2; i += 1) {
      const audio = new Audio();
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = 0;
      audio.addEventListener('error', () => {
        const fb = fallbackRef.current[i];
        if (!fb || fb.key !== musicKeyRef.current) return;
        if (fb.index >= fb.list.length - 1) return;
        fb.index += 1;
        try {
          audio.src = fb.list[fb.index];
          audio.currentTime = 0;
          const pr = audio.play();
          if (pr && typeof pr.catch === 'function') pr.catch(() => {});
        } catch {
          // silencioso
        }
      });
      decks.push({ audio, gain: 0, target: 0 });
    }
    decksRef.current = decks;
    fallbackRef.current = [
      { key: '', list: [], index: 0 },
      { key: '', list: [], index: 0 },
    ];
  }, []);

  const ensureFadeLoop = useCallback(() => {
    if (fadeTimerRef.current !== null) return;
    let last = performance.now();
    const tick = () => {
      const now = performance.now();
      const dt = Math.min(120, now - last);
      last = now;
      const decks = decksRef.current;
      let allIdle = true;
      decks.forEach((deck) => {
        if (deck.gain !== deck.target) {
          const step = dt / CROSSFADE_MS;
          deck.gain =
            deck.gain < deck.target
              ? Math.min(deck.target, deck.gain + step)
              : Math.max(deck.target, deck.gain - step);
          if (deck.gain === 0 && deck.target === 0) {
            try {
              deck.audio.pause();
              deck.audio.currentTime = 0;
            } catch {
              // ignore
            }
          }
        }
        deck.audio.volume = clamp01(deck.gain * effectiveMusicVolume());
        if (deck.gain !== deck.target) allIdle = false;
      });
      if (allIdle) {
        if (fadeTimerRef.current !== null) {
          window.clearInterval(fadeTimerRef.current);
          fadeTimerRef.current = null;
        }
      }
    };
    fadeTimerRef.current = window.setInterval(tick, 40);
  }, [effectiveMusicVolume]);

  const applyMusic = useCallback(
    (key: string, sources: string[]) => {
      initDecks();
      if (musicKeyRef.current === key) return;
      if (!unlockedRef.current) return;
      musicKeyRef.current = key;
      const decks = decksRef.current;

      if (key === 'NONE' || sources.length === 0) {
        decks.forEach((deck) => {
          deck.target = 0;
        });
        ensureFadeLoop();
        return;
      }

      const activeIndex = activeDeckRef.current;
      const nextIndex = activeIndex === 0 ? 1 : 0;
      decks.forEach((deck, index) => {
        if (index !== nextIndex) deck.target = 0;
      });
      const nextDeck = decks[nextIndex];
      fallbackRef.current[nextIndex] = { key, list: sources, index: 0 };
      nextDeck.gain = 0;
      nextDeck.target = 1;
      try {
        nextDeck.audio.pause();
        nextDeck.audio.src = sources[0];
        nextDeck.audio.currentTime = 0;
        nextDeck.audio.loop = true;
        nextDeck.audio.volume = 0;
        const pr = nextDeck.audio.play();
        if (pr && typeof pr.catch === 'function') pr.catch(() => {});
      } catch {
        // autoplay bloqueado ou arquivo ausente: silencioso
      }
      activeDeckRef.current = nextIndex;
      ensureFadeLoop();
    },
    [initDecks, ensureFadeLoop]
  );

  // Fonte desejada conforme o estado global da mesa.
  const desiredKey = useMemo(() => {
    if (systemAudio.activeMode === 'DEFAULT') return 'DEFAULT';
    if (systemAudio.activeMode === 'TRACK' && systemAudio.activeTrackId) {
      return `TRACK:${systemAudio.activeTrackId}`;
    }
    return 'NONE';
  }, [systemAudio.activeMode, systemAudio.activeTrackId]);

  const desiredSources = useMemo<string[]>(() => {
    if (desiredKey === 'DEFAULT') return SYSTEM_DEFAULT_SOURCES;
    if (desiredKey.startsWith('TRACK:')) {
      const id = desiredKey.slice('TRACK:'.length);
      return [`${AUDIO_API_BASE}/audio/tracks/${id}/stream`];
    }
    return [];
  }, [desiredKey]);

  // Aplica a faixa desejada (com crossfade) quando muda, ou após o desbloqueio.
  useEffect(() => {
    if (!unlocked) return;
    applyMusic(desiredKey, desiredSources);
  }, [unlocked, desiredKey, desiredSources, applyMusic]);

  // Mantém o volume efetivo atualizado sem reiniciar a faixa.
  useEffect(() => {
    decksRef.current.forEach((deck) => {
      deck.audio.volume = clamp01(deck.gain * effectiveMusicVolume());
    });
  }, [
    prefs.musicVolume,
    prefs.musicMuted,
    prefs.muted,
    systemAudio.tableVolume,
    effectiveMusicVolume,
  ]);

  // Limpa os decks ao desmontar.
  useEffect(
    () => () => {
      if (fadeTimerRef.current !== null) {
        window.clearInterval(fadeTimerRef.current);
        fadeTimerRef.current = null;
      }
      decksRef.current.forEach((deck) => {
        try {
          deck.audio.pause();
          deck.audio.src = '';
        } catch {
          // ignore
        }
      });
      decksRef.current = [];
    },
    []
  );

  /* ------------------------- Polling do estado global --------------------- */

  const refreshAudioState = useCallback(async () => {
    if (tableStatus !== 'online') return;
    try {
      const response = await fetch(`${AUDIO_API_BASE}/audio/state`, {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!response.ok) return;
      const data = (await response.json()) as SystemAudioState;
      setSystemAudio((prev) => {
        if (
          prev.activeMode === data.activeMode &&
          prev.activeTrackId === data.activeTrackId &&
          prev.tableVolume === data.tableVolume &&
          prev.activeTrack?.id === data.activeTrack?.id &&
          prev.activeTrack?.title === data.activeTrack?.title &&
          prev.activeTrack?.category === data.activeTrack?.category
        ) {
          return prev;
        }
        return data;
      });
    } catch {
      // offline ou API indisponível: mantém o estado atual em silêncio
    }
  }, [tableStatus]);

  useEffect(() => {
    if (tableStatus !== 'online') {
      // Mesa offline: mantém apenas a música padrão local e os SFX locais.
      setSystemAudio((prev) =>
        prev.activeMode === 'DEFAULT' && prev.activeTrackId === null
          ? prev
          : DEFAULT_SYSTEM_AUDIO
      );
      return;
    }
    let cancelled = false;
    const load = async () => {
      if (!cancelled) await refreshAudioState();
    };
    void load();
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      void load();
    }, AUDIO_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [refreshAudioState, tableStatus]);

  /* ------------------------------- Ações UI ------------------------------- */

  const toggleMuted = useCallback(() => {
    setPrefs((prev) => ({ ...prev, muted: !prev.muted }));
  }, []);
  const setMusicVolume = useCallback((value: number) => {
    setPrefs((prev) => ({ ...prev, musicVolume: clamp01(value) }));
  }, []);
  const setSfxVolume = useCallback((value: number) => {
    setPrefs((prev) => ({ ...prev, sfxVolume: clamp01(value) }));
  }, []);
  const toggleMusicMuted = useCallback(() => {
    setPrefs((prev) => ({ ...prev, musicMuted: !prev.musicMuted }));
  }, []);
  const toggleSfxMuted = useCallback(() => {
    setPrefs((prev) => ({ ...prev, sfxMuted: !prev.sfxMuted }));
  }, []);

  const nowPlayingLabel = useMemo(() => {
    if (systemAudio.activeMode === 'NONE') return 'Silêncio';
    if (systemAudio.activeMode === 'TRACK') {
      return systemAudio.activeTrack?.title ?? 'Faixa do Mestre';
    }
    return 'Música Padrão (Sistema)';
  }, [systemAudio]);

  const needsActivation = !unlocked && desiredKey !== 'NONE';

  const value = useMemo<HudSoundContextValue>(
    () => ({
      play,
      playClueReveal,
      playBlocked,
      muted: prefs.muted,
      toggleMuted,
      musicVolume: prefs.musicVolume,
      sfxVolume: prefs.sfxVolume,
      musicMuted: prefs.musicMuted,
      sfxMuted: prefs.sfxMuted,
      setMusicVolume,
      setSfxVolume,
      toggleMusicMuted,
      toggleSfxMuted,
      systemAudio,
      nowPlayingLabel,
      needsActivation,
      activateAudio,
      refreshAudioState,
    }),
    [
      play,
      playClueReveal,
      playBlocked,
      prefs,
      toggleMuted,
      setMusicVolume,
      setSfxVolume,
      toggleMusicMuted,
      toggleSfxMuted,
      systemAudio,
      nowPlayingLabel,
      needsActivation,
      activateAudio,
      refreshAudioState,
    ]
  );

  return (
    <HudSoundContext.Provider value={value}>
      {children}
    </HudSoundContext.Provider>
  );
};

export function useHudSound(): HudSoundContextValue {
  return useContext(HudSoundContext);
}
