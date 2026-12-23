import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Eraser, Flame, Minus, Plus, Sparkles, X } from 'lucide-react';
import type { RollRequest } from '../types/character';
import { useHudSound } from '../sound/SoundProvider';
import {
  DiceTray3D,
  type DiceTray3DHandle,
  type DieSides,
  type TrayDieResult,
} from './DiceTray3D';

interface DiceRollerModalProps {
  open: boolean;
  onClose: () => void;
  /** Parada montada a partir da ficha (atributo, perícia, arma ou dom). */
  rollRequest: RollRequest | null;
  pride: string;
  prideUsedInSession: boolean;
  onPushRoll: (stressAdded: number) => void;
  onDomHazardSanityLoss: () => void;
  onUsePride: () => void;
}

interface RollOutcome {
  expression: string;
  successes: number;
  ones: number;
  pushed: boolean;
  pushAddedStress: boolean;
  prideBonusApplied: boolean;
  allowPush: boolean;
  isDomInvocation: boolean;
  domHazardLostSanity: boolean;
}

interface PendingMeta {
  kind: 'roll' | 'push';
  allowPush: boolean;
  isDomInvocation: boolean;
}

const SIDES_ORDER: DieSides[] = [4, 6, 8, 10, 12, 20];
const DND_MIME = 'application/x-argus-die';
const MAX_POOL = 12;

const DIE_GLYPH_POINTS: Record<DieSides, string> = {
  4: '10,2 18,17 2,17',
  6: '3.5,3.5 16.5,3.5 16.5,16.5 3.5,16.5',
  8: '10,1.5 18.5,10 10,18.5 1.5,10',
  10: '10,1.5 17.5,8 14,18.5 6,18.5 2.5,8',
  12: '10,2 18,8.5 15,18 5,18 2,8.5',
  20: '10,1.5 17.5,6 17.5,14 10,18.5 2.5,14 2.5,6',
};

const DieGlyph: React.FC<{ sides: DieSides }> = ({ sides }) => (
  <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
    <polygon
      points={DIE_GLYPH_POINTS[sides]}
      fill="rgba(27, 46, 36, 0.9)"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
  </svg>
);

function summarizeDice(dice: TrayDieResult[]): string {
  const counts = new Map<number, number>();
  dice.forEach((die) => {
    counts.set(die.sides, (counts.get(die.sides) ?? 0) + 1);
  });
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([sides, count]) => `${count}d${sides}`)
    .join(' + ');
}

function emptyCounts(): Record<DieSides, number> {
  return { 4: 0, 6: 0, 8: 0, 10: 0, 12: 0, 20: 0 };
}

/**
 * Modal principal de rolagem 3D: bandeja hexagonal ampla, coluna esquerda
 * fina com os tipos de dado, ajuste rápido da parada no canto inferior
 * direito e barra inferior enxuta com Rolar / Forçar Rolagem / Limpar.
 */
export const DiceRollerModal: React.FC<DiceRollerModalProps> = ({
  open,
  onClose,
  rollRequest,
  pride,
  prideUsedInSession,
  onPushRoll,
  onDomHazardSanityLoss,
  onUsePride,
}) => {
  const reduced = useReducedMotion();
  const { play } = useHudSound();
  const trayRef = useRef<DiceTray3DHandle | null>(null);
  const pendingMetaRef = useRef<PendingMeta | null>(null);

  const [selectedSides, setSelectedSides] = useState<DieSides>(6);
  const [poolCount, setPoolCount] = useState(1);
  const [result, setResult] = useState<RollOutcome | null>(null);
  const [busy, setBusy] = useState(false);
  const [trayCounts, setTrayCounts] = useState<Record<DieSides, number>>(
    emptyCounts
  );

  // Fechar com Esc
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Ao abrir (ou trocar a parada vinda da ficha): monta a bandeja do zero
  useEffect(() => {
    if (!open) {
      pendingMetaRef.current = null;
      return;
    }
    setSelectedSides(6);
    setResult(null);
    pendingMetaRef.current = null;
    if (rollRequest) {
      const total = Math.max(
        1,
        Math.floor(rollRequest.baseDice + rollRequest.equipmentDice)
      );
      setPoolCount(total);
      trayRef.current?.clear();
      if (rollRequest.autoRoll) {
        pendingMetaRef.current = {
          kind: 'roll',
          allowPush: rollRequest.allowPush,
          isDomInvocation: Boolean(rollRequest.isDomInvocation),
        };
        play('diceRoll');
        trayRef.current?.throwPool(6, total);
      }
    } else {
      setPoolCount(1);
      trayRef.current?.clear();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, rollRequest?.id]);

  const handleTraySettle = useCallback(
    (dice: TrayDieResult[]) => {
      const meta = pendingMetaRef.current;
      pendingMetaRef.current = null;

      if (dice.length === 0) {
        setResult(null);
        return;
      }

      const values = dice.map((d) => d.value);
      const successes = values.filter((v) => v === 6).length;
      const ones = values.filter((v) => v === 1).length;
      const expression = summarizeDice(dice);

      // Sons de resultado: uma única vez ao estabilizar (nunca em loop).
      if (meta?.kind === 'roll') {
        if (successes > 0) play('diceSuccess');
        if (ones > 0) {
          if (successes > 0) {
            window.setTimeout(() => play('diceBane'), 220);
          } else {
            play('diceBane');
          }
        }
      } else if (meta?.kind === 'push') {
        const pushedOne = dice.some((d) => !d.locked && d.value === 1);
        const pushedSix = dice.some((d) => !d.locked && d.value === 6);
        if (pushedOne) play('diceBane');
        else if (pushedSix) play('diceSuccess');
      }

      if (meta?.kind === 'push') {
        // Estresse só entra se um dado RE-ROLADO tirar 1 (os 1 travados são da rolagem anterior)
        const hasOne = dice.some((d) => !d.locked && d.value === 1);
        setResult((prev) => ({
          expression,
          successes,
          ones,
          pushed: true,
          pushAddedStress: hasOne,
          prideBonusApplied: prev?.prideBonusApplied ?? false,
          allowPush: meta.allowPush,
          isDomInvocation: false,
          domHazardLostSanity: false,
        }));
        onPushRoll(hasOne ? 1 : 0);
        return;
      }

      if (meta?.kind === 'roll') {
        const hasOneDom = meta.isDomInvocation && ones > 0;
        setResult({
          expression,
          successes,
          ones,
          pushed: false,
          pushAddedStress: false,
          prideBonusApplied: false,
          allowPush: meta.allowPush,
          isDomInvocation: meta.isDomInvocation,
          domHazardLostSanity: hasOneDom,
        });
        if (hasOneDom) onDomHazardSanityLoss();
        return;
      }

      // Dados adicionados/removidos manualmente na bandeja
      setResult((prev) => ({
        expression,
        successes,
        ones,
        pushed: prev?.pushed ?? false,
        pushAddedStress: prev?.pushAddedStress ?? false,
        prideBonusApplied: prev?.prideBonusApplied ?? false,
        allowPush: prev?.allowPush ?? true,
        isDomInvocation: prev?.isDomInvocation ?? false,
        domHazardLostSanity: prev?.domHazardLostSanity ?? false,
      }));
    },
    [onPushRoll, onDomHazardSanityLoss, play]
  );

  const handleRollingChange = useCallback((rolling: boolean) => {
    setBusy(rolling);
  }, []);

  const handleDiceChange = useCallback((dice: TrayDieResult[]) => {
    const next = emptyCounts();
    dice.forEach((die) => {
      next[die.sides] += 1;
    });
    setTrayCounts(next);
  }, []);

  const handleSelectSides = (sides: DieSides) => {
    setSelectedSides(sides);
  };

  const handleSpawnFromColumn = (sides: DieSides) => {
    setSelectedSides(sides);
    if (busy) return;
    pendingMetaRef.current = null;
    play('diceRoll');
    trayRef.current?.spawnDie(sides);
  };

  const handleDragStart = (
    event: React.DragEvent<HTMLButtonElement>,
    sides: DieSides
  ) => {
    event.dataTransfer.setData(DND_MIME, String(sides));
    event.dataTransfer.setData('text/plain', `d${sides}`);
    event.dataTransfer.effectAllowed = 'copy';
  };

  const handleRemoveUnit = () => {
    if (busy) return;
    const inTray = trayCounts[selectedSides] ?? 0;
    setPoolCount((count) => Math.max(1, count - 1));
    if (inTray > 0) {
      pendingMetaRef.current = null;
      trayRef.current?.removeDie(selectedSides);
    }
  };

  const adjustPool = (delta: number) => {
    if (busy) return;
    const next = Math.min(MAX_POOL, Math.max(1, poolCount + delta));
    if (next === poolCount) return;
    setPoolCount(next);
    setResult(null);
    pendingMetaRef.current = null;
    trayRef.current?.clear();
  };

  const handleRoll = () => {
    if (busy) return;
    pendingMetaRef.current = {
      kind: 'roll',
      allowPush: rollRequest?.allowPush ?? true,
      isDomInvocation: Boolean(rollRequest?.isDomInvocation),
    };
    setResult(null);
    play('diceRoll');
    trayRef.current?.throwPool(selectedSides, poolCount);
  };

  const handlePush = () => {
    if (!result || result.pushed || !result.allowPush || busy) return;
    pendingMetaRef.current = {
      kind: 'push',
      allowPush: result.allowPush,
      isDomInvocation: false,
    };
    play('dicePush');
    trayRef.current?.pushMisses();
  };

  const handleClear = () => {
    if (busy) return;
    pendingMetaRef.current = null;
    setResult(null);
    trayRef.current?.clear();
  };

  const handleApplyPride = () => {
    if (!result || prideUsedInSession || result.prideBonusApplied || busy) {
      return;
    }
    onUsePride();
    setResult({ ...result, prideBonusApplied: true });
  };

  const totalSuccesses =
    (result?.successes ?? 0) + (result?.prideBonusApplied ? 1 : 0);
  const minRoll = poolCount;
  const maxRoll = poolCount * selectedSides;

  const canUsePride = useMemo(
    () =>
      Boolean(pride.trim()) &&
      !prideUsedInSession &&
      Boolean(result) &&
      !result?.prideBonusApplied &&
      !busy,
    [pride, prideUsedInSession, result, busy]
  );

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="dice-modal"
          className="epifania-dark fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-2 backdrop-blur-sm sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.2 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) onClose();
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Mesa de rolagem 3D"
            className="relative flex h-[72vh] max-h-[760px] min-h-[420px] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-brass-500/35 bg-[#0a110d] shadow-[0_44px_90px_-28px_rgba(0,0,0,0.95),inset_0_0_0_1px_rgba(212,168,83,0.1)]"
            initial={reduced ? false : { opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
            transition={{
              duration: reduced ? 0 : 0.26,
              ease: [0.22, 1, 0.36, 1],
            }}
            onMouseDown={(event) => event.stopPropagation()}
          >
            {/* Fechar discreto */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar mesa de rolagem"
              title="Fechar (Esc)"
              data-hud-click="click"
              className="absolute right-3 top-3 z-30 flex h-8 w-8 items-center justify-center rounded-full border border-brass-500/30 bg-[#07100b]/80 text-brass-200/80 backdrop-blur transition hover:border-brass-400/70 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex min-h-0 flex-1">
              {/* Coluna lateral esquerda fina: tipos de dado */}
              <aside className="relative z-20 flex w-14 shrink-0 flex-col items-center gap-1 overflow-y-auto border-r border-brass-500/20 bg-[#07100b]/85 px-1 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {SIDES_ORDER.map((sides) => {
                  const isDefault = sides === 6;
                  const isSelected = selectedSides === sides;
                  const count = trayCounts[sides] ?? 0;
                  return (
                    <React.Fragment key={sides}>
                      <button
                        type="button"
                        draggable
                        onDragStart={(e) => handleDragStart(e, sides)}
                        onClick={() => handleSelectSides(sides)}
                        onDoubleClick={() => handleSpawnFromColumn(sides)}
                        title={`d${sides} — clique para selecionar, arraste para a bandeja`}
                        aria-label={`Selecionar dado d${sides}`}
                        aria-pressed={isSelected}
                        className={`relative flex w-11 shrink-0 cursor-grab flex-col items-center gap-0.5 rounded-xl border py-1.5 transition active:cursor-grabbing ${
                          isSelected
                            ? 'border-brass-400/70 bg-[#12241c] text-brass-300 shadow-[0_2px_10px_rgba(0,0,0,0.5)]'
                            : isDefault
                              ? 'border-brass-500/35 bg-[#0d1b15] text-brass-300/85 hover:border-brass-400/55'
                              : 'border-transparent text-parchment-200/45 hover:border-brass-500/25 hover:bg-[#0b1611] hover:text-brass-300/80'
                        }`}
                      >
                        <DieGlyph sides={sides} />
                        <span className="font-mono text-[9px] font-bold leading-none">
                          d{sides}
                        </span>
                        {count > 0 && (
                          <span
                            className="absolute -right-1 -top-1 rounded-full bg-brass-450 px-1.5 py-0.5 font-mono text-[8px] font-bold leading-none text-argus-950 shadow"
                            aria-label={`${count} dados d${sides} na bandeja`}
                          >
                            ×{count}
                          </span>
                        )}
                      </button>
                      {isSelected && (
                        <button
                          type="button"
                          onClick={handleRemoveUnit}
                          disabled={busy || (count === 0 && poolCount <= 1)}
                          title={`Remover um d${sides} da parada`}
                          aria-label={`Remover um dado d${sides}`}
                          className="flex h-5 w-7 shrink-0 items-center justify-center rounded-md border border-brass-500/30 bg-[#0b1611] text-brass-200/75 transition hover:border-brass-400/60 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                      )}
                    </React.Fragment>
                  );
                })}
              </aside>

              {/* Bandeja 3D + barra inferior + ajuste de parada */}
              <div className="relative min-h-0 min-w-0 flex-1">
                <DiceTray3D
                  ref={trayRef}
                  onSettle={handleTraySettle}
                  onRollingChange={handleRollingChange}
                  onDiceChange={handleDiceChange}
                  onClear={handleClear}
                  className="h-full rounded-none border-0 shadow-none"
                />

                {/* Barra inferior central enxuta */}
                <div className="pointer-events-none absolute inset-x-0 bottom-[4.25rem] z-20 flex justify-center px-3 sm:bottom-3 sm:pr-36">
                  <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-full border border-brass-500/30 bg-[#07100b]/85 px-3.5 py-1.5 text-[11px] text-parchment-100/90 shadow-[0_10px_28px_-12px_rgba(0,0,0,0.9)] backdrop-blur-md">
                    {result && !busy ? (
                      <>
                        <span className="font-mono text-[11px] font-semibold tabular-nums">
                          {result.expression} • Sucessos (6):{' '}
                          <strong className="text-emerald-300">
                            {totalSuccesses}
                          </strong>{' '}
                          • Azar (1):{' '}
                          <strong
                            className={
                              result.ones > 0
                                ? 'text-rose-300'
                                : 'text-parchment-100/70'
                            }
                          >
                            {result.ones}
                          </strong>
                          {result.prideBonusApplied && (
                            <span className="ml-1 text-brass-300">
                              (+1 Orgulho)
                            </span>
                          )}
                          {result.isDomInvocation && result.ones > 0 && (
                            <span className="ml-1 text-rose-300">
                              • −1 Sanidade (Dom)
                            </span>
                          )}
                        </span>

                        {result.allowPush && !result.pushed && (
                          <button
                            type="button"
                            onClick={handlePush}
                            data-hud-click="click"
                            className="inline-flex items-center gap-1.5 rounded-full bg-brass-450 px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-argus-950 transition hover:bg-brass-400"
                          >
                            <Flame className="h-3 w-3" />
                            Forçar Rolagem
                          </button>
                        )}
                        {result.pushed && (
                          <span className="font-mono text-[9px] uppercase tracking-wider text-brass-300/80">
                            Rolagem forçada
                          </span>
                        )}
                        {canUsePride && (
                          <button
                            type="button"
                            onClick={handleApplyPride}
                            title={`Orgulho: ${pride}`}
                            className="inline-flex items-center gap-1 rounded-full border border-brass-500/40 px-2.5 py-1 text-[10px] font-semibold text-brass-200 transition hover:border-brass-400/70 hover:text-white"
                          >
                            <Sparkles className="h-3 w-3" />
                            +1 Orgulho
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleClear}
                          title="Limpar bandeja"
                          aria-label="Limpar bandeja"
                          data-hud-click="click"
                          className="flex h-7 w-7 items-center justify-center rounded-full border border-brass-500/25 text-parchment-200/65 transition hover:border-brass-400/60 hover:text-brass-200"
                        >
                          <Eraser className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="max-w-[220px] truncate font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-brass-300/85">
                          {busy
                            ? 'Rolando...'
                            : rollRequest
                              ? rollRequest.label
                              : 'Parada livre'}
                        </span>
                        <span className="font-mono text-[11px] font-semibold tabular-nums text-parchment-100/85">
                          {poolCount}d{selectedSides} · mín {minRoll} · máx{' '}
                          {maxRoll}
                        </span>
                        <button
                          type="button"
                          onClick={handleRoll}
                          disabled={busy}
                          data-hud-click="click"
                          className="inline-flex items-center gap-1.5 rounded-full bg-brass-450 px-3.5 py-1 text-[10px] font-bold uppercase tracking-wide text-argus-950 transition hover:bg-brass-400 disabled:cursor-wait disabled:opacity-60"
                        >
                          {busy ? 'Rolando...' : 'Rolar'}
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Canto inferior direito: - / + da parada */}
                <div className="absolute bottom-3 right-3 z-20 flex items-center gap-0.5 rounded-full border border-brass-500/30 bg-[#07100b]/85 p-1 text-parchment-100/90 shadow-[0_10px_28px_-12px_rgba(0,0,0,0.9)] backdrop-blur-md">
                  <button
                    type="button"
                    onClick={() => adjustPool(-1)}
                    disabled={busy || poolCount <= 1}
                    aria-label="Diminuir parada de dados"
                    title="Diminuir parada"
                    className="flex h-7 w-7 items-center justify-center rounded-full text-parchment-200/75 transition hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-9 text-center font-mono text-xs font-bold tabular-nums">
                    {poolCount}d{selectedSides}
                  </span>
                  <button
                    type="button"
                    onClick={() => adjustPool(1)}
                    disabled={busy || poolCount >= MAX_POOL}
                    aria-label="Aumentar parada de dados"
                    title="Aumentar parada"
                    className="flex h-7 w-7 items-center justify-center rounded-full text-parchment-200/75 transition hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
