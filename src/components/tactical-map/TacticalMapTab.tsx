import React, { useState } from 'react';
import { GridSettings } from './GridSettings';
import { MapCanvas } from './MapCanvas';
import { TokenControls } from './TokenControls';
import { Toolbar } from './Toolbar';
import type { MapEngine } from './useMapEngine';

interface TacticalMapTabProps {
  engine: MapEngine;
  isReadOnly?: boolean;
  children?: React.ReactNode;
}

export const TacticalMapTab: React.FC<TacticalMapTabProps> = ({
  engine,
  isReadOnly = false,
  children,
}) => {
  const [gridSettingsOpen, setGridSettingsOpen] = useState(false);

  const { state, activeTool } = engine;
  const selectedToken = !isReadOnly
    ? state.tokens.find((t) => t.id === state.selectedTokenId) ?? null
    : null;

  return (
    <section
      aria-label={isReadOnly ? 'Mapa Tático (Visualização)' : 'Mapa Tático do Mestre'}
      className="relative h-full min-h-0 w-full flex-1 overflow-hidden bg-zinc-950 text-zinc-100 select-none"
    >
      <MapCanvas engine={engine} isReadOnly={isReadOnly} />

      {!isReadOnly && (
        <Toolbar
          activeTool={activeTool}
          onSelectTool={engine.setActiveTool}
          snapToGrid={state.grid.snapToGrid}
          onToggleSnap={() =>
            engine.updateGrid({ snapToGrid: !state.grid.snapToGrid })
          }
          gridSettingsOpen={gridSettingsOpen}
          onToggleGridSettings={() => setGridSettingsOpen((open) => !open)}
          fogBrushMode={state.fog.brushMode}
          fogBrushRadius={state.fog.brushRadius}
          onChangeFogBrushMode={engine.setFogBrushMode}
          onChangeFogBrushRadius={engine.setFogBrushRadius}
          onCoverAllFog={engine.coverAllWithFog}
          onRevealAllFog={engine.revealAllFog}
          drawConfig={state.drawConfig}
          freehandCount={state.freehandStrokes.length}
          onUpdateDrawConfig={engine.updateDrawConfig}
          onUndoFreehand={engine.undoFreehand}
          onClearFreehand={engine.clearFreehand}
          textToolConfig={state.textToolConfig}
          hasSelectedText={state.selectedTextId !== null}
          onUpdateTextToolConfig={engine.updateTextToolConfig}
          onDeleteSelectedText={() => engine.deleteTextAnnotation()}
          onResetView={() => engine.resetView()}
          onUploadBackground={(file) => void engine.uploadBackground(file)}
          onUploadTokens={(files) => void engine.addTokensFromFiles(files)}
        />
      )}

      {!isReadOnly && gridSettingsOpen && (
        <GridSettings
          grid={state.grid}
          onUpdateGrid={engine.updateGrid}
          onClose={() => setGridSettingsOpen(false)}
        />
      )}

      {!isReadOnly && selectedToken && (
        <TokenControls
          token={selectedToken}
          onChangeSize={(sizeInCells) =>
            engine.updateSelectedToken({ sizeInCells })
          }
          onChangeRotation={(rotation) =>
            engine.updateSelectedToken({ rotation })
          }
          onDuplicate={engine.duplicateSelectedToken}
          onDelete={engine.deleteSelectedToken}
          onDeselect={() => engine.selectToken(null)}
        />
      )}

      {/* Indicador discreto de Zoom e Escala (posicionado à esquerda para Jogadores para não colidir com o Floating Dock) */}
      <div
        className={`pointer-events-none absolute bottom-4 z-20 flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/90 px-3 py-1.5 font-mono text-[11px] text-zinc-400 shadow-lg backdrop-blur-md ${
          isReadOnly ? 'left-4' : 'right-4'
        }`}
      >
        <span>
          Zoom:{' '}
          <strong className="text-amber-400">
            {Math.round(state.camera.zoom * 100)}%
          </strong>
        </span>
        <span className="text-zinc-700">•</span>
        <span>1q = {state.grid.metersPerCell}m</span>
        <span className="hidden text-zinc-700 md:inline">•</span>
        <span className="hidden md:inline">
          {isReadOnly ? 'Arraste para mover câmera' : 'Botão Dir. / Espaço: Mover'}
        </span>
      </div>

      {children}
    </section>
  );
};
