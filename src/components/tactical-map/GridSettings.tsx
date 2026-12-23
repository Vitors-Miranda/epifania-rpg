import React from 'react';
import { Eye, EyeOff, Grid, X } from 'lucide-react';
import type { GridConfig, GridLineColor } from './types';

interface GridSettingsProps {
  grid: GridConfig;
  onUpdateGrid: (patch: Partial<GridConfig>) => void;
  onClose: () => void;
}

export const GridSettings: React.FC<GridSettingsProps> = ({
  grid,
  onUpdateGrid,
  onClose,
}) => {
  return (
    <aside
      className="epi-popover pointer-events-auto max-h-[60vh] w-72 max-w-full overflow-y-auto rounded-xl border border-white/10 bg-zinc-900/95 p-4 text-xs text-zinc-100 shadow-2xl backdrop-blur-md select-none"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="mb-3 flex items-center justify-between border-b border-zinc-800 pb-2.5">
        <div className="flex items-center gap-2">
          <Grid className="h-4 w-4 text-amber-400" />
          <h3 className="font-semibold text-white">Configurações do Grid</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar configurações do grid"
          className="rounded-lg p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-3.5">
        {/* Toggle Mostrar/Esconder Grid */}
        <div className="flex items-center justify-between rounded-xl bg-zinc-950/60 px-3 py-2">
          <span className="font-medium text-zinc-200">Exibir Grid Tático</span>
          <button
            type="button"
            onClick={() => onUpdateGrid({ visible: !grid.visible })}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold transition ${
              grid.visible
                ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                : 'bg-zinc-800 text-zinc-400'
            }`}
          >
            {grid.visible ? (
              <>
                <Eye className="h-3.5 w-3.5" /> Visível
              </>
            ) : (
              <>
                <EyeOff className="h-3.5 w-3.5" /> Oculto
              </>
            )}
          </button>
        </div>

        {/* Tamanho da célula em pixels */}
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
              Tamanho do Quadrado (px)
            </label>
            <input
              type="number"
              min={20}
              max={200}
              value={grid.cellSize}
              onChange={(e) => {
                const val = Math.min(200, Math.max(20, Number(e.target.value) || 64));
                onUpdateGrid({ cellSize: val });
              }}
              className="w-16 rounded-md border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-right font-mono text-xs font-bold text-amber-400 focus:border-amber-400 focus:outline-none"
            />
          </div>
          <input
            type="range"
            min={20}
            max={200}
            step={1}
            value={grid.cellSize}
            onChange={(e) => onUpdateGrid({ cellSize: Number(e.target.value) })}
            className="h-1.5 w-full cursor-pointer accent-amber-400"
          />
          <p className="mt-1 text-[10px] text-zinc-500">
            Ajuste para alinhar com mapas que já possuem grade desenhada.
          </p>
        </div>

        {/* Opacidade da Linha */}
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
              Opacidade da Linha
            </label>
            <span className="font-mono text-xs font-bold text-zinc-200">
              {Math.round(grid.opacity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.05}
            max={1}
            step={0.05}
            value={grid.opacity}
            onChange={(e) => onUpdateGrid({ opacity: Number(e.target.value) })}
            className="h-1.5 w-full cursor-pointer accent-amber-400"
          />
        </div>

        {/* Cor da Linha (Clara / Escura) */}
        <div>
          <span className="mb-1.5 block font-mono text-[10px] uppercase tracking-wider text-zinc-400">
            Cor da Linha
          </span>
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-zinc-950/60 p-1">
            {(
              [
                ['light', 'Clara (Branca)'],
                ['dark', 'Escura (Preta)'],
              ] as Array<[GridLineColor, string]>
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => onUpdateGrid({ color: value })}
                className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold transition ${
                  grid.color === value
                    ? 'bg-amber-500 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Escala em Metros por Quadrado */}
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
              Escala (Metros / Quadrado)
            </label>
            <input
              type="number"
              min={0.5}
              max={50}
              step={0.5}
              value={grid.metersPerCell}
              onChange={(e) => {
                const val = Math.min(50, Math.max(0.5, Number(e.target.value) || 1.5));
                onUpdateGrid({ metersPerCell: val });
              }}
              className="w-16 rounded-md border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-right font-mono text-xs font-bold text-amber-400 focus:border-amber-400 focus:outline-none"
            />
          </div>
          <div className="mt-1.5 grid grid-cols-4 gap-1">
            {[1, 1.5, 2, 3].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onUpdateGrid({ metersPerCell: preset })}
                className={`rounded-lg border px-1.5 py-1 font-mono text-[10px] font-semibold transition ${
                  grid.metersPerCell === preset
                    ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                    : 'border-zinc-700 bg-zinc-800 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {preset}m
              </button>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
};
