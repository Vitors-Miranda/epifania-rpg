import React, { useEffect, useRef, useState } from 'react';
import {
  AlertOctagon,
  Dices,
  Flame,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  ATTRIBUTE_DEFINITIONS,
  SKILL_DEFINITIONS,
  type AttributeKey,
} from '../config/campaignConfig';
import type { AttributesMap, RollRequest } from '../types/character';

interface DiceRollerPanelProps {
  attributes: AttributesMap;
  skills: Record<string, number>;
  externalRollRequest: RollRequest | null;
  hasGift: boolean;
  pride: string;
  prideUsedInSession: boolean;
  onPushRoll: (stressAdded: number) => void;
  onUsePride: () => void;
}

interface RollResult {
  baseDice: number[];
  pushed: boolean;
  pushAddedStress: boolean;
  prideBonusApplied: boolean;
  gainedWillpower: boolean;
}

function rollD6(): number {
  return Math.floor(Math.random() * 6) + 1;
}

const PIP_LAYOUTS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

interface DieFaceProps {
  value: number;
  isRolling: boolean;
  pushed: boolean;
}

const DieFace: React.FC<DieFaceProps> = ({ value, isRolling, pushed }) => {
  const isSuccess = value === 6;
  const isHazard = value === 1;
  const activePips = PIP_LAYOUTS[value] ?? [];

  let containerClasses =
    'border-parchment-300 bg-white text-stone-800 shadow-[inset_0_-2px_0_rgba(28,25,23,0.08)]';
  let pipClass = 'bg-stone-300';
  let badgeLabel: string | null = null;

  if (isSuccess) {
    containerClasses =
      'border-brass-500 bg-argus-900 text-brass-400 shadow-[0_2px_8px_rgba(27,46,36,0.3)]';
    pipClass = 'bg-brass-400/45';
    badgeLabel = '✦';
  } else if (isHazard) {
    containerClasses = pushed
      ? 'border-red-500 bg-red-100 text-red-800 shadow-[inset_0_-2px_0_rgba(220,38,38,0.18)]'
      : 'border-red-300 bg-red-50/90 text-red-700 shadow-[inset_0_-2px_0_rgba(220,38,38,0.12)]';
    pipClass = 'bg-red-300/70';
    badgeLabel = '!';
  }

  return (
    <div
      className={`relative flex h-12 w-11 flex-col items-center justify-between rounded-xl border p-1 transition-all duration-150 ${containerClasses} ${
        isRolling ? 'animate-die-tumble opacity-90' : ''
      }`}
      aria-label={`Dado d6: ${value}`}
    >
      {/* Badge discreto de sucesso (6) ou azar (1) */}
      {badgeLabel && !isRolling && (
        <span
          className={`absolute -right-1 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full font-mono text-[8px] font-bold leading-none shadow-sm ${
            isSuccess ? 'bg-brass-500 text-white' : 'bg-red-600 text-white'
          }`}
        >
          {badgeLabel}
        </span>
      )}

      {/* Número sorteado em grande destaque no topo/centro da face */}
      <span className="font-mono text-base font-extrabold leading-none tracking-tight">
        {value}
      </span>

      {/* Mini matriz 3x3 de pontos clássicos da face do d6 */}
      <div className="grid grid-cols-3 gap-[2px] pb-0.5">
        {Array.from({ length: 9 }).map((_, idx) => (
          <span
            key={idx}
            className={`h-1 w-1 rounded-full ${
              activePips.includes(idx) ? pipClass : 'bg-transparent'
            }`}
          />
        ))}
      </div>
    </div>
  );
};

export const DiceRollerPanel: React.FC<DiceRollerPanelProps> = ({
  attributes,
  skills,
  externalRollRequest,
  hasGift,
  pride,
  prideUsedInSession,
  onPushRoll,
  onUsePride,
}) => {
  const [selectedAttribute, setSelectedAttribute] =
    useState<AttributeKey>('INT');
  const [selectedSkillId, setSelectedSkillId] = useState<string>('');
  const [result, setResult] = useState<RollResult | null>(null);
  const [isRolling, setIsRolling] = useState(false);

  const animTimerRef = useRef<number | null>(null);
  const intervalRef = useRef<number | null>(null);

  const selectedAttrDef =
    ATTRIBUTE_DEFINITIONS.find((a) => a.key === selectedAttribute) ??
    ATTRIBUTE_DEFINITIONS[0];
  const selectedSkillDef = SKILL_DEFINITIONS.find(
    (s) => s.id === selectedSkillId
  );

  const attrDice = attributes[selectedAttribute];
  const skillDice = selectedSkillDef ? skills[selectedSkillDef.id] ?? 0 : 0;
  const totalBaseDice = attrDice + skillDice;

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
    baseCount: number,
    options?: {
      keepSixesFrom?: number[];
      pushed?: boolean;
      gainedWillpower?: boolean;
    }
  ) => {
    stopAnimationTimers();
    setIsRolling(true);

    const finalBase = options?.keepSixesFrom
      ? options.keepSixesFrom.map((d) => (d === 6 ? 6 : rollD6()))
      : Array.from({ length: baseCount }, rollD6);

    const hasOneOnPush = Boolean(options?.pushed && finalBase.includes(1));

    setResult({
      baseDice: options?.keepSixesFrom
        ? options.keepSixesFrom.map((d) => (d === 6 ? 6 : rollD6()))
        : Array.from({ length: baseCount }, rollD6),
      pushed: Boolean(options?.pushed),
      pushAddedStress: false,
      prideBonusApplied: false,
      gainedWillpower: Boolean(options?.gainedWillpower),
    });

    intervalRef.current = window.setInterval(() => {
      setResult((prev) =>
        prev
          ? {
              ...prev,
              baseDice: options?.keepSixesFrom
                ? options.keepSixesFrom.map((d) => (d === 6 ? 6 : rollD6()))
                : Array.from({ length: baseCount }, rollD6),
            }
          : prev
      );
    }, 75);

    animTimerRef.current = window.setTimeout(() => {
      stopAnimationTimers();
      setIsRolling(false);
      setResult({
        baseDice: finalBase,
        pushed: Boolean(options?.pushed),
        pushAddedStress: hasOneOnPush,
        prideBonusApplied: false,
        gainedWillpower: Boolean(options?.gainedWillpower),
      });

      // Estresse só é adicionado ao forçar se algum dado tirar 1
      if (options?.pushed) {
        onPushRoll(hasOneOnPush ? 1 : 0);
      }
    }, 450);
  };

  // Quando o jogador clica em uma Perícia Selecionada na coluna esquerda, preenche os selects e rola
  useEffect(() => {
    if (!externalRollRequest) return;
    setSelectedAttribute(externalRollRequest.attributeKey);
    setSelectedSkillId(externalRollRequest.skillId ?? '');
    triggerAnimatedRoll(externalRollRequest.totalDice);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalRollRequest?.id]);

  const handleRollClick = () => {
    triggerAnimatedRoll(totalBaseDice);
  };

  const handlePush = () => {
    if (!result || result.pushed || isRolling) return;
    triggerAnimatedRoll(result.baseDice.length, {
      keepSixesFrom: result.baseDice,
      pushed: true,
      gainedWillpower: hasGift,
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
    ? result.baseDice.filter((d) => d === 6).length
    : 0;
  const totalSuccesses =
    baseSuccesses + (result?.prideBonusApplied ? 1 : 0);

  const baseOnes = result ? result.baseDice.filter((d) => d === 1).length : 0;

  return (
    <section
      aria-labelledby="heading-dice-roller"
      className="rounded-2xl border border-parchment-300 bg-parchment-50 p-4 shadow-sm"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-argus-900 text-brass-400">
            <Dices className="h-4 w-4" />
          </div>
          <h2
            id="heading-dice-roller"
            className="font-editorial text-lg font-semibold text-stone-900"
          >
            Rolar dados
          </h2>
        </div>

        <span className="rounded-md bg-argus-900 px-2 py-0.5 font-mono text-[11px] font-bold text-parchment-50">
          {totalBaseDice}d6
        </span>
      </div>

      {/* Seletores compactos de Atributo e Perícia */}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label
            htmlFor="roller-attribute-select"
            className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500"
          >
            Atributo
          </label>
          <select
            id="roller-attribute-select"
            value={selectedAttribute}
            onChange={(e) => setSelectedAttribute(e.target.value as AttributeKey)}
            className="w-full rounded-xl border border-parchment-300 bg-white px-2.5 py-2 text-xs font-medium text-stone-800 outline-none focus:border-argus-700"
          >
            {ATTRIBUTE_DEFINITIONS.map((def) => (
              <option key={def.key} value={def.key}>
                {def.name} ({attributes[def.key]})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="roller-skill-select"
            className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500"
          >
            Perícia
          </label>
          <select
            id="roller-skill-select"
            value={selectedSkillId}
            onChange={(e) => setSelectedSkillId(e.target.value)}
            className="w-full rounded-xl border border-parchment-300 bg-white px-2.5 py-2 text-xs font-medium text-stone-800 outline-none focus:border-argus-700"
          >
            <option value="">Nenhuma / Atributo Puro</option>
            {SKILL_DEFINITIONS.map((skill) => {
              const lvl = skills[skill.id] ?? 0;
              return (
                <option key={skill.id} value={skill.id}>
                  {skill.name} (+{lvl})
                </option>
              );
            })}
          </select>
        </div>
      </div>

      {/* Cálculo dinâmico da parada + Botão Rolar */}
      <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-parchment-200 bg-parchment-100/80 px-3 py-2">
        <div className="min-w-0 text-[11px] text-stone-600">
          <span className="block truncate font-medium text-stone-800">
            {selectedAttrDef.name} ({attrDice})
            {selectedSkillDef ? ` + ${selectedSkillDef.name} (${skillDice})` : ''}
          </span>
          <span className="font-mono text-[10px] font-semibold text-argus-800">
            Parada total: {totalBaseDice}d6
          </span>
        </div>

        <button
          type="button"
          onClick={handleRollClick}
          disabled={isRolling}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-argus-900 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-argus-800 active:scale-[0.98] disabled:opacity-60"
        >
          <Dices className="h-3.5 w-3.5 text-brass-400" />
          <span>{isRolling ? 'Rolando...' : 'Rolar'}</span>
        </button>
      </div>

      {/* Área de Dados Rolados */}
      {result && (
        <div className="mt-3 space-y-2.5 border-t border-parchment-200 pt-3">
          {/* Placar compacto de sucessos / azares */}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-parchment-300 bg-white px-3 py-2">
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-stone-400">
                Sucessos (6):
              </span>
              <span
                className={`font-mono text-lg font-bold ${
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
                {result.pushed && result.pushAddedStress ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-red-800">
                    <AlertOctagon className="h-3 w-3" />
                    {baseOnes}× "1" (+1 Estresse)
                  </span>
                ) : totalSuccesses > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-800">
                    <Trophy className="h-3 w-3" />
                    Sucesso
                  </span>
                ) : baseOnes > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-red-700">
                    {baseOnes}× Azar (1)
                  </span>
                ) : (
                  <span className="rounded-full bg-stone-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-stone-600">
                    Falha
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Faces dos Dados */}
          <div className="flex flex-wrap gap-1.5">
            {result.baseDice.map((die, idx) => (
              <DieFace
                key={`base-${idx}`}
                value={die}
                isRolling={isRolling}
                pushed={result.pushed}
              />
            ))}
          </div>

          {result.pushed && !isRolling && (
            <p className="font-mono text-[10px] text-stone-500">
              {result.pushAddedStress
                ? '⚠ Tirou 1 ao forçar: +1 Estresse adicionado.'
                : '✓ Nenhum 1 ao forçar: sem Estresse adicionado.'}
            </p>
          )}

          {result.gainedWillpower && !isRolling && (
            <div className="flex items-center gap-1.5 rounded-lg border border-brass-500/35 bg-brass-100/70 px-2.5 py-1.5 text-[11px] font-medium text-stone-800">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-brass-600" />
              <span>
                Portador de Dom: <strong>+1 PVo</strong> ao forçar!
              </span>
            </div>
          )}

          {/* Forçar Rolagem & Orgulho */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handlePush}
              disabled={isRolling || result.pushed}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-argus-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-argus-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Flame className="h-3.5 w-3.5 text-brass-400" />
              <span>
                {result.pushed
                  ? 'Rolagem Forçada'
                  : hasGift
                  ? 'Forçar Rolagem (+1 PVo)'
                  : 'Forçar Rolagem'}
              </span>
            </button>

            {pride.trim() &&
              !prideUsedInSession &&
              !result.prideBonusApplied &&
              !isRolling && (
                <button
                  type="button"
                  onClick={handleApplyPride}
                  title={`Orgulho: ${pride}`}
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-brass-500/45 bg-brass-100 px-2.5 py-2 text-xs font-semibold text-brass-600 transition hover:bg-brass-400/25"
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
