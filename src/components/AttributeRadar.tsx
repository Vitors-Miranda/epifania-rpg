import React, { useMemo, useState } from 'react';
import type { AttributesMap, DerivedMaximums } from '../types/character';
import { calculateDerivedMaximums } from '../utils/yzeCalculations';

interface AttributeRadarProps {
  attributes: AttributesMap;
  usedPoints: number;
  derived?: DerivedMaximums;
  skills?: Record<string, number>;
  showModeSwitch?: boolean;
  /** Versão compacta para caber em uma única viewport (wizard). */
  compact?: boolean;
  className?: string;
}

interface RadarAxis {
  id: string;
  label: string;
  shortLabel: string;
  value: number; // escala normalizada 0..5
  rawDisplay: string;
  detail: string;
}

type RadarMode = 'attributes' | 'profile';

function clampScale(val: number): number {
  return Math.min(5, Math.max(0.5, Number(val.toFixed(2))));
}

/**
 * Diagrama Octogonal de 8 Eixos normalizado na escala visual 0–5, com anéis
 * concêntricos (1 a 5), linha tracejada de referência ("Média Humana = 2"),
 * tooltips interativos nos vértices e switch opcional Atributos / Perfil.
 */
export const AttributeRadar: React.FC<AttributeRadarProps> = ({
  attributes,
  usedPoints,
  derived,
  skills,
  showModeSwitch = true,
  compact = false,
  className = '',
}) => {
  const [mode, setMode] = useState<RadarMode>('attributes');
  const [hoveredAxis, setHoveredAxis] = useState<RadarAxis | null>(null);

  const computedDerived = useMemo(
    () => derived ?? calculateDerivedMaximums(attributes),
    [derived, attributes]
  );

  const hasSkillsData = useMemo(() => {
    if (!skills) return false;
    return Object.values(skills).some((v) => v > 0);
  }, [skills]);

  const axes: RadarAxis[] = useMemo(() => {
    if (mode === 'profile' && skills) {
      const comb = Math.min(5, (skills.brawl ?? 0) + Math.round(attributes.FOR * 0.5));
      const pont = Math.min(5, (skills.marksmanship ?? 0) + Math.round(attributes.AGI * 0.5));
      const furt = Math.min(5, (skills.stealth ?? 0) + Math.round(attributes.AGI * 0.5));
      const inv = Math.min(
        5,
        Math.max(skills.investigation ?? 0, skills.observation ?? 0) +
          Math.round(attributes.INT * 0.5)
      );
      const ocul = Math.min(5, (skills.occult ?? 0) + Math.round(attributes.INT * 0.5));
      const soc = Math.min(
        5,
        Math.max(skills.persuasion ?? 0, skills.empathy ?? 0, skills.command ?? 0) +
          Math.round(attributes.PRE * 0.5)
      );
      const ofic = Math.min(
        5,
        Math.max(skills.sleight ?? 0, skills.technology ?? 0) +
          Math.round(((attributes.AGI + attributes.INT) / 2) * 0.45)
      );
      const vig = Math.min(5, (skills.endurance ?? 0) + Math.round(attributes.FOR * 0.5));

      return [
        {
          id: 'combate',
          label: 'Combate',
          shortLabel: 'COMB',
          value: clampScale(comb),
          rawDisplay: `${skills.brawl ?? 0} + FOR`,
          detail: `Corpo a Corpo: Nv. ${skills.brawl ?? 0}`,
        },
        {
          id: 'pontaria',
          label: 'Pontaria',
          shortLabel: 'PONT',
          value: clampScale(pont),
          rawDisplay: `${skills.marksmanship ?? 0} + AGI`,
          detail: `Pontaria: Nv. ${skills.marksmanship ?? 0}`,
        },
        {
          id: 'furtividade',
          label: 'Furtividade',
          shortLabel: 'FURT',
          value: clampScale(furt),
          rawDisplay: `${skills.stealth ?? 0} + AGI`,
          detail: `Furtividade: Nv. ${skills.stealth ?? 0}`,
        },
        {
          id: 'investigacao',
          label: 'Investigação',
          shortLabel: 'INV',
          value: clampScale(inv),
          rawDisplay: `${Math.max(skills.investigation ?? 0, skills.observation ?? 0)} + INT`,
          detail: `Investigação/Obs.: Nv. ${Math.max(skills.investigation ?? 0, skills.observation ?? 0)}`,
        },
        {
          id: 'ocultismo',
          label: 'Ocultismo',
          shortLabel: 'OCUL',
          value: clampScale(ocul),
          rawDisplay: `${skills.occult ?? 0} + INT`,
          detail: `Ocultismo: Nv. ${skills.occult ?? 0}`,
        },
        {
          id: 'social',
          label: 'Social',
          shortLabel: 'SOC',
          value: clampScale(soc),
          rawDisplay: `${Math.max(skills.persuasion ?? 0, skills.empathy ?? 0)} + PRE`,
          detail: `Social/Intuição: Nv. ${Math.max(skills.persuasion ?? 0, skills.empathy ?? 0)}`,
        },
        {
          id: 'oficios',
          label: 'Ofícios',
          shortLabel: 'OFÍC',
          value: clampScale(ofic),
          rawDisplay: `Nv. ${Math.max(skills.sleight ?? 0, skills.technology ?? 0)}`,
          detail: `Ofícios/Tec.: Nv. ${Math.max(skills.sleight ?? 0, skills.technology ?? 0)}`,
        },
        {
          id: 'vigor',
          label: 'Vigor',
          shortLabel: 'VIG',
          value: clampScale(vig),
          rawDisplay: `${skills.endurance ?? 0} + FOR`,
          detail: `Vigor: Nv. ${skills.endurance ?? 0}`,
        },
      ];
    }

    const carryLimit = attributes.FOR * 2; // 4..10 -> 2..5
    const vitalidadeScore = Math.min(
      5,
      Math.max(1, computedDerived.maxHealth - 1)
    ); // maxHealth 3..6 -> 2..5
    const sanidadeScore = Math.min(
      5,
      Math.max(1, computedDerived.maxSanity / 2.2)
    ); // maxSanity 8..11 -> ~3.6..5
    const resilienciaScore = Math.min(
      5,
      Math.max(1, computedDerived.mentalResistance * 0.75 + (computedDerived.maxStress / 6) * 1.4)
    );
    const cargaScore = Math.min(5, Math.max(1, carryLimit / 2));

    return [
      {
        id: 'FOR',
        label: 'Força',
        shortLabel: 'FOR',
        value: attributes.FOR,
        rawDisplay: `${attributes.FOR}/5`,
        detail: `Atributo Força (${attributes.FOR})`,
      },
      {
        id: 'CARGA',
        label: 'Carga',
        shortLabel: 'CARGA',
        value: clampScale(cargaScore),
        rawDisplay: `${carryLimit} itens`,
        detail: `Limite de Carga: FOR × 2 = ${carryLimit}`,
      },
      {
        id: 'INT',
        label: 'Intelecto',
        shortLabel: 'INT',
        value: attributes.INT,
        rawDisplay: `${attributes.INT}/5`,
        detail: `Atributo Intelecto (${attributes.INT})`,
      },
      {
        id: 'SANIDADE',
        label: 'Sanidade',
        shortLabel: 'SAN',
        value: clampScale(sanidadeScore),
        rawDisplay: `${computedDerived.maxSanity} máx.`,
        detail: `Sanidade Máxima: ${computedDerived.maxSanity}`,
      },
      {
        id: 'PRE',
        label: 'Presença',
        shortLabel: 'PRE',
        value: attributes.PRE,
        rawDisplay: `${attributes.PRE}/5`,
        detail: `Atributo Presença (${attributes.PRE})`,
      },
      {
        id: 'RESILIENCIA',
        label: 'Resiliência',
        shortLabel: 'RES',
        value: clampScale(resilienciaScore),
        rawDisplay: `${computedDerived.maxStress} estresse`,
        detail: `Vigor Mental • Teto Estresse ${computedDerived.maxStress}`,
      },
      {
        id: 'AGI',
        label: 'Agilidade',
        shortLabel: 'AGI',
        value: attributes.AGI,
        rawDisplay: `${attributes.AGI}/5`,
        detail: `Atributo Agilidade (${attributes.AGI})`,
      },
      {
        id: 'VITALIDADE',
        label: 'Vitalidade',
        shortLabel: 'VIT',
        value: clampScale(vitalidadeScore),
        rawDisplay: `${computedDerived.maxHealth} vida`,
        detail: `Vida Máxima: ${computedDerived.maxHealth}`,
      },
    ];
  }, [mode, skills, attributes, computedDerived]);

  const size = 268;
  const center = size / 2;
  const maxRadius = 92;
  const maxScale = 5;

  const getPoint = (value: number, index: number, total: number) => {
    const angleDeg = -90 + (360 / total) * index;
    const rad = (angleDeg * Math.PI) / 180;
    const r = (value / maxScale) * maxRadius;
    return {
      x: center + r * Math.cos(rad),
      y: center + r * Math.sin(rad),
      angleDeg,
    };
  };

  const ringLevels = [1, 2, 3, 4, 5];

  const polygonPoints = axes
    .map((axis, idx) => {
      const pt = getPoint(axis.value, idx, axes.length);
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    })
    .join(' ');

  const humanAveragePoints = axes
    .map((_, idx) => {
      const pt = getPoint(2, idx, axes.length);
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className={`flex flex-col items-center justify-center ${className}`}>
      {showModeSwitch && skills && (
        <div className={`${compact ? 'mb-1' : 'mb-2'} inline-flex items-center gap-1 rounded-full border border-white/10 bg-[#0b120f] p-0.5 text-[10px]`}>
          <button
            type="button"
            onClick={() => setMode('attributes')}
            className={`rounded-full px-2.5 py-1 font-mono font-semibold uppercase tracking-wider transition ${
              mode === 'attributes'
                ? 'bg-[#d99b38] text-[#0b0f0d]'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            Atributos
          </button>
          <button
            type="button"
            disabled={!hasSkillsData}
            onClick={() => setMode('profile')}
            title={
              hasSkillsData
                ? 'Visualizar perfil derivado das Perícias'
                : 'Invista pontos em Perícias para visualizar o perfil'
            }
            className={`rounded-full px-2.5 py-1 font-mono font-semibold uppercase tracking-wider transition disabled:cursor-not-allowed disabled:text-stone-500 ${
              mode === 'profile'
                ? 'bg-[#d99b38] text-[#0b0f0d]'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            Perfil
          </button>
        </div>
      )}

      <div className="relative flex items-center justify-center">
        <svg
          viewBox={`0 0 ${size} ${size}`}
          className={
            compact
              ? 'select-none overflow-visible'
              : 'h-56 w-56 select-none overflow-visible sm:h-64 sm:w-64'
          }
          style={
            compact
              ? {
                  width: 'clamp(170px, 26vh, 240px)',
                  height: 'clamp(170px, 26vh, 240px)',
                }
              : undefined
          }
          role="img"
          aria-label={`Diagrama octogonal de ${mode === 'attributes' ? 'atributos e derivados' : 'perfil de perícias'}`}
        >
          <defs>
            <linearGradient id="argusOctFill" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="rgba(217, 155, 56, 0.34)" />
              <stop offset="100%" stopColor="rgba(16, 185, 129, 0.22)" />
            </linearGradient>
          </defs>

          {/* Anéis concêntricos 1 a 5 */}
          {ringLevels.map((level) => {
            const pts = axes
              .map((_, idx) => {
                const pt = getPoint(level, idx, axes.length);
                return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
              })
              .join(' ');
            const isHumanAvg = level === 2;
            return (
              <polygon
                key={level}
                points={pts}
                fill="none"
                stroke={
                  isHumanAvg
                    ? 'rgba(217, 155, 56, 0.55)'
                    : level === maxScale
                      ? 'rgba(255, 255, 255, 0.22)'
                      : 'rgba(255, 255, 255, 0.09)'
                }
                strokeWidth={isHumanAvg ? 1.3 : level === maxScale ? 1.15 : 0.85}
                strokeDasharray={isHumanAvg ? '4 3' : undefined}
              />
            );
          })}

          {/* Linhas radiais dos 8 eixos */}
          {axes.map((axis, idx) => {
            const outer = getPoint(maxScale, idx, axes.length);
            return (
              <line
                key={axis.id}
                x1={center}
                y1={center}
                x2={outer.x}
                y2={outer.y}
                stroke="rgba(255, 255, 255, 0.1)"
                strokeWidth={1}
              />
            );
          })}

          {/* Polígono tracejado explícito Média Humana = 2 */}
          <polygon
            points={humanAveragePoints}
            fill="none"
            stroke="rgba(217, 155, 56, 0.65)"
            strokeWidth={1.2}
            strokeDasharray="4 3"
          />

          {/* Polígono do agente */}
          <polygon
            points={polygonPoints}
            fill="url(#argusOctFill)"
            stroke="#e5a93c"
            strokeWidth={2.2}
            strokeLinejoin="round"
          />

          {/* Rótulos e pontos interativos nos 8 vértices */}
          {axes.map((axis, idx) => {
            const pt = getPoint(axis.value, idx, axes.length);
            const labelPt = getPoint(5.78, idx, axes.length);
            const isHovered = hoveredAxis?.id === axis.id;
            return (
              <g
                key={axis.id}
                onMouseEnter={() => setHoveredAxis(axis)}
                onMouseLeave={() =>
                  setHoveredAxis((prev) => (prev?.id === axis.id ? null : prev))
                }
                className="cursor-pointer"
              >
                <title>{`${axis.label}: ${axis.rawDisplay} — ${axis.detail}`}</title>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isHovered ? 6 : 4.2}
                  fill={isHovered ? '#e5a93c' : '#10b981'}
                  stroke="#0b0f0d"
                  strokeWidth={1.75}
                />
                <text
                  x={labelPt.x}
                  y={labelPt.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className={`font-mono text-[9px] font-bold tracking-wider ${
                    isHovered ? 'fill-[#e5a93c]' : 'fill-zinc-300'
                  }`}
                >
                  {axis.shortLabel}
                </text>
              </g>
            );
          })}

          {/* Miolo central */}
          <circle
            cx={center}
            cy={center}
            r={24}
            fill="#0b120f"
            stroke="rgba(217, 155, 56, 0.45)"
            strokeWidth={1.3}
          />
          <text
            x={center}
            y={center - 2}
            textAnchor="middle"
            className="fill-white font-mono text-base font-bold"
          >
            {usedPoints}
          </text>
          <text
            x={center}
            y={center + 11}
            textAnchor="middle"
            className="fill-zinc-400 font-mono text-[7.5px] font-semibold uppercase tracking-[0.14em]"
          >
            PONTOS
          </text>
        </svg>
      </div>

      {/* Legenda + Tooltip ao passar o mouse */}
      <div className={`${compact ? 'mt-0.5 min-h-[18px]' : 'mt-1.5 min-h-[24px]'} flex flex-wrap items-center justify-center gap-3 text-center font-mono text-[10px]`}>
        {hoveredAxis ? (
          <span className="rounded-full border border-[#d99b38]/40 bg-[#d99b38]/10 px-2.5 py-0.5 text-[#f3d18a]">
            {hoveredAxis.label}: <strong>{hoveredAxis.rawDisplay}</strong> — {hoveredAxis.detail}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-zinc-400">
            <span className="inline-block h-0 w-4 border-t border-dashed border-[#d99b38]" />
            Média Humana = 2 • Passe sobre os vértices
          </span>
        )}
      </div>
    </div>
  );
};
