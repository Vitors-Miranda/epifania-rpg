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
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-stone-950/60 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="gm-access-modal-title"
        className="w-full max-w-md overflow-hidden rounded-2xl border border-brass-500/40 bg-parchment-50 text-stone-900 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 bg-argus-900 px-5 py-4 text-parchment-50">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-brass-400/40 bg-argus-800 text-brass-400">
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
            className="shrink-0 rounded-lg p-1 text-parchment-200 transition hover:bg-argus-800 hover:text-white disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="space-y-4 px-5 py-5">
            <p className="text-xs leading-relaxed text-stone-600">
              Informe a chave da campanha{' '}
              <strong className="text-stone-900">{campaignName}</strong>. Uma
              chave válida encerra qualquer sessão de Mestre anterior e libera
              as ferramentas do Mestre neste dispositivo.
            </p>

            <div>
              <label
                htmlFor="gm-access-pass"
                className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500"
              >
                Chave do Mestre
              </label>
              <div className="relative mt-1.5">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  ref={inputRef}
                  id="gm-access-pass"
                  type="password"
                  value={pass}
                  onChange={(event) => setPass(event.target.value)}
                  placeholder="Digite a chave"
                  autoComplete="off"
                  className="w-full rounded-xl border border-parchment-300 bg-white py-2.5 pl-9 pr-3.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-argus-700 focus:outline-none focus:ring-2 focus:ring-argus-700/15"
                />
              </div>
              <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-stone-500">
                <ShieldCheck className="h-3.5 w-3.5 text-argus-700" />
                Novas campanhas usam a chave padrão{' '}
                <code className="rounded bg-parchment-200 px-1 font-mono text-[10px] text-stone-700">
                  Mestre
                </code>{' '}
                até ser alterada.
              </p>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-800">
                {error}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-parchment-200 bg-parchment-100/50 px-5 py-3.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-parchment-300 bg-white px-4 py-2 text-xs font-semibold text-stone-700 transition hover:bg-parchment-100 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-argus-900 px-5 py-2 text-xs font-semibold text-parchment-50 shadow-sm transition hover:bg-argus-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-brass-400" />
                  Validando...
                </>
              ) : (
                <>
                  <Crown className="h-4 w-4 text-brass-400" />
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
