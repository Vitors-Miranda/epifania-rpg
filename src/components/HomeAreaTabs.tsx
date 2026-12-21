import React from 'react';
import { TrainFront, Users } from 'lucide-react';

export type HomeArea = 'campaigns' | 'catalog';

interface HomeAreaTabsProps {
  area: HomeArea;
  onChange: (area: HomeArea) => void;
}

/** Abas principais do menu inicial: Campanhas (padrão) e Personagens. */
export const HomeAreaTabs: React.FC<HomeAreaTabsProps> = ({ area, onChange }) => {
  return (
    <nav
      aria-label="Áreas do menu inicial"
      className="inline-flex items-center gap-1 rounded-xl border border-parchment-300 bg-parchment-50 p-1"
    >
      <button
        type="button"
        onClick={() => onChange('campaigns')}
        aria-current={area === 'campaigns' ? 'page' : undefined}
        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
          area === 'campaigns'
            ? 'bg-argus-900 text-parchment-50 shadow-sm'
            : 'text-stone-600 hover:bg-parchment-200/70 hover:text-stone-900'
        }`}
      >
        <TrainFront
          className={`h-3.5 w-3.5 ${area === 'campaigns' ? 'text-brass-400' : 'text-stone-400'}`}
        />
        Campanhas
      </button>
      <button
        type="button"
        onClick={() => onChange('catalog')}
        aria-current={area === 'catalog' ? 'page' : undefined}
        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
          area === 'catalog'
            ? 'bg-argus-900 text-parchment-50 shadow-sm'
            : 'text-stone-600 hover:bg-parchment-200/70 hover:text-stone-900'
        }`}
      >
        <Users
          className={`h-3.5 w-3.5 ${area === 'catalog' ? 'text-brass-400' : 'text-stone-400'}`}
        />
        Personagens
      </button>
    </nav>
  );
};
