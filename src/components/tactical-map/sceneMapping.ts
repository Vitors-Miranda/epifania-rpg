import type {
  DrawConfig,
  FogOfWarState,
  MapToken,
  TacticalMapState,
  TextToolConfig,
} from './types';
import type { SceneTokenInfo, TacticalScene } from '../../types/scene';

export const SCENE_DEFAULT_DRAW_CONFIG: DrawConfig = {
  color: '#f59e0b',
  width: 6,
  eraser: false,
  layerOrder: 'below_tokens',
};

export const SCENE_DEFAULT_TEXT_CONFIG: TextToolConfig = {
  fontSize: 18,
  color: '#fef3c7',
  backgroundColor: 'rgba(9, 9, 11, 0.78)',
  align: 'left',
};

export function sceneTokenToMapToken(token: SceneTokenInfo): MapToken {
  return {
    id: token.id,
    name: token.label,
    imageUrl: token.imageUrl ?? '',
    x: token.x,
    y: token.y,
    sizeInCells: token.size,
    rotation: token.rotation,
    kind: token.kind,
    characterId: token.characterId,
    campaignCharacterId: token.campaignCharacterId,
    isHidden: token.isHidden,
    isLocked: token.isLocked,
    showVitalsToPlayers: token.showVitalsToPlayers,
    linkedCharacter: token.linkedCharacter ?? null,
  };
}

export function sceneToMapState(scene: TacticalScene): TacticalMapState {
  const background = scene.backgroundUrl
    ? {
        imageUrl: scene.backgroundUrl,
        fileName: scene.backgroundName ?? '',
        width: scene.backgroundWidth ?? 2400,
        height: scene.backgroundHeight ?? 1600,
      }
    : null;
  const fog: FogOfWarState = scene.fogData
    ? {
        baseState: scene.fogData.baseState === 'covered' ? 'covered' : 'clear',
        brushMode: scene.fogData.brushMode === 'reveal' ? 'reveal' : 'hide',
        brushRadius:
          typeof scene.fogData.brushRadius === 'number'
            ? scene.fogData.brushRadius
            : 72,
        strokes: Array.isArray(scene.fogData.strokes)
          ? scene.fogData.strokes
          : [],
      }
    : {
        baseState: scene.startsWithFullFog ? 'covered' : 'clear',
        brushMode: 'hide',
        brushRadius: 72,
        strokes: [],
      };

  return {
    background,
    camera: { x: 80, y: 60, zoom: 0.75 },
    grid: {
      visible: scene.gridVisible ?? true,
      snapToGrid: scene.gridSnap ?? true,
      cellSize: scene.gridSize || 64,
      opacity: scene.gridOpacity ?? 0.35,
      color: scene.gridColor === 'dark' ? 'dark' : 'light',
      metersPerCell: scene.gridMetersPerCell || 1.5,
    },
    tokens: (scene.tokens ?? []).map(sceneTokenToMapToken),
    selectedTokenId: null,
    textAnnotations: Array.isArray(scene.textsData?.annotations)
      ? scene.textsData!.annotations!
      : [],
    selectedTextId: null,
    textToolConfig: {
      ...SCENE_DEFAULT_TEXT_CONFIG,
      ...(scene.textsData?.config ?? {}),
    },
    freehandStrokes: Array.isArray(scene.drawingsData?.strokes)
      ? scene.drawingsData!.strokes!
      : [],
    drawConfig: {
      ...SCENE_DEFAULT_DRAW_CONFIG,
      ...(scene.drawingsData?.config ?? {}),
    },
    fog,
  };
}

/** Converte o estado do motor no payload de PATCH /api/scenes/:sceneId (sem tokens). */
export function mapStateToScenePatch(state: TacticalMapState) {
  return {
    backgroundUrl: state.background?.imageUrl ?? null,
    backgroundWidth: state.background?.width ?? null,
    backgroundHeight: state.background?.height ?? null,
    backgroundName: state.background?.fileName ?? null,
    gridSize: state.grid.cellSize,
    gridColor: state.grid.color,
    gridOpacity: state.grid.opacity,
    gridSnap: state.grid.snapToGrid,
    gridVisible: state.grid.visible,
    gridMetersPerCell: state.grid.metersPerCell,
    fogData: state.fog,
    drawingsData: {
      strokes: state.freehandStrokes,
      config: state.drawConfig,
    },
    textsData: {
      annotations: state.textAnnotations,
      config: state.textToolConfig,
    },
  };
}

/** Assinatura estável do conteúdo do mapa (ignora câmera, seleção e tokens). */
export function mapContentSignature(state: TacticalMapState): string {
  const {
    camera: _camera,
    selectedTokenId: _selectedTokenId,
    selectedTextId: _selectedTextId,
    tokens: _tokens,
    ...content
  } = state;
  return JSON.stringify(content);
}
