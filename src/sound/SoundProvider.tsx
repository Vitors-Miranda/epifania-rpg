import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

export type HudSoundName = 'hover' | 'click' | 'tab' | 'confirm';

const SOUND_SRC: Record<HudSoundName, string> = {
  hover: '/sounds/hover.mp3',
  click: '/sounds/click.mp3',
  tab: '/sounds/tab_switch.mp3',
  confirm: '/sounds/confirm.mp3',
};

/**
 * Volumes baixos e confortáveis. O hover é quase inaudível e existe apenas
 * nos botões principais do dock e nos marca-páginas do livro.
 */
const SOUND_VOLUME: Record<HudSoundName, number> = {
  hover: 0.06,
  click: 0.24,
  tab: 0.24,
  confirm: 0.3,
};

/** Intervalo mínimo entre disparos do mesmo som (ms). */
const SOUND_COOLDOWN_MS: Record<HudSoundName, number> = {
  hover: 350,
  click: 90,
  tab: 120,
  confirm: 250,
};

/** Atraso do hover intent: só toca se o mouse ficar parado no alvo. */
const HOVER_INTENT_MS = 80;

/** Variação leve de playbackRate para evitar repetição mecânica. */
const PITCH_MIN = 0.94;
const PITCH_MAX = 1.06;

const MUTE_STORAGE_KEY = 'argus_hud_muted_v1';

/**
 * Som de hover: apenas elementos marcados com `data-hud="hover"`.
 * Som de clique: apenas elementos com `data-hud-click="click|tab|confirm"`.
 * Sem esses atributos, botões, cards, listas e inputs ficam em silêncio.
 */
const HOVER_SELECTOR = '[data-hud="hover"]';
const CLICK_SELECTOR = '[data-hud-click]';

interface HudSoundContextValue {
  play: (name: HudSoundName) => void;
  muted: boolean;
  toggleMuted: () => void;
}

const HudSoundContext = createContext<HudSoundContextValue>({
  play: () => {},
  muted: true,
  toggleMuted: () => {},
});

function readMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Provider global dos sons de HUD. Pré-carrega os arquivos de public/sounds
 * e aplica os sons por delegação de eventos, com foco em ações macro:
 *  - `data-hud="hover"`: hover com hover intent (80ms), volume 0.06 e
 *    cooldown de 350ms (só dock inferior e marca-páginas do livro);
 *  - `data-hud-click="click|tab|confirm"`: abre/fecha livro, troca
 *    marca-página, rola/força dados e confirma ações importantes.
 * Cada disparo recebe playbackRate aleatório entre 0.94 e 1.06. Arquivos
 * ausentes, bloqueio de autoplay e elementos desativados falham em silêncio.
 */
export const SoundProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [muted, setMuted] = useState<boolean>(() => readMuted());
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const poolRef = useRef<Partial<Record<HudSoundName, HTMLAudioElement>>>({});
  const lastPlayedRef = useRef<Record<HudSoundName, number>>({
    hover: 0,
    click: 0,
    tab: 0,
    confirm: 0,
  });

  // Pré-carrega os arquivos uma única vez.
  useEffect(() => {
    const pool = poolRef.current;
    (Object.keys(SOUND_SRC) as HudSoundName[]).forEach((name) => {
      try {
        const audio = new Audio();
        audio.preload = 'auto';
        audio.volume = SOUND_VOLUME[name];
        // Arquivo ausente ou formato inválido: ignora sem erro no console.
        audio.addEventListener('error', () => {});
        audio.src = SOUND_SRC[name];
        pool[name] = audio;
      } catch {
        // ambiente sem suporte a áudio
      }
    });
    return () => {
      (Object.keys(pool) as HudSoundName[]).forEach((name) => {
        delete pool[name];
      });
    };
  }, []);

  const play = useCallback((name: HudSoundName) => {
    if (mutedRef.current) return;
    const now =
      typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - lastPlayedRef.current[name] < SOUND_COOLDOWN_MS[name]) return;
    const audio = poolRef.current[name];
    if (!audio) return;
    lastPlayedRef.current[name] = now;
    try {
      audio.currentTime = 0;
      audio.playbackRate =
        PITCH_MIN + Math.random() * (PITCH_MAX - PITCH_MIN);
      const promise = audio.play();
      if (promise && typeof promise.catch === 'function') {
        promise.catch(() => {});
      }
    } catch {
      // autoplay bloqueado ou arquivo indisponível: falha em silêncio
    }
  }, []);

  // Delegação global: hover intent + cliques explícitos.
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
      // Mouse saiu antes do hover intent: cancela o som.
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

  const toggleMuted = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(MUTE_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // armazenamento indisponível: mantém em memória
      }
      return next;
    });
  }, []);

  const value = useMemo<HudSoundContextValue>(
    () => ({ play, muted, toggleMuted }),
    [play, muted, toggleMuted]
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
