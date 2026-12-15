import React from 'react';
import { Dices, TrainFront } from 'lucide-react';
import { campaignConfig } from '../config/campaignConfig';

interface TopNavbarProps {
  usedPoints: number;
  totalPoints: number;
}

export const TopNavbar: React.FC<TopNavbarProps> = ({
  usedPoints,
  totalPoints,
}) => {
  const remaining = totalPoints - usedPoints;

  return (
    <header className="sticky top-0 z-30 border-b border-parchment-300 bg-parchment-50/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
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
            </div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-stone-500">
              Year Zero Engine • d6 Pool • {campaignConfig.ERA}
            </p>
          </div>
        </div>

        {/* Indicadores essenciais: Teto e Pontos de Atributos */}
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

        {/* Badge da Campanha */}
        <div className="flex items-center">
          <div className="hidden items-center gap-2 rounded-full border border-parchment-300 bg-white/80 px-3 py-1 text-xs text-stone-600 shadow-sm md:flex">
            <span className="h-2 w-2 rounded-full bg-argus-600" />
            <span>
              Campanha:{' '}
              <strong className="font-medium text-stone-800">
                {campaignConfig.CAMPAIGN_TITLE}
              </strong>
            </span>
          </div>
        </div>
      </div>
    </header>
  );
};
