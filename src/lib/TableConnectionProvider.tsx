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
 * Falha em silêncio: nunca escreve erros de rede no console.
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
  }, []);

  useEffect(() => {
    aliveRef.current = true;
    void check(false);
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      void check(false);
    }, TABLE_PING_INTERVAL_MS);
    return () => {
      aliveRef.current = false;
      window.clearInterval(timer);
    };
  }, [check]);

  const retry = useCallback(() => {
    void check(true);
  }, [check]);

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
