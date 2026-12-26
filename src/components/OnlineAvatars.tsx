import React, { useEffect, useRef, useState } from 'react';
import {
  fetchCampaignPresence,
  sendCampaignPresence,
  type CampaignPresenceEntry,
} from '../services/api';
import { getInitials } from '../utils/yzeCalculations';
import { useHudSound } from '../sound/SoundProvider';

interface OnlineAvatarsProps {
  campaignId: string;
  /** Intervalo do heartbeat leve de presença (ms). */
  intervalMs?: number;
  className?: string;
}

/**
 * Fila discreta de avatares dos investigadores da campanha.
 * Heartbeat leve (POST /presence) a cada ~25s e leitura de quem está online.
 */
export const OnlineAvatars: React.FC<OnlineAvatarsProps> = ({
  campaignId,
  intervalMs = 25_000,
  className = '',
}) => {
  const [entries, setEntries] = useState<CampaignPresenceEntry[]>([]);
  const { play } = useHudSound();
  const prevOnlineRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!campaignId) return;
    let cancelled = false;
    prevOnlineRef.current = null;
    const load = async () => {
      try {
        const list = await fetchCampaignPresence(campaignId);
        if (cancelled) return;
        setEntries(list);
        // playerJoin: outro jogador entrou (ignora mount e a própria entrada).
        const onlineOthers = new Set(
          list
            .filter((entry) => entry.online && !entry.isMe)
            .map((entry) => entry.memberId)
        );
        const prev = prevOnlineRef.current;
        if (prev) {
          let joined = false;
          onlineOthers.forEach((id) => {
            if (!prev.has(id)) joined = true;
          });
          if (joined) play('playerJoin');
        }
        prevOnlineRef.current = onlineOthers;
      } catch {
        // silencioso
      }
    };
    const beat = async () => {
      await sendCampaignPresence(campaignId);
      await load();
    };
    void beat();
    // Pausa o polling quando a aba esta oculta para economizar CPU/rede.
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      void beat();
    }, intervalMs);
    const onVisibility = () => {
      if (!document.hidden) void beat();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [campaignId, intervalMs, play]);

  if (entries.length === 0) return null;
  const onlineCount = entries.filter((e) => e.online).length;

  return (
    <div
      className={`pointer-events-auto flex items-center gap-1.5 rounded-full border border-white/10 bg-zinc-900/85 px-2 py-1 shadow-lg backdrop-blur-md ${className}`}
      onMouseDown={(e) => e.stopPropagation()}
      aria-label={`Investigadores na campanha: ${onlineCount} online de ${entries.length}`}
    >
      <div className="flex -space-x-1.5">
        {entries.map((entry) => (
          <div
            key={entry.memberId}
            title={`${entry.name}${entry.online ? ' • online' : ' • offline'}`}
            className="relative h-6 w-6 shrink-0"
          >
            {entry.portraitUrl ? (
              <img
                src={entry.portraitUrl}
                alt={entry.name}
                className={`h-6 w-6 rounded-full border border-white/25 object-cover ${
                  entry.online ? '' : 'opacity-45 grayscale'
                } ${entry.portraitFilter === 'bw' ? 'grayscale' : 'sepia-[0.5]'}`}
              />
            ) : (
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full border border-white/20 bg-argus-800 font-editorial text-[9px] font-bold text-brass-300 ${
                  entry.online ? '' : 'opacity-45'
                }`}
              >
                {getInitials(
                  entry.name.split(' ')[0] ?? '',
                  entry.name.split(' ').slice(1).join(' ')
                )}
              </span>
            )}
            <span
              aria-hidden
              className={`absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-zinc-900 ${
                entry.online ? 'bg-emerald-400' : 'bg-zinc-600'
              }`}
            />
          </div>
        ))}
      </div>
      <span className="pr-1 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
        {onlineCount} online
      </span>
    </div>
  );
};
