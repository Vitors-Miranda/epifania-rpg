import React from 'react';
import {
  Copy,
  RotateCcw,
  RotateCw,
  Trash2,
  X,
} from 'lucide-react';
import type { MapToken } from './types';

interface TokenControlsProps {
  token: MapToken;
  onChangeSize: (sizeInCells: number) => void;
  onChangeRotation: (rotation: number) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onDeselect: () => void;
}

const SIZE_OPTIONS = [1, 2, 3];

export const TokenControls: React.FC<TokenControlsProps> = ({
  token,
  onChangeSize,
  onChangeRotation,
  onDuplicate,
  onDelete,
  onDeselect,
}) => {
  const stepRotation = (delta: number) => {
    const normalized = (((token.rotation + delta) % 360) + 360) % 360;
    onChangeRotation(normalized);
  };

  return (
    <div
      className="epi-popover pointer-events-auto absolute bottom-4 left-1/2 z-30 flex -translate-x-1/2 flex-wrap items-center gap-3 rounded-2xl border border-zinc-700/80 bg-zinc-900/95 px-3.5 py-2.5 text-xs text-zinc-100 shadow-2xl backdrop-blur-md select-none"
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Identificação do Token */}
      <div className="flex items-center gap-2 border-r border-zinc-700/80 pr-3">
        <img
          src={token.imageUrl}
          alt={token.name}
          draggable={false}
          className="h-8 w-8 rounded-lg border border-zinc-600 bg-zinc-800 object-contain p-0.5"
        />
        <div className="max-w-[130px]">
          <p className="truncate font-semibold text-white" title={token.name}>
            {token.name}
          </p>
          <p className="font-mono text-[10px] text-zinc-400">
            {token.sizeInCells}×{token.sizeInCells} células
          </p>
        </div>
      </div>

      {/* Tamanho em Células */}
      <div className="flex items-center gap-1 border-r border-zinc-700/80 pr-3">
        <span className="mr-1 font-mono text-[10px] uppercase tracking-wider text-zinc-400">
          Tam
        </span>
        {SIZE_OPTIONS.map((size) => {
          const active = token.sizeInCells === size;
          return (
            <button
              key={size}
              type="button"
              onClick={() => onChangeSize(size)}
              className={`rounded-lg px-2 py-1 font-mono text-[11px] font-bold transition ${
                active
                  ? 'bg-amber-500 text-zinc-950'
                  : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
              }`}
            >
              {size}×{size}
            </button>
          );
        })}
      </div>

      {/* Rotação (Passos de 45° + Livre) */}
      <div className="flex items-center gap-1.5 border-r border-zinc-700/80 pr-3">
        <button
          type="button"
          onClick={() => stepRotation(-45)}
          title="Girar −45°"
          className="rounded-lg bg-zinc-800 p-1.5 text-zinc-200 transition hover:bg-zinc-700"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
        <input
          type="range"
          min={0}
          max={359}
          step={1}
          value={token.rotation}
          onChange={(e) => onChangeRotation(Number(e.target.value))}
          title="Rotação livre"
          className="h-1.5 w-20 cursor-pointer accent-amber-400"
        />
        <button
          type="button"
          onClick={() => stepRotation(45)}
          title="Girar +45°"
          className="rounded-lg bg-zinc-800 p-1.5 text-zinc-200 transition hover:bg-zinc-700"
        >
          <RotateCw className="h-3.5 w-3.5" />
        </button>
        <span className="w-9 text-right font-mono text-[11px] font-semibold text-amber-400">
          {Math.round(token.rotation)}°
        </span>
      </div>

      {/* Ações: Duplicar, Deletar, Deselecionar */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onDuplicate}
          title="Duplicar token"
          className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1.5 font-medium text-zinc-200 transition hover:bg-zinc-700"
        >
          <Copy className="h-3.5 w-3.5 text-sky-400" />
          <span className="hidden sm:inline">Duplicar</span>
        </button>
        <button
          type="button"
          onClick={onDelete}
          title="Remover token (Delete / Backspace)"
          className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-2.5 py-1.5 font-medium text-rose-300 transition hover:bg-rose-500/35"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Deletar</span>
        </button>
        <button
          type="button"
          onClick={onDeselect}
          title="Fechar seleção (Esc)"
          className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
