import React, { useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { GridSettings } from './GridSettings';
import { MapCanvas } from './MapCanvas';
import { MasterSceneDrawer } from './MasterSceneDrawer';
import type { MasterScenesController } from './useMasterScenes';
import { TokenControls } from './TokenControls';
import { Toolbar } from './Toolbar';
import type { MapEngine } from './useMapEngine';
import { TacticalMapSkeleton } from '../ui/LoadingSkeletons';

interface TacticalMapTabProps {
  engine: MapEngine;
  isReadOnly?: boolean;
  /** Linha inferior do dock central (ex.: menu horizontal do Mestre). */
  bottomBar?: React.ReactNode;
  /** Controlador de cenas/tokens do Mestre (habilita Cenas e Gaveta). */
  scenesController?: MasterScenesController;
  children?: React.ReactNode;
}

export const TacticalMapTab: React.FC<TacticalMapTabProps> = ({
  engine,
  isReadOnly = false,
  bottomBar,
  scenesController,
  children,
}) => {
  const [gridSettingsOpen, setGridSettingsOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'scenes' | 'tokens' | null>(
    null
  );

  const { state, activeTool } = engine;
  const selectedToken = !isReadOnly
    ? state.tokens.find((t) => t.id === state.selectedTokenId) ?? null
    : null;

  // Carga inicial das cenas do Mestre: skeleton em tela cheia até a cena
  // ativa (mapa + fog + tokens) estar pronta.
  const showSceneSkeleton = Boolean(
    scenesController && scenesController.isBusy && !scenesController.editingSceneId
  );
  if (showSceneSkeleton) {
    return (
      <section
        aria-label={
          isReadOnly ? 'Mapa Tático (Visualização)' : 'Mapa Tático do Mestre'
        }
        className="relative h-full min-h-0 w-full flex-1 overflow-hidden bg-zinc-950 text-zinc-100 select-none"
      >
        <TacticalMapSkeleton variant={isReadOnly ? 'player' : 'master'} />
      </section>
    );
  }

  return (
    <section
      aria-label={isReadOnly ? 'Mapa Tático (Visualização)' : 'Mapa Tático do Mestre'}
      className="relative h-full min-h-0 w-full flex-1 overflow-hidden bg-zinc-950 text-zinc-100 select-none"
    >
      <MapCanvas engine={engine} isReadOnly={isReadOnly} />

      {/* Dock inferior centralizado: popovers (para cima), ferramentas e menu do Mestre */}
      <div className="pointer-events-none fixed bottom-3 left-1/2 z-30 flex max-w-[calc(100vw-24px)] -translate-x-1/2 flex-col items-center gap-2">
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

        {!isReadOnly && gridSettingsOpen && (
          <GridSettings
            grid={state.grid}
            onUpdateGrid={engine.updateGrid}
            onClose={() => setGridSettingsOpen(false)}
          />
        )}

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
          scenesOpen={drawerTab === 'scenes'}
          onToggleScenes={
            scenesController
              ? () =>
                  setDrawerTab((tab) => (tab === 'scenes' ? null : 'scenes'))
              : undefined
          }
          tokensPanelOpen={drawerTab === 'tokens'}
          onToggleTokensPanel={
            scenesController
              ? () =>
                  setDrawerTab((tab) => (tab === 'tokens' ? null : 'tokens'))
              : undefined
          }
        />
        )}

        {bottomBar}
      </div>

      {/* Indicador discreto de Zoom e Escala (canto inferior esquerdo, fora do dock central) */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-20 hidden items-center gap-1.5 rounded-xl border border-white/10 bg-zinc-900/90 px-2.5 py-1 font-mono text-[10px] text-zinc-400 shadow-lg backdrop-blur-md md:flex">
        <span>
          Zoom:{' '}
          <strong className="text-amber-400">
            {Math.round(state.camera.zoom * 100)}%
          </strong>
        </span>
        <span className="text-zinc-700">•</span>
        <span>1q = {state.grid.metersPerCell}m</span>
      </div>

      <AnimatePresence>
        {!isReadOnly && scenesController && drawerTab && (
          <MasterSceneDrawer
            key={drawerTab}
            controller={scenesController}
            tab={drawerTab}
            onChangeTab={setDrawerTab}
            onClose={() => setDrawerTab(null)}
          />
        )}
      </AnimatePresence>

      {children}
    </section>
  );
};
