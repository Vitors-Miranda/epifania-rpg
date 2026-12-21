import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileLock2,
  KeyRound,
  Loader2,
  RefreshCw,
  Users,
} from 'lucide-react';
import {
  changeGmPass,
  fetchGmSecretNote,
  saveGmSecretNote,
} from '../services/api';

interface GmTablesTabProps {
  campaignId: string;
  campaignName?: string;
  /** Incrementado quando o SSE avisa que NPCs/notas do Mestre mudaram. */
  refreshTick?: number;
  onToast: (message: string, tone?: 'info' | 'success') => void;
}

/**
 * Aba exclusiva do Mestre: Anotações Secretas e troca da chave/PIN da
 * campanha. NPCs e criaturas agora são personagens da campanha com a flag
 * `isNpc` (criados pela seção Personagens), não mais uma tabela separada.
 * Tudo é carregado e salvo no backend por campaign_id.
 */
export const GmTablesTab: React.FC<GmTablesTabProps> = ({
  campaignId,
  campaignName,
  refreshTick = 0,
  onToast,
}) => {
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [noteContent, setNoteContent] = useState('');
  const [savedNote, setSavedNote] = useState('');
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [noteSavedAt, setNoteSavedAt] = useState<string | null>(null);
  const skipNoteSaveRef = useRef(true);

  const [passCurrent, setPassCurrent] = useState('');
  const [passNew, setPassNew] = useState('');
  const [passSubmitting, setPassSubmitting] = useState(false);
  const [passFeedback, setPassFeedback] = useState<{
    tone: 'ok' | 'error';
    message: string;
  } | null>(null);

  // Carrega as anotações secretas do backend
  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);
    void fetchGmSecretNote(campaignId)
      .then((note) => {
        if (cancelled) return;
        if (note.content !== savedNote) {
          skipNoteSaveRef.current = true;
          setNoteContent(note.content);
          setSavedNote(note.content);
          setNoteSavedAt(note.updatedAt);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(
          err instanceof Error ? err.message : 'Falha ao carregar dados do Mestre.'
        );
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaignId, refreshTick, reloadKey]);

  // Auto-save das anotações secretas
  useEffect(() => {
    if (isLoading || loadError) return;
    if (skipNoteSaveRef.current) {
      skipNoteSaveRef.current = false;
      return;
    }
    if (noteContent === savedNote) return;

    const timer = window.setTimeout(async () => {
      setIsSavingNote(true);
      try {
        const saved = await saveGmSecretNote(campaignId, noteContent);
        setSavedNote(noteContent);
        setNoteSavedAt(saved.updatedAt);
      } catch (err) {
        onToast(
          err instanceof Error
            ? `Erro ao salvar anotações secretas: ${err.message}`
            : 'Falha ao salvar anotações secretas.',
          'info'
        );
      } finally {
        setIsSavingNote(false);
      }
    }, 900);

    return () => window.clearTimeout(timer);
  }, [campaignId, noteContent, savedNote, isLoading, loadError, onToast]);

  const handleChangePass = async (event: React.FormEvent) => {
    event.preventDefault();
    if (passSubmitting) return;
    setPassFeedback(null);
    if (passNew.trim().length < 3) {
      setPassFeedback({
        tone: 'error',
        message: 'A nova chave precisa ter ao menos 3 caracteres.',
      });
      return;
    }
    setPassSubmitting(true);
    try {
      await changeGmPass(campaignId, passCurrent, passNew.trim());
      setPassCurrent('');
      setPassNew('');
      setPassFeedback({
        tone: 'ok',
        message: 'Chave do Mestre alterada. Use a nova chave nos próximos acessos.',
      });
      onToast('Chave do Mestre atualizada.', 'success');
    } catch (err) {
      setPassFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Falha ao alterar a chave.',
      });
    } finally {
      setPassSubmitting(false);
    }
  };

  const noteDirty = noteContent !== savedNote;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-brass-600">
            Visão do Mestre • {campaignName || 'Campanha'}
          </p>
          <h2 className="mt-1 font-editorial text-2xl font-semibold tracking-tight text-stone-900">
            Mesa do Mestre — Segredos &amp; Chave
          </h2>
          <p className="mt-1 text-xs text-stone-600">
            Anotações secretas e chave da campanha ficam persistidas no servidor
            por campaign_id. NPCs e criaturas agora são criados na seção{' '}
            <strong className="text-stone-800">Personagens</strong>, com a flag
            de não jogável.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-parchment-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-parchment-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Recarregar
        </button>
      </div>

      {loadError && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Anotações secretas */}
        <section className="rounded-2xl border border-parchment-300 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-3 border-b border-parchment-200 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-argus-900 text-brass-400">
                <FileLock2 className="h-4 w-4" />
              </div>
              <div>
                <h3 className="font-editorial text-lg font-semibold text-stone-900">
                  Anotações Secretas do Mestre
                </h3>
                <p className="text-[11px] text-stone-500">
                  Visíveis apenas para o Mestre. Salvamento automático no servidor.
                </p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10px] text-stone-500">
              {isLoading ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin" /> Carregando...
                </>
              ) : isSavingNote ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin" /> Salvando...
                </>
              ) : noteDirty ? (
                'Alterações pendentes...'
              ) : noteSavedAt ? (
                <>
                  <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Salvo
                </>
              ) : (
                'Sem anotações'
              )}
            </span>
          </div>
          <textarea
            value={noteContent}
            onChange={(event) => setNoteContent(event.target.value)}
            disabled={isLoading}
            rows={9}
            placeholder="Planos da sessão, pistas, segredos, destinos de NPCs..."
            className="w-full resize-y rounded-xl border border-parchment-300 bg-parchment-50/60 px-3.5 py-3 text-sm leading-relaxed text-stone-900 placeholder:text-stone-400 focus:border-argus-700 focus:bg-white focus:outline-none disabled:opacity-60"
          />
        </section>

        {/* Chave do Mestre */}
        <section className="rounded-2xl border border-parchment-300 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center gap-2.5 border-b border-parchment-200 pb-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-argus-900 text-brass-400">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-editorial text-lg font-semibold text-stone-900">
                Chave do Mestre (PIN)
              </h3>
              <p className="text-[11px] text-stone-500">
                Usada no botão &quot;Entrar como Mestre&quot;. Fica salva apenas
                como hash no servidor.
              </p>
            </div>
          </div>

          <form onSubmit={handleChangePass} className="space-y-3">
            <label className="block">
              <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                Chave atual (deixe vazio se já estiver autenticado como Mestre)
              </span>
              <input
                type="password"
                value={passCurrent}
                onChange={(event) => setPassCurrent(event.target.value)}
                autoComplete="off"
                placeholder="Chave atual"
                className="mt-1 w-full rounded-lg border border-parchment-300 bg-white px-3 py-2 text-sm focus:border-argus-700 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                Nova chave (mínimo 3 caracteres)
              </span>
              <input
                type="password"
                value={passNew}
                onChange={(event) => setPassNew(event.target.value)}
                autoComplete="off"
                placeholder="Nova chave do Mestre"
                className="mt-1 w-full rounded-lg border border-parchment-300 bg-white px-3 py-2 text-sm focus:border-argus-700 focus:outline-none"
              />
            </label>

            {passFeedback && (
              <div
                className={`rounded-xl border px-3.5 py-2 text-xs font-medium ${
                  passFeedback.tone === 'ok'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                    : 'border-rose-300 bg-rose-50 text-rose-800'
                }`}
              >
                {passFeedback.message}
              </div>
            )}

            <button
              type="submit"
              disabled={passSubmitting}
              className="inline-flex items-center gap-2 rounded-xl bg-argus-900 px-4 py-2 text-xs font-semibold text-parchment-50 shadow-sm transition hover:bg-argus-800 disabled:opacity-50"
            >
              {passSubmitting && <Loader2 className="h-4 w-4 animate-spin text-brass-400" />}
              Alterar chave
            </button>
          </form>

          <div className="mt-4 flex items-start gap-2 rounded-xl border border-argus-700/20 bg-argus-900/[0.04] px-3.5 py-2.5 text-[11px] leading-relaxed text-stone-600">
            <Users className="mt-0.5 h-3.5 w-3.5 shrink-0 text-argus-700" />
            Se a sessão do Mestre ficar presa (outro navegador, servidor
            reiniciado), use &quot;Entrar como Mestre&quot; com a chave: o
            servidor emite um novo token e libera as ferramentas na hora.
          </div>
        </section>
      </div>
    </div>
  );
};
