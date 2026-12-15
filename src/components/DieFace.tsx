import React from 'react';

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
  pushed?: boolean;
}

export const DieFace: React.FC<DieFaceProps> = ({
  value,
  isRolling,
  pushed = false,
}) => {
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
      {badgeLabel && !isRolling && (
        <span
          className={`absolute -right-1 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full font-mono text-[8px] font-bold leading-none shadow-sm ${
            isSuccess ? 'bg-brass-500 text-white' : 'bg-red-600 text-white'
          }`}
        >
          {badgeLabel}
        </span>
      )}

      <span className="font-mono text-base font-extrabold leading-none tracking-tight">
        {value}
      </span>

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
