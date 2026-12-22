import React from 'react';
import { ShieldAlert, UserCheck } from 'lucide-react';

interface NpcSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
}

/**
 * Switch em pílula estilizado para alternar entre Agente Jogável e NPC / Criatura.
 * Deve ser renderizado exclusivamente quando o usuário estiver autenticado como Mestre.
 */
export const NpcSwitch: React.FC<NpcSwitchProps> = ({
  checked,
  onChange,
  className = '',
}) => {
  return (
    <div
      className={`flex items-center justify-between gap-4 rounded-xl border px-4 py-3 transition-colors ${
        checked
          ? 'border-[#d99b38]/45 bg-[#d99b38]/10'
          : 'border-white/10 bg-white/[0.03]'
      } ${className}`}
    >
      <div className="flex min-w-0 items-start gap-3">
        <div
          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
            checked
              ? 'border-[#d99b38]/50 bg-[#d99b38]/20 text-[#e5a93c]'
              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
          }`}
        >
          {checked ? (
            <ShieldAlert className="h-4 w-4" />
          ) : (
            <UserCheck className="h-4 w-4" />
          )}
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-zinc-100">
            {checked ? 'NPC / Criatura' : 'Agente Jogável'}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            {checked
              ? 'Visível apenas no painel do Mestre'
              : 'Disponível para seleção pelos jogadores na campanha'}
          </p>
        </div>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={checked ? 'NPC / Criatura' : 'Agente Jogável'}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border p-0.5 transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d99b38]/60 ${
          checked
            ? 'border-[#e5a93c] bg-[#d99b38]'
            : 'border-white/15 bg-[#1f2b25]'
        }`}
      >
        <span
          className={`inline-block h-5 w-5 rounded-full shadow-md transition-transform duration-200 ${
            checked
              ? 'translate-x-5 bg-[#0b0f0d]'
              : 'translate-x-0 bg-zinc-200'
          }`}
        />
      </button>
    </div>
  );
};
