import type {
  DrawConfig,
  FogOfWarState,
  FreehandStroke,
  TextAnnotation,
  TextToolConfig,
  TokenLinkedCharacter,
} from '../components/tactical-map/types';

export type SceneMusicMode = 'KEEP' | 'DEFAULT' | 'TRACK' | 'NONE';
export type SceneTokenKind = 'PLAYER' | 'NPC' | 'OBJECT';

export interface SceneTokenInfo {
  id: string;
  sceneId: string;
  characterId: string | null;
  campaignCharacterId: string | null;
  kind: SceneTokenKind;
  label: string;
  imageUrl: string | null;
  x: number;
  y: number;
  rotation: number;
  size: number;
  isHidden: boolean;
  isLocked: boolean;
  showVitalsToPlayers: boolean;
  linkedCharacter?: TokenLinkedCharacter | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface LinkedCharacterOption {
  id: string;
  characterId?: string | null;
  name: string;
  isNpc: boolean;
  portraitUrl?: string;
  hpCurrent: number;
  hpMax: number;
  stressCurrent: number;
  stressMax: number;
}

export interface TokensVitalsUpdatedPayload {
  characterId: string;
  hpCurrent: number;
  hpMax: number;
  stressCurrent: number;
  stressMax: number;
}

export interface SceneDrawingsData {
  strokes?: FreehandStroke[];
  config?: Partial<DrawConfig> | null;
}

export interface SceneTextsData {
  annotations?: TextAnnotation[];
  config?: Partial<TextToolConfig> | null;
}

export interface TacticalScene {
  id: string;
  campaignId: string;
  title: string;
  groupName: string | null;
  sortOrder: number;
  backgroundUrl: string | null;
  backgroundWidth: number | null;
  backgroundHeight: number | null;
  backgroundName: string | null;
  thumbnailUrl: string | null;
  gridSize: number;
  gridColor: 'light' | 'dark';
  gridOpacity: number;
  gridSnap: boolean;
  gridVisible: boolean;
  gridMetersPerCell: number;
  fogData: FogOfWarState | null;
  startsWithFullFog: boolean;
  drawingsData: SceneDrawingsData | null;
  textsData: SceneTextsData | null;
  defaultMusicMode: SceneMusicMode;
  defaultTrackId: string | null;
  isActive?: boolean;
  tokenCount: number;
  tokens: SceneTokenInfo[];
  createdAt: string;
  updatedAt: string;
}

export interface SceneListResponse {
  activeSceneId: string | null;
  scenes: TacticalScene[];
}
