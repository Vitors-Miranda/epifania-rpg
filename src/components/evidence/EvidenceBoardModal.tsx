import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { DeskSlide, SoftScaleIn } from '../motion/MotionPrimitives';
import {
  Background,
  BackgroundVariant,
  Controls,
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
  Image as ImageIcon,
  Link2,
  Loader2,
  Lock,
  LockOpen,
  MapPin,
  Maximize2,
  StickyNote,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import {
  createEvidenceEdge,
  createEvidenceNode,
  deleteEvidenceDocument,
  deleteEvidenceEdge,
  deleteEvidenceNode,
  fetchEvidenceBoard,
  getSessionId,
  subscribeToCampaignEvents,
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

function EvidenceCardNode(props: NodeProps<EvidenceFlowNode>) {
  const { data, selected } = props;
  const { node, doc, isMaster, canDelete, canEditContent } = data;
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
              ? 'PDF'
              : doc?.kind === 'TEXT'
                ? 'Carta'
                : 'Foto'}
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
            {canDelete && (
              <button
                type="button"
                title="Remover do quadro"
                onClick={() => data.onDeleteNode(node)}
                className="nodrag rounded p-0.5 text-[#7a2b2b] hover:bg-black/10"
              >
                <Trash2 className="h-3 w-3" />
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
        {node.isLocked && (
          <span className="absolute -right-1.5 -top-1.5 rounded-full border border-[#d99b38]/60 bg-[#0c110f] p-0.5 text-[#e5c16c]">
            <Lock className="h-2.5 w-2.5" />
          </span>
        )}
      </div>
    );
  }

  const meta = NODE_KIND_META[node.kind as Exclude<EvidenceNodeKind, 'DOCUMENT'>];
  const Icon = meta.icon;
  const bg = COLOR_BG[node.color] ?? COLOR_BG.parchment;

  return (
    <div
      style={{ backgroundColor: bg, transform: `rotate(${rotation}deg)` }}
      onDoubleClick={(e) => {
        if (!canEditContent || editing) return;
        e.stopPropagation();
        setEditing(true);
      }}
      className={`relative w-[196px] rounded-[3px] border px-2.5 py-2 text-[#241b12] shadow-[0_10px_24px_-8px_rgba(0,0,0,0.8)] transition ${
        selected ? 'border-[#d99b38] ring-2 ring-[#d99b38]/40' : 'border-[#a99a7f]'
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
        <span className="inline-flex items-center gap-1 font-mono text-[8px] font-bold uppercase tracking-wider text-[#6b5230]">
          <Icon className="h-3 w-3" />
          {meta.label}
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
          {canDelete && (
            <button
              type="button"
              title="Remover cartão"
              onClick={() => data.onDeleteNode(node)}
              className="nodrag rounded p-0.5 text-[#7a2b2b] hover:bg-black/10"
            >
              <Trash2 className="h-3 w-3" />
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
                Duplo clique para escrever...
              </span>
            )}
          </p>
        </>
      )}
      {node.isLocked && (
        <span className="absolute -right-1.5 -top-1.5 rounded-full border border-[#d99b38]/60 bg-[#0c110f] p-0.5 text-[#e5c16c]">
          <Lock className="h-2.5 w-2.5" />
        </span>
      )}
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
        onClick={() => edgeId && data?.onEditLabel(edgeId, label ?? null)}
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
  const draggingRef = useRef(false);
  const rfRef = useRef<ReactFlowInstance<EvidenceFlowNode, WireFlowEdge> | null>(
    null
  );
  const mySessionId = getSessionId();
  const { play, playClueReveal } = useHudSound();
  const revealedIdsRef = useRef<Set<string> | null>(null);

  const openLightbox = useCallback(
    (doc: EvidenceDocument) => {
      setLightboxDoc(doc);
      play('envelopeOpen');
    },
    [play]
  );

  // Nova pista revelada pelo Mestre após o carregamento inicial (só jogador).
  useEffect(() => {
    if (!board) return;
    const revealedIds = new Set(
      board.documents.filter((d) => d.isRevealed).map((d) => d.id)
    );
    const prev = revealedIdsRef.current;
    if (!prev) {
      revealedIdsRef.current = revealedIds;
      return;
    }
    let hasNew = false;
    revealedIds.forEach((id) => {
      if (!prev.has(id)) hasNew = true;
    });
    revealedIdsRef.current = revealedIds;
    if (hasNew && !isMaster) playClueReveal();
  }, [board, isMaster, playClueReveal]);

  const handleSaveNode = useCallback(
    async (nodeId: string, patch: { title?: string; content?: string }) => {
      try {
        await updateEvidenceNode(campaignId, nodeId, patch);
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
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Falha ao salvar cartão.');
      }
    },
    [campaignId]
  );

  const handleDeleteNode = useCallback(
    async (node: EvidenceNode) => {
      setBusy(`node-${node.id}`);
      try {
        await deleteEvidenceNode(campaignId, node.id);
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
      const next = window.prompt('Rótulo do fio (ex.: "Mesmo calígrafo?"):', current ?? '');
      if (next === null) return;
      try {
        await updateEvidenceEdge(campaignId, edgeId, { label: next.trim() });
        setBoard((prev) =>
          prev
            ? {
                ...prev,
                edges: prev.edges.map((e) =>
                  e.id === edgeId ? { ...e, label: next.trim() || null } : e
                ),
              }
            : prev
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Falha ao salvar rótulo.');
      }
    },
    [campaignId]
  );

  const handleDeleteEdge = useCallback(
    async (edgeId: string) => {
      try {
        await deleteEvidenceEdge(campaignId, edgeId);
        setBoard((prev) =>
          prev ? { ...prev, edges: prev.edges.filter((e) => e.id !== edgeId) } : prev
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Falha ao cortar fio.');
      }
    },
    [campaignId]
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
            n.kind !== 'DOCUMENT' ||
            (n.documentId !== null && docIds.has(n.documentId))
        );
        const nodeIds = new Set(visibleNodes.map((n) => n.id));
        const visibleEdges = data.edges.filter(
          (e) => nodeIds.has(e.sourceNodeId) && nodeIds.has(e.targetNodeId)
        );
        next = {
          ...data,
          isMaster: false,
          documents: visibleDocs,
          nodes: visibleNodes,
          edges: visibleEdges,
        };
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

  // SSE + polling leve (pausa durante o arraste local)
  useEffect(() => {
    const unsub = subscribeToCampaignEvents(campaignId, {
      onEvidenceUpdated: () => {
        if (!draggingRef.current) void loadBoard();
      },
    });
    const timer = window.setInterval(() => {
      if (!draggingRef.current && !uploadOpen) void loadBoard();
    }, 4500);
    return () => {
      unsub();
      window.clearInterval(timer);
    };
  }, [campaignId, loadBoard, uploadOpen]);

  // Esc fecha primeiro o lightbox, depois o modal de upload
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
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
  }, [lightboxDoc, uploadOpen]);

  // Converter quadro da API -> nós/fios do React Flow
  useEffect(() => {
    if (!board) return;
    const docsById = new Map(board.documents.map((d) => [d.id, d]));
    const nodes: EvidenceFlowNode[] = board.nodes.map((n) => ({
      id: n.id,
      type: 'evidence',
      position: { x: n.x, y: n.y },
      draggable: isMaster || !n.isLocked,
      zIndex: n.zIndex,
      style: { zIndex: n.zIndex },
      data: {
        node: n,
        doc: n.documentId ? docsById.get(n.documentId) : undefined,
        isMaster,
        canDelete:
          isMaster ||
          (n.kind !== 'DOCUMENT' &&
            !n.isLocked &&
            Boolean(n.createdBySessionId) &&
            n.createdBySessionId === mySessionId),
        canEditContent: isMaster || n.kind !== 'DOCUMENT',
        onOpenDoc: (docId: string) => {
          const doc = docsById.get(docId);
          if (doc) openLightbox(doc);
        },
        onSaveNode: (nodeId, patch) => void handleSaveNode(nodeId, patch),
        onDeleteNode: (node) => void handleDeleteNode(node),
        onToggleLock: (node) => void handleToggleLock(node),
      },
    }));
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
    handleSaveNode,
    handleDeleteNode,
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

  const onNodeDragStart = useCallback(() => {
    draggingRef.current = true;
  }, []);

  const onNodeDragStop = useCallback(
    (_: unknown, node: EvidenceFlowNode) => {
      draggingRef.current = false;
      const x = Math.round(node.position.x);
      const y = Math.round(node.position.y);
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
      void updateEvidenceNode(campaignId, node.id, { x, y }).catch((err) => {
        setError(err instanceof Error ? err.message : 'Falha ao mover cartão.');
        void loadBoard();
      });
    },
    [campaignId, loadBoard]
  );

  const onConnect = useCallback(
    async (connection: Connection) => {
      if (!connection.source || !connection.target) return;
      if (connection.source === connection.target) return;
      try {
        await createEvidenceEdge(campaignId, {
          sourceNodeId: connection.source,
          targetNodeId: connection.target,
        });
        play('stringStretch');
        setShowLinkHint(false);
        await loadBoard();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Falha ao criar fio.');
      }
    },
    [campaignId, loadBoard]
  );

  const addCard = async (kind: EvidenceNodeKind) => {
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
      await createEvidenceNode(campaignId, {
        kind,
        title: defaultTitle,
        content: defaultContent,
        x,
        y,
        color:
          kind === 'SUSPECT' ? 'crimson' : kind === 'LOCATION' ? 'sage' : 'amber',
      });
      play('pinDrop');
      await loadBoard();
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
              onNodeDragStop={onNodeDragStop}
              onConnect={onConnect}
              onInit={(instance) => {
                rfRef.current = instance;
              }}
              fitView
              fitViewOptions={{ padding: 0.25 }}
              minZoom={0.25}
              maxZoom={2}
              nodesConnectable
              proOptions={{ hideAttribution: true }}
              onPaneClick={() => setShowLinkHint(false)}
            >
              <Background
                variant={BackgroundVariant.Dots}
                gap={26}
                size={1.4}
                color="rgba(212,168,83,0.22)"
              />
              <Controls
                position="bottom-left"
                showInteractive={false}
                className="epi-evidence-controls"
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

      {!loading && board && board.nodes.length === 0 && (
        <div className="pointer-events-none fixed inset-x-0 bottom-24 z-10 flex justify-center">
          <p className="rounded-xl border border-white/10 bg-black/60 px-3 py-1.5 text-[11px] text-zinc-300 backdrop-blur">
            Quadro vazio: crie notas, suspeitos ou locais, ou fixe um documento do Acervo.
          </p>
        </div>
      )}

      </div>

      {/* Dock inferior central: toolbar do quadro (+ linha de navegação do Mestre) */}
      {!loading && board && (
      <div className="pointer-events-none fixed inset-x-0 bottom-3 z-30 flex flex-col items-center gap-2 px-3">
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
          className="epifania-no-scrollbar pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto whitespace-nowrap rounded-xl border border-white/10 bg-[#0d1411]/92 p-1 text-[11px] text-zinc-100 shadow-2xl backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => void addCard('NOTE')}
            disabled={busy === 'add-NOTE'}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold text-zinc-100 transition hover:bg-white/[0.08]"
          >
            <StickyNote className="h-3.5 w-3.5 text-[#e5c16c]" /> + Nota
          </button>
          <button
            type="button"
            onClick={() => void addCard('SUSPECT')}
            disabled={busy === 'add-SUSPECT'}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold text-zinc-100 transition hover:bg-white/[0.08]"
          >
            <User className="h-3.5 w-3.5 text-rose-300" /> + Suspeito
          </button>
          <button
            type="button"
            onClick={() => void addCard('LOCATION')}
            disabled={busy === 'add-LOCATION'}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold text-zinc-100 transition hover:bg-white/[0.08]"
          >
            <MapPin className="h-3.5 w-3.5 text-emerald-300" /> + Local
          </button>
          <span aria-hidden className="mx-0.5 h-5 w-px shrink-0 bg-white/10" />
          <button
            type="button"
            onClick={() => setShowLinkHint((v) => !v)}
            className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold transition ${
              showLinkHint
                ? 'bg-[#d99b38] text-[#0b0f0d]'
                : 'text-zinc-100 hover:bg-white/[0.08]'
            }`}
          >
            <Link2 className={`h-3.5 w-3.5 ${showLinkHint ? '' : 'text-[#e06a6a]'}`} /> Ligar Fio
          </button>
          <button
            type="button"
            onClick={() =>
              rfRef.current?.fitView({ padding: 0.22, duration: 280 })
            }
            className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold text-zinc-100 transition hover:bg-white/[0.08]"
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
