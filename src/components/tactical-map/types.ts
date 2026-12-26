export type MapTool = 'select' | 'pan' | 'ruler' | 'fog' | 'text' | 'draw';

export type FogBrushMode = 'hide' | 'reveal';

export type GridLineColor = 'light' | 'dark';

export type TextAlign = 'left' | 'center' | 'right';

export type DrawLayerOrder = 'below_tokens' | 'above_tokens';

export interface MapCamera {
  x: number;
  y: number;
  zoom: number;
}

export interface GridConfig {
  visible: boolean;
  snapToGrid: boolean;
  cellSize: number; // tamanho em pixels no espaço do mundo
  opacity: number; // 0.05 a 1
  color: GridLineColor;
  metersPerCell: number; // padrão: 1.5m
}

export interface MapBackground {
  imageUrl: string;
  fileName: string;
  width: number;
  height: number;
}

export interface TokenLinkedCharacter {
  id: string;
  name: string;
  isNpc: boolean;
  hpCurrent?: number;
  hpMax?: number;
  stressCurrent?: number;
  stressMax?: number;
}

export interface MapToken {
  id: string;
  name: string;
  imageUrl: string;
  /** Posição do canto superior esquerdo em coordenadas do mundo (pixels) */
  x: number;
  y: number;
  /** Tamanho em células (1 = 1x1, 2 = 2x2, 3 = 3x3) */
  sizeInCells: number;
  /** Rotação em graus (0 a 359) */
  rotation: number;
  /** Metadados de cena (opcionais; mapas legados não os possuem) */
  kind?: 'PLAYER' | 'NPC' | 'OBJECT';
  characterId?: string | null;
  campaignCharacterId?: string | null;
  isHidden?: boolean;
  isLocked?: boolean;
  showVitalsToPlayers?: boolean;
  linkedCharacter?: TokenLinkedCharacter | null;
}

export interface TextAnnotation {
  id: string;
  x: number;
  y: number;
  text: string;
  fontSize: number;
  color: string;
  backgroundColor?: string;
  align: TextAlign;
}

export interface TextToolConfig {
  fontSize: number;
  color: string;
  backgroundColor: string;
  align: TextAlign;
}

export interface FreehandStroke {
  id: string;
  /** Pontos em coordenadas do mundo (pixels) */
  points: Array<{ x: number; y: number }>;
  color: string;
  width: number;
}

export interface DrawConfig {
  color: string;
  width: number;
  eraser: boolean;
  layerOrder: DrawLayerOrder;
}

export interface FogStroke {
  id: string;
  mode: FogBrushMode;
  /** Raio do pincel em pixels do mundo */
  radius: number;
  points: Array<{ x: number; y: number }>;
}

export interface FogOfWarState {
  /** Estado base antes dos traços aplicados */
  baseState: 'clear' | 'covered';
  brushMode: FogBrushMode;
  brushRadius: number;
  strokes: FogStroke[];
}

export interface RulerMeasurement {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

export interface TacticalMapState {
  background: MapBackground | null;
  camera: MapCamera;
  grid: GridConfig;
  tokens: MapToken[];
  selectedTokenId: string | null;
  textAnnotations: TextAnnotation[];
  selectedTextId: string | null;
  textToolConfig: TextToolConfig;
  freehandStrokes: FreehandStroke[];
  drawConfig: DrawConfig;
  fog: FogOfWarState;
}
