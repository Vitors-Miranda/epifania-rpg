import React from 'react';
import { ArrowLeft, Crown, Dices, TrainFront, Users } from 'lucide-react';
import { campaignConfig } from '../config/campaignConfig';
import type { CampaignRole } from '../types/campaign';

interface TopNavbarProps {
  usedPoints: number;
  totalPoints: number;
  campaignName?: string;
  campaignCode?: string;
  role?: CampaignRole | null;
  onReturnToLobby?: () => void;
  onSwitchInvestigator?: () => void;
}

export const TopNavbar: React.FC<TopNavbarProps> = ({
  usedPoints,
  totalPoints,
  campaignName,
  campaignCode,
  role,
  onReturnToLobby,
  onSwitchInvestigator,
}) => {
  const remaining = totalPoints - usedPoints;

  return (
    <header className="z-30 shrink-0 border-b border-parchment-300 bg-parchment-50/95 backdrop-blur-sm">
      <div className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        {/* Identidade do Sistema / Cenário */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-argus-900 text-parchment-50 shadow-sm">
            <TrainFront className="h-4 w-4 text-brass-400" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-editorial text-base font-semibold tracking-tight text-stone-900 sm:text-lg">
                {campaignConfig.SETTING_NAME}
              </span>
              <span className="hidden rounded-full border border-parchment-300 bg-parchment-100 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-600 sm:inline-block">
                {campaignConfig.ERA}
              </span>
              {role && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                    role === 'MASTER'
                      ? 'bg-argus-900 text-brass-300'
                      : 'bg-emerald-100 text-emerald-900'
                  }`}
                >
                  {role === 'MASTER' ? (
                    <Crown className="h-3 w-3" />
                  ) : (
                    <Users className="h-3 w-3" />
                  )}
                  {role === 'MASTER' ? 'Mestre' : 'Jogador'}
                </span>
              )}
            </div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-stone-500">
              Year Zero Engine • d6 Pool • {campaignConfig.ERA}
            </p>
          </div>
        </div>

        {/* Indicadores essenciais: Teto e Pontos de Atributos (visível para Mestre) */}
        {role !== 'PLAYER' && (
          <div className="hidden items-center gap-2 xl:flex">
            <div className="flex items-center gap-1.5 rounded-full border border-parchment-300 bg-parchment-100/80 px-3 py-1 text-xs text-stone-700">
              <Dices className="h-3.5 w-3.5 text-argus-700" />
              <span className="text-stone-500">Teto:</span>
              <span className="font-mono font-semibold text-stone-900">
                Máx. {campaignConfig.MAX_DICE_POOL_CAP}d6
              </span>
            </div>

            <div className="flex items-center gap-1.5 rounded-full border border-parchment-300 bg-parchment-100/80 px-3 py-1 text-xs text-stone-700">
              <span className="text-stone-500">Atributos:</span>
              <span className="font-mono font-semibold text-stone-900">
                {usedPoints}/{totalPoints} pts
              </span>
              <span className="font-mono text-[11px] text-argus-700">
                ({remaining} rest.)
              </span>
            </div>
          </div>
        )}

        {/* Badge da Campanha & Ações Rápidas */}
        <div className="flex items-center gap-2">
          <div className="hidden items-center gap-2 rounded-full border border-parchment-300 bg-white/80 px-3 py-1 text-xs text-stone-600 shadow-sm md:flex">
            <span className="h-2 w-2 rounded-full bg-argus-600" />
            <span>
              Campanha:{' '}
              <strong className="font-medium text-stone-800">
                {campaignName || campaignConfig.CAMPAIGN_TITLE}
              </strong>
              {campaignCode ? (
                <span className="ml-1.5 font-mono text-[10px] font-bold text-brass-700">
                  ({campaignCode})
                </span>
              ) : null}
            </span>
          </div>

          {onSwitchInvestigator && (
            <button
              type="button"
              onClick={onSwitchInvestigator}
              className="rounded-xl border border-parchment-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-700 transition hover:bg-parchment-100"
            >
              Trocar Investigador
            </button>
          )}

          {onReturnToLobby && (
            <button
              type="button"
              onClick={onReturnToLobby}
              className="inline-flex items-center gap-1 rounded-xl border border-parchment-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-700 transition hover:bg-parchment-100"
            >
              <ArrowLeft className="h-3 w-3" />
              Lobby
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
