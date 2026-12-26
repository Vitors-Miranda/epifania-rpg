import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  TABLE_HEALTH_URL,
  TABLE_PING_INTERVAL_MS,
  TABLE_PING_OFFLINE_INTERVAL_MS,
  TABLE_PING_TIMEOUT_MS,
} from './env';

export type TableStatus = 'checking' | 'online' | 'offline';

interface TableConnectionContextValue {
  status: TableStatus;
  retry: () => void;
  lastCheckedAt: number | null;
}

const TableConnectionContext = createContext<TableConnectionContextValue>({
  status: 'checking',
  retry: () => {},
  lastCheckedAt: null,
});

/**
 * Verifica a disponibilidade da Mesa ao Vivo (backend + Tunnel).
 * Usa intervalo maior quando offline e pausa em aba oculta para evitar
 * retries agressivos. Falha em silêncio.
 */
export function TableConnectionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [status, setStatus] = useState<TableStatus>('checking');
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);
  const inFlightRef = useRef(false);
  const aliveRef = useRef(true);
  const timerRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const check = useCallback(async (manual = false) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    if (manual) setStatus('checking');

    const controller = new AbortController();
    const timer = window.setTimeout(
      () => controller.abort(),
      TABLE_PING_TIMEOUT_MS
    );
    let next: TableStatus = 'offline';
    try {
      const response = await fetch(TABLE_HEALTH_URL, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });
      next = response.ok ? 'online' : 'offline';
    } catch {
      next = 'offline';
    } finally {
      window.clearTimeout(timer);
      inFlightRef.current = false;
    }
    if (!aliveRef.current) return;
    setStatus(next);
    setLastCheckedAt(Date.now());
    return next;
  }, []);

  const schedule = useCallback(
    (delay: number) => {
      clearTimer();
      timerRef.current = window.setTimeout(async () => {
        timerRef.current = null;
        if (!aliveRef.current) return;
        if (
          typeof document !== 'undefined' &&
          document.visibilityState === 'hidden'
        ) {
          schedule(delay);
          return;
        }
        const next = await check(false);
        if (!aliveRef.current) return;
        schedule(
          next === 'online'
            ? TABLE_PING_INTERVAL_MS
            : TABLE_PING_OFFLINE_INTERVAL_MS
        );
      }, delay);
    },
    [check, clearTimer]
  );

  useEffect(() => {
    aliveRef.current = true;
    void (async () => {
      const next = await check(false);
      if (!aliveRef.current) return;
      schedule(
        next === 'online'
          ? TABLE_PING_INTERVAL_MS
          : TABLE_PING_OFFLINE_INTERVAL_MS
      );
    })();
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void check(false);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      aliveRef.current = false;
      clearTimer();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [check, clearTimer, schedule]);

  const retry = useCallback(() => {
    clearTimer();
    void check(true).then((next) => {
      if (!aliveRef.current) return;
      schedule(
        next === 'online'
          ? TABLE_PING_INTERVAL_MS
          : TABLE_PING_OFFLINE_INTERVAL_MS
      );
    });
  }, [check, clearTimer, schedule]);

  const value = useMemo<TableConnectionContextValue>(
    () => ({ status, retry, lastCheckedAt }),
    [status, retry, lastCheckedAt]
  );

  return (
    <TableConnectionContext.Provider value={value}>
      {children}
    </TableConnectionContext.Provider>
  );
}

export function useTableStatus(): TableConnectionContextValue {
  return useContext(TableConnectionContext);
}
