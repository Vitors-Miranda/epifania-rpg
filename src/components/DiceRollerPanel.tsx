import React, { useEffect, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Dices,
  Flame,
  Minus,
  Plus,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { RollRequest } from '../types/character';
import { DieFace } from './DieFace';

interface DiceRollerPanelProps {
  rollRequest: RollRequest | null;
  pride: string;
  prideUsedInSession: boolean;
  onPushRoll: (stressAdded: number) => void;
  onDomHazardSanityLoss: () => void;
  onUsePride: () => void;
}

interface RollResult {
  dice: number[];
  pushed: boolean;
  pushAddedStress: boolean;
  prideBonusApplied: boolean;
  allowPush: boolean;
  isDomInvocation: boolean;
  domHazardLostSanity: boolean;
}

function rollD6(): number {
  return Math.floor(Math.random() * 6) + 1;
}

export const DiceRollerPanel: React.FC<DiceRollerPanelProps> = ({
  rollRequest,
  pride,
  prideUsedInSession,
  onPushRoll,
  onDomHazardSanityLoss,
  onUsePride,
}) => {
  const [freeMode, setFreeMode] = useState(false);
  const [freeDiceCount, setFreeDiceCount] = useState(1);
  const [modifier, setModifier] = useState(0);
  const [result, setResult] = useState<RollResult | null>(null);
  const [isRolling, setIsRolling] = useState(false);

  const animTimerRef = useRef<number | null>(null);
  const intervalRef = useRef<number | null>(null);

  const stopAnimationTimers = () => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (animTimerRef.current !== null) {
      window.clearTimeout(animTimerRef.current);
      animTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopAnimationTimers();
  }, []);

  const triggerAnimatedRoll = (
    count: number,
    options?: {
      keepSixesFrom?: number[];
      pushed?: boolean;
      allowPush?: boolean;
      isDomInvocation?: boolean;
    }
  ) => {
    const safeCount = Math.max(1, count);
    stopAnimationTimers();
    setIsRolling(true);

    const finalDice = options?.keepSixesFrom
      ? options.keepSixesFrom.map((d) => (d === 6 ? 6 : rollD6()))
      : Array.from({ length: safeCount }, rollD6);

    const hasOneOnPush = Boolean(options?.pushed && finalDice.includes(1));
    const hasOneOnDom = Boolean(
      options?.isDomInvocation && finalDice.includes(1)
    );

    setResult({
      dice: options?.keepSixesFrom
        ? options.keepSixesFrom.map((d) => (d === 6 ? 6 : rollD6()))
        : Array.from({ length: safeCount }, rollD6),
      pushed: Boolean(options?.pushed),
      pushAddedStress: false,
      prideBonusApplied: false,
      allowPush: options?.allowPush ?? true,
      isDomInvocation: Boolean(options?.isDomInvocation),
      domHazardLostSanity: false,
    });

    intervalRef.current = window.setInterval(() => {
      setResult((prev) =>
        prev
          ? {
              ...prev,
              dice: options?.keepSixesFrom
                ? options.keepSixesFrom.map((d) => (d === 6 ? 6 : rollD6()))
                : Array.from({ length: safeCount }, rollD6),
            }
          : prev
      );
    }, 75);

    animTimerRef.current = window.setTimeout(() => {
      stopAnimationTimers();
      setIsRolling(false);
      setResult({
        dice: finalDice,
        pushed: Boolean(options?.pushed),
        pushAddedStress: hasOneOnPush,
        prideBonusApplied: false,
        allowPush: options?.allowPush ?? true,
        isDomInvocation: Boolean(options?.isDomInvocation),
        domHazardLostSanity: hasOneOnDom,
      });

      if (options?.pushed) {
        onPushRoll(hasOneOnPush ? 1 : 0);
      }
      if (hasOneOnDom) {
        onDomHazardSanityLoss();
      }
    }, 420);
  };

  useEffect(() => {
    if (!rollRequest) return;
    setFreeMode(false);
    setModifier(0);

    if (rollRequest.autoRoll) {
      const total = Math.max(1, rollRequest.baseDice + rollRequest.equipmentDice);
      triggerAnimatedRoll(total, {
        allowPush: rollRequest.allowPush,
        isDomInvocation: rollRequest.isDomInvocation,
      });
    } else {
      setResult(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rollRequest?.id]);

  const baseCount = rollRequest?.baseDice ?? 0;
  const equipCount = rollRequest?.equipmentDice ?? 0;
  const totalPool = freeMode
    ? freeDiceCount
    : Math.max(1, baseCount + equipCount + modifier);

  const handleRollClick = () => {
    if (freeMode) {
      triggerAnimatedRoll(freeDiceCount, {
        allowPush: true,
        isDomInvocation: false,
      });
      return;
    }
    if (!rollRequest) return;
    triggerAnimatedRoll(totalPool, {
      allowPush: rollRequest.allowPush,
      isDomInvocation: rollRequest.isDomInvocation,
    });
  };

  const handlePush = () => {
    if (!result || result.pushed || !result.allowPush || isRolling) return;
    triggerAnimatedRoll(result.dice.length, {
      keepSixesFrom: result.dice,
      pushed: true,
      allowPush: result.allowPush,
      isDomInvocation: false,
    });
  };

  const handleApplyPride = () => {
    if (!result || prideUsedInSession || result.prideBonusApplied || isRolling) {
      return;
    }
    onUsePride();
    setResult({
      ...result,
      prideBonusApplied: true,
    });
  };

  const baseSuccesses = result
    ? result.dice.filter((d) => d === 6).length
    : 0;
  const totalSuccesses =
    baseSuccesses + (result?.prideBonusApplied ? 1 : 0);
  const onesCount = result ? result.dice.filter((d) => d === 1).length : 0;

  return (
    <section
      aria-labelledby="heading-dice-roller"
      className="rounded-2xl border border-parchment-300 bg-parchment-50 p-3.5 shadow-sm"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-argus-900 text-brass-400">
            <Dices className="h-3.5 w-3.5" />
          </div>
          <h2
            id="heading-dice-roller"
            className="font-editorial text-lg font-semibold text-stone-900"
          >
            Rolar dados
          </h2>
        </div>

        <button
          type="button"
          onClick={() => {
            setFreeMode((prev) => !prev);
            setResult(null);
          }}
          className={`rounded-lg border px-2 py-1 font-mono text-[10px] font-semibold transition ${
            freeMode
              ? 'border-argus-800 bg-argus-900 text-brass-400'
              : 'border-parchment-300 bg-white text-stone-600 hover:bg-parchment-100'
          }`}
        >
          Modo Livre
        </button>
      </div>

      {freeMode ? (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-parchment-200 bg-parchment-100/80 px-3 py-2">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                Dados avulsos:
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setFreeDiceCount((c) => Math.max(1, c - 1))}
                  disabled={freeDiceCount <= 1}
                  aria-label="Diminuir dados avulsos"
                  className="flex h-6 w-6 items-center justify-center rounded-md border border-parchment-300 bg-white text-stone-700 hover:bg-parchment-100 disabled:opacity-40"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="w-9 text-center font-mono text-xs font-bold text-stone-900">
                  {freeDiceCount}d6
                </span>
                <button
                  type="button"
                  onClick={() => setFreeDiceCount((c) => Math.min(12, c + 1))}
                  disabled={freeDiceCount >= 12}
                  aria-label="Aumentar dados avulsos"
                  className="flex h-6 w-6 items-center justify-center rounded-md border border-parchment-300 bg-white text-stone-700 hover:bg-parchment-100 disabled:opacity-40"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRollClick}
              disabled={isRolling}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-argus-900 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-argus-800 disabled:opacity-60"
            >
              <Dices className="h-3.5 w-3.5 text-brass-400" />
              <span>{isRolling ? 'Rolando...' : 'Rolar'}</span>
            </button>
          </div>
        </div>
      ) : !rollRequest ? (
        <div className="rounded-xl border border-dashed border-parchment-300 bg-parchment-100/60 px-3 py-4 text-center">
          <p className="text-xs font-medium text-stone-700">
            Clique em um <strong>Atributo</strong>, <strong>Perícia</strong>,{' '}
            <strong>Atacar</strong>, <strong>Absorver</strong> ou{' '}
            <strong>Invocar</strong> para montar a parada.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="rounded-xl border border-parchment-200 bg-parchment-100/80 px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-semibold text-stone-900">
                {rollRequest.label}
              </span>
              {rollRequest.isDomInvocation ? (
                <span className="shrink-0 rounded-md bg-brass-500 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                  Rolagem de Dom
                </span>
              ) : (
                <span className="shrink-0 rounded-md bg-argus-900 px-2 py-0.5 font-mono text-[11px] font-bold text-parchment-50">
                  {totalPool}d6
                </span>
              )}
            </div>

            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[10px] text-stone-600">
                Base: <strong>{baseCount}d6</strong> + Equip:{' '}
                <strong>{equipCount}d6</strong> + Mod:{' '}
                <strong
                  className={
                    modifier > 0
                      ? 'text-emerald-700'
                      : modifier < 0
                      ? 'text-red-700'
                      : 'text-stone-700'
                  }
                >
                  {modifier > 0 ? `+${modifier}` : modifier}
                </strong>{' '}
                = <strong className="text-argus-900">{totalPool}d6</strong>
              </span>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setModifier((m) => Math.max(-3, m - 1))}
                  disabled={modifier <= -3}
                  aria-label="Reduzir modificador"
                  className="flex h-5 w-5 items-center justify-center rounded border border-parchment-300 bg-white text-stone-700 hover:bg-parchment-200 disabled:opacity-35"
                >
                  <Minus className="h-2.5 w-2.5" />
                </button>
                <span className="w-7 text-center font-mono text-[10px] font-bold text-stone-800">
                  {modifier > 0 ? `+${modifier}` : modifier}
                </span>
                <button
                  type="button"
                  onClick={() => setModifier((m) => Math.min(3, m + 1))}
                  disabled={modifier >= 3}
                  aria-label="Aumentar modificador"
                  className="flex h-5 w-5 items-center justify-center rounded border border-parchment-300 bg-white text-stone-700 hover:bg-parchment-200 disabled:opacity-35"
                >
                  <Plus className="h-2.5 w-2.5" />
                </button>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRollClick}
            disabled={isRolling}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-argus-900 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-argus-800 active:scale-[0.99] disabled:opacity-60"
          >
            <Dices className="h-3.5 w-3.5 text-brass-400" />
            <span>
              {isRolling ? 'Rolando...' : `Rolar (${totalPool}d6)`}
            </span>
          </button>
        </div>
      )}

      {result && (
        <div className="mt-2.5 space-y-2 border-t border-parchment-200 pt-2.5">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-parchment-300 bg-white px-3 py-1.5">
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono text-[10px] uppercase tracking-wider text-stone-400">
                Sucessos (6):
              </span>
              <span
                className={`font-mono text-base font-bold ${
                  totalSuccesses > 0 ? 'text-argus-800' : 'text-stone-500'
                }`}
              >
                {isRolling ? '—' : totalSuccesses}
              </span>
              {result.prideBonusApplied && (
                <span className="font-mono text-[10px] font-semibold text-brass-600">
                  (+1 Orgulho)
                </span>
              )}
            </div>

            {!isRolling && (
              <div>
                {result.isDomInvocation && onesCount > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-red-800">
                    <AlertTriangle className="h-3 w-3" />
                    Azar no Dom (−1 Sanidade)
                  </span>
                ) : result.pushed && result.pushAddedStress ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-red-800">
                    <AlertOctagon className="h-3 w-3" />
                    {onesCount}× "1" (+1 Estresse)
                  </span>
                ) : totalSuccesses > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-800">
                    <Trophy className="h-3 w-3" />
                    Sucesso
                  </span>
                ) : onesCount > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-red-700">
                    {onesCount}× Azar (1)
                  </span>
                ) : (
                  <span className="rounded-full bg-stone-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-stone-600">
                    Falha
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {result.dice.map((die, idx) => (
              <DieFace
                key={`die-${idx}`}
                value={die}
                isRolling={isRolling}
                pushed={result.pushed}
              />
            ))}
          </div>

          {result.domHazardLostSanity && !isRolling && (
            <div className="flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-100 px-2.5 py-1.5 text-[11px] font-semibold text-red-900">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-700" />
              <span>
                Azar na Rolagem de Dom (resultado 1): perda direta de{' '}
                <strong>−1 Sanidade</strong>!
              </span>
            </div>
          )}

          {result.pushed && !isRolling && (
            <p className="font-mono text-[10px] text-stone-500">
              {result.pushAddedStress
                ? '⚠ Tirou 1 ao forçar: +1 Estresse adicionado.'
                : '✓ Nenhum 1 ao forçar: sem Estresse adicionado.'}
            </p>
          )}

          <div className="flex flex-wrap gap-1.5">
            {result.allowPush ? (
              <button
                type="button"
                onClick={handlePush}
                disabled={isRolling || result.pushed}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-argus-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-argus-800 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Flame className="h-3.5 w-3.5 text-brass-400" />
                <span>
                  {result.pushed ? 'Rolagem Forçada' : 'Forçar Rolagem'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled
                className="flex-1 cursor-not-allowed rounded-xl border border-parchment-200 bg-parchment-100 px-3 py-1.5 text-center font-mono text-[10px] text-stone-500 opacity-75"
              >
                {result.isDomInvocation
                  ? 'Rolagem de Dom — Forçar Rolagem desabilitado'
                  : 'Rolagem de proteção — Forçar desabilitado'}
              </button>
            )}

            {pride.trim() &&
              !prideUsedInSession &&
              !result.prideBonusApplied &&
              !isRolling && (
                <button
                  type="button"
                  onClick={handleApplyPride}
                  title={`Orgulho: ${pride}`}
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-brass-500/45 bg-brass-100 px-2.5 py-1.5 text-xs font-semibold text-brass-600 transition hover:bg-brass-400/25"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>+1 Orgulho</span>
                </button>
              )}
          </div>
        </div>
      )}
    </section>
  );
};
