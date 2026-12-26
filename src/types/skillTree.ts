export interface SkillTreeRankDescription {
  rank: number;
  title?: string;
  description: string;
  cost?: number;
}

export interface SkillTreeNode {
  id: string;
  campaignId?: string | null;
  /** Nulo = nodo global; preenchido = nodo exclusivo do personagem. */
  characterId?: string | null;
  /** ID do Dom/Especialidade de origem quando o nodo é inicial (raiz). */
  sourceTalentId?: string | null;
  branch: string;
  title: string;
  description: string;
  rankDescriptions: SkillTreeRankDescription[];
  icon: string;
  maxRank: number;
  defaultCost: number;
  posX: number;
  posY: number;
  isStarter: boolean;
  isHidden: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface SkillTreeEdge {
  id: string;
  sourceId: string;
  targetId: string;
}

export interface CharacterSkillProgress {
  id?: string;
  characterId?: string;
  nodeId: string;
  rank: number;
  unlockedAt?: string;
  updatedAt?: string;
}

export interface CharacterSkillLog {
  id: string;
  characterId?: string;
  characterName?: string;
  delta: number;
  reason: string;
  nodeTitle?: string | null;
  createdAt: string;
}

export interface PlayerSkillTreeResponse {
  character: {
    id: string;
    name: string;
    skillPoints: number;
    isNpc: boolean;
  };
  nodes: SkillTreeNode[];
  edges: SkillTreeEdge[];
  progress: CharacterSkillProgress[];
  logs?: CharacterSkillLog[];
}

export interface SkillUnlockResponse {
  skillPoints: number;
  nodeId: string;
  rank: number;
  cost: number;
  log: CharacterSkillLog;
}

export interface MasterSkillTreePlayer {
  id: string;
  name: string;
  isNpc: boolean;
  skillPoints: number;
  spent: number;
  unlockedCount: number;
  progress: Array<{ nodeId: string; rank: number }>;
}

export interface MasterSkillTreeResponse {
  nodes: SkillTreeNode[];
  edges: SkillTreeEdge[];
  players: MasterSkillTreePlayer[];
  logs: CharacterSkillLog[];
  nodeUnlockCounts: Record<string, number>;
}

export interface SkillNodePayload {
  /** Personagem dono do nodo (nulo/ausente = nodo global do Mestre). */
  characterId?: string | null;
  branch: string;
  title: string;
  description: string;
  rankDescriptions: SkillTreeRankDescription[];
  icon: string;
  maxRank: number;
  defaultCost: number;
  posX: number;
  posY: number;
  isStarter: boolean;
  isHidden: boolean;
}
