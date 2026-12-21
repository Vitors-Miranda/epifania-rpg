import React, { useEffect, useRef } from 'react';
import {
  BookOpen,
  Check,
  Clock,
  HelpCircle,
  LayoutGrid,
  Loader2,
  MapPin,
  Maximize2,
  Minimize2,
  Save,
  Search,
  User,
} from 'lucide-react';

interface FieldNotebookProps {
  content: string;
  onChange: (content: string) => void;
  onSaveNow: () => void;
  isSaving: boolean;
  isDirty: boolean;
  savedAt: string | null;
  expanded: boolean;
  onToggleExpanded: () => void;
  className?: string;
}

interface QuickInsert {
  label: string;
  snippet: string;
  icon: React.ComponentType<{ className?: string }>;
}

const QUICK_INSERTS: QuickInsert[] = [
  { label: 'Pista', snippet: '• PISTA: ', icon: Search },
  { label: 'Suspeito', snippet: '• SUSPEITO: ', icon: User },
  { label: 'Local', snippet: '• LOCAL: ', icon: MapPin },
  { label: 'Dúvida', snippet: '• DÚVIDA: ', icon: HelpCircle },
];

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function formatClock(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--:--';
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function formatSceneStamp(date: Date): string {
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)} ${pad2(
    date.getHours()
  )}:${pad2(date.getMinutes())}`;
}

/**
 * Caderneta de Campo — bloco rápido de anotações do jogador.
 * O estado e o salvamento automático vivem no App (campanha + sessão);
 * este componente cuida só da caderneta (papel pautado, atalhos e status).
 */
export const FieldNotebook: React.FC<FieldNotebookProps> = ({
  content,
  onChange,
  onSaveNow,
  isSaving,
  isDirty,
  savedAt,
  expanded,
  onToggleExpanded,
  className = '',
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const pendingCaretRef = useRef<number | null>(null);

  // Reposiciona o cursor depois que o React aplica o novo conteúdo
  useEffect(() => {
    const caret = pendingCaretRef.current;
    if (caret === null) return;
    pendingCaretRef.current = null;
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.focus();
    const safeCaret = Math.min(caret, textarea.value.length);
    textarea.setSelectionRange(safeCaret, safeCaret);
  }, [content]);

  const applyChange = (next: string, caret: number) => {
    pendingCaretRef.current = caret;
    onChange(next);
  };

  const insertSnippet = (snippet: string) => {
    const textarea = textareaRef.current;
    const value = content;
    // Sem foco no texto, o atalho insere no fim (evita cair no início da nota)
    const focused = Boolean(textarea && document.activeElement === textarea);
    const start = focused && textarea ? textarea.selectionStart : value.length;
    const end = focused && textarea ? textarea.selectionEnd : value.length;
    const before = value.slice(0, start);
    const needsNewline = before.length > 0 && !before.endsWith('\n');
    const inserted = `${needsNewline ? '\n' : ''}${snippet}`;
    applyChange(before + inserted + value.slice(end), (before + inserted).length);
  };

  const appendSceneStamp = () => {
    const stamp = `— [Cena • ${formatSceneStamp(new Date())}]`;
    let separator = '';
    if (content.length > 0) {
      if (content.endsWith('\n\n')) separator = '';
      else if (content.endsWith('\n')) separator = '\n';
      else separator = '\n\n';
    }
    const next = `${content}${separator}${stamp}\n`;
    applyChange(next, next.length);
  };

  // Enter em linha de lista ("• " ou "- ") continua a lista na linha seguinte
  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key !== 'Enter' ||
      event.shiftKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    ) {
      return;
    }
    const textarea = event.currentTarget;
    const start = textarea.selectionStart;
    if (start !== textarea.selectionEnd) return;

    const value = textarea.value;
    const lineStart = value.lastIndexOf('\n', start - 1) + 1;
    const line = value.slice(lineStart, start);
    const match = /^(\s*)([•\-–])\s/.exec(line);
    if (!match) return;

    event.preventDefault();

    // Linha vazia com apenas o marcador: encerra a lista
    if (line.trim() === match[2]) {
      const next = `${value.slice(0, lineStart)}\n${value.slice(start)}`;
      applyChange(next, start + 1);
      return;
    }

    const marker = `${match[1]}${match[2]} `;
    const inserted = `\n${marker}`;
    const next = `${value.slice(0, start)}${inserted}${value.slice(start)}`;
    applyChange(next, start + inserted.length);
  };

  const savedClock = savedAt ? formatClock(savedAt) : null;

  let statusNode: React.ReactNode;
  if (isSaving) {
    statusNode = (
      <span className="inline-flex items-center gap-1 text-brass-400">
        <Loader2 className="h-3 w-3 animate-spin" />
        Salvando...
      </span>
    );
  } else if (isDirty) {
    statusNode = (
      <span className="inline-flex items-center gap-1 text-amber-200/90">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-300" />
        Editando...
      </span>
    );
  } else if (savedClock) {
    statusNode = (
      <span className="inline-flex items-center gap-1 text-emerald-200/90">
        <Check className="h-3 w-3" />
        Salvo às {savedClock}
      </span>
    );
  } else {
    statusNode = (
      <span className="inline-flex items-center gap-1 text-parchment-200/55">
        <Clock className="h-3 w-3" />
        Nenhuma anotação salva
      </span>
    );
  }

  return (
    <section
      aria-label="Caderneta de Campo"
      className={`overflow-hidden rounded-xl border border-[#d7c5a0] bg-[#faf6ee] shadow-[0_1px_0_rgba(255,255,255,0.7)_inset,0_2px_10px_rgba(60,42,16,0.10)] ${className}`}
    >
      {/* Cabeçalho verde-argus */}
      <div className="bg-argus-900 text-parchment-50">
        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-brass-500/40 bg-argus-800 text-brass-400">
              <BookOpen className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <h3 className="truncate font-editorial text-sm font-semibold leading-tight text-parchment-50">
                Caderneta de Campo
              </h3>
              <p className="truncate font-mono text-[8px] uppercase tracking-[0.18em] text-brass-400/80">
                Agência Argus • Registro de campo
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleExpanded}
            aria-pressed={expanded}
            title={expanded ? 'Minimizar caderneta' : 'Expandir caderneta'}
            aria-label={expanded ? 'Minimizar caderneta' : 'Expandir caderneta'}
            className="shrink-0 rounded-md p-1 text-parchment-200 transition hover:bg-argus-800 hover:text-brass-400"
          >
            {expanded ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-brass-500/20 px-3 py-1.5">
          <span className="inline-flex min-w-0 items-center gap-1 font-mono text-[9px] font-semibold">
            {statusNode}
          </span>

          <button
            type="button"
            disabled
            aria-disabled="true"
            title="Quadro de Evidências (em breve)"
            className="inline-flex shrink-0 cursor-not-allowed items-center gap-1 rounded-md border border-brass-500/25 bg-argus-800/50 px-1.5 py-0.5 font-mono text-[8px] font-semibold text-parchment-200/50"
          >
            <LayoutGrid className="h-2.5 w-2.5" />
            Quadro de Evidências (em breve)
          </button>
        </div>
      </div>

      {/* Atalhos de inserção rápida */}
      <div className="space-y-1.5 border-b border-[#e3d5b5] bg-[#f3ead6]/80 px-2.5 py-1.5">
        <div className="flex flex-wrap items-center gap-1">
          {QUICK_INSERTS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => insertSnippet(item.snippet)}
                title={`Inserir cabeçalho de ${item.label.toLowerCase()} no cursor`}
                className="inline-flex items-center gap-1 rounded-full border border-argus-800/20 bg-white/75 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wide text-argus-900 transition hover:border-brass-500/70 hover:bg-brass-100"
              >
                <Icon className="h-3 w-3 text-brass-600" />
                + {item.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={appendSceneStamp}
          title="Carimbar data e hora atuais no final da nota"
          className="flex w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-brass-500/60 bg-argus-900 px-2 py-1 font-mono text-[9px] font-semibold uppercase tracking-wide text-brass-400 transition hover:border-brass-400 hover:bg-argus-800"
        >
          <Clock className="h-3 w-3" />
          Carimbo de cena — data e hora no fim da nota
        </button>
      </div>

      {/* Papel pautado com margem sépia */}
      <div className="relative bg-[#faf6ee]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-7 z-10 w-px bg-[#b9553f]/45"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-[30px] z-10 w-px bg-[#b9553f]/20"
        />
        <textarea
          ref={textareaRef}
          value={content}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={expanded ? 17 : 8}
          spellCheck={false}
          aria-label="Texto da caderneta de campo"
          placeholder={
            'Anote pistas, nomes de suspeitos, códigos e impressões da cena...\n\nUse • ou - para listas. Os atalhos acima inserem cabeçalhos prontos.'
          }
          className="relative block w-full resize-none bg-transparent px-3 py-2 pl-10 font-mono text-[13px] leading-7 text-stone-800 outline-none placeholder:text-stone-400/80 focus:bg-[#fffdf7]/60"
          style={{
            backgroundImage:
              'repeating-linear-gradient(to bottom, transparent 0px, transparent 27px, rgba(122, 92, 42, 0.17) 27px, rgba(122, 92, 42, 0.17) 28px)',
            backgroundSize: '100% 28px',
            backgroundPosition: '0 8px',
            backgroundAttachment: 'local',
          }}
        />
      </div>

      {/* Rodapé com fallback manual */}
      <div className="flex items-center justify-between gap-2 border-t border-[#e3d5b5] bg-[#f3ead6]/70 px-2.5 py-1.5">
        <span className="min-w-0 truncate font-mono text-[9px] text-stone-500">
          Salvamento automático • {content.length} caracteres
        </span>
        <button
          type="button"
          onClick={onSaveNow}
          disabled={isSaving}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#132a21] px-2.5 py-1 font-mono text-[10px] font-semibold text-parchment-50 shadow-sm transition hover:bg-argus-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSaving ? (
            <Loader2 className="h-3 w-3 animate-spin text-brass-400" />
          ) : (
            <Save className="h-3 w-3 text-brass-400" />
          )}
          Salvar
        </button>
      </div>
    </section>
  );
};
