import React, { useRef, useState } from 'react';
import {
  AlignCenter,
  Clapperboard,
  PanelLeftClose,
  PanelLeftOpen,
  AlignLeft,
  AlignRight,
  CloudFog,
  Eraser,
  Eye,
  EyeOff,
  Grid,
  Hand,
  ImagePlus,
  Layers,
  Magnet,
  Maximize2,
  MousePointer2,
  Paintbrush,
  PanelRight,
  Pencil,
  Ruler,
  Trash2,
  Type,
  Undo2,
  Users,
} from 'lucide-react';
import type {
  DrawConfig,
  FogBrushMode,
  MapTool,
  TextAlign,
  TextToolConfig,
} from './types';

interface ToolbarProps {
  activeTool: MapTool;
  onSelectTool: (tool: MapTool) => void;
  snapToGrid: boolean;
  onToggleSnap: () => void;
  gridSettingsOpen: boolean;
  onToggleGridSettings: () => void;
  fogBrushMode: FogBrushMode;
  fogBrushRadius: number;
  onChangeFogBrushMode: (mode: FogBrushMode) => void;
  onChangeFogBrushRadius: (radius: number) => void;
  onCoverAllFog: () => void;
  onRevealAllFog: () => void;
  drawConfig: DrawConfig;
  freehandCount: number;
  onUpdateDrawConfig: (patch: Partial<DrawConfig>) => void;
  onUndoFreehand: () => void;
  onClearFreehand: () => void;
  textToolConfig: TextToolConfig;
  hasSelectedText: boolean;
  onUpdateTextToolConfig: (patch: Partial<TextToolConfig>) => void;
  onDeleteSelectedText: () => void;
  onResetView: () => void;
  onUploadBackground: (file: File) => void;
  onUploadTokens: (files: File[]) => void;
  scenesOpen?: boolean;
  onToggleScenes?: () => void;
  tokensPanelOpen?: boolean;
  onToggleTokensPanel?: () => void;
}

const TOOL_BUTTONS: Array<{
  id: MapTool;
  label: string;
  shortLabel: string;
  shortcut: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'select', label: 'Seleção / Mover', shortLabel: 'Seleção', shortcut: 'V', icon: MousePointer2 },
  { id: 'pan', label: 'Mãozinha / Câmera', shortLabel: 'Mover', shortcut: 'H', icon: Hand },
  { id: 'ruler', label: 'Régua (Metros)', shortLabel: 'Régua', shortcut: 'R', icon: Ruler },
  { id: 'draw', label: 'Desenho Livre', shortLabel: 'Desenho', shortcut: 'D', icon: Pencil },
  { id: 'text', label: 'Texto no Grid', shortLabel: 'Texto', shortcut: 'T', icon: Type },
  { id: 'fog', label: 'Fog of War', shortLabel: 'Fog', shortcut: 'F', icon: CloudFog },
];

const DRAW_COLOR_PRESETS = [
  '#f59e0b',
  '#ef4444',
  '#10b981',
  '#38bdf8',
  '#ffffff',
];

const DRAW_WIDTH_OPTIONS = [
  { label: 'Fina', value: 3 },
  { label: 'Média', value: 6 },
  { label: 'Grossa', value: 12 },
];

const TEXT_COLOR_PRESETS = ['#fef3c7', '#ffffff', '#fca5a5', '#6ee7b7', '#7dd3fc'];
const TEXT_SIZE_OPTIONS = [14, 18, 24, 32];

export const Toolbar: React.FC<ToolbarProps> = ({
  activeTool,
  onSelectTool,
  snapToGrid,
  onToggleSnap,
  gridSettingsOpen,
  onToggleGridSettings,
  fogBrushMode,
  fogBrushRadius,
  onChangeFogBrushMode,
  onChangeFogBrushRadius,
  onCoverAllFog,
  onRevealAllFog,
  drawConfig,
  freehandCount,
  onUpdateDrawConfig,
  onUndoFreehand,
  onClearFreehand,
  textToolConfig,
  hasSelectedText,
  onUpdateTextToolConfig,
  onDeleteSelectedText,
  onResetView,
  onUploadBackground,
  onUploadTokens,
  scenesOpen = false,
  onToggleScenes,
  tokensPanelOpen = false,
  onToggleTokensPanel,
}) => {
  const bgInputRef = useRef<HTMLInputElement | null>(null);
  const tokensInputRef = useRef<HTMLInputElement | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  if (collapsed) {
    return (
      <div
        className="pointer-events-none select-none"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          title="Mostrar ferramentas do Mestre"
          className="epi-touch pointer-events-auto inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-zinc-900/90 px-3 py-1.5 text-[11px] font-semibold text-zinc-100 shadow-2xl backdrop-blur-md transition hover:bg-zinc-800"
        >
          <PanelLeftOpen className="h-4 w-4 text-amber-400" />
          Ferramentas
        </button>
      </div>
    );
  }

  return (
    <div
      className="pointer-events-none flex max-w-[calc(100vw-24px)] select-none flex-col-reverse items-center gap-1.5"
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Barra Principal (linha de baixo do dock; submenus abrem para cima) */}
      <div className="epi-map-toolbar pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1 rounded-xl border border-white/10 bg-zinc-900/90 p-1 text-zinc-100 shadow-2xl backdrop-blur-md">
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          title="Recolher ferramentas (mapa em tela cheia)"
          aria-label="Recolher ferramentas"
          className="inline-flex items-center rounded-xl p-2 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
        <input
          ref={bgInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onUploadBackground(file);
            e.target.value = '';
          }}
        />
        <input
          ref={tokensInputRef}
          type="file"
          accept="image/png,image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            if (files.length > 0) onUploadTokens(files);
            e.target.value = '';
          }}
        />

        {/* Upload de Imagens */}
        <div className="flex items-center gap-1 border-r border-zinc-700/80 pr-1.5">
          <button
            type="button"
            onClick={() => bgInputRef.current?.click()}
            title="Carregar imagem de fundo (PNG/JPG/WebP)"
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-800 px-2 py-1.5 text-[11px] font-medium text-zinc-100 transition hover:bg-zinc-700"
          >
            <ImagePlus className="h-3.5 w-3.5 text-amber-400" />
            <span className="hidden sm:inline">Mapa</span>
          </button>

          <button
            type="button"
            onClick={() => tokensInputRef.current?.click()}
            title="Adicionar tokens PNG no centro da tela (ou arraste PNGs direto para o mapa)"
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-800 px-2 py-1.5 text-[11px] font-medium text-zinc-100 transition hover:bg-zinc-700"
          >
            <Users className="h-3.5 w-3.5 text-emerald-400" />
            <span className="hidden sm:inline">Tokens</span>
          </button>

          {onToggleScenes && (
            <button
              type="button"
              onClick={onToggleScenes}
              title="Cenas do mapa (preparar em bastidores e ativar para a mesa)"
              className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium transition ${
                scenesOpen
                  ? 'bg-brass-500/20 text-brass-200 ring-1 ring-brass-400/50'
                  : 'bg-zinc-800 text-zinc-100 hover:bg-zinc-700'
              }`}
            >
              <Clapperboard className="h-3.5 w-3.5 text-brass-400" />
              <span className="hidden sm:inline">Cenas</span>
            </button>
          )}

          {onToggleTokensPanel && (
            <button
              type="button"
              onClick={onToggleTokensPanel}
              title="Gaveta de tokens: jogadores, NPCs, ocultar, travar e Trazer Grupo"
              className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium transition ${
                tokensPanelOpen
                  ? 'bg-brass-500/20 text-brass-200 ring-1 ring-brass-400/50'
                  : 'bg-zinc-800 text-zinc-100 hover:bg-zinc-700'
              }`}
            >
              <PanelRight className="h-3.5 w-3.5 text-brass-400" />
              <span className="hidden sm:inline">Gaveta</span>
            </button>
          )}
        </div>

        {/* Ferramentas Principais */}
        <div className="flex flex-wrap items-center gap-1 border-r border-zinc-700/80 pr-1.5">
          {TOOL_BUTTONS.map((tool) => {
            const Icon = tool.icon;
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => onSelectTool(tool.id)}
                title={`${tool.label} (${tool.shortcut})`}
                className={`relative inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition ${
                  active
                    ? 'bg-amber-500 text-zinc-950 shadow-sm'
                    : 'text-zinc-300 hover:bg-zinc-800 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden md:inline">{tool.shortLabel}</span>
                <span
                  className={`hidden rounded px-1 font-mono text-[8px] font-bold 2xl:inline ${
                    active
                      ? 'bg-zinc-950/20 text-zinc-950'
                      : 'bg-zinc-800 text-zinc-400'
                  }`}
                >
                  {tool.shortcut}
                </span>
              </button>
            );
          })}
        </div>

        {/* Snap, Grid & Reset Câmera */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleSnap}
            title="Alinhar automaticamente ao grid (Snap to Grid)"
            className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium transition ${
              snapToGrid
                ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
            }`}
          >
            <Magnet className="h-4 w-4" />
            <span className="hidden lg:inline">Snap</span>
          </button>

          <button
            type="button"
            onClick={onToggleGridSettings}
            title="Configurações do Grid e Escala"
            className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium transition ${
              gridSettingsOpen
                ? 'bg-zinc-700 text-white ring-1 ring-zinc-500'
                : 'text-zinc-300 hover:bg-zinc-800 hover:text-white'
            }`}
          >
            <Grid className="h-4 w-4" />
            <span className="hidden lg:inline">Grid</span>
          </button>

          <button
            type="button"
            onClick={onResetView}
            title="Centralizar e ajustar zoom do mapa (Resetar Visualização)"
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium text-zinc-300 transition hover:bg-zinc-800 hover:text-white"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Resetar</span>
          </button>
        </div>
      </div>

      {/* Submenu Rápido: Desenho Livre */}
      {activeTool === 'draw' && (
        <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-2 rounded-xl border border-white/10 bg-zinc-900/90 px-3 py-2 text-xs text-zinc-100 shadow-2xl backdrop-blur-md">
          {/* Cores */}
          <div className="flex items-center gap-1.5">
            {DRAW_COLOR_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() =>
                  onUpdateDrawConfig({ color: preset, eraser: false })
                }
                title={`Cor ${preset}`}
                className={`h-5 w-5 rounded-full border transition ${
                  !drawConfig.eraser && drawConfig.color === preset
                    ? 'scale-110 border-white ring-2 ring-amber-400'
                    : 'border-zinc-600 hover:scale-105'
                }`}
                style={{ backgroundColor: preset }}
              />
            ))}
            <label
              title="Escolher cor personalizada"
              className="flex h-6 w-6 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-zinc-600 bg-zinc-800"
            >
              <input
                type="color"
                value={drawConfig.color}
                onChange={(e) =>
                  onUpdateDrawConfig({ color: e.target.value, eraser: false })
                }
                className="h-8 w-8 cursor-pointer border-0 bg-transparent p-0"
              />
            </label>
          </div>

          {/* Espessura */}
          <div className="flex items-center gap-1 border-l border-zinc-700/80 pl-2">
            {DRAW_WIDTH_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onUpdateDrawConfig({ width: opt.value })}
                className={`rounded-lg px-2 py-1 font-medium transition ${
                  drawConfig.width === opt.value
                    ? 'bg-amber-500 text-zinc-950'
                    : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Borracha (somente traços livres) */}
          <div className="flex items-center gap-1.5 border-l border-zinc-700/80 pl-2">
            <button
              type="button"
              onClick={() =>
                onUpdateDrawConfig({ eraser: !drawConfig.eraser })
              }
              title="Apaga apenas traços de desenho livre (nunca apaga Fog of War)"
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-medium transition ${
                drawConfig.eraser
                  ? 'bg-rose-500 text-white shadow-sm'
                  : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
              }`}
            >
              <Eraser className="h-3.5 w-3.5" />
              Borracha
            </button>

            <button
              type="button"
              onClick={() =>
                onUpdateDrawConfig({
                  layerOrder:
                    drawConfig.layerOrder === 'below_tokens'
                      ? 'above_tokens'
                      : 'below_tokens',
                })
              }
              title="Alternar se os desenhos ficam abaixo ou acima dos tokens"
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 transition hover:bg-zinc-700"
            >
              <Layers className="h-3.5 w-3.5 text-amber-400" />
              {drawConfig.layerOrder === 'below_tokens'
                ? 'Abaixo Tokens'
                : 'Acima Tokens'}
            </button>
          </div>

          {/* Desfazer & Limpar */}
          <div className="flex items-center gap-1.5 border-l border-zinc-700/80 pl-2">
            <button
              type="button"
              onClick={onUndoFreehand}
              title="Desfazer último traço (Ctrl+Z)"
              className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1.5 font-medium text-zinc-200 transition hover:bg-zinc-700"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Desfazer
            </button>
            <button
              type="button"
              disabled={freehandCount === 0}
              onClick={onClearFreehand}
              title="Limpar todos os desenhos livres"
              className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-2.5 py-1.5 font-medium text-rose-300 transition hover:bg-rose-500/35 disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Limpar
            </button>
          </div>
        </div>
      )}

      {/* Submenu Rápido: Ferramenta de Texto */}
      {(activeTool === 'text' || hasSelectedText) && (
        <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-2 rounded-xl border border-white/10 bg-zinc-900/90 px-3 py-2 text-xs text-zinc-100 shadow-2xl backdrop-blur-md">
          <div className="flex items-center gap-1">
            {TEXT_COLOR_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onUpdateTextToolConfig({ color: preset })}
                className={`h-5 w-5 rounded-full border transition ${
                  textToolConfig.color === preset
                    ? 'scale-110 border-white ring-2 ring-amber-400'
                    : 'border-zinc-600'
                }`}
                style={{ backgroundColor: preset }}
              />
            ))}
          </div>

          <div className="flex items-center gap-1 border-l border-zinc-700/80 pl-2">
            {TEXT_SIZE_OPTIONS.map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => onUpdateTextToolConfig({ fontSize: sz })}
                className={`rounded-lg px-2 py-1 font-mono text-[11px] font-semibold transition ${
                  textToolConfig.fontSize === sz
                    ? 'bg-amber-500 text-zinc-950'
                    : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                }`}
              >
                {sz}px
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 border-l border-zinc-700/80 pl-2">
            {(
              [
                ['left', AlignLeft],
                ['center', AlignCenter],
                ['right', AlignRight],
              ] as Array<[TextAlign, React.ComponentType<{ className?: string }>]>
            ).map(([alignVal, Icon]) => (
              <button
                key={alignVal}
                type="button"
                onClick={() => onUpdateTextToolConfig({ align: alignVal })}
                className={`rounded-lg p-1.5 transition ${
                  textToolConfig.align === alignVal
                    ? 'bg-amber-500 text-zinc-950'
                    : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            ))}

            <button
              type="button"
              onClick={() =>
                onUpdateTextToolConfig({
                  backgroundColor: textToolConfig.backgroundColor
                    ? ''
                    : 'rgba(9, 9, 11, 0.78)',
                })
              }
              className={`ml-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                textToolConfig.backgroundColor
                  ? 'bg-zinc-700 text-amber-300 ring-1 ring-amber-400/40'
                  : 'bg-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Fundo
            </button>
          </div>

          {hasSelectedText && (
            <button
              type="button"
              onClick={onDeleteSelectedText}
              title="Excluir anotação selecionada (Delete)"
              className="inline-flex items-center gap-1 rounded-lg border-l border-zinc-700/80 bg-rose-500/20 px-2.5 py-1.5 pl-2.5 font-medium text-rose-300 transition hover:bg-rose-500/35"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remover
            </button>
          )}

          <span className="hidden font-mono text-[10px] text-zinc-400 xl:inline">
            Clique para digitar • Duplo clique para editar • Enter salva
          </span>
        </div>
      )}

      {/* Submenu Rápido de Fog of War */}
      {activeTool === 'fog' && (
        <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-2 rounded-xl border border-white/10 bg-zinc-900/90 px-3 py-2 text-xs text-zinc-100 shadow-2xl backdrop-blur-md">
          <div className="flex items-center gap-1 rounded-xl bg-zinc-950/70 p-1">
            <button
              type="button"
              onClick={() => onChangeFogBrushMode('hide')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium transition ${
                fogBrushMode === 'hide'
                  ? 'bg-rose-500/90 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Paintbrush className="h-3.5 w-3.5" />
              Ocultar Névoa
            </button>
            <button
              type="button"
              onClick={() => onChangeFogBrushMode('reveal')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium transition ${
                fogBrushMode === 'reveal'
                  ? 'bg-emerald-500/90 text-zinc-950 shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Eraser className="h-3.5 w-3.5" />
              Revelar Área
            </button>
          </div>

          <div className="flex items-center gap-2 border-l border-zinc-700/80 pl-2.5">
            <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
              Pincel
            </span>
            <input
              type="range"
              min={16}
              max={240}
              step={4}
              value={fogBrushRadius}
              onChange={(e) => onChangeFogBrushRadius(Number(e.target.value))}
              className="h-1.5 w-24 cursor-pointer accent-amber-400"
            />
            <span className="w-10 font-mono text-[11px] font-semibold text-zinc-200">
              {fogBrushRadius}px
            </span>
          </div>

          <div className="flex items-center gap-1.5 border-l border-zinc-700/80 pl-2.5">
            <button
              type="button"
              onClick={onCoverAllFog}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 transition hover:bg-zinc-700"
            >
              <EyeOff className="h-3.5 w-3.5 text-rose-400" />
              Cobrir Tudo
            </button>
            <button
              type="button"
              onClick={onRevealAllFog}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 transition hover:bg-zinc-700"
            >
              <Eye className="h-3.5 w-3.5 text-emerald-400" />
              Revelar Tudo
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
