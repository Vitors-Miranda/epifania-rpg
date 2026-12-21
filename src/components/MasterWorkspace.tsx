import React from 'react';
import {
  ArrowLeft,
  Crown,
  Database,
  Gift,
  Map as MapIcon,
  Users,
} from 'lucide-react';
import { SendGrantModal, type GrantTarget } from './SendGrantModal';
import type { EquipmentItem } from '../types/character';
import type { SendGrantRequest } from '../types/campaign';

export type MasterSection = 'characters' | 'map';

interface MasterWorkspaceProps {
  campaignName: string;
  campaignCode: string;
  section: MasterSection;
  onSectionChange: (section: MasterSection) => void;
  onReturnToLobby: () => void;
  /** Quantidade de investigadores da campanha (badge da aba Personagens). */
  charactersCount: number;
  /** Quantidade de NPCs da campanha (badge secundário). */
  npcsCount?: number;
  apiError: string | null;
  /** Investigadores jogáveis que podem receber recompensas. */
  grantTargets?: GrantTarget[];
  catalogItems?: EquipmentItem[];
  /** Pendências ainda abertas (badge do botão Enviar Recompensa). */
  pendingGrantsCount?: number;
  onSendGrants?: (body: SendGrantRequest) => Promise<void>;
  children: React.ReactNode;
}

/**
 * Menu principal do Mestre: duas seções principais — Personagens e Mapa Tático.
 * A troca de seção é só de exibição: o estado do mapa (useMapEngine), dos
 * personagens e das anotações vive no App/backend (campaign_id), então
 * alternar entre as seções não perde nada da sessão.
 */
export const MasterWorkspace: React.FC<MasterWorkspaceProps> = ({
  campaignName,
  campaignCode,
  section,
  onSectionChange,
  onReturnToLobby,
  charactersCount,
  npcsCount,
  apiError,
  grantTargets = [],
  catalogItems = [],
  pendingGrantsCount = 0,
  onSendGrants,
  children,
}) => {
  const [grantModalOpen, setGrantModalOpen] = React.useState(false);
  const [grantSubmitting, setGrantSubmitting] = React.useState(false);
  const [grantError, setGrantError] = React.useState<string | null>(null);

  const handleSubmitGrants = async (body: SendGrantRequest) => {
    if (!onSendGrants) return;
    setGrantSubmitting(true);
    setGrantError(null);
    try {
      await onSendGrants(body);
      setGrantModalOpen(false);
    } catch (err) {
      setGrantError(
        err instanceof Error ? err.message : 'Falha ao enviar recompensa.'
      );
    } finally {
      setGrantSubmitting(false);
    }
  };

  const navButton = (
    id: MasterSection,
    label: string,
    icon: React.ReactNode,
    badge?: number
  ) => {
    const active = section === id;
    return (
      <button
        type="button"
        role="tab"
        aria-selected={active}
        onClick={() => onSectionChange(id)}
        className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
          active
            ? 'border-brass-400 bg-brass-500 text-argus-950 shadow-sm'
            : 'border-white/15 bg-white/5 text-parchment-100 hover:border-brass-400/60 hover:bg-white/10'
        }`}
      >
        {icon}
        <span>{label}</span>
        {typeof badge === 'number' && (
          <span
            className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold ${
              active
                ? 'bg-argus-950/15 text-argus-950'
                : 'bg-white/10 text-parchment-100'
            }`}
          >
            {badge}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-parchment-100 text-stone-900">
      <header className="shrink-0 border-b border-argus-800 bg-argus-900 text-parchment-50">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-brass-400/40 bg-argus-800 text-brass-400">
              <Crown className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-brass-400">
                Mesa do Mestre {campaignCode ? `• ${campaignCode}` : ''}
              </p>
              <h1 className="truncate font-editorial text-lg font-semibold text-white">
                {campaignName}
              </h1>
            </div>
          </div>

          <nav
            role="tablist"
            aria-label="Seções do Mestre"
            className="flex items-center gap-2"
          >
            {navButton(
              'characters',
              'Personagens',
              <Users className="h-4 w-4" />,
              charactersCount
            )}
            {navButton('map', 'Mapa Tático', <MapIcon className="h-4 w-4" />)}
          </nav>

          <div className="flex items-center gap-2.5">
            <span
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] font-medium sm:inline-flex ${
                apiError
                  ? 'border-amber-400/50 bg-amber-500/10 text-amber-200'
                  : 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200'
              }`}
            >
              <Database className="h-3 w-3" />
              {apiError ? 'PostgreSQL offline' : 'PostgreSQL conectado'}
              {typeof npcsCount === 'number' && npcsCount > 0
                ? ` • ${npcsCount} NPC${npcsCount > 1 ? 's' : ''}`
                : ''}
            </span>
            {onSendGrants && (
              <button
                type="button"
                onClick={() => {
                  setGrantError(null);
                  setGrantModalOpen(true);
                }}
                className="relative inline-flex items-center gap-1.5 rounded-xl border border-brass-400/60 bg-brass-500/15 px-3 py-1.5 text-xs font-semibold text-brass-200 transition hover:bg-brass-500/25"
              >
                <Gift className="h-3.5 w-3.5" />
                Enviar Recompensa
                {pendingGrantsCount > 0 && (
                  <span className="rounded-full bg-brass-500 px-1.5 py-0.5 font-mono text-[10px] font-bold text-argus-950">
                    {pendingGrantsCount}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onReturnToLobby}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-3 py-1.5 text-xs font-semibold text-parchment-100 transition hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar ao Lobby
            </button>
          </div>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {children}
      </div>

      {grantModalOpen && (
        <SendGrantModal
          campaignName={campaignName}
          targets={grantTargets}
          catalogItems={catalogItems}
          submitting={grantSubmitting}
          error={grantError}
          onClose={() => {
            if (!grantSubmitting) setGrantModalOpen(false);
          }}
          onSubmit={handleSubmitGrants}
        />
      )}
    </div>
  );
};
