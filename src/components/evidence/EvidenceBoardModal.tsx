import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { DeskSlide, SoftScaleIn } from '../motion/MotionPrimitives';
import {
  Background,
  BackgroundVariant,
  EdgeLabelRenderer,
  Handle,
  Position,
  ReactFlow,
  applyEdgeChanges,
  applyNodeChanges,
  type Connection,
  type Edge,
  type EdgeChange,
  type EdgeProps,
  type Node,
  type NodeChange,
  type NodeProps,
  type ReactFlowInstance,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Eye,
  EyeOff,
  FileText,
  FileUp,
  FolderOpen,
  Hand,
  Image as ImageIcon,
  Link2,
  Loader2,
  Move,
  Lock,
  LockOpen,
  MapPin,
  Maximize2,
  Minus,
  Plus,
  StickyNote,
  Trash2,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  createEvidenceEdge,
  createEvidenceNode,
  deleteEvidenceDocument,
  deleteEvidenceEdge,
  deleteEvidenceNode,
  emitEvidenceDrag,
  fetchEvidenceBoard,
  getSessionId,
  subscribeToEvidenceEvents,
  updateEvidenceBoardSettings,
  updateEvidenceDocument,
  updateEvidenceEdge,
  updateEvidenceNode,
  uploadEvidenceDocument,
} from '../../services/api';
import type {
  EvidenceBoardData,
  EvidenceDocument,
  EvidenceNode,
  EvidenceNodeKind,
  EvidencePresenceViewer,
} from '../../types/evidence';
import { useHudSound } from '../../sound/SoundProvider';
import { Skeleton, SkeletonGroup, SkeletonImage } from '../ui/Skeleton';
import {
  DocumentRowSkeleton,
  EvidenceBoardSkeleton,
} from '../ui/LoadingSkeletons';

interface EvidenceBoardModalProps {
  campaignId: string;
  campaignName?: string;
  isMaster: boolean;
  /** Simula a visão do Jogador (oculta documentos não revelados e ações de Mestre). */
  previewAsPlayer?: boolean;
  /** Linha inferior do dock central (menu horizontal do Mestre). */
  bottomBar?: React.ReactNode;
}

interface EvidenceFlowData extends Record<string, unknown> {
  node: EvidenceNode;
  doc?: EvidenceDocument;
  isMaster: boolean;
  draggingBy?: string | null;
  canDelete: boolean;
  canEditContent: boolean;
  onOpenDoc: (docId: string) => void;
  onSaveNode: (
    nodeId: string,
    patch: { title?: string; content?: string }
  ) => void;
  onDeleteNode: (node: EvidenceNode) => void;
  onToggleLock: (node: EvidenceNode) => void;
}

type EvidenceFlowNode = Node<EvidenceFlowData, 'evidence'>;

interface WireData extends Record<string, unknown> {
  label: string | null;
  color: string;
  edgeId: string;
  canEdit: boolean;
  onEditLabel: (edgeId: string, current: string | null) => void;
  onDeleteEdge: (edgeId: string) => void;
}

type WireFlowEdge = Edge<WireData, 'wire'>;

const COLOR_BG: Record<string, string> = {
  parchment: '#efe3c8',
  amber: '#f2d691',
  sage: '#cfdcc2',
  crimson: '#e6b7ad',
};

const NODE_KIND_META: Record<
  Exclude<EvidenceNodeKind, 'DOCUMENT'>,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  NOTE: { label: 'Nota', icon: StickyNote },
  SUSPECT: { label: 'Suspeito', icon: User },
  LOCATION: { label: 'Local', icon: MapPin },
};

type EvidenceAuthorRole = 'gm' | 'player' | null;

function normalizeAuthorRole(role: unknown): EvidenceAuthorRole {
  if (role === 'player' || role === 'PLAYER') return 'player';
  if (role === 'gm' || role === 'MASTER' || role === 'GM') return 'gm';
  return null;
}

/** Cards antigos sem autor ou com anexo/documento oficial são protegidos por segurança. */
function isGmProtectedNode(node: EvidenceNode): boolean {
  return (
    Boolean(node.isGmDocument) ||
    node.kind === 'DOCUMENT' ||
    Boolean(node.documentId) ||
    normalizeAuthorRole(node.createdByRole) !== 'player'
  );
}

function formatAuthorDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.toLocaleDateString('pt-BR')} ${d.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

function authorInfoFor(node: EvidenceNode): {
  label: string;
  initials: string;
  fullName: string;
  isGm: boolean;
  tooltip: string;
} {
  const role = normalizeAuthorRole(node.createdByRole);
  const storedName = node.createdByName?.trim() || '';
  const isGm = role !== 'player';
  // Card antigo sem autor/nome registrado: exibe "Agência" sem erro.
  const legacyAgency = isGm && !storedName;
  const fullName = storedName || (legacyAgency ? 'Agência' : 'Investigador');
  const parts = fullName.split(/\s+/).filter(Boolean);
  const shortName = parts[0] || fullName;
  const initials = legacyAgency
    ? 'AG'
    : isGm
      ? 'M'
      : parts.length > 1
        ? `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase()
        : (parts[0] ?? 'IN').slice(0, 2).toUpperCase();
  const label = isGm ? (legacyAgency ? 'Agência' : shortName) : shortName;
  const date = formatAuthorDate(node.createdAt || node.updatedAt);
  const editedBy =
    node.updatedByName && node.updatedByName.trim() && node.updatedByName.trim() !== fullName
      ? ` • Editado por ${node.updatedByName.trim()}`
      : '';
  const tooltip = isGm
    ? `${legacyAgency ? 'Registro antigo da Agência' : `Criado pelo ${fullName}`}${date ? ` em ${date}` : ''}${editedBy}`
    : `Criado por ${fullName}${date ? ` em ${date}` : ''}${editedBy}`;
  return { label, initials, fullName, isGm, tooltip };
}

const EvidenceAuthorFooter: React.FC<{
  node: EvidenceNode;
  isMaster: boolean;
  canDelete: boolean;
  onDelete: (node: EvidenceNode) => void;
}> = ({ node, isMaster, canDelete, onDelete }) => {
  const info = authorInfoFor(node);
  const protectedForPlayer = info.isGm && !isMaster;
  const tooltip = `${info.tooltip}${
    protectedForPlayer
      ? ' • Documento do Mestre — não pode ser excluído por jogadores'
      : ''
  }`;
  return (
    <div
      data-qa="evidence-author-footer"
      className="mt-1.5 flex items-center justify-between gap-1 border-t border-[#241b12]/10 pt-1"
    >
      <span
        title={tooltip}
        aria-label={tooltip}
        data-qa="evidence-author"
        data-author-role={info.isGm ? 'gm' : 'player'}
        className="inline-flex min-w-0 items-center gap-1 font-mono text-[8.5px] font-medium tracking-wide text-[#3a2d1d]/60"
      >
        <span
          aria-hidden
          className={`inline-flex h-3.5 min-w-[18px] shrink-0 items-center justify-center rounded-[3px] border px-1 text-[7.5px] font-bold leading-none ${
            info.isGm
              ? 'border-[#132a21]/20 bg-[#132a21]/12 text-[#132a21]/80'
              : 'border-[#3a2d1d]/15 bg-[#3a2d1d]/10 text-[#3a2d1d]/70'
          }`}
        >
          {info.initials}
        </span>
        <span className="truncate">{info.label}</span>
        {protectedForPlayer && (
          <Lock className="h-2.5 w-2.5 shrink-0 opacity-60" aria-hidden />
        )}
      </span>
      {canDelete && (
        <button
          type="button"
          data-qa="evidence-delete-node"
          title="Excluir nota do quadro"
          aria-label={`Excluir ${node.title} do quadro`}
          onClick={(event) => {
            event.stopPropagation();
            onDelete(node);
          }}
          className="nodrag shrink-0 rounded p-0.5 text-[#7a2b2b]/70 transition hover:bg-[#7a2b2b]/10 hover:text-[#7a2b2b]"
        >
          <Trash2 className="h-3 w-3" />
        </button>
      )}
    </div>
  );
};

function EvidenceCardNode(props: NodeProps<EvidenceFlowNode>) {
  const { data, selected } = props;
  const { node, doc, isMaster, canDelete, canEditContent, draggingBy } = data;
  const [editing, setEditing] = useState(false);
  const [titleDraft, setTitleDraft] = useState(node.title);
  const [contentDraft, setContentDraft] = useState(node.content ?? '');

  useEffect(() => {
    if (!editing) {
      setTitleDraft(node.title);
      setContentDraft(node.content ?? '');
    }
  }, [node.title, node.content, editing]);

  const rotation = node.rotation || 0;

  const commitEdit = () => {
    setEditing(false);
    const patch: { title?: string; content?: string } = {};
    if (titleDraft.trim() && titleDraft.trim() !== node.title) {
      patch.title = titleDraft.trim();
    }
    if (contentDraft !== (node.content ?? '')) patch.content = contentDraft;
    if (Object.keys(patch).length > 0) data.onSaveNode(node.id, patch);
  };

  const pin = (
    <span
      aria-hidden
      className="absolute left-1/2 top-[-7px] z-20 h-3.5 w-3.5 -translate-x-1/2 rounded-full border border-[#8a6524] bg-gradient-to-br from-[#f7dc94] to-[#c69332] shadow-[0_2px_4px_rgba(0,0,0,0.55)]"
    />
  );

  const moveBadge = draggingBy ? (
    <span className="pointer-events-none absolute -bottom-6 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full border border-[#d99b38]/40 bg-[#0c110f]/95 px-2 py-0.5 font-mono text-[8px] font-bold text-[#f3d18a] shadow-lg">
      {draggingBy} movendo
    </span>
  ) : null;

  if (node.kind === 'DOCUMENT') {
    return (
      <div
        style={{ transform: `rotate(${rotation}deg)` }}
        className={`relative w-[196px] rounded-[3px] border bg-[#efe6d2] p-2 text-[#241b12] shadow-[0_10px_24px_-8px_rgba(0,0,0,0.8)] transition ${
          selected ? 'border-[#d99b38] ring-2 ring-[#d99b38]/40' : 'border-[#b9a57e]'
        }`}
      >
        {pin}
        <Handle
          type="target"
          position={Position.Left}
          id="t"
          className="!h-2.5 !w-2.5 !border !border-[#7a1f1f] !bg-[#c33]"
        />
        <Handle
          type="source"
          position={Position.Right}
          id="s"
          className="!h-2.5 !w-2.5 !border !border-[#7a1f1f] !bg-[#c33]"
        />
        <div className="mb-1.5 flex items-center justify-between gap-1">
          <span className="inline-flex items-center gap-1 font-mono text-[8px] font-bold uppercase tracking-wider text-[#7a5a24]">
            {doc?.kind === 'PDF' ? (
              <FileText className="h-3 w-3" />
            ) : doc?.kind === 'TEXT' ? (
              <FileText className="h-3 w-3" />
            ) : (
              <ImageIcon className="h-3 w-3" />
            )}
            {doc?.kind === 'PDF'
              ? 'PDF • Agência'
              : doc?.kind === 'TEXT'
                ? 'Carta • Agência'
                : 'Foto • Agência'}
          </span>
          <span className="flex items-center gap-0.5">
            {isMaster && (
              <button
                type="button"
                title={node.isLocked ? 'Destravar cartão' : 'Travar cartão'}
                onClick={() => data.onToggleLock(node)}
                className="nodrag rounded p-0.5 text-[#6b5230] hover:bg-black/10"
              >
                {node.isLocked ? (
                  <Lock className="h-3 w-3" />
                ) : (
                  <LockOpen className="h-3 w-3" />
                )}
              </button>
            )}
          </span>
        </div>

        <button
          type="button"
          className="nodrag block w-full overflow-hidden rounded-[2px] border border-[#b9a57e] bg-[#1b1a17] text-left"
          onClick={() => doc && data.onOpenDoc(doc.id)}
          title="Abrir documento para leitura"
        >
          {doc?.kind === 'IMAGE' && doc.fileUrl ? (
            <SkeletonImage
              src={doc.fileUrl}
              alt={node.title}
              draggable={false}
              wrapperClassName="block h-[112px] w-full"
              imgClassName="h-[112px] w-full object-cover"
            />
          ) : doc?.kind === 'PDF' ? (
            <div className="flex h-[112px] w-full flex-col items-center justify-center gap-1 bg-gradient-to-br from-[#3a2f22] to-[#191512] text-[#e5c16c]">
              <FileText className="h-7 w-7" />
              <span className="font-mono text-[9px] uppercase tracking-wider">
                Documento PDF
              </span>
            </div>
          ) : (
            <div className="h-[112px] w-full overflow-hidden bg-[#f7efd9] px-2.5 py-2 font-editorial text-[10px] leading-snug text-[#3a2d1d]">
              {doc?.textContent?.slice(0, 180) || 'Carta sem texto.'}
            </div>
          )}
        </button>

        <div className="mt-1.5 flex items-start justify-between gap-1">
          <div className="min-w-0">
            <p className="truncate font-editorial text-[13px] font-semibold leading-tight">
              {node.title}
            </p>
            {node.content && (
              <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-[#6b5a44]">
                {node.content}
              </p>
            )}
          </div>
          <button
            type="button"
            className="nodrag inline-flex shrink-0 items-center gap-1 rounded-md border border-[#9a6f26]/50 bg-[#f7efd9] px-1.5 py-1 font-mono text-[8px] font-bold uppercase text-[#5c3a14] hover:bg-[#ead9b3]"
            onClick={() => doc && data.onOpenDoc(doc.id)}
            title="Expandir leitura"
          >
            <Maximize2 className="h-3 w-3" />
            Lupa
          </button>
        </div>
        <EvidenceAuthorFooter
          node={node}
          isMaster={isMaster}
          canDelete={canDelete}
          onDelete={data.onDeleteNode}
        />
        {node.isLocked && (
          <span className="absolute -right-1.5 -top-1.5 rounded-full border border-[#d99b38]/60 bg-[#0c110f] p-0.5 text-[#e5c16c]">
            <Lock className="h-2.5 w-2.5" />
          </span>
        )}
        {moveBadge}
      </div>
    );
  }

  const meta = NODE_KIND_META[node.kind as Exclude<EvidenceNodeKind, 'DOCUMENT'>];
  const Icon = meta.icon;
  const isPlayerAuthored = normalizeAuthorRole(node.createdByRole) === 'player';
  const isPlayerNote = node.kind === 'NOTE' && isPlayerAuthored;
  const isOfficial = !isPlayerAuthored;
  const bg = isPlayerNote
    ? '#faf2dc'
    : (COLOR_BG[node.color] ?? COLOR_BG.parchment);

  return (
    <div
      style={{ backgroundColor: bg, transform: `rotate(${rotation}deg)` }}
      onDoubleClick={(e) => {
        if (!canEditContent || editing) return;
        e.stopPropagation();
        setEditing(true);
      }}
      className={`relative w-[196px] rounded-[3px] border px-2.5 py-2 text-[#241b12] shadow-[0_10px_24px_-8px_rgba(0,0,0,0.8)] transition ${
        selected
          ? 'border-[#d99b38] ring-2 ring-[#d99b38]/40'
          : isOfficial
            ? 'border-[#9c7c3c]'
            : 'border-[#b9a57e]'
      }`}
    >
      {pin}
      <Handle
        type="target"
        position={Position.Left}
        id="t"
        className="!h-2.5 !w-2.5 !border !border-[#7a1f1f] !bg-[#c33]"
      />
      <Handle
        type="source"
        position={Position.Right}
        id="s"
        className="!h-2.5 !w-2.5 !border !border-[#7a1f1f] !bg-[#c33]"
      />

      <div className="mb-1 flex items-center justify-between gap-1">
        <span className="inline-flex min-w-0 items-center gap-1 truncate font-mono text-[8px] font-bold uppercase tracking-wider text-[#6b5230]">
          <Icon className="h-3 w-3 shrink-0" />
          <span className="truncate">{meta.label} • Agência</span>
        </span>
        <span className="flex items-center gap-0.5">
          {isMaster && (
            <button
              type="button"
              title={node.isLocked ? 'Destravar cartão' : 'Travar cartão'}
              onClick={() => data.onToggleLock(node)}
              className="nodrag rounded p-0.5 text-[#6b5230] hover:bg-black/10"
            >
              {node.isLocked ? (
                <Lock className="h-3 w-3" />
              ) : (
                <LockOpen className="h-3 w-3" />
              )}
            </button>
          )}
        </span>
      </div>

      {editing ? (
        <div className="nodrag space-y-1">
          <input
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            className="w-full rounded border border-[#a99a7f] bg-white/70 px-1.5 py-0.5 text-xs font-semibold outline-none"
            placeholder="Título"
          />
          <textarea
            rows={3}
            value={contentDraft}
            onChange={(e) => setContentDraft(e.target.value)}
            autoFocus
            className="w-full resize-none rounded border border-[#a99a7f] bg-white/70 px-1.5 py-1 text-[11px] leading-snug outline-none"
            placeholder="Escreva a hipótese..."
          />
          <div className="flex justify-end gap-1">
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setTitleDraft(node.title);
                setContentDraft(node.content ?? '');
              }}
              className="rounded px-2 py-0.5 text-[10px] font-semibold text-[#5a452a] hover:bg-black/10"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={commitEdit}
              className="rounded bg-[#132a21] px-2 py-0.5 text-[10px] font-bold text-[#f1e4c6]"
            >
              Salvar
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="font-editorial text-[14px] font-semibold leading-tight">
            {node.title}
          </p>
          <p className="mt-1 whitespace-pre-wrap text-[11px] leading-snug text-[#3a2d1d]">
            {node.content || (
              <span className="italic text-[#6b5a44]">
                {canEditContent
                  ? 'Duplo clique para escrever...'
                  : 'Sem anotações dos investigadores.'}
              </span>
            )}
          </p>
        </>
      )}
      <EvidenceAuthorFooter
        node={node}
        isMaster={isMaster}
        canDelete={canDelete}
        onDelete={data.onDeleteNode}
      />
      {node.isLocked && (
        <span className="absolute -right-1.5 -top-1.5 rounded-full border border-[#d99b38]/60 bg-[#0c110f] p-0.5 text-[#e5c16c]">
          <Lock className="h-2.5 w-2.5" />
        </span>
      )}
      {moveBadge}
    </div>
  );
}

function EvidenceWireEdge(props: EdgeProps<WireFlowEdge>) {
  const {
    sourceX,
    sourceY,
    targetX,
    targetY,
    data,
    selected,
    markerEnd,
  } = props;
  const [hovered, setHovered] = useState(false);
  const dx = targetX - sourceX;
  const dy = targetY - sourceY;
  const dist = Math.hypot(dx, dy);
  const sag = Math.min(140, 40 + dist * 0.18);
  const c1x = sourceX + dx * 0.25;
  const c1y = sourceY + dy * 0.15 + sag;
  const c2x = sourceX + dx * 0.75;
  const c2y = sourceY + dy * 0.85 + sag;
  const path = `M ${sourceX},${sourceY} C ${c1x},${c1y} ${c2x},${c2y} ${targetX},${targetY}`;
  const labelX = (sourceX + targetX) / 2;
  const labelY = (sourceY + targetY) / 2 + sag * 0.62;
  const color = data?.color || '#b83232';
  const label = data?.label;
  const edgeId = data?.edgeId;
  const canEdit = data?.canEdit !== false;

  return (
    <>
      <path
        d={path}
        fill="none"
        stroke="rgba(0,0,0,0.45)"
        strokeWidth={4.5}
        transform="translate(0, 3)"
        pointerEvents="none"
      />
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth={selected || hovered ? 3.2 : 2.3}
        strokeLinecap="round"
        markerEnd={markerEnd}
        style={{ cursor: 'pointer' }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onClick={() =>
          canEdit && edgeId && data?.onEditLabel(edgeId, label ?? null)
        }
      />
      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            pointerEvents: 'all',
          }}
          className="nodrag nopan flex items-center gap-1"
        >
          {canEdit ? (
            <>
              <button
                type="button"
                onClick={() => edgeId && data?.onEditLabel(edgeId, label ?? null)}
                className="rounded-md border border-[#7a1f1f]/50 bg-[#1a1210]/95 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#f3d18a] shadow-md hover:border-[#d99b38]/70"
                title="Clique para editar o rótulo do fio"
              >
                {label || 'Ligado a'}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (edgeId) data?.onDeleteEdge(edgeId);
                }}
                title="Cortar fio"
                className="rounded-full border border-[#7a1f1f]/60 bg-[#2a1412] p-0.5 text-[#f3b7a8] shadow-md hover:bg-[#5a1f1a]"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </>
          ) : label ? (
            <span className="pointer-events-none rounded-md border border-[#7a1f1f]/40 bg-[#1a1210]/90 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#d8bc85] shadow-md">
              {label}
            </span>
          ) : null}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}

const NODE_TYPES = { evidence: EvidenceCardNode };
const EDGE_TYPES = { wire: EvidenceWireEdge };

function formatBytes(n: number | null | undefined): string {
  if (!n) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export const EvidenceBoardModal: React.FC<EvidenceBoardModalProps> = ({
  campaignId,
  isMaster: isAdminMaster,
  previewAsPlayer = false,
  bottomBar,
}) => {
  const isMaster = isAdminMaster && !previewAsPlayer;
  const [board, setBoard] = useState<EvidenceBoardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [rfNodes, setRfNodes] = useState<EvidenceFlowNode[]>([]);
  const [rfEdges, setRfEdges] = useState<WireFlowEdge[]>([]);
  const [acervoOpen, setAcervoOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [lightboxDoc, setLightboxDoc] = useState<EvidenceDocument | null>(null);
  const [showLinkHint, setShowLinkHint] = useState(false);
  const [presence, setPresence] = useState<EvidencePresenceViewer[]>([]);
  const [isTouch, setIsTouch] = useState(false);
  const [touchPanMode, setTouchPanMode] = useState(true);
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [pendingDeleteNode, setPendingDeleteNode] = useState<EvidenceNode | null>(null);
  const draggingRef = useRef(false);
  const rfRef = useRef<ReactFlowInstance<EvidenceFlowNode, WireFlowEdge> | null>(
    null
  );
  const mySessionId = getSessionId();
  const { play, playClueReveal } = useHudSound();
  // Posições ao vivo (arraste local/remoto) e quem está mexendo em cada nó.
  const livePositionsRef = useRef<Map<string, { x: number; y: number }>>(
    new Map()
  );
  const draggingByRef = useRef<Map<string, string>>(new Map());
  const localDragNodeRef = useRef<string | null>(null);
  const prevPositionsRef = useRef<Map<string, { x: number; y: number }>>(
    new Map()
  );
  const dragEmitRef = useRef<{
    timer: number | null;
    pending: { nodeId: string; x: number; y: number } | null;
  }>({ timer: null, pending: null });

  const canEditBoard = isMaster || board?.playersCanEditEvidenceBoard !== false;
  const allowNodeDrag = canEditBoard && !(isTouch && touchPanMode);
  const canConnect = canEditBoard && !(isTouch && touchPanMode);
  const boardRef = useRef<EvidenceBoardData | null>(null);
  boardRef.current = board;

  useEffect(() => {
    const mq = window.matchMedia('(any-pointer: coarse)');
    const update = () => setIsTouch(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  const openLightbox = useCallback(
    (doc: EvidenceDocument) => {
      setLightboxDoc(doc);
      play('envelopeOpen');
    },
    [play]
  );

  const handleSaveNode = useCallback(
    async (nodeId: string, patch: { title?: string; content?: string }) => {
      const previous = board?.nodes.find((n) => n.id === nodeId);
      // Atualização otimista com rollback se o servidor recusar.
      setBoard((prev) =>
        prev
          ? {
              ...prev,
              nodes: prev.nodes.map((n) =>
                n.id === nodeId ? { ...n, ...patch } : n
              ),
            }
          : prev
      );
      try {
        const { node: updated } = await updateEvidenceNode(
          campaignId,
          nodeId,
          patch
        );
        setBoard((prev) =>
          prev
            ? {
                ...prev,
                nodes: prev.nodes.map((n) =>
                  n.id === nodeId ? updated : n
                ),
              }
            : prev
        );
      } catch (err) {
        if (previous) {
          setBoard((prev) =>
            prev
              ? {
                  ...prev,
                  nodes: prev.nodes.map((n) =>
                    n.id === nodeId ? previous : n
                  ),
                }
              : prev
          );
        }
        setError(err instanceof Error ? err.message : 'Falha ao salvar cartão.');
      }
    },
    [board, campaignId]
  );

  const handleDeleteNode = useCallback(
    async (node: EvidenceNode) => {
      setBusy(`node-${node.id}`);
      try {
        await deleteEvidenceNode(campaignId, node.id);
        livePositionsRef.current.delete(node.id);
        draggingByRef.current.delete(node.id);
        setBoard((prev) =>
          prev
            ? {
                ...prev,
                nodes: prev.nodes.filter((n) => n.id !== node.id),
                edges: prev.edges.filter(
                  (e) =>
                    e.sourceNodeId !== node.id && e.targetNodeId !== node.id
                ),
              }
            : prev
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Falha ao remover cartão.');
      } finally {
        setBusy(null);
      }
    },
    [campaignId]
  );

  const handleRequestDeleteNode = useCallback((node: EvidenceNode) => {
    setPendingDeleteNode(node);
  }, []);

  const handleConfirmDeleteNode = useCallback(async () => {
    const node = pendingDeleteNode;
    if (!node) return;
    await handleDeleteNode(node);
    setPendingDeleteNode(null);
  }, [handleDeleteNode, pendingDeleteNode]);

  const handleToggleLock = useCallback(
    async (node: EvidenceNode) => {
      try {
        const { node: updated } = await updateEvidenceNode(campaignId, node.id, {
          isLocked: !node.isLocked,
        });
        setBoard((prev) =>
          prev
            ? {
                ...prev,
                nodes: prev.nodes.map((n) =>
                  n.id === node.id ? updated : n
                ),
              }
            : prev
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Falha ao travar cartão.');
      }
    },
    [campaignId]
  );

  const handleEditEdgeLabel = useCallback(
    async (edgeId: string, current: string | null) => {
      if (!canEditBoard) {
        setError('O Mestre pausou as edições do quadro.');
        return;
      }
      const next = window.prompt('Rótulo do fio (ex.: "Mesmo calígrafo?"):', current ?? '');
      if (next === null) return;
      try {
        const { edge: updated } = await updateEvidenceEdge(campaignId, edgeId, {
          label: next.trim(),
        });
        setBoard((prev) =>
          prev
            ? {
                ...prev,
                edges: prev.edges.map((e) => (e.id === edgeId ? updated : e)),
              }
            : prev
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Falha ao salvar rótulo.');
      }
    },
    [campaignId, canEditBoard]
  );

  const handleDeleteEdge = useCallback(
    async (edgeId: string) => {
      if (!canEditBoard) {
        setError('O Mestre pausou as edições do quadro.');
        return;
      }
      try {
        await deleteEvidenceEdge(campaignId, edgeId);
        setBoard((prev) =>
          prev ? { ...prev, edges: prev.edges.filter((e) => e.id !== edgeId) } : prev
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Falha ao cortar fio.');
      }
    },
    [campaignId, canEditBoard]
  );

  const loadBoard = useCallback(async () => {
    try {
      const data = await fetchEvidenceBoard(campaignId);
      let next = data;
      if (!isMaster) {
        // Visão de Jogador (ou pré-visualização do Mestre): nunca mostrar pistas ocultas.
        const visibleDocs = data.documents.filter((d) => d.isRevealed);
        const docIds = new Set(visibleDocs.map((d) => d.id));
        const visibleNodes = data.nodes.filter(
          (n) =>
            !n.isMasterOnly &&
            (n.kind !== 'DOCUMENT' ||
              (n.documentId !== null && docIds.has(n.documentId)))
        );
        const nodeIds = new Set(visibleNodes.map((n) => n.id));
        const visibleEdges = data.edges.filter(
          (e) =>
            !e.isMasterOnly &&
            nodeIds.has(e.sourceNodeId) &&
            nodeIds.has(e.targetNodeId)
        );
        next = {
          ...data,
          isMaster: false,
          documents: visibleDocs,
          nodes: visibleNodes,
          edges: visibleEdges,
        };
      }
      if (!draggingRef.current) {
        livePositionsRef.current.clear();
        draggingByRef.current.clear();
      }
      setBoard(next);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Falha ao carregar o quadro.'
      );
    } finally {
      setLoading(false);
    }
  }, [campaignId, isMaster]);

  useEffect(() => {
    setLoading(true);
    void loadBoard();
  }, [loadBoard]);

  // Sala SSE do quadro: eventos filtrados por papel + presença + resync.
  useEffect(() => {
    const nodeVisibleNow = (node: EvidenceNode): boolean => {
      if (isMaster) return true;
      if (node.isMasterOnly) return false;
      if (node.kind !== 'DOCUMENT') return true;
      const b = boardRef.current;
      return Boolean(
        node.documentId &&
          b?.documents.some((d) => d.id === node.documentId && d.isRevealed)
      );
    };

    const upsertNode = (node: EvidenceNode) => {
      if (!nodeVisibleNow(node)) return;
      setBoard((prev) => {
        if (!prev) return prev;
        const exists = prev.nodes.some((n) => n.id === node.id);
        return {
          ...prev,
          nodes: exists
            ? prev.nodes.map((n) => (n.id === node.id ? node : n))
            : [...prev.nodes, node],
        };
      });
    };

    const removeNode = (nodeId: string) => {
      livePositionsRef.current.delete(nodeId);
      draggingByRef.current.delete(nodeId);
      setBoard((prev) =>
        prev
          ? {
              ...prev,
              nodes: prev.nodes.filter((n) => n.id !== nodeId),
              edges: prev.edges.filter(
                (e) => e.sourceNodeId !== nodeId && e.targetNodeId !== nodeId
              ),
            }
          : prev
      );
    };

    const removeDocumentWithNodes = (documentId: string) => {
      setBoard((prev) => {
        if (!prev) return prev;
        const removedNodeIds = new Set(
          prev.nodes.filter((n) => n.documentId === documentId).map((n) => n.id)
        );
        removedNodeIds.forEach((id) => {
          livePositionsRef.current.delete(id);
          draggingByRef.current.delete(id);
        });
        return {
          ...prev,
          documents: prev.documents.filter((d) => d.id !== documentId),
          nodes: prev.nodes.filter((n) => !removedNodeIds.has(n.id)),
          edges: prev.edges.filter(
            (e) =>
              !removedNodeIds.has(e.sourceNodeId) &&
              !removedNodeIds.has(e.targetNodeId)
          ),
        };
      });
    };

    const unsub = subscribeToEvidenceEvents(campaignId, {
      onConnected: () => {
        // Reconexão (ou primeira conexão): busca snapshot com URLs novas.
        void loadBoard();
      },
      onPresence: (payload) => setPresence(payload.viewers ?? []),
      onNodeDragging: (payload) => {
        if (localDragNodeRef.current === payload.nodeId) return;
        if (
          !isMaster &&
          !boardRef.current?.nodes.some((n) => n.id === payload.nodeId)
        ) {
          return;
        }
        livePositionsRef.current.set(payload.nodeId, {
          x: payload.x,
          y: payload.y,
        });
        draggingByRef.current.set(payload.nodeId, payload.actorName);
        setRfNodes((nodes) =>
          nodes.map((n) =>
            n.id === payload.nodeId
              ? {
                  ...n,
                  position: { x: payload.x, y: payload.y },
                  data: { ...n.data, draggingBy: payload.actorName },
                }
              : n
          )
        );
      },
      onNodeMoved: (payload) => {
        livePositionsRef.current.delete(payload.node.id);
        draggingByRef.current.delete(payload.node.id);
        setRfNodes((nodes) =>
          nodes.map((n) =>
            n.id === payload.node.id
              ? {
                  ...n,
                  position: { x: payload.node.x, y: payload.node.y },
                  data: { ...n.data, draggingBy: null },
                }
              : n
          )
        );
        upsertNode(payload.node);
      },
      onNodeCreated: (payload) => {
        if (!nodeVisibleNow(payload.node)) return;
        upsertNode(payload.node);
        play('pinDrop');
      },
      onNodeUpdated: (payload) => {
        if (!nodeVisibleNow(payload.node)) {
          removeNode(payload.node.id);
          return;
        }
        upsertNode(payload.node);
      },
      onNodeHidden: (payload) => removeNode(payload.nodeId),
      onNodeDeleted: (payload) => removeNode(payload.nodeId),
      onEdgeCreated: (payload) => {
        const b = boardRef.current;
        if (
          !isMaster &&
          b &&
          !(
            b.nodes.some((n) => n.id === payload.edge.sourceNodeId) &&
            b.nodes.some((n) => n.id === payload.edge.targetNodeId)
          )
        ) {
          return;
        }
        setBoard((prev) => {
          if (!prev) return prev;
          const exists = prev.edges.some((e) => e.id === payload.edge.id);
          return {
            ...prev,
            edges: exists
              ? prev.edges.map((e) =>
                  e.id === payload.edge.id ? payload.edge : e
                )
              : [...prev.edges, payload.edge],
          };
        });
        play('stringStretch');
      },
      onEdgeUpdated: (payload) => {
        setBoard((prev) =>
          prev
            ? {
                ...prev,
                edges: prev.edges.some((e) => e.id === payload.edge.id)
                  ? prev.edges.map((e) =>
                      e.id === payload.edge.id ? payload.edge : e
                    )
                  : [...prev.edges, payload.edge],
              }
            : prev
        );
      },
      onEdgeDeleted: (payload) => {
        setBoard((prev) =>
          prev
            ? {
                ...prev,
                edges: prev.edges.filter((e) => e.id !== payload.edgeId),
              }
            : prev
        );
      },
      onDocumentCreated: (payload) => {
        const doc = payload.document;
        if (!isMaster && !doc.isRevealed) return;
        setBoard((prev) => {
          if (!prev) return prev;
          const exists = prev.documents.some((d) => d.id === doc.id);
          return {
            ...prev,
            documents: exists
              ? prev.documents.map((d) => (d.id === doc.id ? doc : d))
              : [...prev.documents, doc],
          };
        });
        if (payload.node) upsertNode(payload.node);
      },
      onDocumentRevealed: (payload) => {
        const doc = payload.document;
        if (!isMaster && !doc.isRevealed) return;
        setBoard((prev) => {
          if (!prev) return prev;
          const exists = prev.documents.some((d) => d.id === doc.id);
          return {
            ...prev,
            documents: exists
              ? prev.documents.map((d) => (d.id === doc.id ? doc : d))
              : [...prev.documents, doc],
          };
        });
        if (payload.node) upsertNode(payload.node);
        playClueReveal();
      },
      onDocumentUpdated: (payload) => {
        const doc = payload.document;
        if (!isMaster && !doc.isRevealed) return;
        setBoard((prev) => {
          if (!prev) return prev;
          const exists = prev.documents.some((d) => d.id === doc.id);
          return {
            ...prev,
            documents: exists
              ? prev.documents.map((d) => (d.id === doc.id ? doc : d))
              : [...prev.documents, doc],
            nodes: prev.nodes.map((n) =>
              n.documentId === doc.id
                ? { ...n, title: doc.title, content: doc.description }
                : n
            ),
          };
        });
      },
      onDocumentHidden: (payload) => removeDocumentWithNodes(payload.documentId),
      onDocumentDeleted: (payload) => removeDocumentWithNodes(payload.documentId),
      onBoardSettingsUpdated: (payload) =>
        setBoard((prev) =>
          prev
            ? {
                ...prev,
                playersCanEditEvidenceBoard: payload.playersCanEditEvidenceBoard,
              }
            : prev
        ),
    });
    return () => unsub();
  }, [campaignId, isMaster, loadBoard, play, playClueReveal]);

  // Reconexão resiliente: volta à aba/janela ou foco refaz o snapshot.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible' && !draggingRef.current) {
        void loadBoard();
      }
    };
    const timer = window.setInterval(refresh, 20000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
    };
  }, [loadBoard]);

  // Esc fecha primeiro o lightbox, depois o modal de upload
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (pendingDeleteNode) {
        setPendingDeleteNode(null);
        return;
      }
      if (lightboxDoc) {
        setLightboxDoc(null);
        return;
      }
      if (uploadOpen) {
        setUploadOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxDoc, uploadOpen, pendingDeleteNode]);

  // Converter quadro da API -> nós/fios do React Flow
  useEffect(() => {
    if (!board) return;
    const docsById = new Map(board.documents.map((d) => [d.id, d]));
    const live = livePositionsRef.current;
    const draggingBy = draggingByRef.current;
    const nodes: EvidenceFlowNode[] = board.nodes.map((n) => {
      const pos = live.get(n.id) ?? { x: n.x, y: n.y };
      const isPlayerAuthored = normalizeAuthorRole(n.createdByRole) === 'player';
      const isPlayerNote = n.kind === 'NOTE' && isPlayerAuthored;
      const playerCanTouch = canEditBoard && !n.isLocked;
      return {
        id: n.id,
        type: 'evidence',
        position: pos,
        draggable: allowNodeDrag && (isMaster || !n.isLocked),
        zIndex: n.zIndex,
        style: { zIndex: n.zIndex },
        data: {
          node: n,
          doc: n.documentId ? docsById.get(n.documentId) : undefined,
          isMaster,
          draggingBy: draggingBy.get(n.id) ?? null,
          // Qualquer jogador exclui cards de jogadores; documentos/pistas do
          // Mestre (ou legado sem autor) ficam protegidos para jogadores.
          canDelete: isMaster || (playerCanTouch && !isGmProtectedNode(n)),
          canEditContent: isMaster
            ? n.kind !== 'DOCUMENT'
            : playerCanTouch && isPlayerNote,
          onOpenDoc: (docId: string) => {
            const doc = docsById.get(docId);
            if (doc) openLightbox(doc);
          },
          onSaveNode: (nodeId, patch) => void handleSaveNode(nodeId, patch),
          onDeleteNode: (node) => handleRequestDeleteNode(node),
          onToggleLock: (node) => void handleToggleLock(node),
        },
      };
    });
    const edges: WireFlowEdge[] = board.edges.map((e) => ({
      id: e.id,
      type: 'wire',
      source: e.sourceNodeId,
      target: e.targetNodeId,
      sourceHandle: 's',
      targetHandle: 't',
      data: {
        edgeId: e.id,
        label: e.label,
        color: e.color,
        canEdit: isMaster || canEditBoard,
        onEditLabel: (edgeId, current) =>
          void handleEditEdgeLabel(edgeId, current),
        onDeleteEdge: (edgeId) => void handleDeleteEdge(edgeId),
      },
    }));
    setRfNodes(nodes);
    setRfEdges(edges);
  }, [
    board,
    isMaster,
    mySessionId,
    canEditBoard,
    allowNodeDrag,
    handleSaveNode,
    handleRequestDeleteNode,
    handleToggleLock,
    handleEditEdgeLabel,
    handleDeleteEdge,
    openLightbox,
  ]);

  const onNodesChange = useCallback(
    (changes: NodeChange<EvidenceFlowNode>[]) => {
      setRfNodes((nodes) => applyNodeChanges(changes, nodes));
    },
    []
  );
  const onEdgesChange = useCallback(
    (changes: EdgeChange<WireFlowEdge>[]) => {
      setRfEdges((edges) => applyEdgeChanges(changes, edges));
    },
    []
  );

  const onNodeDragStart = useCallback(
    (_: unknown, node: EvidenceFlowNode) => {
      draggingRef.current = true;
      localDragNodeRef.current = node.id;
      livePositionsRef.current.set(node.id, {
        x: node.position.x,
        y: node.position.y,
      });
      const current = boardRef.current?.nodes.find((n) => n.id === node.id);
      prevPositionsRef.current.set(node.id, {
        x: current?.x ?? node.position.x,
        y: current?.y ?? node.position.y,
      });
    },
    []
  );

  // Arraste ao vivo: throttle 80ms, volátil (não grava no banco).
  const onNodeDrag = useCallback(
    (_: unknown, node: EvidenceFlowNode) => {
      localDragNodeRef.current = node.id;
      draggingRef.current = true;
      livePositionsRef.current.set(node.id, {
        x: node.position.x,
        y: node.position.y,
      });
      const state = dragEmitRef.current;
      state.pending = {
        nodeId: node.id,
        x: node.position.x,
        y: node.position.y,
      };
      if (state.timer === null) {
        state.timer = window.setTimeout(() => {
          state.timer = null;
          const next = state.pending;
          state.pending = null;
          if (next) void emitEvidenceDrag(campaignId, next);
        }, 80);
      }
    },
    [campaignId]
  );

  const onNodeDragStop = useCallback(
    async (_: unknown, node: EvidenceFlowNode) => {
      const state = dragEmitRef.current;
      if (state.timer !== null) {
        window.clearTimeout(state.timer);
        state.timer = null;
      }
      state.pending = null;
      draggingRef.current = false;
      localDragNodeRef.current = null;
      const x = Math.round(node.position.x);
      const y = Math.round(node.position.y);
      const previous = prevPositionsRef.current.get(node.id);
      prevPositionsRef.current.delete(node.id);
      livePositionsRef.current.delete(node.id);
      // Otimista: aplica já a posição solta; se o servidor recusar, volta.
      setBoard((prev) =>
        prev
          ? {
              ...prev,
              nodes: prev.nodes.map((n) =>
                n.id === node.id ? { ...n, x, y } : n
              ),
            }
          : prev
      );
      try {
        const { node: updated } = await updateEvidenceNode(
          campaignId,
          node.id,
          { x, y }
        );
        setBoard((prev) =>
          prev
            ? {
                ...prev,
                nodes: prev.nodes.map((n) =>
                  n.id === node.id ? updated : n
                ),
              }
            : prev
        );
      } catch (err) {
        if (previous) {
          livePositionsRef.current.set(node.id, previous);
          setBoard((prev) =>
            prev
              ? {
                  ...prev,
                  nodes: prev.nodes.map((n) =>
                    n.id === node.id
                      ? { ...n, x: previous.x, y: previous.y }
                      : n
                  ),
                }
              : prev
          );
          // Limpa o override depois que o React Flow restaurar a posição.
          window.setTimeout(() => {
            livePositionsRef.current.delete(node.id);
          }, 0);
        }
        setError(
          err instanceof Error ? err.message : 'Falha ao mover cartão.'
        );
      }
    },
    [campaignId]
  );

  const onConnect = useCallback(
    async (connection: Connection) => {
      if (!connection.source || !connection.target) return;
      if (connection.source === connection.target) return;
      if (!canEditBoard) {
        setError('O Mestre pausou as edições do quadro.');
        return;
      }
      try {
        const { edge } = await createEvidenceEdge(campaignId, {
          sourceNodeId: connection.source,
          targetNodeId: connection.target,
        });
        play('stringStretch');
        setShowLinkHint(false);
        setBoard((prev) =>
          prev
            ? {
                ...prev,
                edges: prev.edges.some((e) => e.id === edge.id)
                  ? prev.edges
                  : [...prev.edges, edge],
              }
            : prev
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Falha ao criar fio.');
      }
    },
    [campaignId, canEditBoard, play]
  );

  const addCard = async (kind: EvidenceNodeKind) => {
    if (!canEditBoard) {
      setError('O Mestre pausou as edições do quadro.');
      return;
    }
    if (!isMaster && kind !== 'NOTE') return;
    const count = board?.nodes.length ?? 0;
    const x = 140 + (count % 5) * 220;
    const y = 110 + Math.floor(count / 5) * 190;
    const defaultTitle =
      kind === 'NOTE' ? 'Nova nota' : kind === 'SUSPECT' ? 'Suspeito' : 'Local';
    const defaultContent =
      kind === 'NOTE'
        ? 'Duplo clique para escrever a hipótese.'
        : kind === 'SUSPECT'
          ? 'Quem é? O que sabe?'
          : 'Onde? O que há aqui?';
    setBusy(`add-${kind}`);
    try {
      const { node } = await createEvidenceNode(campaignId, {
        kind,
        title: defaultTitle,
        content: defaultContent,
        x,
        y,
        color:
          kind === 'SUSPECT' ? 'crimson' : kind === 'LOCATION' ? 'sage' : 'amber',
      });
      setBoard((prev) =>
        prev
          ? {
              ...prev,
              nodes: prev.nodes.some((n) => n.id === node.id)
                ? prev.nodes
                : [...prev.nodes, node],
            }
          : prev
      );
      play('pinDrop');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao criar cartão.');
    } finally {
      setBusy(null);
    }
  };

  const pinDocument = async (doc: EvidenceDocument) => {
    const count = board?.nodes.length ?? 0;
    setBusy(`pin-${doc.id}`);
    try {
      await createEvidenceNode(campaignId, {
        kind: 'DOCUMENT',
        documentId: doc.id,
        title: doc.title,
        x: 140 + (count % 5) * 230,
        y: 110 + Math.floor(count / 5) * 200,
      });
      play('pinDrop');
      await loadBoard();
      setAcervoOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao fixar documento.');
    } finally {
      setBusy(null);
    }
  };

  const toggleReveal = async (doc: EvidenceDocument) => {
    setBusy(`doc-${doc.id}`);
    try {
      await updateEvidenceDocument(campaignId, doc.id, {
        isRevealed: !doc.isRevealed,
      });
      await loadBoard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao atualizar documento.');
    } finally {
      setBusy(null);
    }
  };

  const removeDocument = async (doc: EvidenceDocument) => {
    if (!window.confirm(`Excluir permanentemente "${doc.title}"?`)) return;
    setBusy(`doc-${doc.id}`);
    try {
      await deleteEvidenceDocument(campaignId, doc.id);
      await loadBoard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao excluir documento.');
    } finally {
      setBusy(null);
    }
  };

  const toggleBoardSettings = async () => {
    if (!isMaster || !board) return;
    setSettingsBusy(true);
    try {
      const result = await updateEvidenceBoardSettings(
        campaignId,
        !board.playersCanEditEvidenceBoard
      );
      setBoard((prev) =>
        prev
          ? {
              ...prev,
              playersCanEditEvidenceBoard: result.playersCanEditEvidenceBoard,
            }
          : prev
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Falha ao atualizar o quadro.'
      );
    } finally {
      setSettingsBusy(false);
    }
  };

  const pinnedDocIds = useMemo(
    () =>
      new Set(
        (board?.nodes ?? [])
          .map((n) => n.documentId)
          .filter((id): id is string => Boolean(id))
      ),
    [board]
  );

  return (
    <div className="epifania-dark epi-app-h relative w-full overflow-hidden bg-[#080b0a] text-zinc-100">
      {error && (
        <div className="fixed left-1/2 top-3 z-40 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-950/90 px-3 py-1.5 text-[11px] text-rose-200 shadow-xl backdrop-blur-md">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="rounded p-0.5 hover:bg-white/10"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Presença leve: investigadores olhando o quadro agora */}
      {!loading && board && presence.length > 0 && (
        <div
          className="pointer-events-none fixed right-3 top-3 z-30 flex items-center gap-1.5 rounded-full border border-white/10 bg-[#0d1411]/90 px-2.5 py-1 text-[10px] font-semibold text-zinc-200 shadow-lg backdrop-blur-md"
          title={presence
            .map((v) =>
              v.role === 'master' ? `${v.name} (Mestre)` : v.name
            )
            .join(', ')}
        >
          <span
            aria-hidden
            className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]"
          />
          <Users className="h-3 w-3 text-emerald-200" />
          <span>{presence.length}</span>
          <span className="hidden max-w-[150px] truncate font-mono text-[9px] font-medium uppercase tracking-wider text-zinc-400 sm:inline">
            {presence
              .slice(0, 4)
              .map((v) =>
                v.role === 'master'
                  ? 'M'
                  : v.name
                      .split(/\s+/)
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((p) => p[0]?.toUpperCase() ?? '')
                      .join('')
              )
              .join(' ')}
          </span>
        </div>
      )}

      {/* Canvas infinito em tela cheia */}
      <div className="epi-evidence-board absolute inset-0">
          {loading ? (
            <EvidenceBoardSkeleton />
          ) : !board && error ? (
            <div className="flex h-full items-center justify-center p-4">
              <div
                role="alert"
                className="w-full max-w-sm rounded-2xl border border-amber-500/20 bg-[#111c17]/95 p-5 text-center text-zinc-100 shadow-2xl"
              >
                <p className="font-editorial text-lg font-semibold text-white">
                  Quadro indisponível
                </p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                  {error || 'Não foi possível carregar o quadro de evidências.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    setError(null);
                    void loadBoard();
                  }}
                  className="mt-4 inline-flex min-h-[40px] items-center justify-center rounded-full bg-[#d99b38] px-4 py-2 text-xs font-bold text-[#0b0f0d] transition hover:bg-[#e5a93c]"
                >
                  Tentar novamente
                </button>
              </div>
            </div>
          ) : (
            <div className="epi-fade-in h-full w-full">
            <ReactFlow<EvidenceFlowNode, WireFlowEdge>
              nodes={rfNodes}
              edges={rfEdges}
              nodeTypes={NODE_TYPES}
              edgeTypes={EDGE_TYPES}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onNodeDragStart={onNodeDragStart}
              onNodeDrag={onNodeDrag}
              onNodeDragStop={onNodeDragStop}
              onConnect={onConnect}
              onInit={(instance) => {
                rfRef.current = instance;
              }}
              fitView
              fitViewOptions={{ padding: 0.25 }}
              minZoom={0.25}
              maxZoom={2}
              nodesDraggable={allowNodeDrag}
              nodesConnectable={canConnect}
              panOnDrag={isTouch ? !touchPanMode : true}
              zoomOnPinch
              proOptions={{ hideAttribution: true }}
              onPaneClick={() => setShowLinkHint(false)}
            >
              <Background
                variant={BackgroundVariant.Dots}
                gap={26}
                size={1.4}
                color="rgba(212,168,83,0.22)"
              />
            </ReactFlow>
            </div>
          )}

      {/* Gaveta Acervo de Documentos — abre pela esquerda, sem colidir com a dock direita */}
      <AnimatePresence>
        {acervoOpen && (loading || board) && (
          <DeskSlide
            key="evidence-acervo-drawer"
            direction="left"
            distance={24}
            duration={0.24}
            className="fixed bottom-28 left-4 top-28 z-30 flex w-[320px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-xl border border-[#d4a853]/30 bg-[#0d1411]/97 text-zinc-100 shadow-2xl backdrop-blur-md"
          >
            <aside className="flex h-full min-h-0 flex-col">
              <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
                <p className="inline-flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#d99b38]">
                  <FolderOpen className="h-3.5 w-3.5" /> Acervo de Documentos
                </p>
                <button
                  type="button"
                  onClick={() => setAcervoOpen(false)}
                  className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="epifania-scroll min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5">
                {loading || !board ? (
                  <SkeletonGroup
                    label="Carregando documentos do acervo..."
                    className="space-y-2"
                  >
                    {Array.from({ length: 4 }).map((_, i) => (
                      <DocumentRowSkeleton key={i} />
                    ))}
                  </SkeletonGroup>
                ) : (
                  <>
                {board.documents.length === 0 && (
                  <p className="rounded-lg border border-dashed border-white/10 p-4 text-center text-[11px] text-zinc-400">
                    {isMaster
                      ? 'Nenhum documento no acervo. Use "+ Subir Documento".'
                      : 'O Mestre ainda não revelou documentos.'}
                  </p>
                )}
                {board.documents.map((doc) => {
                  const pinned = pinnedDocIds.has(doc.id);
                  const docBusy = busy === `doc-${doc.id}` || busy === `pin-${doc.id}`;
                  return (
                    <article
                      key={doc.id}
                      className={`rounded-lg border p-2 ${
                        doc.isRevealed
                          ? 'border-white/10 bg-white/[0.04]'
                          : 'border-amber-400/35 bg-amber-950/20'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-white">
                            {doc.title}
                          </p>
                          <p className="font-mono text-[9px] uppercase tracking-wider text-zinc-400">
                            {doc.kind === 'TEXT' ? 'Carta' : doc.kind}
                            {doc.sizeBytes ? ` • ${formatBytes(doc.sizeBytes)}` : ''}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase ${
                            doc.isRevealed
                              ? 'bg-emerald-500/20 text-emerald-200'
                              : 'bg-amber-500/20 text-amber-200'
                          }`}
                        >
                          {doc.isRevealed ? 'Revelado' : 'Oculto'}
                        </span>
                      </div>
                      {doc.description && (
                        <p className="mt-1 line-clamp-2 text-[10px] text-zinc-400">
                          {doc.description}
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openLightbox(doc)}
                          className="rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-semibold text-zinc-200 hover:border-[#d99b38]/50"
                        >
                          Ler
                        </button>
                        <button
                          type="button"
                          disabled={pinned || docBusy}
                          onClick={() => void pinDocument(doc)}
                          className="rounded-md bg-[#d99b38] px-2 py-1 text-[10px] font-bold text-[#0b0f0d] hover:bg-[#e5a93c] disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-zinc-500"
                        >
                          {pinned ? 'No quadro' : '+ Fixar no Quadro'}
                        </button>
                        {isMaster && (
                          <>
                            <button
                              type="button"
                              disabled={docBusy}
                              onClick={() => void toggleReveal(doc)}
                              className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-semibold text-zinc-200 hover:border-[#d99b38]/50 disabled:opacity-50"
                            >
                              {doc.isRevealed ? (
                                <>
                                  <EyeOff className="h-3 w-3" /> Ocultar
                                </>
                              ) : (
                                <>
                                  <Eye className="h-3 w-3" /> Revelar
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={docBusy}
                              onClick={() => void removeDocument(doc)}
                              className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-950/30 px-2 py-1 text-[10px] font-semibold text-rose-200 hover:bg-rose-900/40 disabled:opacity-50"
                            >
                              <Trash2 className="h-3 w-3" /> Excluir
                            </button>
                          </>
                        )}
                      </div>
                    </article>
                  );
                })}
                  </>
                )}
              </div>
            </aside>
          </DeskSlide>
        )}
      </AnimatePresence>

      </div>

      {/* Dock inferior central: toolbar do quadro (+ linha de navegação do Mestre) */}
      {!loading && board && (
      <div className="pointer-events-none fixed inset-x-0 bottom-3 z-30 flex flex-col items-center gap-2 px-3">
        {board.nodes.length === 0 && (
          <p className="pointer-events-none max-w-[min(92vw,420px)] rounded-xl border border-white/10 bg-black/70 px-3 py-2 text-center text-[11px] text-zinc-200 shadow-lg backdrop-blur">
            Quadro vazio: crie notas, suspeitos ou locais, ou fixe um documento do Acervo.
          </p>
        )}
        {showLinkHint && (
          <div className="pointer-events-auto flex max-w-[min(92vw,680px)] items-start gap-2 rounded-xl border border-[#d99b38]/25 bg-[#1e1509]/95 px-3 py-1.5 text-[11px] text-[#f3d18a] shadow-xl backdrop-blur-md">
            <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Arraste de um pino vermelho (lado de um cartão) até o pino de outro cartão. Clique num fio para editar o rótulo ou cortar no ×.
            </span>
          </div>
        )}
        <div
          role="toolbar"
          aria-label="Ferramentas do Quadro de Evidências"
          className="evidence-toolbar pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1 rounded-xl border border-white/10 bg-[#0d1411]/92 p-1.5 text-[11px] text-zinc-100 shadow-2xl backdrop-blur-md"
        >
          {!isMaster && !canEditBoard && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-400/25 bg-amber-950/30 px-2 py-1 font-mono text-[9px] font-bold uppercase tracking-wider text-amber-200">
              <Lock className="h-3 w-3" /> Somente leitura
            </span>
          )}
          <button
            type="button"
            onClick={() => void addCard('NOTE')}
            disabled={busy === 'add-NOTE' || !canEditBoard}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold text-zinc-100 transition hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <StickyNote className="h-3.5 w-3.5 text-[#e5c16c]" />{' '}
            {isMaster ? '+ Nota' : '+ Nova Nota'}
          </button>
          {isMaster && (
            <>
              <button
                type="button"
                onClick={() => void addCard('SUSPECT')}
                disabled={busy === 'add-SUSPECT' || !canEditBoard}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold text-zinc-100 transition hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <User className="h-3.5 w-3.5 text-rose-300" /> + Suspeito
              </button>
              <button
                type="button"
                onClick={() => void addCard('LOCATION')}
                disabled={busy === 'add-LOCATION' || !canEditBoard}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold text-zinc-100 transition hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <MapPin className="h-3.5 w-3.5 text-emerald-300" /> + Local
              </button>
            </>
          )}
          <span aria-hidden className="mx-0.5 h-5 w-px shrink-0 bg-white/10" />
          <button
            type="button"
            onClick={() => setShowLinkHint((v) => !v)}
            disabled={!canConnect}
            className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
              showLinkHint
                ? 'bg-[#d99b38] text-[#0b0f0d]'
                : 'text-zinc-100 hover:bg-white/[0.08]'
            }`}
          >
            <Link2 className={`h-3.5 w-3.5 ${showLinkHint ? '' : 'text-[#e06a6a]'}`} /> Ligar Fio
          </button>
          {isTouch && (
            <button
              type="button"
              onClick={() => setTouchPanMode((v) => !v)}
              title="Alternar entre mover a câmera e arrastar nós ou conectar fios"
              className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold transition ${
                !touchPanMode
                  ? 'bg-[#d99b38] text-[#0b0f0d]'
                  : 'text-zinc-100 hover:bg-white/[0.08]'
              }`}
            >
              {touchPanMode ? (
                <>
                  <Hand className="h-3.5 w-3.5" /> Câmera
                </>
              ) : (
                <>
                  <Move className="h-3.5 w-3.5" /> Arrastar Nós
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => rfRef.current?.zoomOut({ duration: 180 })}
            aria-label="Zoom Out"
            title="Diminuir zoom"
            className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg font-semibold text-zinc-100 transition hover:bg-white/[0.08]"
          >
            <Minus className="h-4 w-4 text-[#e5c16c]" />
          </button>
          <button
            type="button"
            onClick={() => rfRef.current?.zoomIn({ duration: 180 })}
            aria-label="Zoom In"
            title="Aumentar zoom"
            className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg font-semibold text-zinc-100 transition hover:bg-white/[0.08]"
          >
            <Plus className="h-4 w-4 text-[#e5c16c]" />
          </button>
          <button
            type="button"
            onClick={() =>
              rfRef.current?.fitView({ padding: 0.22, duration: 280 })
            }
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold text-zinc-100 transition hover:bg-white/[0.08]"
          >
            <Maximize2 className="h-3.5 w-3.5 text-[#e5c16c]" /> Ajustar Zoom
          </button>
          <button
            type="button"
            onClick={() => setAcervoOpen((v) => !v)}
            className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold transition ${
              acervoOpen
                ? 'bg-[#d99b38] text-[#0b0f0d]'
                : 'text-zinc-100 hover:bg-white/[0.08]'
            }`}
          >
            <FolderOpen className="h-3.5 w-3.5" /> Acervo
            {board && (
              <span
                className={`rounded-md px-1.5 font-mono text-[9px] ${
                  acervoOpen ? 'bg-black/15' : 'bg-black/30'
                }`}
              >
                {board.documents.length}
              </span>
            )}
          </button>
          {isMaster && (
            <>
              <span aria-hidden className="mx-0.5 h-5 w-px shrink-0 bg-white/10" />
              <button
                type="button"
                onClick={() => void toggleBoardSettings()}
                disabled={settingsBusy}
                title="Pausar ou liberar as edições dos jogadores no quadro"
                className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold transition disabled:opacity-50 ${
                  !board.playersCanEditEvidenceBoard
                    ? 'bg-amber-500/25 text-amber-100'
                    : 'text-zinc-100 hover:bg-white/[0.08]'
                }`}
              >
                {board.playersCanEditEvidenceBoard ? (
                  <>
                    <Lock className="h-3.5 w-3.5 text-amber-200" /> Pausar
                    Edições
                  </>
                ) : (
                  <>
                    <LockOpen className="h-3.5 w-3.5 text-emerald-200" />{' '}
                    Liberar Edições
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setUploadOpen(true)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#d99b38] px-2.5 py-1.5 font-bold text-[#0b0f0d] transition hover:bg-[#e5a93c]"
              >
                <Upload className="h-3.5 w-3.5" /> + Subir Documento
              </button>
            </>
          )}
        </div>
        {bottomBar}
      </div>
      )}

      <AnimatePresence>
        {uploadOpen && isMaster && (
          <EvidenceUploadModal
            key="evidence-upload-modal"
            campaignId={campaignId}
            onClose={() => setUploadOpen(false)}
            onUploaded={() => {
              play('pinDrop');
              setUploadOpen(false);
              void loadBoard();
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {pendingDeleteNode && (
          <div
            key="evidence-delete-confirm"
            className="epifania-dark fixed inset-0 z-[97] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setPendingDeleteNode(null);
            }}
          >
            <SoftScaleIn className="w-full max-w-sm">
              <div
                role="alertdialog"
                aria-modal="true"
                aria-label="Excluir nota do quadro compartilhado"
                data-qa="evidence-delete-confirm"
                className="w-full overflow-hidden rounded-2xl border border-[#d4a853]/30 bg-[#0d1411] text-zinc-100 shadow-2xl"
              >
                <div className="border-b border-white/10 bg-[#132a21] px-4 py-3">
                  <p className="font-mono text-[9px] font-bold uppercase tracking-[0.2em] text-[#d99b38]">
                    Quadro de Evidências
                  </p>
                  <h3 className="mt-0.5 font-editorial text-lg font-semibold text-white">
                    Excluir esta nota do quadro compartilhado?
                  </h3>
                </div>
                <div className="space-y-2 px-4 py-3 text-xs leading-relaxed text-zinc-300">
                  <p className="truncate font-semibold text-zinc-100">
                    {pendingDeleteNode.title}
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    As linhas vermelhas ligadas a este card também serão removidas.
                    Esta ação não pode ser desfeita.
                  </p>
                </div>
                <div className="flex items-center justify-end gap-2 border-t border-white/10 px-4 py-3">
                  <button
                    type="button"
                    data-qa="evidence-delete-cancel"
                    disabled={busy === `node-${pendingDeleteNode.id}`}
                    onClick={() => setPendingDeleteNode(null)}
                    className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-white/[0.06] disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    data-qa="evidence-delete-confirm-button"
                    disabled={busy === `node-${pendingDeleteNode.id}`}
                    onClick={() => void handleConfirmDeleteNode()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-600 disabled:opacity-60"
                  >
                    {busy === `node-${pendingDeleteNode.id}` ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                    Excluir
                  </button>
                </div>
              </div>
            </SoftScaleIn>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {lightboxDoc && (
          <EvidenceLightbox
            key={lightboxDoc.id}
            doc={lightboxDoc}
            onClose={() => setLightboxDoc(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

/* ---------------------------- Upload modal ---------------------------- */

const EvidenceUploadModal: React.FC<{
  campaignId: string;
  onClose: () => void;
  onUploaded: () => void;
}> = ({ campaignId, onClose, onUploaded }) => {
  const [mode, setMode] = useState<'file' | 'text'>('file');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [textContent, setTextContent] = useState('');
  const [isRevealed, setIsRevealed] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (mode === 'file' && !file) {
      setError('Escolha uma imagem (PNG/JPG/WebP) ou um PDF.');
      return;
    }
    if (mode === 'text' && !textContent.trim()) {
      setError('Escreva o texto da carta ou do recorte.');
      return;
    }
    if (!title.trim()) {
      setError('Informe um título para o documento.');
      return;
    }
    setSubmitting(true);
    try {
      await uploadEvidenceDocument(campaignId, {
        title: title.trim(),
        description: description.trim() || undefined,
        textContent: mode === 'text' ? textContent : undefined,
        isRevealed,
        addToBoard: true,
        file: mode === 'file' ? file : null,
      });
      onUploaded();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao enviar documento.');
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <SoftScaleIn className="w-full max-w-lg">
      <form
        onSubmit={handleSubmit}
        className="epifania-dark w-full overflow-hidden rounded-2xl border border-[#d4a853]/30 bg-[#0d1411] text-zinc-100 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/10 bg-[#132a21] px-4 py-3">
          <div>
            <p className="font-mono text-[9px] font-bold uppercase tracking-[0.2em] text-[#d99b38]">
              Acervo • Mestre
            </p>
            <h3 className="font-editorial text-lg font-semibold text-white">
              Subir Documento
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-4">
          <div className="flex gap-1 rounded-lg border border-white/10 bg-black/25 p-1 text-[11px]">
            <button
              type="button"
              onClick={() => setMode('file')}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 font-semibold ${
                mode === 'file'
                  ? 'bg-[#d99b38] text-[#0b0f0d]'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              <FileUp className="h-3.5 w-3.5" /> Imagem ou PDF
            </button>
            <button
              type="button"
              onClick={() => setMode('text')}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 font-semibold ${
                mode === 'text'
                  ? 'bg-[#d99b38] text-[#0b0f0d]'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              <FileText className="h-3.5 w-3.5" /> Carta / Texto
            </button>
          </div>

          <label className="block">
            <span className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-300">
              Título *
            </span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Recorte de jornal: O Farol"
              className="w-full rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-[#d99b38] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-300">
              Legenda / Resumo curto
            </span>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Onde foi encontrado, quem entregou..."
              className="w-full rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-[#d99b38] focus:outline-none"
            />
          </label>

          {mode === 'file' ? (
            <div>
              <span className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-300">
                Arquivo (PNG, JPG, WebP ou PDF, até 15MB)
              </span>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,application/pdf"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="hidden"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-3 py-2 text-xs font-semibold text-zinc-100 hover:border-[#d99b38]/60"
                >
                  <Upload className="h-3.5 w-3.5 text-[#e5c16c]" /> Escolher arquivo
                </button>
                <span className="min-w-0 truncate text-[11px] text-zinc-400">
                  {file ? `${file.name} (${formatBytes(file.size)})` : 'Nenhum arquivo escolhido'}
                </span>
              </div>
            </div>
          ) : (
            <label className="block">
              <span className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-300">
                Texto da carta / recorte *
              </span>
              <textarea
                rows={5}
                value={textContent}
                onChange={(e) => setTextContent(e.target.value)}
                placeholder="Escreva aqui o conteúdo que os investigadores vão ler..."
                className="w-full resize-none rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 text-xs leading-relaxed text-white placeholder:text-zinc-500 focus:border-[#d99b38] focus:outline-none"
              />
            </label>
          )}

          <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-zinc-200">
            <input
              type="checkbox"
              checked={isRevealed}
              onChange={(e) => setIsRevealed(e.target.checked)}
              className="h-4 w-4 accent-[#d99b38]"
            />
            Revelar imediatamente aos jogadores
          </label>

          {error && (
            <p className="rounded-lg border border-rose-500/30 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-white/10 px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg border border-white/15 px-4 py-2 text-xs font-semibold text-zinc-300 hover:bg-white/[0.06]"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#d99b38] px-4 py-2 text-xs font-bold text-[#0b0f0d] hover:bg-[#e5a93c] disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Upload className="h-3.5 w-3.5" />
            )}
            Enviar e fixar no Quadro
          </button>
        </div>
      </form>
      </SoftScaleIn>
    </div>
  );
};

/* ---------------------------- Lightbox ---------------------------- */

const EvidenceLightbox: React.FC<{
  doc: EvidenceDocument;
  onClose: () => void;
}> = ({ doc, onClose }) => {
  const [imgState, setImgState] = useState<'loading' | 'ready' | 'error'>(
    'loading'
  );
  const [pdfLoaded, setPdfLoaded] = useState(false);

  useEffect(() => {
    setImgState('loading');
    setPdfLoaded(false);
  }, [doc.id]);

  // Timeout encerra o skeleton de imagem e mostra fallback amigável.
  useEffect(() => {
    if (doc.kind !== 'IMAGE' || !doc.fileUrl) return;
    const timer = window.setTimeout(() => {
      setImgState((s) => (s === 'loading' ? 'error' : s));
    }, 20000);
    return () => window.clearTimeout(timer);
  }, [doc.id, doc.kind, doc.fileUrl]);

  // PDF: o skeleton some no onLoad ou após 8s (o iframe segue carregando).
  useEffect(() => {
    if (doc.kind !== 'PDF' || !doc.fileUrl) return;
    const timer = window.setTimeout(() => setPdfLoaded(true), 8000);
    return () => window.clearTimeout(timer);
  }, [doc.id, doc.kind, doc.fileUrl]);

  return (
    <div
      className="epifania-dark fixed inset-0 z-[96] flex items-center justify-center bg-black/85 p-3 text-zinc-100 backdrop-blur-md sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <SoftScaleIn className="relative flex h-full max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#d4a853]/35 bg-[#0d1210] shadow-2xl">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#132a21] px-4 py-2.5">
          <div className="min-w-0">
            <p className="font-mono text-[9px] font-bold uppercase tracking-[0.2em] text-[#d99b38]">
              Leitura • {doc.kind === 'TEXT' ? 'Carta' : doc.kind}
            </p>
            <h3 className="truncate font-editorial text-lg font-semibold text-white">
              {doc.title}
            </h3>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {doc.fileUrl && (
              <a
                href={doc.fileUrl}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-zinc-200 hover:border-[#d99b38]/60"
              >
                Abrir em nova aba
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-zinc-300 hover:bg-white/10 hover:text-white"
              aria-label="Fechar leitura"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="epifania-scroll min-h-0 flex-1 overflow-auto bg-[#080b0a]">
          {doc.kind === 'IMAGE' && doc.fileUrl ? (
            <div className="relative flex min-h-[60vh] items-center justify-center p-4">
              {imgState === 'loading' && (
                <div
                  role="status"
                  aria-busy="true"
                  className="epi-fade-in absolute inset-0 z-10 flex items-center justify-center p-4"
                >
                  <span className="sr-only">Carregando documento...</span>
                  <Skeleton className="h-full max-h-[70vh] w-full max-w-3xl rounded-lg" />
                </div>
              )}
              {imgState === 'error' ? (
                <p
                  role="alert"
                  className="max-w-sm rounded-xl border border-amber-500/20 bg-[#111c17]/90 px-4 py-3 text-center text-xs leading-relaxed text-zinc-300"
                >
                  Não foi possível exibir esta imagem. Use "Abrir em nova aba"
                  para tentar pelo arquivo original.
                </p>
              ) : (
                <img
                  src={doc.fileUrl}
                  alt={doc.title}
                  onLoad={() => setImgState('ready')}
                  onError={() => setImgState('error')}
                  className={`max-h-none max-w-full rounded shadow-2xl transition-opacity duration-200 ${
                    imgState === 'ready' ? 'opacity-100' : 'opacity-0'
                  }`}
                />
              )}
            </div>
          ) : doc.kind === 'PDF' && doc.fileUrl ? (
            <div className="relative h-full min-h-[70vh] w-full">
              {!pdfLoaded && (
                <div
                  role="status"
                  aria-busy="true"
                  className="epi-fade-in absolute inset-0 z-10 flex items-center justify-center bg-[#080b0a] p-6"
                >
                  <span className="sr-only">Carregando documento PDF...</span>
                  <Skeleton className="h-full max-h-[70vh] w-full max-w-3xl rounded-lg" />
                </div>
              )}
              <iframe
                src={doc.fileUrl}
                title={doc.title}
                onLoad={() => setPdfLoaded(true)}
                className={`h-full min-h-[70vh] w-full border-0 bg-zinc-900 transition-opacity duration-200 ${
                  pdfLoaded ? 'opacity-100' : 'opacity-0'
                }`}
              />
            </div>
          ) : (
            <div className="flex min-h-full items-center justify-center p-6">
              <article
                className="w-full max-w-2xl rounded-sm px-8 py-10 text-[#241b12] shadow-[0_24px_60px_-18px_rgba(0,0,0,0.9)] sm:px-12"
                style={{
                  backgroundImage:
                    'radial-gradient(ellipse at 20% 10%, rgba(255,250,236,0.55), transparent 55%), radial-gradient(ellipse at 85% 92%, rgba(122,92,42,0.22), transparent 55%), linear-gradient(180deg, #e9dec6, #dfd2b6)',
                }}
              >
                <p className="mb-4 border-b border-[#b9a57e]/70 pb-2 font-mono text-[10px] font-bold uppercase tracking-[0.24em] text-[#7a4b1e]">
                  Agência Argus • Documento de Campo
                </p>
                <h2 className="font-editorial text-3xl font-semibold leading-tight">
                  {doc.title}
                </h2>
                {doc.description && (
                  <p className="mt-2 font-editorial text-sm italic text-[#5a452a]">
                    {doc.description}
                  </p>
                )}
                <div className="mt-6 whitespace-pre-wrap font-mono text-[13px] leading-7 text-[#2f251b]">
                  {doc.textContent || 'Sem conteúdo.'}
                </div>
              </article>
            </div>
          )}
        </div>

        {doc.description && doc.kind !== 'TEXT' && (
          <div className="shrink-0 border-t border-white/10 bg-[#0d1210] px-4 py-2 text-[11px] text-zinc-400">
            {doc.description}
          </div>
        )}
      </SoftScaleIn>
    </div>
  );
};
