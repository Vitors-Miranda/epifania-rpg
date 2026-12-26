import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  History,
  Loader2,
  Lock,
  RefreshCw,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react';
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
  type ReactFlowInstance,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { PageTransition } from '../motion/PageTransition';
import { SkillTreeSkeleton } from '../ui/LoadingSkeletons';
import { fetchCharacters, fetchSkillTree, unlockSkillNode } from '../../lib/api/charactersApi';
import { getActiveAgentId, setActiveAgentId } from '../../utils/session';
import { useHudSound } from '../../sound/SoundProvider';
import type { CharacterSheetState } from '../../types/character';
import type {
  PlayerSkillTreeResponse,
  SkillTreeNode,
  SkillTreeRankDescription,
} from '../../types/skillTree';
import {
  branchAccent,
  branchLabel,
  branchSlug,
  getNodeCost,
  getRankDescription,
  getSkillIcon,
} from './skillIcons';

type NodeState = 'locked' | 'available' | 'partial' | 'maxed';

interface PlayerFlowData extends Record<string, unknown> {
  node: SkillTreeNode;
  rank: number;
  state: NodeState;
  selected: boolean;
}

type PlayerFlowNode = Node<PlayerFlowData, 'skill'>;

const NODE_WIDTH = 224;
const NODE_HEIGHT = 86;

const STATE_STYLES: Record<
  NodeState,
  { card: string; iconColor: string; titleColor: string; badge: string }
> = {
  locked: {
    card: 'border-white/[0.08] bg-[#0d1210]/95 opacity-80 shadow-[0_10px_24px_-18px_rgba(0,0,0,0.9)]',
    iconColor: 'text-zinc-500 opacity-60',
    titleColor: 'text-zinc-400',
    badge: 'border-white/10 bg-white/[0.04] text-zinc-400',
  },
  available: {
    card: 'border-[#d99b38]/70 bg-[#121813]/98 shadow-[0_0_0_1px_rgba(217,155,56,0.12),0_14px_30px_-18px_rgba(217,155,56,0.45)] hover:border-[#e5b25a]',
    iconColor: 'text-[#e0ab52]',
    titleColor: 'text-zinc-50',
    badge: 'border-[#d99b38]/45 bg-[#d99b38]/15 text-[#efc77f]',
  },
  partial: {
    card: 'border-emerald-400/60 bg-[#0f1a15]/98 shadow-[0_0_0_1px_rgba(111,191,155,0.12),0_14px_30px_-18px_rgba(111,191,155,0.4)]',
    iconColor: 'text-emerald-300',
    titleColor: 'text-emerald-50',
    badge: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200',
  },
  maxed: {
    card: 'border-[#d99b38] bg-gradient-to-b from-[#1c1a12] to-[#10130f] shadow-[0_0_0_1px_rgba(217,155,56,0.22),0_16px_34px_-18px_rgba(217,155,56,0.55)]',
    iconColor: 'text-[#f0c474]',
    titleColor: 'text-[#f7e7c4]',
    badge: 'border-[#d99b38] bg-[#d99b38] text-[#10130f]',
  },
};

const PlayerSkillNode = memo(function PlayerSkillNode({
  data,
}: NodeProps<PlayerFlowNode>) {
  const { node, rank, state, selected } = data;
  const Icon = getSkillIcon(node.icon);
  const style = STATE_STYLES[state];
  return (
    <div
      className={`relative flex w-[224px] min-w-[208px] max-w-[240px] items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors ${style.card} ${
        selected ? 'ring-2 ring-[#d99b38]/55 ring-offset-2 ring-offset-[#070a09]' : ''
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        isConnectable={false}
        className="!h-1.5 !w-1.5 !border-0 !bg-transparent !opacity-0"
      />
      <Handle
        type="source"
        position={Position.Right}
        isConnectable={false}
        className="!h-1.5 !w-1.5 !border-0 !bg-transparent !opacity-0"
      />
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-black/25 ${style.iconColor}`}
      >
        <Icon className="h-[18px] w-[18px]" />
        {state === 'locked' && (
          <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-white/15 bg-[#0b0f0d] text-zinc-400">
            <Lock className="h-2.5 w-2.5" />
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={`block whitespace-nowrap font-editorial text-[13px] font-semibold leading-tight ${style.titleColor}`}
          title={node.title}
        >
          {node.title}
        </span>
        <span className="mt-1.5 flex items-center justify-between gap-1">
          <span className="flex items-center gap-1">
            {(node.isStarter || node.sourceTalentId) && (
              <span
                title="No inicial do seu Dom ou Especialidade"
                className="rounded border border-emerald-400/40 bg-emerald-500/15 px-1 py-0.5 font-mono text-[8px] font-bold uppercase tracking-wider text-emerald-200"
              >
                Inicial
              </span>
            )}
            <span
              className={`rounded-md border px-1.5 py-0.5 font-mono text-[9px] font-bold tabular-nums ${style.badge}`}
            >
              {rank}/{node.maxRank}
            </span>
          </span>
          {state === 'locked' && (
            <span className="font-mono text-[8px] uppercase tracking-[0.12em] text-zinc-500">
              Bloqueado
            </span>
          )}
          {state === 'available' && (
            <span className="font-mono text-[8px] uppercase tracking-[0.12em] text-[#d9a44f]">
              Disponível
            </span>
          )}
        </span>
      </span>
    </div>
  );
});

const NODE_TYPES = { skill: PlayerSkillNode };

interface HoldToUnlockButtonProps {
  disabled: boolean;
  busy: boolean;
  label: string;
  onComplete: () => void;
}

const HOLD_DURATION_MS = 650;

const HoldToUnlockButton: React.FC<HoldToUnlockButtonProps> = ({
  disabled,
  busy,
  label,
  onComplete,
}) => {
  const [progress, setProgress] = useState(0);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);
  const firedRef = useRef(false);
  const activeRef = useRef(false);

  const clearRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const cancelHold = useCallback(() => {
    activeRef.current = false;
    clearRaf();
    if (!firedRef.current) setProgress(0);
  }, [clearRaf]);

  useEffect(() => cancelHold, [cancelHold]);

  const beginHold = useCallback(() => {
    if (disabled || busy || activeRef.current) return;
    activeRef.current = true;
    firedRef.current = false;
    startRef.current = performance.now();
    setProgress(0.02);
    const tick = (now: number) => {
      if (!activeRef.current) return;
      const ratio = Math.min(1, (now - startRef.current) / HOLD_DURATION_MS);
      setProgress(ratio);
      if (ratio >= 1) {
        firedRef.current = true;
        activeRef.current = false;
        clearRaf();
        onComplete();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [busy, clearRaf, disabled, onComplete]);

  const endHold = useCallback(() => {
    activeRef.current = false;
    clearRaf();
    if (!firedRef.current) setProgress(0);
  }, [clearRaf]);

  useEffect(() => {
    if (!busy) {
      setProgress(0);
      firedRef.current = false;
    }
  }, [busy]);

  return (
    <button
      type="button"
      disabled={disabled || busy}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture?.(e.pointerId);
        beginHold();
      }}
      onPointerUp={endHold}
      onPointerCancel={endHold}
      onPointerLeave={endHold}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          beginHold();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') endHold();
      }}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative mt-3 flex min-h-[48px] w-full touch-none select-none items-center justify-center gap-2 overflow-hidden rounded-xl border px-4 py-2.5 text-sm font-bold transition ${
        disabled || busy
          ? 'cursor-not-allowed border-white/10 bg-white/[0.04] text-zinc-500'
          : 'border-[#d99b38]/65 bg-[#d99b38]/15 text-[#f4d79f] hover:bg-[#d99b38]/22'
      }`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 bg-gradient-to-r from-[#b87a22] via-[#d99b38] to-[#f0c474] opacity-70 transition-[width] duration-75"
        style={{ width: `${Math.round(progress * 100)}%` }}
      />
      <span className="relative z-10 inline-flex items-center gap-2">
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : disabled ? (
          <Lock className="h-4 w-4" />
        ) : (
          <Sparkles className="h-4 w-4" />
        )}
        {busy ? 'Registrando...' : label}
      </span>
      {!disabled && !busy && (
        <span className="pointer-events-none absolute inset-x-0 -bottom-5 z-0 text-center font-mono text-[8px] uppercase tracking-[0.16em] text-[#d9b06a]/70">
          Segure por 0,65s
        </span>
      )}
    </button>
  );
};

interface SkillTreePageProps {
  characterId?: string;
}

export const SkillTreePage: React.FC<SkillTreePageProps> = ({ characterId }) => {
  const navigate = useNavigate();
  const { play } = useHudSound();

  const [agents, setAgents] = useState<CharacterSheetState[]>([]);
  const [agentsLoading, setAgentsLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(
    () => characterId || getActiveAgentId()
  );
  const [selectorOpen, setSelectorOpen] = useState(false);

  const [data, setData] = useState<PlayerSkillTreeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [unlockingId, setUnlockingId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const rfRef = useRef<ReactFlowInstance<PlayerFlowNode, Edge> | null>(null);
  const requestSeqRef = useRef(0);

  const loadAgents = useCallback(async () => {
    setAgentsLoading(true);
    try {
      const list = await fetchCharacters();
      const playable = list.filter((c) => !c.isNpc && Boolean(c.id));
      setAgents(playable);
      setSelectedId((current) => {
        if (current && playable.some((a) => a.id === current)) return current;
        const remembered = getActiveAgentId();
        if (remembered && playable.some((a) => a.id === remembered)) return remembered;
        if (playable.length === 1) return playable[0].id ?? null;
        return current && !characterId ? current : current;
      });
    } catch {
      setAgents([]);
    } finally {
      setAgentsLoading(false);
    }
  }, [characterId]);

  useEffect(() => {
    void loadAgents();
  }, [loadAgents]);

  useEffect(() => {
    if (characterId) setSelectedId(characterId);
  }, [characterId]);

  const loadTree = useCallback(
    async (id: string, silent = false) => {
      const seq = ++requestSeqRef.current;
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const res = await fetchSkillTree(id);
        if (seq !== requestSeqRef.current) return;
        setData(res);
        setError(null);
        setActionError(null);
        setSelectedId((current) => {
          if (current === id) return current;
          return current;
        });
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        if (!silent) {
          setError(err instanceof Error ? err.message : 'Falha ao carregar a arvore.');
          setData(null);
        }
      } finally {
        if (seq === requestSeqRef.current && !silent) setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!selectedId) {
      setLoading(false);
      return;
    }
    setSelectedNodeId(null);
    void loadTree(selectedId);
    if (selectedId && /^[0-9a-f-]{8,}$/i.test(selectedId)) setActiveAgentId(selectedId);
  }, [selectedId, loadTree]);

  // Atualiza pontos/arvore ao voltar o foco para a aba (ex.: Mestre concedeu pontos).
  useEffect(() => {
    if (!selectedId) return;
    const onFocus = () => {
      if (document.visibilityState === 'visible') void loadTree(selectedId, true);
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [selectedId, loadTree]);

  const progressMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of data?.progress ?? []) map.set(p.nodeId, p.rank);
    return map;
  }, [data]);

  const parentsMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const e of data?.edges ?? []) {
      const list = map.get(e.targetId) ?? [];
      list.push(e.sourceId);
      map.set(e.targetId, list);
    }
    return map;
  }, [data]);

  const nodeById = useMemo(() => {
    const map = new Map<string, SkillTreeNode>();
    for (const n of data?.nodes ?? []) map.set(n.id, n);
    return map;
  }, [data]);

  const getNodeState = useCallback(
    (node: SkillTreeNode): NodeState => {
      const rank = progressMap.get(node.id) ?? 0;
      if (rank >= node.maxRank) return 'maxed';
      if (rank >= 1) return 'partial';
      if (node.isStarter) return 'available';
      const parents = parentsMap.get(node.id) ?? [];
      const hasUnlockedParent = parents.some((pid) => (progressMap.get(pid) ?? 0) >= 1);
      return hasUnlockedParent ? 'available' : 'locked';
    },
    [parentsMap, progressMap]
  );

  const flowNodes = useMemo<PlayerFlowNode[]>(
    () =>
      (data?.nodes ?? []).map((node) => ({
        id: node.id,
        type: 'skill',
        position: { x: node.posX, y: node.posY },
        draggable: false,
        selectable: true,
        data: {
          node,
          rank: progressMap.get(node.id) ?? 0,
          state: getNodeState(node),
          selected: selectedNodeId === node.id,
        },
      })),
    [data, getNodeState, progressMap, selectedNodeId]
  );

  const flowEdges = useMemo<Edge[]>(() => {
    return (data?.edges ?? []).map((e) => {
      const target = nodeById.get(e.targetId);
      const targetState = target ? getNodeState(target) : 'locked';
      let stroke = 'rgba(120, 130, 125, 0.28)';
      let strokeWidth = 1.4;
      let dash: string | undefined;
      if (targetState === 'partial' || targetState === 'maxed') {
        stroke = '#d99b38';
        strokeWidth = 2;
      } else if (targetState === 'available') {
        stroke = 'rgba(217, 155, 56, 0.78)';
        strokeWidth = 1.8;
        dash = '6 6';
      }
      return {
        id: e.id,
        source: e.sourceId,
        target: e.targetId,
        type: 'smoothstep',
        animated: false,
        selectable: false,
        focusable: false,
        style: {
          stroke,
          strokeWidth,
          ...(dash ? { strokeDasharray: dash } : {}),
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: stroke,
          width: 14,
          height: 14,
        },
      };
    });
  }, [data, getNodeState, nodeById]);

  const selectedNode = selectedNodeId ? nodeById.get(selectedNodeId) ?? null : null;

  const selectedInfo = useMemo(() => {
    if (!selectedNode) return null;
    const rank = progressMap.get(selectedNode.id) ?? 0;
    const state = getNodeState(selectedNode);
    const nextRank = rank + 1;
    const cost = rank < selectedNode.maxRank ? getNodeCost(selectedNode, nextRank) : 0;
    const points = data?.character.skillPoints ?? 0;
    const parents = (parentsMap.get(selectedNode.id) ?? [])
      .map((pid) => nodeById.get(pid))
      .filter((n): n is SkillTreeNode => Boolean(n));
    let reason: string | null = null;
    if (state === 'maxed') reason = 'Nível máximo atingido';
    else if (rank === 0 && !selectedNode.isStarter) {
      const hasParent = parents.some((p) => (progressMap.get(p.id) ?? 0) >= 1);
      if (!hasParent) reason = 'Desbloqueie um nó anterior';
    }
    if (!reason && points < cost) reason = 'Pontos insuficientes';
    return { rank, state, cost, nextRank, points, parents, reason };
  }, [data, getNodeState, nodeById, parentsMap, progressMap, selectedNode]);

  const focusNode = useCallback(
    (nodeId: string) => {
      const node = nodeById.get(nodeId);
      if (!node || !rfRef.current) return;
      setSelectedNodeId(nodeId);
      rfRef.current.setCenter(node.posX + NODE_WIDTH / 2, node.posY + NODE_HEIGHT / 2, {
        zoom: 1.05,
        duration: 450,
      });
    },
    [nodeById]
  );

  const jumpToBranch = useCallback(
    (slug: 'especialidades' | 'dons') => {
      const branchNodes = (data?.nodes ?? []).filter(
        (n) => branchSlug(n.branch) === slug
      );
      if (branchNodes.length === 0) {
        rfRef.current?.fitView({ padding: 0.3, duration: 450 });
        return;
      }
      rfRef.current?.fitView({
        nodes: branchNodes.map((n) => ({ id: n.id })),
        padding: 0.35,
        duration: 450,
        maxZoom: 1.1,
      });
    },
    [data]
  );

  const handleUnlock = useCallback(async () => {
    if (!selectedId || !selectedNode || unlockingId) return;
    setUnlockingId(selectedNode.id);
    setActionError(null);
    try {
      const res = await unlockSkillNode(selectedId, selectedNode.id);
      setData((prev) => {
        if (!prev) return prev;
        const now = new Date().toISOString();
        return {
          ...prev,
          character: { ...prev.character, skillPoints: res.skillPoints },
          progress: [
            ...prev.progress.filter((p) => p.nodeId !== res.nodeId),
            { characterId: selectedId, nodeId: res.nodeId, rank: res.rank, updatedAt: now },
          ],
          logs: [res.log, ...(prev.logs ?? [])].slice(0, 20),
        };
      });
      try {
        play('confirm');
      } catch {
        // SFX e opcional; nunca bloqueia o desbloqueio.
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Falha ao desbloquear.');
      void loadTree(selectedId, true);
    } finally {
      setUnlockingId(null);
    }
  }, [loadTree, play, selectedId, selectedNode, unlockingId]);

  const handleSelectAgent = (id: string) => {
    setSelectedId(id);
    setSelectorOpen(false);
    setData(null);
    setLoading(true);
  };

  const displayName =
    data?.character.name ||
    agents.find((a) => a.id === selectedId)?.identity.firstName ||
    'Investigador';
  const currentAgent = agents.find((a) => a.id === selectedId);
  const agentName = currentAgent
    ? `${currentAgent.identity.firstName} ${currentAgent.identity.lastName}`.trim()
    : displayName;
  const hasMultipleAgents = agents.length > 1;
  const hasVisibleNodes = (data?.nodes.length ?? 0) > 0;
  const hasDons = (data?.nodes ?? []).some((n) => branchSlug(n.branch) === 'dons');
  const hasEspecialidades = (data?.nodes ?? []).some(
    (n) => branchSlug(n.branch) === 'especialidades'
  );

  const branchLegend = useMemo(() => {
    const seen = new Map<string, { label: string; color: string }>();
    for (const n of data?.nodes ?? []) {
      const key = branchSlug(n.branch);
      if (!seen.has(key)) seen.set(key, { label: branchLabel(n.branch), color: branchAccent(n.branch) });
    }
    return Array.from(seen.values());
  }, [data]);

  // Nenhum investigador selecionado: seletor elegante.
  const showAgentPicker =
    !selectedId && !agentsLoading && !loading && (agents.length > 1 || Boolean(characterId));

  return (
    <div className="fixed inset-0 z-30 overflow-hidden bg-[#070a09] text-zinc-100">
      <PageTransition
        routeKey={`skill-tree-${selectedId ?? 'none'}`}
        variant="canvas"
        className="h-full w-full"
      >
        <div className="relative flex h-full w-full flex-col">
          {/* Fundo arquitetonico sutil */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-70"
            style={{
              backgroundImage:
                'radial-gradient(circle at 22% 18%, rgba(217,155,56,0.07), transparent 42%), radial-gradient(circle at 82% 78%, rgba(111,191,155,0.06), transparent 46%)',
            }}
          />

          {loading && selectedId ? (
            <div className="absolute inset-0 z-20">
              <SkillTreeSkeleton label="Revelando a arvore de habilidades..." />
            </div>
          ) : null}

          {/* HUD fixo */}
          <header className="relative z-30 flex shrink-0 flex-wrap items-center gap-2 border-b border-white/[0.07] bg-[#080c0a]/92 px-3 py-2.5 backdrop-blur-md sm:px-4">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] font-semibold text-zinc-200 transition hover:border-[#d99b38]/50 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar
            </button>

            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#d99b38]/30 bg-[#141a15] text-[#d99b38]">
                <Sparkles className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-[#d99b38]/85">
                  Arvore de Habilidades
                </p>
                <p className="max-w-[46vw] truncate font-editorial text-sm font-semibold text-white sm:max-w-[240px]">
                  {selectedId ? agentName : 'Escolha um investigador'}
                </p>
              </div>
            </div>

            {hasMultipleAgents && selectedId && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setSelectorOpen((v) => !v)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] font-semibold text-zinc-200 transition hover:border-[#d99b38]/50 hover:text-white"
                >
                  <UserRound className="h-3.5 w-3.5" />
                  Trocar
                  <ChevronDown className="h-3 w-3" />
                </button>
                <AnimatePresence>
                  {selectorOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      className="absolute left-0 top-[calc(100%+6px)] z-50 w-60 overflow-hidden rounded-xl border border-white/10 bg-[#0d1512] p-1.5 shadow-2xl"
                    >
                      {agents.map((agent) => {
                        const agentId = agent.id as string;
                        const name = `${agent.identity.firstName} ${agent.identity.lastName}`.trim();
                        return (
                          <button
                            key={agentId}
                            type="button"
                            onClick={() => handleSelectAgent(agentId)}
                            className={`flex min-h-[40px] w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition ${
                              agentId === selectedId
                                ? 'bg-[#d99b38]/15 text-[#f0c474]'
                                : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
                            }`}
                          >
                            <span className="truncate">{name || 'Investigador'}</span>
                            {agentId === selectedId && (
                              <span className="h-1.5 w-1.5 rounded-full bg-[#d99b38]" />
                            )}
                          </button>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {selectedId && data && (
              <div className="ml-auto flex items-center gap-2">
                <div
                  className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3 py-1.5 ${
                    data.character.skillPoints > 0
                      ? 'border-[#d99b38]/55 bg-[#d99b38]/12 text-[#f4d79f]'
                      : 'border-white/10 bg-white/[0.03] text-zinc-400'
                  }`}
                  title="Pontos de habilidade disponiveis"
                >
                  <span className="font-editorial text-lg font-bold tabular-nums leading-none">
                    {data.character.skillPoints}
                  </span>
                  <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em]">
                    {data.character.skillPoints === 1 ? 'Ponto' : 'Pontos'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setHistoryOpen((v) => !v)}
                  aria-expanded={historyOpen}
                  title="Historico recente"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] font-semibold text-zinc-300 transition hover:border-[#d99b38]/50 hover:text-white"
                >
                  <History className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Historico</span>
                  {historyOpen ? (
                    <ChevronUp className="h-3 w-3" />
                  ) : (
                    <ChevronDown className="h-3 w-3" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void loadTree(selectedId)}
                  aria-label="Atualizar arvore"
                  title="Atualizar"
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-zinc-300 transition hover:border-[#d99b38]/50 hover:text-white"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            )}

            {/* Botoes de camera e legenda */}
            {selectedId && data && hasVisibleNodes && (
              <div className="flex w-full items-center gap-1.5 overflow-x-auto pb-0.5 sm:w-auto sm:pb-0">
                <button
                  type="button"
                  onClick={() => jumpToBranch('especialidades')}
                  disabled={!hasEspecialidades}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-[#d99b38]/30 bg-[#d99b38]/[0.07] px-3 py-1.5 text-[11px] font-semibold text-[#e7c188] transition hover:border-[#d99b38]/60 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Especialidades
                </button>
                <button
                  type="button"
                  onClick={() => jumpToBranch('dons')}
                  disabled={!hasDons}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/[0.07] px-3 py-1.5 text-[11px] font-semibold text-emerald-200 transition hover:border-emerald-400/60 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Compass className="h-3.5 w-3.5" />
                  Dons
                </button>
                <button
                  type="button"
                  onClick={() =>
                    rfRef.current?.fitView({ padding: 0.28, duration: 450, maxZoom: 1.15 })
                  }
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[11px] font-semibold text-zinc-200 transition hover:border-[#d99b38]/50 hover:text-white"
                >
                  <Compass className="h-3.5 w-3.5" />
                  Centralizar
                </button>
              </div>
            )}
          </header>

          {/* Historico expansivel */}
          <AnimatePresence initial={false}>
            {historyOpen && selectedId && data && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="relative z-20 shrink-0 overflow-hidden border-b border-white/[0.07] bg-[#0a0f0d]/95"
              >
                <div className="mx-auto max-h-44 max-w-5xl overflow-y-auto px-3 py-2.5 sm:px-4">
                  <p className="mb-2 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-[#d99b38]/80">
                    Historico recente
                  </p>
                  {(data.logs ?? []).length === 0 ? (
                    <p className="text-xs text-zinc-500">Nenhum registro ainda.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {(data.logs ?? []).map((log) => (
                        <li
                          key={log.id}
                          className="flex items-start justify-between gap-3 rounded-lg border border-white/[0.05] bg-white/[0.02] px-2.5 py-1.5 text-[11px]"
                        >
                          <span className="min-w-0 text-zinc-300">
                            <span className="font-semibold text-zinc-100">
                              {log.nodeTitle || log.reason}
                            </span>
                            {log.nodeTitle && log.reason ? (
                              <span className="text-zinc-500"> • {log.reason}</span>
                            ) : null}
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
                              {log.createdAt
                                ? new Date(log.createdAt).toLocaleDateString('pt-BR')
                                : ''}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Conteudo principal */}
          <div className="relative min-h-0 flex-1">
            {error && selectedId ? (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#070a09]/95 p-4">
                <div className="w-full max-w-sm rounded-2xl border border-amber-500/20 bg-[#111c17]/95 p-5 text-center shadow-2xl">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-amber-500/25 bg-emerald-950/60 text-amber-300">
                    <Sparkles className="h-5 w-5" />
                  </div>
                  <p className="mt-3 font-editorial text-lg font-semibold text-white">
                    Nao foi possivel abrir a arvore
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400">{error}</p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => void loadTree(selectedId)}
                      className="inline-flex min-h-[40px] items-center justify-center rounded-full bg-[#d99b38] px-4 py-2 text-xs font-bold text-[#0b0f0d] transition hover:bg-[#e5a93c]"
                    >
                      Tentar novamente
                    </button>
                    {hasMultipleAgents && (
                      <button
                        type="button"
                        onClick={() => {
                          setData(null);
                          setError(null);
                          setSelectedId(null);
                        }}
                        className="inline-flex min-h-[40px] items-center justify-center rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-zinc-200 transition hover:border-[#d99b38]/50"
                      >
                        Escolher outro investigador
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : null}

            {selectedId && data && !error && !hasVisibleNodes && (
              <div className="absolute inset-0 z-10 flex items-center justify-center p-5">
                <div className="w-full max-w-md rounded-2xl border border-[#d99b38]/20 bg-[#0d1411]/92 p-6 text-center shadow-2xl">
                  <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#d99b38]/30 bg-[#171b14] text-[#d99b38]">
                    <Sparkles className="h-5 w-5" />
                  </span>
                  <p className="mt-3 font-mono text-[9px] font-semibold uppercase tracking-[0.2em] text-[#d99b38]/80">
                    Arvore em construcao
                  </p>
                  <h2 className="mt-1.5 font-editorial text-xl font-semibold text-white">
                    A arvore de habilidades ainda esta sendo preparada pelo Mestre.
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                    Em breve novos caminhos de Especialidades e Dons estarao disponiveis para este investigador.
                  </p>
                </div>
              </div>
            )}

            {/* Aguardando dados iniciais */}
            {selectedId && !data && !error && !loading ? (
              <div className="absolute inset-0 z-10 flex items-center justify-center p-4">
                <button
                  type="button"
                  onClick={() => void loadTree(selectedId)}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[#d99b38]/40 bg-[#d99b38]/10 px-4 py-2 text-xs font-semibold text-[#f0c474]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Carregar arvore
                </button>
              </div>
            ) : null}

            {selectedId && data && hasVisibleNodes && !error && (
              <ReactFlow
                nodes={flowNodes}
                edges={flowEdges}
                nodeTypes={NODE_TYPES}
                onInit={(inst) => {
                  rfRef.current = inst;
                  requestAnimationFrame(() => {
                    inst.fitView({ padding: 0.3, maxZoom: 1.15 });
                  });
                }}
                onNodeClick={(_event, node) => {
                  setSelectedNodeId(node.id);
                  setActionError(null);
                }}
                onPaneClick={() => setSelectedNodeId(null)}
                nodesDraggable={false}
                nodesConnectable={false}
                elementsSelectable
                connectOnClick={false}
                panOnDrag
                zoomOnScroll
                zoomOnPinch
                minZoom={0.35}
                maxZoom={1.8}
                fitView
                fitViewOptions={{ padding: 0.3, maxZoom: 1.15 }}
                proOptions={{ hideAttribution: true }}
                className="epifania-skill-flow"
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
                <Controls
                  showInteractive={false}
                  className="!bottom-4 !left-3 !rounded-lg !border !border-white/10 !bg-[#0c1210]/90 !shadow-xl [&_button]:!border-white/10 [&_button]:!bg-transparent [&_button]:!text-zinc-300 [&_button:hover]:!bg-white/10"
                />
                {branchLegend.length > 0 && (
                  <div className="pointer-events-none absolute bottom-4 right-3 z-10 hidden items-center gap-3 rounded-lg border border-white/10 bg-[#0c1210]/85 px-3 py-2 sm:flex">
                    {branchLegend.map((item) => (
                      <span
                        key={item.label}
                        className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-zinc-400"
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        {item.label}
                      </span>
                    ))}
                  </div>
                )}
              </ReactFlow>
            )}

            {/* Seletor quando nao ha agente ativo */}
            {agentsLoading && !data ? (
              <div className="absolute inset-0 z-20">
                <SkillTreeSkeleton label="Buscando investigadores..." />
              </div>
            ) : null}

            {showAgentPicker && (
              <div className="absolute inset-0 z-20 flex items-center justify-center overflow-y-auto bg-[#070a09]/95 p-4">
                <div className="w-full max-w-lg rounded-2xl border border-[#d99b38]/20 bg-[#0d1411]/95 p-5 shadow-2xl">
                  <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.2em] text-[#d99b38]/80">
                    Arvore de Habilidades
                  </p>
                  <h2 className="mt-1.5 font-editorial text-xl font-semibold text-white">
                    Qual investigador vai trilhar este caminho?
                  </h2>
                  <p className="mt-1 text-xs text-zinc-400">
                    Escolha um agente para ver e desenvolver as habilidades narrativas.
                  </p>
                  <div className="mt-4 space-y-2">
                    {agents.map((agent) => {
                      const agentId = agent.id as string;
                      const name = `${agent.identity.firstName} ${agent.identity.lastName}`.trim();
                      return (
                        <button
                          key={agentId}
                          type="button"
                          onClick={() => handleSelectAgent(agentId)}
                          className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-left transition hover:border-[#d99b38]/50 hover:bg-[#d99b38]/[0.07]"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-zinc-100">
                              {name || 'Investigador'}
                            </span>
                            <span className="block truncate font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                              {agent.identity.archetype || 'Agente Argus'}
                            </span>
                          </span>
                          <ChevronDown className="h-4 w-4 -rotate-90 shrink-0 text-[#d99b38]" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {!selectedId && !agentsLoading && agents.length === 0 && !showAgentPicker && (
              <div className="absolute inset-0 z-10 flex items-center justify-center p-5">
                <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#0d1411]/95 p-5 text-center">
                  <UserRound className="mx-auto h-8 w-8 text-[#d99b38]" />
                  <p className="mt-3 font-editorial text-lg font-semibold text-white">
                    Nenhum investigador encontrado
                  </p>
                  <p className="mt-1 text-xs text-zinc-400">
                    Crie ou abra um investigador para acessar a arvore de habilidades.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('/personagem')}
                    className="mt-4 inline-flex min-h-[40px] items-center justify-center rounded-full bg-[#d99b38] px-4 py-2 text-xs font-bold text-[#0b0f0d]"
                  >
                    Ir para investigadores
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Painel de inspecao: lateral no desktop, bottom sheet no mobile */}
          <AnimatePresence>
            {selectedNode && selectedInfo && selectedId && (
              <>
                <motion.div
                  key="skill-panel-backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-30 bg-black/45 lg:hidden"
                  onClick={() => setSelectedNodeId(null)}
                />
                <motion.aside
                  key="skill-panel"
                  initial={{ opacity: 0, y: 24, x: 0 }}
                  animate={{ opacity: 1, y: 0, x: 0 }}
                  exit={{ opacity: 0, y: 24 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="fixed inset-x-0 bottom-0 z-40 max-h-[75dvh] overflow-y-auto rounded-t-2xl border-t border-[#d99b38]/25 bg-[#0b110e]/98 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-18px_50px_-20px_rgba(0,0,0,0.95)] backdrop-blur-md lg:inset-x-auto lg:inset-y-0 lg:right-0 lg:bottom-auto lg:z-40 lg:max-h-none lg:w-[390px] lg:rounded-none lg:border-l lg:border-t-0 lg:p-5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#d99b38]/35 bg-[#161a13] text-[#e0ab52]"
                        style={{
                          borderColor: `${branchAccent(selectedNode.branch)}55`,
                          color: branchAccent(selectedNode.branch),
                        }}
                      >
                        {React.createElement(getSkillIcon(selectedNode.icon), {
                          className: 'h-5 w-5',
                        })}
                      </span>
                      <div className="min-w-0">
                        <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
                          {branchLabel(selectedNode.branch)}
                        </p>
                        <h2 className="mt-0.5 font-editorial text-lg font-semibold leading-tight text-white">
                          {selectedNode.title}
                        </h2>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                              selectedInfo.state === 'maxed'
                                ? 'border-[#d99b38] bg-[#d99b38] text-[#10130f]'
                                : selectedInfo.state === 'partial'
                                  ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                                  : selectedInfo.state === 'available'
                                    ? 'border-[#d99b38]/45 bg-[#d99b38]/15 text-[#efc77f]'
                                    : 'border-white/10 bg-white/[0.04] text-zinc-400'
                            }`}
                          >
                            {selectedInfo.rank}/{selectedNode.maxRank}
                          </span>
                          <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-zinc-500">
                            {selectedInfo.state === 'maxed'
                              ? 'Maximizado'
                              : selectedInfo.rank > 0
                                ? 'Em evolucao'
                                : selectedInfo.state === 'available'
                                  ? 'Disponivel'
                                  : 'Bloqueado'}
                          </span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedNodeId(null)}
                      aria-label="Fechar painel"
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-zinc-300 transition hover:border-[#d99b38]/50 hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <p className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 text-[12.5px] leading-relaxed text-zinc-300">
                    {selectedNode.description || 'Sem descricao de roleplay registrada.'}
                  </p>

                  {/* Evolucao por nivel */}
                  <div className="mt-4">
                    <p className="mb-2 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-[#d99b38]/80">
                      Evolucao por nivel
                    </p>
                    <ol className="space-y-1.5">
                      {Array.from({ length: selectedNode.maxRank }, (_, idx) => idx + 1).map(
                        (rank) => {
                          const info = getRankDescription(selectedNode, rank) as SkillTreeRankDescription;
                          const isCurrent = rank <= selectedInfo.rank;
                          const isNext = rank === selectedInfo.nextRank;
                          const cost = getNodeCost(selectedNode, rank);
                          return (
                            <li
                              key={rank}
                              className={`rounded-xl border px-3 py-2.5 text-[11.5px] leading-relaxed ${
                                isCurrent
                                  ? 'border-emerald-400/35 bg-emerald-500/[0.07] text-emerald-50'
                                  : isNext
                                    ? 'border-[#d99b38]/45 bg-[#d99b38]/[0.07] text-zinc-100'
                                    : 'border-white/[0.06] bg-white/[0.015] text-zinc-400'
                              }`}
                            >
                              <div className="mb-1 flex items-center justify-between gap-2">
                                <span className="font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-[#d9b06a]">
                                  Nivel {rank}
                                  {info.title ? ` • ${info.title}` : ''}
                                </span>
                                <span className="flex items-center gap-1.5">
                                  {isCurrent && (
                                    <span className="rounded-full border border-emerald-400/40 px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-wider text-emerald-300">
                                      Atual
                                    </span>
                                  )}
                                  {isNext && !isCurrent && (
                                    <span className="rounded-full border border-[#d99b38]/45 px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-wider text-[#efc77f]">
                                      Proximo
                                    </span>
                                  )}
                                  <span className="font-mono text-[9px] text-zinc-500">
                                    {cost} {cost === 1 ? 'ponto' : 'pontos'}
                                  </span>
                                </span>
                              </div>
                              <p>
                                {info.description ||
                                  (rank === 1
                                    ? selectedNode.description
                                    : 'Sem descricao narrativa para este nivel.')}
                              </p>
                            </li>
                          );
                        }
                      )}
                    </ol>
                  </div>

                  {/* Prerequisitos */}
                  {selectedNode.isStarter ? (
                    <p className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[#d99b38]/25 bg-[#d99b38]/[0.06] px-2.5 py-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-[#e7c188]">
                      <Sparkles className="h-3 w-3" />
                      No inicial
                    </p>
                  ) : selectedInfo.parents.length > 0 ? (
                    <div className="mt-4">
                      <p className="mb-2 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-[#d99b38]/80">
                        Prerequisitos
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedInfo.parents.map((parent) => {
                          const unlocked = (progressMap.get(parent.id) ?? 0) >= 1;
                          return (
                            <button
                              key={parent.id}
                              type="button"
                              onClick={() => focusNode(parent.id)}
                              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                                unlocked
                                  ? 'border-emerald-400/35 bg-emerald-500/[0.08] text-emerald-200 hover:border-emerald-400/60'
                                  : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:border-[#d99b38]/50'
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  unlocked ? 'bg-emerald-400' : 'bg-zinc-600'
                                }`}
                              />
                              {parent.title}
                              <span className="font-mono text-[9px] text-zinc-500">
                                {progressMap.get(parent.id) ?? 0}/{parent.maxRank}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}

                  {actionError && (
                    <p className="mt-3 rounded-lg border border-rose-500/30 bg-rose-950/30 px-3 py-2 text-[11px] text-rose-200">
                      {actionError}
                    </p>
                  )}

                  {/* Custo e acao */}
                  <div className="mt-4 border-t border-white/[0.07] pt-3">
                    {selectedInfo.state !== 'maxed' && (
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-zinc-500">
                          Custo do proximo nivel
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#e7c188]">
                          <Clock className="h-3.5 w-3.5" />
                          {selectedInfo.cost} {selectedInfo.cost === 1 ? 'ponto' : 'pontos'}
                        </span>
                      </div>
                    )}
                    <HoldToUnlockButton
                      disabled={Boolean(selectedInfo.reason) || Boolean(data?.character.isNpc)}
                      busy={unlockingId === selectedNode.id}
                      label={
                        selectedInfo.rank === 0
                          ? 'Segurar para desbloquear'
                          : 'Segurar para evoluir'
                      }
                      onComplete={() => void handleUnlock()}
                    />
                    {selectedInfo.reason ? (
                      <p className="mt-2 text-center text-[11px] font-medium text-zinc-400">
                        {selectedInfo.reason}
                      </p>
                    ) : (
                      <p className="mt-2 text-center text-[11px] text-zinc-500">
                        Saldo atual: {selectedInfo.points}{' '}
                        {selectedInfo.points === 1 ? 'ponto' : 'pontos'}
                      </p>
                    )}
                  </div>
                </motion.aside>
              </>
            )}
          </AnimatePresence>
        </div>
      </PageTransition>
    </div>
  );
};
