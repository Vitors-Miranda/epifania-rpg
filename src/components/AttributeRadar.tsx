import React from 'react';
import { campaignConfig, type AttributeKey } from '../config/campaignConfig';
import type { AttributesMap } from '../types/character';

interface AttributeRadarProps {
  attributes: AttributesMap;
  usedPoints: number;
}

const AXES: { key: AttributeKey; angleDeg: number }[] = [
  { key: 'FOR', angleDeg: -90 },
  { key: 'INT', angleDeg: 0 },
  { key: 'PRE', angleDeg: 90 },
  { key: 'AGI', angleDeg: 180 },
];

export const AttributeRadar: React.FC<AttributeRadarProps> = ({
  attributes,
  usedPoints,
}) => {
  const size = 216;
  const center = size / 2;
  const maxRadius = 86;
  const maxScale = campaignConfig.MAX_BASE_ATTRIBUTE; // 5

  const getPoint = (value: number, angleDeg: number) => {
    const rad = (angleDeg * Math.PI) / 180;
    const r = (value / maxScale) * maxRadius;
    return {
      x: center + r * Math.cos(rad),
      y: center + r * Math.sin(rad),
    };
  };

  const ringLevels = [2, 3, 4, 5];

  const polygonPoints = AXES.map((axis) => {
    const pt = getPoint(attributes[axis.key], axis.angleDeg);
    return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
  }).join(' ');

  return (
    <div className="flex items-center justify-center">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="h-48 w-48 select-none overflow-visible sm:h-52 sm:w-52"
        role="img"
        aria-label={`Radar de atributos: FOR ${attributes.FOR}, AGI ${attributes.AGI}, INT ${attributes.INT}, PRE ${attributes.PRE}`}
      >
        {ringLevels.map((level) => {
          const pts = AXES.map((axis) => {
            const pt = getPoint(level, axis.angleDeg);
            return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
          }).join(' ');
          return (
            <polygon
              key={level}
              points={pts}
              fill="none"
              stroke={level === maxScale ? '#C9C0AE' : '#DFD8C8'}
              strokeWidth={level === maxScale ? 1.25 : 0.9}
            />
          );
        })}

        {AXES.map((axis) => {
          const outer = getPoint(maxScale, axis.angleDeg);
          return (
            <line
              key={axis.key}
              x1={center}
              y1={center}
              x2={outer.x}
              y2={outer.y}
              stroke="#D8D0C0"
              strokeWidth={1}
            />
          );
        })}

        <polygon
          points={polygonPoints}
          fill="rgba(73, 98, 76, 0.16)"
          stroke="#49624C"
          strokeWidth={2}
          strokeLinejoin="round"
        />

        {AXES.map((axis) => {
          const pt = getPoint(attributes[axis.key], axis.angleDeg);
          return (
            <circle
              key={axis.key}
              cx={pt.x}
              cy={pt.y}
              r={4}
              fill="#49624C"
              stroke="#FAF8F3"
              strokeWidth={1.75}
            />
          );
        })}

        <circle
          cx={center}
          cy={center}
          r={27}
          fill="#FAF8F3"
          stroke="#CFC5B1"
          strokeWidth={1.4}
        />
        <text
          x={center}
          y={center + 1}
          textAnchor="middle"
          className="fill-stone-800 font-sans text-lg font-medium"
        >
          {usedPoints}
        </text>
        <text
          x={center}
          y={center + 13}
          textAnchor="middle"
          className="fill-stone-500 font-mono text-[8px] font-medium uppercase tracking-[0.12em]"
        >
          PONTOS
        </text>
      </svg>
    </div>
  );
};
