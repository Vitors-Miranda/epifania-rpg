import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check } from 'lucide-react';

interface PointCounterProps {
  label: string;
  used: number;
  total: number;
  /** 'balance' = sobra permitida (ex.: atributos exigem zerar); 'cap' = teto máximo. */
  mode?: 'balance' | 'cap';
  hint?: string;
  className?: string;
}

/**
 * Bloco tabular de contador de pontos: usado/total, restante e barra.
 * Micro-pulso discreto quando o valor muda e feedback visual ao zerar o
 * orçamento ou estourar o limite.
 */
export const PointCounter: React.FC<PointCounterProps> = React.memo(function PointCounter({
  label,
  used,
  total,
  mode = 'balance',
  hint,
  className = '',
}) {
  const remaining = total - used;
  const exceeded = remaining < 0;
  const complete = mode === 'balance' ? remaining === 0 : used > 0 && !exceeded;
  const percent = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0;

  const [pulse, setPulse] = useState(false);
  const prevUsedRef = useRef(used);
  useEffect(() => {
    if (prevUsedRef.current === used) return;
    prevUsedRef.current = used;
    setPulse(true);
    const timer = window.setTimeout(() => setPulse(false), 260);
    return () => window.clearTimeout(timer);
  }, [used]);

  const stateClasses = exceeded
    ? 'border-rose-500/40 bg-rose-950/25'
    : complete
      ? 'border-emerald-500/30 bg-emerald-950/20'
      : 'border-white/[0.07] bg-white/[0.025]';

  const valueClasses = exceeded
    ? 'text-rose-300'
    : complete
      ? 'text-emerald-300'
      : 'text-brass-300';

  const barClasses = exceeded
    ? 'bg-rose-500'
    : complete
      ? 'bg-emerald-400'
      : 'bg-brass-400';

  return (
    <div
      className={`rounded-xl border px-3 py-2.5 transition ${stateClasses} ${className}`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
          {label}
        </span>
        <span
          className={`inline-flex items-center gap-1 font-mono text-sm font-bold tabular-nums ${valueClasses} ${
            pulse ? 'epi-pulse' : ''
          }`}
        >
          {exceeded ? (
            <AlertTriangle className="h-3.5 w-3.5" />
          ) : complete ? (
            <Check className="h-3.5 w-3.5" />
          ) : null}
          {used}/{total}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barClasses}`}
          style={{ width: `${Math.min(100, percent)}%` }}
        />
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px]">
        <span
          className={`font-mono tabular-nums ${
            exceeded ? 'text-rose-300' : complete ? 'text-emerald-300/90' : 'text-zinc-500'
          }`}
        >
          {exceeded
            ? `Excedeu ${Math.abs(remaining)} pts`
            : complete
              ? mode === 'balance'
                ? 'Orçamento completo'
                : 'Dentro do limite'
              : mode === 'balance'
                ? `Restam ${remaining} ${remaining === 1 ? 'ponto' : 'pontos'}`
                : `${remaining} ${remaining === 1 ? 'vaga' : 'vagas'}`}
        </span>
        {hint && <span className="truncate text-zinc-600">{hint}</span>}
      </div>
    </div>
  );
});
