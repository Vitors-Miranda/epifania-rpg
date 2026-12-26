import React from 'react';
import {
  Activity,
  BookOpen,
  Brain,
  Clock,
  Compass,
  Crosshair,
  Eye,
  Feather,
  Flame,
  Footprints,
  Key,
  MapPin,
  Moon,
  Radio,
  Search,
  Shield,
  Skull,
  Sparkles,
  Star,
  Sword,
  UserRound,
  Wrench,
  Zap,
} from 'lucide-react';

export type SkillIconComponent = React.ComponentType<{ className?: string }>;

export const SKILL_ICON_OPTIONS: Array<{
  id: string;
  label: string;
  icon: SkillIconComponent;
}> = [
  { id: 'eye', label: 'Olho', icon: Eye },
  { id: 'flame', label: 'Chama', icon: Flame },
  { id: 'compass', label: 'Bússola', icon: Compass },
  { id: 'feather', label: 'Pena', icon: Feather },
  { id: 'sword', label: 'Espada', icon: Sword },
  { id: 'key', label: 'Chave', icon: Key },
  { id: 'shield', label: 'Escudo', icon: Shield },
  { id: 'book', label: 'Livro', icon: BookOpen },
  { id: 'clock', label: 'Relógio', icon: Clock },
  { id: 'zap', label: 'Raio', icon: Zap },
  { id: 'brain', label: 'Mente', icon: Brain },
  { id: 'sparkles', label: 'Brilho', icon: Sparkles },
  { id: 'search', label: 'Lupa', icon: Search },
  { id: 'moon', label: 'Lua', icon: Moon },
  { id: 'skull', label: 'Caveira', icon: Skull },
  { id: 'star', label: 'Estrela', icon: Star },
  { id: 'map-pin', label: 'Local', icon: MapPin },
  { id: 'footprints', label: 'Pegadas', icon: Footprints },
  { id: 'radio', label: 'Rádio', icon: Radio },
  { id: 'crosshair', label: 'Mira', icon: Crosshair },
  { id: 'user', label: 'Agente', icon: UserRound },
  { id: 'wrench', label: 'Ferramenta', icon: Wrench },
  { id: 'activity', label: 'Pulso', icon: Activity },
];

const ICON_MAP: Record<string, SkillIconComponent> = Object.fromEntries(
  SKILL_ICON_OPTIONS.map((opt) => [opt.id, opt.icon])
);

export function getSkillIcon(name: string | undefined | null): SkillIconComponent {
  if (!name) return Sparkles;
  return ICON_MAP[name] ?? Sparkles;
}

export function branchLabel(branch: string): string {
  const normalized = (branch || '').trim().toLowerCase();
  if (normalized.startsWith('espec')) return 'Especialidades';
  if (normalized.startsWith('don')) return 'Dons';
  if (!branch || !branch.trim()) return 'Geral';
  return branch.trim().charAt(0).toUpperCase() + branch.trim().slice(1);
}

export function branchSlug(branch: string): 'especialidades' | 'dons' | 'outro' {
  const normalized = (branch || '').trim().toLowerCase();
  if (normalized.startsWith('espec')) return 'especialidades';
  if (normalized.startsWith('don')) return 'dons';
  return 'outro';
}

export function branchAccent(branch: string): string {
  const slug = branchSlug(branch);
  if (slug === 'especialidades') return '#d99b38';
  if (slug === 'dons') return '#6fbf9b';
  return '#b9a37a';
}

export function getNodeCost(node: SkillTreeNodeLike, rank: number): number {
  const match = (node.rankDescriptions ?? []).find((r) => r.rank === rank);
  if (match && typeof match.cost === 'number' && match.cost >= 1) return match.cost;
  return Math.max(1, node.defaultCost || 1);
}

interface SkillTreeNodeLike {
  defaultCost: number;
  rankDescriptions?: Array<{ rank: number; cost?: number }>;
}

export function getRankDescription(
  node: SkillTreeNodeLike & { description?: string },
  rank: number
): { title?: string; description: string } {
  const match = (node.rankDescriptions ?? []).find((r) => r.rank === rank) as
    | { rank: number; title?: string; description?: string; cost?: number }
    | undefined;
  if (match && (match.description || match.title)) {
    return {
      title: match.title,
      description: match.description || node.description || '',
    };
  }
  if (rank === 1 && node.description) return { description: node.description };
  return { description: '' };
}

export const SKILL_BRANCH_SUGGESTIONS = ['especialidades', 'dons'];
