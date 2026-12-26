import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Compass,
  Eye,
  EyeOff,
  GitBranch,
  History,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  Background,
  BackgroundVariant,
  EdgeLabelRenderer,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  type Connection,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
  type ReactFlowInstance,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { SkillTreeSkeleton } from '../ui/LoadingSkeletons';
import {
  createSkillTreeEdge,
  createSkillTreeNode,
  deleteSkillTreeEdge,
  deleteSkillTreeNode,
  fetchMasterSkillTree,
  grantAllSkillPoints,
  grantCharacterSkillPoints,
  resetCharacterSkillTree,
  updateSkillTreeNode,
} from '../../lib/api/tableApi';
import type {
  MasterSkillTreeResponse,
  SkillNodePayload,
  SkillTreeRankDescription,
  SkillTreeNode,
} from '../../types/skillTree';
import {
  SKILL_BRANCH_SUGGESTIONS,
  SKILL_ICON_OPTIONS,
  branchLabel,
  getSkillIcon,
} from './skillIcons';

interface MasterNodeData extends Record<string, unknown> {
  node: SkillTreeNode;
  unlockCount: number;
  selected: boolean;
}

type MasterFlowNode = Node<MasterNodeData, 'masterSkill'>;

interface MasterEdgeData extends Record<string, unknown> {
  selected: boolean;
  onDelete: (edgeId: string) => void;
}

type MasterFlowEdge = Edge<MasterEdgeData, 'masterEdge'>;

const MasterSkillNode = memo(function MasterSkillNode({
  data,
}: NodeProps<MasterFlowNode>) {
  const { node, unlockCount, selected } = data;
  const Icon = getSkillIcon(node.icon);
  return (
    <div
      className={`relative flex w-[224px] min-w-[208px] max-w-[240px] items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left shadow-[0_12px_28px_-18px_rgba(0,0,0,0.95)] transition-colors ${
        node.isHidden
          ? 'border-dashed border-zinc-500/70 bg-[#0c1011]/95'
          : 'border-[#d99b38]/45 bg-[#101712]/96'
      } ${selected ? 'ring-2 ring-[#d99b38]/65 ring-offset-2 ring-offset-[#070a09]' : ''}`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2.5 !w-2.5 !border-2 !border-[#0b0f0d] !bg-[#d99b38]"
      />
      <Handle
        type="source"
        position={Position.Right}
        className="!h-2.5 !w-2.5 !border-2 !border-[#0b0f0d] !bg-[#d99b38]"
      />
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-black/25 ${
          node.isHidden ? 'text-zinc-500' : 'text-[#e0ab52]'
        }`}
      >
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block whitespace-nowrap font-editorial text-[13px] font-semibold leading-tight text-zinc-50">
          {node.title}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-1">
          {(node.isStarter || node.sourceTalentId) && (
            <span
              title="No inicial gerado automaticamente a partir de um Dom ou Especialidade"
              className="rounded border border-emerald-400/40 bg-emerald-500/15 px-1 py-0.5 font-mono text-[8px] font-bold uppercase tracking-wider text-emerald-200"
            >
              Inicial
            </span>
          )}
          <span className="rounded border border-[#d99b38]/35 bg-[#d99b38]/10 px-1 py-0.5 font-mono text-[8px] font-bold text-[#efc77f]">
            {node.maxRank}x
          </span>
          <span className="rounded border border-white/10 bg-white/[0.04] px-1 py-0.5 font-mono text-[8px] text-zinc-400">
            {branchLabel(node.branch)}
          </span>
          {unlockCount > 0 && (
            <span className="rounded border border-emerald-400/30 bg-emerald-500/10 px-1 py-0.5 font-mono text-[8px] font-bold text-emerald-300">
              {unlockCount}
            </span>
          )}
          {node.isHidden && (
            <span className="inline-flex items-center gap-0.5 rounded border border-zinc-500/40 bg-zinc-800/80 px-1 py-0.5 font-mono text-[8px] font-bold uppercase tracking-wider text-zinc-300">
              <EyeOff className="h-2.5 w-2.5" />
              Oculto
            </span>
          )}
        </span>
      </span>
    </div>
  );
});

function MasterSkillEdge(props: EdgeProps<MasterFlowEdge>) {
  const {
    id,
    sourceX,
    sourceY,
    targetX,
    targetY,
    data,
    markerEnd,
    style,
    selected,
  } = props;
  const dx = targetX - sourceX;
  const c1x = sourceX + dx * 0.45;
  const c1y = sourceY;
  const c2x = targetX - dx * 0.45;
  const c2y = targetY;
  const path = `M ${sourceX},${sourceY} C ${c1x},${c1y} ${c2x},${c2y} ${targetX},${targetY}`;
  const labelX = (sourceX + targetX) / 2;
  const labelY = (sourceY + targetY) / 2;
  const active = selected || Boolean(data?.selected);
  return (
    <>
      <path d={path} fill="none" stroke="rgba(0,0,0,0.5)" strokeWidth={4} pointerEvents="none" />
      <path
        d={path}
        fill="none"
        stroke={active ? '#f0c474' : '#b78432'}
        strokeWidth={active ? 2.6 : 1.9}
        markerEnd={markerEnd}
        style={{ cursor: 'pointer', ...style }}
      />
      {active && data?.onDelete && (
        <EdgeLabelRenderer>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              data.onDelete(id);
            }}
            title="Remover conexao"
            className="nodrag nopan pointer-events-auto absolute inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-rose-500/50 bg-[#22100f]/95 px-2 py-1 font-mono text-[9px] font-bold uppercase tracking-wider text-rose-200 shadow-lg transition hover:bg-rose-950"
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            }}
          >
            <Trash2 className="h-3 w-3" />
            Remover
          </button>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

const NODE_TYPES = { masterSkill: MasterSkillNode };
const EDGE_TYPES = { masterEdge: MasterSkillEdge };

interface RankFormEntry {
  rank: number;
  description: string;
  cost: string;
}

interface NodeFormState {
  id: string | null;
  title: string;
  branch: string;
  icon: string;
  description: string;
  maxRank: number;
  defaultCost: number;
  posX: number;
  posY: number;
  isStarter: boolean;
  isHidden: boolean;
  /** Personagem dono do no (nulo = no global da Base). */
  characterId: string | null;
  /** No pai quando este no e criado como evolucao direta. */
  parentId: string | null;
  parentTitle: string;
  rankDescriptions: RankFormEntry[];
}

function buildRankEntries(
  maxRank: number,
  existing?: SkillTreeRankDescription[]
): RankFormEntry[] {
  return Array.from({ length: Math.max(1, maxRank) }, (_, idx) => {
    const rank = idx + 1;
    const found = (existing ?? []).find((r) => r.rank === rank);
    return {
      rank,
      description: found?.description ?? '',
      cost: typeof found?.cost === 'number' && found.cost >= 1 ? String(found.cost) : '',
    };
  });
}

function formFromNode(node: SkillTreeNode): NodeFormState {
  return {
    id: node.id,
    title: node.title,
    branch: node.branch,
    icon: node.icon,
    description: node.description,
    maxRank: node.maxRank,
    defaultCost: node.defaultCost,
    posX: node.posX,
    posY: node.posY,
    isStarter: node.isStarter,
    isHidden: node.isHidden,
    characterId: node.characterId ?? null,
    parentId: null,
    parentTitle: '',
    rankDescriptions: buildRankEntries(node.maxRank, node.rankDescriptions),
  };
}

const inputClass =
  'w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-base text-zinc-100 placeholder:text-zinc-500 focus:border-[#d99b38]/60 focus:outline-none sm:text-sm';

export const MasterSkillTreeEditor: React.FC = () => {
  const [data, setData] = useState<MasterSkillTreeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [tab, setTab] = useState<'editor' | 'points'>('editor');

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  /** Escopo do editor: 'global' (Base) ou id de um personagem. */
  const [scopeCharacterId, setScopeCharacterId] = useState<string>('global');
  const [form, setForm] = useState<NodeFormState | null>(null);
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [edgeBusy, setEdgeBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [customByPlayer, setCustomByPlayer] = useState<Record<string, string>>({});
  const [grantAllValue, setGrantAllValue] = useState('1');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmResetId, setConfirmResetId] = useState<string | null>(null);
  const rfRef = useRef<ReactFlowInstance<MasterFlowNode, MasterFlowEdge> | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 4200);
  }, []);

  const load = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    try {
      const res = await fetchMasterSkillTree();
      setData(res);
      setError(null);
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : 'Falha ao carregar a arvore.');
      } else {
        setBannerError(err instanceof Error ? err.message : 'Falha ao atualizar a arvore.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(
    () => () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    },
    []
  );

  const handleDeleteEdge = useCallback(async (edgeId: string) => {
    setEdgeBusy(true);
    setBannerError(null);
    try {
      await deleteSkillTreeEdge(edgeId);
      setData((prev) =>
        prev ? { ...prev, edges: prev.edges.filter((e) => e.id !== edgeId) } : prev
      );
      setSelectedEdgeId((cur) => (cur === edgeId ? null : cur));
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Falha ao remover conexao.');
    } finally {
      setEdgeBusy(false);
    }
  }, []);

  const scopedNodes = useMemo(
    () =>
      (data?.nodes ?? []).filter((node) =>
        scopeCharacterId === 'global'
          ? !node.characterId
          : node.characterId === scopeCharacterId
      ),
    [data, scopeCharacterId]
  );

  const scopedEdges = useMemo(() => {
    const ids = new Set(scopedNodes.map((n) => n.id));
    return (data?.edges ?? []).filter(
      (e) => ids.has(e.sourceId) && ids.has(e.targetId)
    );
  }, [data, scopedNodes]);

  const flowNodes = useMemo<MasterFlowNode[]>(
    () =>
      scopedNodes.map((node) => ({
        id: node.id,
        type: 'masterSkill',
        position: { x: node.posX, y: node.posY },
        draggable: true,
        selectable: true,
        data: {
          node,
          unlockCount: data?.nodeUnlockCounts?.[node.id] ?? 0,
          selected: selectedNodeId === node.id,
        },
      })),
    [data, scopedNodes, selectedNodeId]
  );

  const flowEdges = useMemo<MasterFlowEdge[]>(
    () =>
      scopedEdges.map((e) => ({
        id: e.id,
        source: e.sourceId,
        target: e.targetId,
        type: 'masterEdge',
        data: {
          selected: selectedEdgeId === e.id,
          onDelete: handleDeleteEdge,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: '#b78432',
          width: 16,
          height: 16,
        },
      })),
    [handleDeleteEdge, scopedEdges, selectedEdgeId]
  );

  const handleNodeDragStop = useCallback(
    async (_event: unknown, node: Node<MasterNodeData>) => {
      setBannerError(null);
      setData((prev) =>
        prev
          ? {
              ...prev,
              nodes: prev.nodes.map((n) =>
                n.id === node.id ? { ...n, posX: node.position.x, posY: node.position.y } : n
              ),
            }
          : prev
      );
      setForm((prev) =>
        prev && prev.id === node.id
          ? { ...prev, posX: node.position.x, posY: node.position.y }
          : prev
      );
      try {
        await updateSkillTreeNode(node.id, {
          posX: node.position.x,
          posY: node.position.y,
        });
      } catch (err) {
        setBannerError(
          err instanceof Error ? err.message : 'Falha ao salvar a posicao do no.'
        );
        void load(true);
      }
    },
    [load]
  );

  const handleConnect = useCallback(
    async (connection: Connection) => {
      if (!connection.source || !connection.target) return;
      if (connection.source === connection.target) {
        setBannerError('Um no nao pode se conectar a ele mesmo.');
        return;
      }
      setEdgeBusy(true);
      setBannerError(null);
      try {
        const edge = await createSkillTreeEdge(connection.source, connection.target);
        setData((prev) =>
          prev ? { ...prev, edges: [...prev.edges, edge] } : prev
        );
        setSelectedEdgeId(edge.id);
        setSelectedNodeId(null);
        setForm(null);
      } catch (err) {
        setBannerError(
          err instanceof Error ? err.message : 'Nao foi possivel criar a conexao.'
        );
      } finally {
        setEdgeBusy(false);
      }
    },
    []
  );

  const openNewNodeForm = useCallback(
    (patch?: Partial<NodeFormState>) => {
      const center = rfRef.current
        ? rfRef.current.screenToFlowPosition({
            x: window.innerWidth / 2,
            y: window.innerHeight / 2,
          })
        : { x: 200, y: 200 };
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      setFormError(null);
      setForm({
        id: null,
        title: '',
        branch: 'especialidades',
        icon: 'sparkles',
        description: '',
        maxRank: 1,
        defaultCost: 1,
        posX: Math.round(center.x - 78),
        posY: Math.round(center.y - 36),
        isStarter: false,
        isHidden: false,
        characterId: scopeCharacterId === 'global' ? null : scopeCharacterId,
        parentId: null,
        parentTitle: '',
        rankDescriptions: buildRankEntries(1),
        ...patch,
      });
    },
    [scopeCharacterId]
  );

  const openChildNodeForm = useCallback(
    (parent: SkillTreeNode) => {
      openNewNodeForm({
        branch: parent.branch,
        icon: parent.icon,
        posX: Math.round(parent.posX + 280),
        posY: Math.round(parent.posY),
        characterId: parent.characterId ?? (scopeCharacterId === 'global' ? null : scopeCharacterId),
        parentId: parent.id,
        parentTitle: parent.title,
      });
    },
    [openNewNodeForm, scopeCharacterId]
  );

  const openEditNodeForm = useCallback(
    (nodeId: string) => {
      const node = data?.nodes.find((n) => n.id === nodeId);
      if (!node) return;
      setSelectedEdgeId(null);
      setSelectedNodeId(nodeId);
      setFormError(null);
      setForm(formFromNode(node));
    },
    [data]
  );

  const updateForm = (patch: Partial<NodeFormState>) => {
    setForm((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const handleMaxRankChange = (raw: string) => {
    const parsed = Math.max(1, Math.min(20, Number(raw) || 1));
    setForm((prev) => {
      if (!prev) return prev;
      const existing: SkillTreeRankDescription[] = prev.rankDescriptions.map((r) => ({
        rank: r.rank,
        description: r.description,
        ...(r.cost.trim() ? { cost: Number(r.cost) } : {}),
      }));
      return {
        ...prev,
        maxRank: parsed,
        rankDescriptions: buildRankEntries(parsed, existing),
      };
    });
  };

  const handleSaveForm = async () => {
    if (!form || formBusy) return;
    setFormError(null);
    if (!form.title.trim()) {
      setFormError('Informe um titulo para o no.');
      return;
    }
    if (!form.branch.trim()) {
      setFormError('Informe o ramo do no.');
      return;
    }
    if (!Number.isInteger(form.maxRank) || form.maxRank < 1 || form.maxRank > 20) {
      setFormError('O maximo de niveis deve estar entre 1 e 20.');
      return;
    }
    if (!Number.isInteger(form.defaultCost) || form.defaultCost < 1 || form.defaultCost > 99) {
      setFormError('O custo padrao deve estar entre 1 e 99.');
      return;
    }
    const rankDescriptions: SkillTreeRankDescription[] = [];
    for (const entry of form.rankDescriptions) {
      if (entry.rank > form.maxRank) continue;
      let cost: number | undefined;
      if (entry.cost.trim()) {
        const parsed = Number(entry.cost);
        if (!Number.isInteger(parsed) || parsed < 1 || parsed > 99) {
          setFormError(`Custo invalido no nivel ${entry.rank}. Use um inteiro entre 1 e 99.`);
          return;
        }
        cost = parsed;
      }
      if (!entry.description.trim()) continue;
      rankDescriptions.push({
        rank: entry.rank,
        description: entry.description.trim(),
        ...(cost ? { cost } : {}),
      });
    }
    const payload: SkillNodePayload = {
      title: form.title.trim(),
      branch: form.branch.trim(),
      description: form.description.trim(),
      icon: form.icon,
      maxRank: form.maxRank,
      defaultCost: form.defaultCost,
      posX: form.posX,
      posY: form.posY,
      isStarter: form.isStarter,
      isHidden: form.isHidden,
      ...(form.id ? {} : { characterId: form.characterId }),
      rankDescriptions,
    };
    setFormBusy(true);
    try {
      if (form.id) {
        const updated = await updateSkillTreeNode(form.id, payload);
        setData((prev) =>
          prev
            ? {
                ...prev,
                nodes: prev.nodes.map((n) => (n.id === updated.id ? updated : n)),
              }
            : prev
        );
        setSelectedNodeId(updated.id);
        setForm(formFromNode(updated));
        showNotice('No atualizado.');
      } else {
        const created = await createSkillTreeNode(payload);
        let autoEdge: Awaited<ReturnType<typeof createSkillTreeEdge>> | null = null;
        if (form.parentId) {
          try {
            autoEdge = await createSkillTreeEdge(form.parentId, created.id);
          } catch (edgeErr) {
            setBannerError(
              edgeErr instanceof Error
                ? `No criado, mas a conexao falhou: ${edgeErr.message}`
                : 'No criado, mas a conexao com o no pai falhou.'
            );
          }
        }
        setData((prev) =>
          prev
            ? {
                ...prev,
                nodes: [...prev.nodes, created],
                edges: autoEdge ? [...prev.edges, autoEdge] : prev.edges,
              }
            : prev
        );
        setSelectedNodeId(created.id);
        setForm(formFromNode(created));
        showNotice(
          form.parentId
            ? `Evolucao criada e conectada a "${form.parentTitle || 'no pai'}".`
            : 'No criado.'
        );
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Falha ao salvar o no.');
    } finally {
      setFormBusy(false);
    }
  };

  const handleDeleteNode = async () => {
    if (!form?.id || formBusy) return;
    const count = data?.nodeUnlockCounts?.[form.id] ?? 0;
    const warning =
      count > 0
        ? `${count} jogador${count === 1 ? '' : 'es'} ja desbloquearam este no. Excluir mesmo assim?`
        : 'Nenhum jogador desbloqueou este no ainda. Excluir?';
    if (!window.confirm(`Excluir "${form.title || 'no'}"? ${warning}`)) return;
    setFormBusy(true);
    setFormError(null);
    try {
      await deleteSkillTreeNode(form.id);
      const removedId = form.id;
      setData((prev) =>
        prev
          ? {
              ...prev,
              nodes: prev.nodes.filter((n) => n.id !== removedId),
              edges: prev.edges.filter(
                (e) => e.sourceId !== removedId && e.targetId !== removedId
              ),
            }
          : prev
      );
      setForm(null);
      setSelectedNodeId(null);
      showNotice('No excluido.');
      void load(true);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Falha ao excluir o no.');
    } finally {
      setFormBusy(false);
    }
  };

  const grantPlayer = async (characterId: string, delta: number) => {
    if (!Number.isInteger(delta) || delta === 0) return;
    const key = `p:${characterId}:${delta}`;
    setBusyKey(key);
    setBannerError(null);
    try {
      const res = await grantCharacterSkillPoints(
        characterId,
        delta,
        reason.trim() || undefined
      );
      showNotice(
        `${delta > 0 ? '+' : ''}${delta} ponto${Math.abs(delta) === 1 ? '' : 's'} aplicado(s). Saldo: ${res.skillPoints}.`
      );
      void load(true);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Falha ao ajustar pontos.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleGrantAll = async () => {
    const delta = Number(grantAllValue);
    if (!Number.isInteger(delta) || delta < 1 || delta > 999) {
      setBannerError('Informe uma quantidade inteira entre 1 e 999.');
      return;
    }
    setBusyKey('all');
    setBannerError(null);
    try {
      const res = await grantAllSkillPoints(delta, reason.trim() || undefined);
      showNotice(`+${delta} ponto(s) para ${res.count} investigador(es).`);
      void load(true);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Falha ao conceder pontos.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleResetTree = async (characterId: string, playerName: string) => {
    if (confirmResetId !== characterId) {
      setConfirmResetId(characterId);
      return;
    }
    setConfirmResetId(null);
    const key = `reset:${characterId}`;
    setBusyKey(key);
    setBannerError(null);
    try {
      const res = await resetCharacterSkillTree(characterId);
      showNotice(
        `Arvore de ${playerName} resetada. ${res.refunded} ponto(s) devolvido(s). Saldo: ${res.skillPoints}.`
      );
      void load(true);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Falha ao resetar a arvore.');
    } finally {
      setBusyKey(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="h-full min-h-0 w-full bg-[#080b0a]">
        <SkillTreeSkeleton label="Abrindo o editor da arvore..." />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="flex h-full min-h-0 w-full items-center justify-center bg-[#080b0a] p-4">
        <div className="w-full max-w-sm rounded-2xl border border-amber-500/20 bg-[#111c17]/95 p-5 text-center text-zinc-100 shadow-2xl">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-amber-500/25 bg-emerald-950/60 text-amber-300">
            <Sparkles className="h-5 w-5" />
          </div>
          <p className="mt-3 font-editorial text-lg font-semibold text-white">
            Arvore indisponivel
          </p>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">{error}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="mt-4 inline-flex min-h-[40px] items-center justify-center rounded-full bg-[#d99b38] px-4 py-2 text-xs font-bold text-[#0b0f0d] transition hover:bg-[#e5a93c]"
          >
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col overflow-hidden bg-[#080b0a] text-zinc-100">
      {/* Barra de ferramentas do editor (abaixo da barra fixa do Mestre) */}
      <div className="relative z-30 flex shrink-0 flex-wrap items-center gap-2 border-b border-white/[0.07] bg-[#0a0f0d]/95 px-3 pb-2.5 pt-16 backdrop-blur-md sm:px-4">
        <div className="inline-flex rounded-xl border border-white/10 bg-white/[0.03] p-1">
          <button
            type="button"
            onClick={() => setTab('editor')}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 text-[11px] font-semibold transition ${
              tab === 'editor'
                ? 'bg-[#d99b38] text-[#10130f]'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            <GitBranch className="h-3.5 w-3.5" />
            Editor da Árvore
          </button>
          <button
            type="button"
            onClick={() => setTab('points')}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 text-[11px] font-semibold transition ${
              tab === 'points'
                ? 'bg-[#d99b38] text-[#10130f]'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Pontos dos Jogadores
            <span
              className={`rounded-md px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                tab === 'points' ? 'bg-[#10130f]/15' : 'bg-white/10'
              }`}
            >
              {data.players.length}
            </span>
          </button>
        </div>

        {tab === 'editor' && (
          <>
            <label className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 text-[11px] text-zinc-300">
              <Users className="h-3.5 w-3.5 text-[#d99b38]" />
              <span className="hidden font-mono text-[9px] uppercase tracking-[0.12em] text-zinc-500 sm:inline">
                Escopo
              </span>
              <select
                aria-label="Escopo da arvore"
                value={scopeCharacterId}
                onChange={(e) => {
                  setScopeCharacterId(e.target.value);
                  setSelectedNodeId(null);
                  setSelectedEdgeId(null);
                  setForm(null);
                  window.setTimeout(
                    () => rfRef.current?.fitView({ padding: 0.3, duration: 450 }),
                    60
                  );
                }}
                className="max-w-[180px] bg-transparent text-[11px] font-semibold text-zinc-100 outline-none"
              >
                <option value="global" className="bg-[#101712] text-zinc-100">
                  Base (global)
                </option>
                {data.players.map((player) => (
                  <option
                    key={player.id}
                    value={player.id}
                    className="bg-[#101712] text-zinc-100"
                  >
                    {player.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => openNewNodeForm()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#d99b38]/55 bg-[#d99b38]/15 px-3 py-2 text-[11px] font-bold text-[#f4d79f] transition hover:bg-[#d99b38]/25"
            >
              <Plus className="h-4 w-4" />
              Novo Nó
            </button>
            <button
              type="button"
              onClick={() => rfRef.current?.fitView({ padding: 0.3, duration: 450 })}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] font-semibold text-zinc-200 transition hover:border-[#d99b38]/50 hover:text-white"
            >
              <Compass className="h-3.5 w-3.5" />
              Centralizar
            </button>
            <button
              type="button"
              onClick={() => void load(true)}
              aria-label="Atualizar árvore"
              title="Atualizar"
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-zinc-300 transition hover:border-[#d99b38]/50 hover:text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
            <span className="hidden items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-zinc-500 lg:inline-flex">
              Arraste os nós para reorganizar. Puxe a alça dourada para conectar.
            </span>
          </>
        )}

        {edgeBusy && (
          <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Salvando conexão...
          </span>
        )}
      </div>

      {notice && (
        <div className="pointer-events-none absolute left-1/2 top-28 z-50 -translate-x-1/2">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-[#0e1a14]/95 px-4 py-2 text-xs font-semibold text-emerald-200 shadow-xl">
            <Check className="h-3.5 w-3.5" />
            {notice}
          </div>
        </div>
      )}

      {bannerError && (
        <div className="relative z-40 mx-3 mt-2 flex items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-950/40 px-3 py-2 text-xs text-rose-200 sm:mx-4">
          <span>{bannerError}</span>
          <button
            type="button"
            onClick={() => setBannerError(null)}
            aria-label="Fechar aviso"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {tab === 'editor' ? (
        <div className="relative min-h-0 flex-1">
                    {flowNodes.length === 0 ? (
            <div className="absolute inset-0 z-10 flex items-center justify-center p-5">
              <div className="w-full max-w-md rounded-2xl border border-[#d99b38]/20 bg-[#0d1411]/92 p-6 text-center shadow-2xl">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#d99b38]/30 bg-[#171b14] text-[#d99b38]">
                  <GitBranch className="h-5 w-5" />
                </span>
                <h2 className="mt-3 font-editorial text-xl font-semibold text-white">
                  {scopeCharacterId === 'global'
                    ? 'A base global ainda está vazia'
                    : 'Este personagem ainda não tem nós iniciais'}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                  {scopeCharacterId === 'global'
                    ? 'Crie o primeiro nó inicial e conecte os caminhos de Especialidades e Dons para os investigadores explorarem.'
                    : 'Os nós iniciais são criados automaticamente a partir dos Dons e Especialidades da ficha. Adicione um Dom ou Especialidade ao personagem ou crie um nó manualmente neste escopo.'}
                </p>

                <button
                  type="button"
                  onClick={() => openNewNodeForm()}
                  className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#d99b38] px-4 py-2 text-xs font-bold text-[#0b0f0d] transition hover:bg-[#e5a93c]"
                >
                  <Plus className="h-4 w-4" />
                  Novo Nó
                </button>
              </div>
            </div>
          ) : null}

          <ReactFlow
            nodes={flowNodes}
            edges={flowEdges}
            nodeTypes={NODE_TYPES}
            edgeTypes={EDGE_TYPES}
            onInit={(inst) => {
              rfRef.current = inst;
            }}
            onNodeClick={(_event, node) => {
              setSelectedEdgeId(null);
              openEditNodeForm(node.id);
            }}
            onEdgeClick={(_event, edge) => {
              setSelectedEdgeId(edge.id);
              setSelectedNodeId(null);
              setForm(null);
            }}
            onPaneClick={() => {
              setSelectedEdgeId(null);
            }}
            onNodeDragStop={handleNodeDragStop}
            onConnect={handleConnect}
            nodesDraggable
            nodesConnectable
            elementsSelectable
            connectOnClick
            isValidConnection={(connection) =>
              Boolean(
                connection.source &&
                  connection.target &&
                  connection.source !== connection.target
              )
            }
            minZoom={0.3}
            maxZoom={1.8}
            fitView
            fitViewOptions={{ padding: 0.3, maxZoom: 1.1 }}
            proOptions={{ hideAttribution: true }}
          >
            <Background
              variant={BackgroundVariant.Lines}
              gap={44}
              size={1}
              color="rgba(217, 155, 56, 0.055)"
            />
            <Background
              id="dots"
              variant={BackgroundVariant.Dots}
              gap={22}
              size={1}
              color="rgba(111, 191, 155, 0.10)"
            />
          </ReactFlow>

          {/* Legenda de ramos */}
          {data.nodes.length > 0 && (
            <div className="pointer-events-none absolute bottom-3 right-3 z-10 hidden items-center gap-3 rounded-lg border border-white/10 bg-[#0c1210]/85 px-3 py-2 sm:flex">
              {Array.from(new Set(flowNodes.map((n) => branchLabel(n.data.node.branch)))).map(
                (label) => (
                  <span
                    key={label}
                    className="font-mono text-[9px] uppercase tracking-[0.12em] text-zinc-400"
                  >
                    {label}
                  </span>
                )
              )}
            </div>
          )}

          {selectedEdgeId && (
            <div className="absolute left-1/2 top-3 z-20 -translate-x-1/2">
              <button
                type="button"
                disabled={edgeBusy}
                onClick={() => void handleDeleteEdge(selectedEdgeId)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-500/50 bg-[#22100f]/95 px-3 py-2 text-[11px] font-bold text-rose-200 shadow-xl transition hover:bg-rose-950 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remover conexao selecionada
              </button>
            </div>
          )}

          {/* Painel de formulario do no */}
          <AnimatePresence>
            {form && (
              <>
                <motion.div
                  key="master-form-backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-30 bg-black/45 lg:hidden"
                  onClick={() => {
                    if (!formBusy) setForm(null);
                  }}
                />
                <motion.aside
                  key="master-form-panel"
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 24 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="fixed inset-x-0 bottom-0 z-40 max-h-[75dvh] overflow-y-auto rounded-t-2xl border-t border-[#d99b38]/25 bg-[#0b110e]/98 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-18px_50px_-20px_rgba(0,0,0,0.95)] backdrop-blur-md lg:inset-y-0 lg:left-auto lg:right-0 lg:bottom-auto lg:max-h-none lg:w-[420px] lg:rounded-none lg:border-l lg:border-t-0 lg:p-5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-[#d99b38]/80">
                        {form.id
                          ? 'Editar no'
                          : form.parentId
                            ? `Evolucao de ${form.parentTitle || 'no pai'}`
                            : 'Novo no'}
                      </p>
                      <h2 className="mt-0.5 truncate font-editorial text-lg font-semibold text-white">
                        {form.title.trim() || form.parentTitle || 'Sem titulo'}
                      </h2>
                      <p className="mt-0.5 text-[10px] text-zinc-400">
                        {form.characterId
                          ? `Escopo: ${data.players.find((p) => p.id === form.characterId)?.name ?? 'personagem'}`
                          : 'Escopo: Base (global)'}
                        {form.parentId ? ' • conectado ao no pai ao salvar' : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={formBusy}
                      onClick={() => setForm(null)}
                      aria-label="Fechar formulario"
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-zinc-300 transition hover:border-[#d99b38]/50 hover:text-white disabled:opacity-50"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="mb-1 block font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                        Titulo
                      </label>
                      <input
                        value={form.title}
                        onChange={(e) => updateForm({ title: e.target.value })}
                        maxLength={120}
                        placeholder="Ex.: Olho Atento"
                        className={inputClass}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="mb-1 block font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                          Ramo
                        </label>
                        <input
                          list="skill-branch-suggestions"
                          value={form.branch}
                          onChange={(e) => updateForm({ branch: e.target.value })}
                          maxLength={60}
                          placeholder="especialidades"
                          className={inputClass}
                        />
                        <datalist id="skill-branch-suggestions">
                          {SKILL_BRANCH_SUGGESTIONS.map((b) => (
                            <option key={b} value={b} />
                          ))}
                        </datalist>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="mb-1 block font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                            Max. niveis
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={form.maxRank}
                            onChange={(e) => handleMaxRankChange(e.target.value)}
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className="mb-1 block font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                            Custo padrao
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={99}
                            value={form.defaultCost}
                            onChange={(e) =>
                              updateForm({
                                defaultCost: Math.max(1, Math.min(99, Number(e.target.value) || 1)),
                              })
                            }
                            className={inputClass}
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                        Icone
                      </label>
                      <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-9 lg:grid-cols-8">
                        {SKILL_ICON_OPTIONS.map((opt) => {
                          const Icon = opt.icon;
                          const active = form.icon === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              title={opt.label}
                              aria-label={opt.label}
                              aria-pressed={active}
                              onClick={() => updateForm({ icon: opt.id })}
                              className={`flex h-10 w-full items-center justify-center rounded-lg border transition ${
                                active
                                  ? 'border-[#d99b38] bg-[#d99b38]/20 text-[#f4d79f]'
                                  : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:border-white/25 hover:text-zinc-100'
                              }`}
                            >
                              <Icon className="h-4 w-4" />
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                        Descricao de roleplay
                      </label>
                      <textarea
                        value={form.description}
                        onChange={(e) => updateForm({ description: e.target.value })}
                        rows={3}
                        maxLength={4000}
                        placeholder="O que este caminho representa narrativamente para o investigador?"
                        className={`${inputClass} resize-y`}
                      />
                    </div>

                    <div className="space-y-2 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                      <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-[#d99b38]/85">
                        Evolucao por nivel
                      </p>
                      {form.rankDescriptions.map((entry, index) => (
                        <div
                          key={entry.rank}
                          className="rounded-lg border border-white/[0.06] bg-black/20 p-2.5"
                        >
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <span className="font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-zinc-300">
                              Nivel {entry.rank}
                            </span>
                            <label className="flex items-center gap-1.5 text-[10px] text-zinc-400">
                              Custo
                              <input
                                type="number"
                                min={1}
                                max={99}
                                value={entry.cost}
                                onChange={(e) => {
                                  const value = e.target.value;
                                  setForm((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          rankDescriptions: prev.rankDescriptions.map((r, i) =>
                                            i === index ? { ...r, cost: value } : r
                                          ),
                                        }
                                      : prev
                                  );
                                }}
                                placeholder={`${form.defaultCost}`}
                                className="w-16 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-base text-zinc-100 focus:border-[#d99b38]/60 focus:outline-none sm:text-xs"
                              />
                            </label>
                          </div>
                          <textarea
                            value={entry.description}
                            onChange={(e) => {
                              const value = e.target.value;
                              setForm((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      rankDescriptions: prev.rankDescriptions.map((r, i) =>
                                        i === index ? { ...r, description: value } : r
                                      ),
                                    }
                                  : prev
                              );
                            }}
                            rows={2}
                            maxLength={2000}
                            placeholder={
                              entry.rank === 1
                                ? 'Se vazio, usa a descricao principal.'
                                : 'O que muda narrativamente neste nivel?'
                            }
                            className={`${inputClass} resize-y`}
                          />
                        </div>
                      ))}
                      <p className="text-[10px] leading-relaxed text-zinc-500">
                        Se o custo do nivel ficar em branco, vale o custo padrao do no.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => updateForm({ isStarter: !form.isStarter })}
                        aria-pressed={form.isStarter}
                        className={`flex min-h-[48px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
                          form.isStarter
                            ? 'border-[#d99b38]/60 bg-[#d99b38]/12 text-[#f4d79f]'
                            : 'border-white/10 bg-white/[0.03] text-zinc-300'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Sparkles className="h-3.5 w-3.5" />
                          No inicial
                        </span>
                        <span
                          className={`relative h-5 w-9 rounded-full transition ${
                            form.isStarter ? 'bg-[#d99b38]' : 'bg-white/15'
                          }`}
                        >
                          <span
                            className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${
                              form.isStarter ? 'left-[18px]' : 'left-0.5'
                            }`}
                          />
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => updateForm({ isHidden: !form.isHidden })}
                        aria-pressed={form.isHidden}
                        className={`flex min-h-[48px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
                          form.isHidden
                            ? 'border-zinc-400/50 bg-zinc-700/30 text-zinc-100'
                            : 'border-white/10 bg-white/[0.03] text-zinc-300'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          {form.isHidden ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                          Oculto dos jogadores
                        </span>
                        <span
                          className={`relative h-5 w-9 rounded-full transition ${
                            form.isHidden ? 'bg-zinc-400' : 'bg-white/15'
                          }`}
                        >
                          <span
                            className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${
                              form.isHidden ? 'left-[18px]' : 'left-0.5'
                            }`}
                          />
                        </span>
                      </button>
                    </div>

                    {formError && (
                      <p className="rounded-lg border border-rose-500/30 bg-rose-950/30 px-3 py-2 text-[11px] text-rose-200">
                        {formError}
                      </p>
                    )}

                    {form.id && (
                      <button
                        type="button"
                        disabled={formBusy}
                        onClick={() => {
                          const parent = data.nodes.find((n) => n.id === form.id);
                          if (parent) openChildNodeForm(parent);
                        }}
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/20 disabled:opacity-50"
                      >
                        <GitBranch className="h-4 w-4" />
                        Adicionar evolução (nó filho)
                      </button>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={formBusy}
                        onClick={() => void handleSaveForm()}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#d99b38] px-4 py-2.5 text-xs font-bold text-[#10130f] transition hover:bg-[#e5a93c] disabled:opacity-50"
                      >
                        {formBusy ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Save className="h-4 w-4" />
                        )}
                        {form.id ? 'Salvar alteracoes' : 'Criar no'}
                      </button>
                      {form.id && (
                        <button
                          type="button"
                          disabled={formBusy}
                          onClick={() => void handleDeleteNode()}
                          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-500/45 bg-rose-950/30 px-3 py-2.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-950/60 disabled:opacity-50"
                          title={
                            (data.nodeUnlockCounts?.[form.id] ?? 0) > 0
                              ? `${data.nodeUnlockCounts[form.id]} jogador(es) ja desbloquearam`
                              : 'Nenhum jogador desbloqueou ainda'
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Excluir no
                          {(data.nodeUnlockCounts?.[form.id] ?? 0) > 0 && (
                            <span className="rounded-full bg-rose-500/25 px-1.5 py-0.5 font-mono text-[9px] font-bold">
                              {data.nodeUnlockCounts[form.id]}
                            </span>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </motion.aside>
              </>
            )}
          </AnimatePresence>
        </div>
      ) : (
        /* Painel de pontos dos jogadores */
        <div className="epifania-scroll min-h-0 flex-1 overflow-y-auto px-3 py-4 pb-24 sm:px-5">
          <div className="mx-auto max-w-5xl space-y-4">
            <section className="rounded-2xl border border-white/[0.08] bg-[#0d1411]/90 p-4 shadow-xl">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-[#d99b38]/85">
                    Concessao rapida
                  </p>
                  <h2 className="mt-0.5 font-editorial text-lg font-semibold text-white">
                    Pontos dos Jogadores
                  </h2>
                </div>
                <div className="w-full sm:w-72">
                  <label className="mb-1 block font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                    Motivo curto (opcional)
                  </label>
                  <input
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    maxLength={240}
                    placeholder="Ex.: Sobreviveu ao ritual na mansao"
                    className={inputClass}
                  />
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
                  <Users className="h-3.5 w-3.5 text-[#d99b38]" />
                  Dar pontos para todos
                </span>
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={grantAllValue}
                  onChange={(e) => setGrantAllValue(e.target.value)}
                  className="w-20 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-2 text-base text-zinc-100 focus:border-[#d99b38]/60 focus:outline-none sm:text-xs"
                  aria-label="Pontos para todos"
                />
                <button
                  type="button"
                  disabled={busyKey === 'all'}
                  onClick={() => void handleGrantAll()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#d99b38]/55 bg-[#d99b38]/15 px-3 py-2 text-[11px] font-bold text-[#f4d79f] transition hover:bg-[#d99b38]/25 disabled:opacity-50"
                >
                  {busyKey === 'all' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  Conceder a todos
                </button>
                <span className="text-[10px] text-zinc-500">
                  Usa o motivo acima para todos os investigadores jogaveis.
                </span>
              </div>
            </section>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {data.players.length === 0 && (
                <p className="rounded-2xl border border-white/[0.07] bg-[#0d1411]/80 p-5 text-center text-xs text-zinc-400 lg:col-span-2">
                  Nenhum investigador jogavel encontrado.
                </p>
              )}
              {data.players.map((player) => {
                const quick = [-1, 1, 2, 3] as const;
                const customRaw = customByPlayer[player.id] ?? '';
                const resetConfirm = confirmResetId === player.id;
                return (
                  <div
                    key={player.id}
                    className="rounded-2xl border border-white/[0.08] bg-[#0d1411]/90 p-4 shadow-xl"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-editorial text-base font-semibold text-white">
                          {player.name}
                        </p>
                        <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-zinc-500">
                          {player.unlockedCount} no(s) • {player.spent} ponto(s) gasto(s)
                        </p>
                      </div>
                      <div className="shrink-0 rounded-xl border border-[#d99b38]/40 bg-[#d99b38]/10 px-3 py-1.5 text-center">
                        <p className="font-editorial text-lg font-bold leading-none text-[#f4d79f] tabular-nums">
                          {player.skillPoints}
                        </p>
                        <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.14em] text-[#d9b06a]">
                          saldo
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      {quick.map((delta) => {
                        const key = `p:${player.id}:${delta}`;
                        const disabled = busyKey === key || delta < 0 && player.skillPoints < 1;
                        return (
                          <button
                            key={delta}
                            type="button"
                            disabled={disabled}
                            onClick={() => void grantPlayer(player.id, delta)}
                            className={`inline-flex min-h-[40px] min-w-[48px] items-center justify-center rounded-lg border px-2.5 py-1.5 text-xs font-bold tabular-nums transition disabled:cursor-not-allowed disabled:opacity-40 ${
                              delta < 0
                                ? 'border-rose-500/35 bg-rose-950/25 text-rose-200 hover:bg-rose-950/50'
                                : 'border-[#d99b38]/40 bg-[#d99b38]/10 text-[#f0c474] hover:bg-[#d99b38]/20'
                            }`}
                          >
                            {busyKey === key ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : delta > 0 ? (
                              `+${delta}`
                            ) : (
                              delta
                            )}
                          </button>
                        );
                      })}
                      <input
                        type="number"
                        min={-999}
                        max={999}
                        value={customRaw}
                        onChange={(e) =>
                          setCustomByPlayer((prev) => ({
                            ...prev,
                            [player.id]: e.target.value,
                          }))
                        }
                        placeholder="Custom"
                        aria-label={`Valor customizado para ${player.name}`}
                        className="w-20 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-2 text-base text-zinc-100 focus:border-[#d99b38]/60 focus:outline-none sm:text-xs"
                      />
                      <button
                        type="button"
                        disabled={busyKey !== null || !customRaw.trim() || Number(customRaw) === 0}
                        onClick={() => {
                          const delta = Number(customRaw);
                          if (!Number.isInteger(delta) || delta === 0) {
                            setBannerError('Informe um valor inteiro diferente de zero.');
                            return;
                          }
                          void grantPlayer(player.id, delta).then(() =>
                            setCustomByPlayer((prev) => ({ ...prev, [player.id]: '' }))
                          );
                        }}
                        className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-[11px] font-semibold text-zinc-100 transition hover:border-[#d99b38]/50 disabled:opacity-40"
                      >
                        Aplicar
                      </button>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
                      <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-zinc-500">
                        {player.unlockedCount > 0
                          ? 'Devolve os pontos gastos nos nos'
                          : 'Nenhum no desbloqueado'}
                      </span>
                      <button
                        type="button"
                        disabled={player.unlockedCount === 0 || busyKey === `reset:${player.id}`}
                        onClick={() => void handleResetTree(player.id, player.name)}
                        className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                          resetConfirm
                            ? 'border-rose-500/70 bg-rose-950/60 text-rose-100'
                            : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:border-rose-500/45 hover:text-rose-200'
                        }`}
                      >
                        {busyKey === `reset:${player.id}` ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="h-3.5 w-3.5" />
                        )}
                        {resetConfirm ? 'Confirmar reset?' : 'Resetar arvore'}
                      </button>
                    </div>
                    {resetConfirm && (
                      <p className="mt-2 text-[10px] leading-relaxed text-rose-200/85">
                        Clique em Confirmar reset para zerar os nos deste investigador e devolver os pontos gastos. Clique noutro lugar ou no botao novamente para cancelar.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <section className="rounded-2xl border border-white/[0.08] bg-[#0d1411]/90 p-4 shadow-xl">
              <p className="mb-2 inline-flex items-center gap-1.5 font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-[#d99b38]/85">
                <History className="h-3.5 w-3.5" />
                Historico recente
              </p>
              {data.logs.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  Nenhuma concessao, gasto ou reset registrado ainda.
                </p>
              ) : (
                <ul className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                  {data.logs.map((log) => (
                    <li
                      key={log.id}
                      className="flex items-start justify-between gap-3 rounded-lg border border-white/[0.05] bg-white/[0.02] px-3 py-2 text-[11px]"
                    >
                      <span className="min-w-0">
                        <span className="font-semibold text-zinc-100">
                          {log.characterName || 'Investigador'}
                        </span>
                        <span className="text-zinc-400">
                          {' '}
                          • {log.nodeTitle ? `${log.nodeTitle}: ` : ''}
                          {log.reason}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        <span
                          className={`font-mono text-[10px] font-bold tabular-nums ${
                            log.delta > 0 ? 'text-emerald-300' : 'text-[#e7b874]'
                          }`}
                        >
                          {log.delta > 0 ? `+${log.delta}` : log.delta}
                        </span>
                        <span className="hidden font-mono text-[9px] text-zinc-500 sm:inline">
                          {new Date(log.createdAt).toLocaleString('pt-BR', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
};
