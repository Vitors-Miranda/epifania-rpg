import React, { useEffect, useRef, useState } from 'react';
import { Crown, KeyRound, Loader2, ShieldCheck, X } from 'lucide-react';

interface GmAccessModalProps {
  campaignName: string;
  onClose: () => void;
  onConfirm: (pass: string) => Promise<void>;
}

/**
 * Modal "Entrar como Mestre": pede a chave/PIN da campanha.
 * A validação acontece no backend, que emite um novo gm_token e sobrescreve
 * qualquer sessão de Mestre anterior.
 */
export const GmAccessModal: React.FC<GmAccessModalProps> = ({
  campaignName,
  onClose,
  onConfirm,
}) => {
  const [pass, setPass] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, submitting]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    if (!pass.trim()) {
      setError('Digite a chave do Mestre.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onConfirm(pass);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível validar a chave.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="gm-access-modal-title"
        className="w-full max-w-md overflow-hidden rounded-2xl border border-brass-500/30 bg-[#0d1210] text-zinc-100 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.07] bg-gradient-to-r from-argus-900 to-[#0d1210] px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-brass-400/30 bg-argus-800 text-brass-400">
              <Crown className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-brass-400">
                Recuperação do Mestre
              </p>
              <h2
                id="gm-access-modal-title"
                className="font-editorial text-xl font-semibold leading-tight text-white"
              >
                Entrar como Mestre
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Fechar"
            title="Fechar"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="space-y-4 px-5 py-5">
            <p className="text-xs leading-relaxed text-zinc-400">
              Informe a chave da campanha{' '}
              <strong className="text-zinc-100">{campaignName}</strong>. Uma
              chave válida encerra qualquer sessão de Mestre anterior e libera
              as ferramentas do Mestre neste dispositivo.
            </p>

            <div>
              <label
                htmlFor="gm-access-pass"
                className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500"
              >
                Chave do Mestre
              </label>
              <div className="relative mt-1.5">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  ref={inputRef}
                  id="gm-access-pass"
                  type="password"
                  value={pass}
                  onChange={(event) => setPass(event.target.value)}
                  placeholder="Digite a chave"
                  autoComplete="off"
                  className="w-full rounded-xl border border-white/10 bg-black/40 py-2.5 pl-9 pr-3.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-brass-400/70 focus:outline-none focus:ring-2 focus:ring-brass-400/15"
                />
              </div>
              <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-zinc-500">
                <ShieldCheck className="h-3.5 w-3.5 text-brass-400/80" />
                Novas campanhas usam a chave padrão{' '}
                <code className="rounded bg-white/[0.06] px-1 font-mono text-[10px] text-zinc-200">
                  Mestre
                </code>{' '}
                até ser alterada.
              </p>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-950/40 px-3.5 py-2 text-xs font-medium text-rose-200">
                {error}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-white/[0.07] bg-black/20 px-5 py-3.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2 text-xs font-semibold text-zinc-300 transition hover:bg-white/[0.07] disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-brass-500 px-5 py-2 text-xs font-bold text-argus-950 shadow-sm transition hover:bg-brass-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Validando...
                </>
              ) : (
                <>
                  <Crown className="h-4 w-4" />
                  Entrar como Mestre
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
