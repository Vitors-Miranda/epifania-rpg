export type EvidenceDocKind = 'IMAGE' | 'PDF' | 'TEXT';
export type EvidenceNodeKind = 'DOCUMENT' | 'NOTE' | 'SUSPECT' | 'LOCATION';

export interface EvidenceDocument {
  id: string;
  campaignId: string;
  title: string;
  description: string | null;
  kind: EvidenceDocKind;
  originalName: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  textContent: string | null;
  isRevealed: boolean;
  hasFile: boolean;
  fileUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EvidenceNode {
  id: string;
  campaignId: string;
  documentId: string | null;
  kind: EvidenceNodeKind;
  title: string;
  content: string | null;
  x: number;
  y: number;
  rotation: number;
  color: string;
  isLocked: boolean;
  isMasterOnly: boolean;
  zIndex: number;
  createdByRole: 'gm' | 'player';
  createdBySessionId: string | null;
  createdByName: string | null;
  createdByCharacterId: string | null;
  isGmDocument?: boolean;
  updatedByName?: string | null;
  createdAt?: string;
  updatedAt: string;
}

export interface EvidenceEdge {
  id: string;
  campaignId: string;
  sourceNodeId: string;
  targetNodeId: string;
  label: string | null;
  color: string;
  isMasterOnly: boolean;
  createdByRole: 'gm' | 'player';
  createdBySessionId: string | null;
  createdByName: string | null;
  createdAt: string;
}

export interface EvidenceBoardData {
  isMaster: boolean;
  playersCanEditEvidenceBoard: boolean;
  documents: EvidenceDocument[];
  nodes: EvidenceNode[];
  edges: EvidenceEdge[];
}

export interface EvidencePresenceViewer {
  clientId: string;
  name: string;
  role: 'master' | 'player';
}

export interface EvidenceDragPayload {
  nodeId: string;
  x: number;
  y: number;
  actorName: string;
  actorRole?: 'MASTER' | 'PLAYER';
}
