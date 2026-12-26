import React, { useCallback, useEffect, useRef, useState } from 'react';
import { UploadCloud } from 'lucide-react';
import {
  DEFAULT_WORLD_HEIGHT,
  DEFAULT_WORLD_WIDTH,
  snapCoordinateToGrid,
  type MapEngine,
} from './useMapEngine';
import type {
  FogStroke,
  FreehandStroke,
  MapToken,
  RulerMeasurement,
  TextAnnotation,
} from './types';
import { MapErrorFallback } from '../ui/LoadingSkeletons';

interface MapCanvasProps {
  engine: MapEngine;
  isReadOnly?: boolean;
}

interface DragTokenState {
  tokenId: string;
  offsetX: number;
  offsetY: number;
  currentX: number;
  currentY: number;
}

interface DragTextState {
  textId: string;
  offsetX: number;
  offsetY: number;
  currentX: number;
  currentY: number;
}

interface PanDragState {
  startScreenX: number;
  startScreenY: number;
  startCamX: number;
  startCamY: number;
}

interface ActiveTextEditor {
  editingId: string | null;
  x: number;
  y: number;
  value: string;
}

interface TextBounds {
  boxX: number;
  boxY: number;
  boxW: number;
  boxH: number;
  lines: string[];
  lineHeight: number;
}

function getTextBounds(
  ctx: CanvasRenderingContext2D,
  ann: TextAnnotation
): TextBounds {
  const lines = ann.text.split('\n');
  const lineHeight = ann.fontSize * 1.28;
  ctx.save();
  ctx.font = `600 ${ann.fontSize}px Inter, system-ui, -apple-system, sans-serif`;
  let maxLineW = 0;
  for (const line of lines) {
    const w = ctx.measureText(line || ' ').width;
    if (w > maxLineW) maxLineW = w;
  }
  ctx.restore();

  const padX = 10;
  const padY = 6;
  const boxW = Math.max(24, maxLineW + padX * 2);
  const boxH = Math.max(ann.fontSize + padY * 2, lines.length * lineHeight + padY * 2);

  let boxX = ann.x;
  if (ann.align === 'center') boxX = ann.x - boxW / 2;
  else if (ann.align === 'right') boxX = ann.x - boxW;

  return {
    boxX,
    boxY: ann.y,
    boxW,
    boxH,
    lines,
    lineHeight,
  };
}

function hitTestToken(
  worldX: number,
  worldY: number,
  tokens: MapToken[],
  cellSize: number
): MapToken | null {
  for (let i = tokens.length - 1; i >= 0; i--) {
    const token = tokens[i];
    const sizePx = token.sizeInCells * cellSize;
    const cx = token.x + sizePx / 2;
    const cy = token.y + sizePx / 2;
    const dx = worldX - cx;
    const dy = worldY - cy;
    const rad = (-token.rotation * Math.PI) / 180;
    const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
    const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
    if (Math.abs(lx) <= sizePx / 2 && Math.abs(ly) <= sizePx / 2) {
      return token;
    }
  }
  return null;
}

function hitTestTextAnnotation(
  ctx: CanvasRenderingContext2D,
  worldX: number,
  worldY: number,
  annotations: TextAnnotation[]
): TextAnnotation | null {
  for (let i = annotations.length - 1; i >= 0; i--) {
    const ann = annotations[i];
    const b = getTextBounds(ctx, ann);
    if (
      worldX >= b.boxX &&
      worldX <= b.boxX + b.boxW &&
      worldY >= b.boxY &&
      worldY <= b.boxY + b.boxH
    ) {
      return ann;
    }
  }
  return null;
}

function pointToSegmentDist(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function strokeHitsPoint(
  stroke: FreehandStroke,
  wx: number,
  wy: number,
  eraserRadius: number
): boolean {
  const threshold = eraserRadius + stroke.width / 2;
  if (stroke.points.length === 1) {
    return (
      Math.hypot(wx - stroke.points[0].x, wy - stroke.points[0].y) <= threshold
    );
  }
  for (let i = 1; i < stroke.points.length; i++) {
    const d = pointToSegmentDist(
      wx,
      wy,
      stroke.points[i - 1].x,
      stroke.points[i - 1].y,
      stroke.points[i].x,
      stroke.points[i].y
    );
    if (d <= threshold) return true;
  }
  return false;
}

function drawFreehandStroke(
  ctx: CanvasRenderingContext2D,
  stroke: FreehandStroke
) {
  if (stroke.points.length === 0) return;
  ctx.save();
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = stroke.width;

  if (stroke.points.length === 1) {
    ctx.beginPath();
    ctx.arc(
      stroke.points[0].x,
      stroke.points[0].y,
      stroke.width / 2,
      0,
      Math.PI * 2
    );
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
    for (let i = 1; i < stroke.points.length; i++) {
      ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawFogStrokeOnContext(
  ctx: CanvasRenderingContext2D,
  stroke: FogStroke
) {
  if (stroke.points.length === 0) return;
  ctx.save();
  ctx.globalCompositeOperation =
    stroke.mode === 'reveal' ? 'destination-out' : 'source-over';
  ctx.fillStyle = '#000000';
  ctx.strokeStyle = '#000000';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = stroke.radius * 2;

  if (stroke.points.length === 1) {
    const p = stroke.points[0];
    ctx.beginPath();
    ctx.arc(p.x, p.y, stroke.radius, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
    for (let i = 1; i < stroke.points.length; i++) {
      ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Barras sutis acima do token: Vida (carmim fosco) e Estresse (ambar quente).
 * Desenhadas em coordenadas de mundo, sem rotacao e sem brilho neon.
 * Ficam na mesma camada dos tokens, abaixo da Fog of War.
 */
function drawTokenVitalsBars(
  ctx: CanvasRenderingContext2D,
  token: MapToken,
  tx: number,
  ty: number,
  sizePx: number
) {
  const lc = token.linkedCharacter;
  if (!lc) return;
  const hpCurrent = lc.hpCurrent;
  const hpMax = lc.hpMax;
  const stressCurrent = lc.stressCurrent;
  const stressMax = lc.stressMax;
  if (
    typeof hpCurrent !== 'number' ||
    typeof hpMax !== 'number' ||
    typeof stressCurrent !== 'number' ||
    typeof stressMax !== 'number' ||
    hpMax <= 0 ||
    stressMax <= 0
  ) {
    return;
  }
  // A largura acompanha exatamente o grid ocupado (1x1, 2x2 ou 3x3) e fica
  // centralizada sobre a area do token.
  const barW = Math.max(8, sizePx);
  const barH = Math.max(5, Math.min(8, sizePx * 0.09));
  const gap = Math.max(2, Math.min(3, barH * 0.45));
  const topY = ty - Math.max(6, sizePx * 0.1) - (barH * 2 + gap);
  const barX = tx + (sizePx - barW) / 2;

  const drawBar = (y: number, ratio: number, fill: string) => {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 1;
    ctx.fillStyle = 'rgba(8,12,10,0.94)';
    ctx.beginPath();
    ctx.roundRect(barX, y, barW, barH, barH / 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(229,193,108,0.78)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(barX, y, barW, barH, barH / 2);
    ctx.stroke();
    const clamped = Math.min(1, Math.max(0, ratio));
    if (clamped > 0) {
      const fillW = Math.min(barW, Math.max(barH, barW * clamped));
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(barX, y, fillW, barH, barH / 2);
      ctx.fill();
    } else {
      // Vazio: marca mínima legível para indicar a barra de Estresse em 0.
      ctx.fillStyle = 'rgba(229,193,108,0.55)';
      ctx.beginPath();
      ctx.arc(barX + barH / 2, y + barH / 2, Math.max(1, barH * 0.22), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  drawBar(topY, hpCurrent / hpMax, '#c04545');
  drawBar(topY + barH + gap, stressCurrent / stressMax, '#e2a53a');
}

export const MapCanvas: React.FC<MapCanvasProps> = ({
  engine,
  isReadOnly = false,
}) => {
  const {
    state,
    activeTool,
    setViewportDimensions,
    setCamera,
    zoomAtPoint,
    addTokensFromFiles,
    selectToken,
    moveToken,
    deleteSelectedToken,
    selectText,
    addTextAnnotation,
    updateTextAnnotation,
    moveTextAnnotation,
    deleteTextAnnotation,
    appendFreehandStroke,
    removeFreehandStrokesById,
    undoFreehand,
    appendFogStroke,
  } = engine;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fogCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const textInputRef = useRef<HTMLTextAreaElement | null>(null);

  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [isFileDragOver, setIsFileDragOver] = useState(false);
  const [textEditor, setTextEditor] = useState<ActiveTextEditor | null>(null);
  const [renderTick, setRenderTick] = useState(0);
  const [bgStatus, setBgStatus] = useState<'loading' | 'ready' | 'error'>(
    'ready'
  );
  const [bgRetry, setBgRetry] = useState(0);
  const bgLoadTokenRef = useRef(0);

  // Refs mutáveis de interação 60fps
  const panDragRef = useRef<PanDragState | null>(null);
  const tokenDragRef = useRef<DragTokenState | null>(null);
  const textDragRef = useRef<DragTextState | null>(null);
  const rulerRef = useRef<RulerMeasurement | null>(null);
  const isDrawingRulerRef = useRef(false);
  const activeFogStrokeRef = useRef<FogStroke | null>(null);
  const activeFreehandRef = useRef<FreehandStroke | null>(null);
  const isErasingDrawRef = useRef(false);
  const pointerWorldRef = useRef<{ x: number; y: number } | null>(null);
  const rafRef = useRef<number | null>(null);

  const worldWidth = state.background?.width ?? DEFAULT_WORLD_WIDTH;
  const worldHeight = state.background?.height ?? DEFAULT_WORLD_HEIGHT;

  const scheduleRedraw = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      setRenderTick((t) => (t + 1) % 100000);
    });
  }, []);

  const getCachedImage = useCallback(
    (url: string): HTMLImageElement | null => {
      const cache = imageCacheRef.current;
      const existing = cache.get(url);
      if (existing) {
        return existing.complete && existing.naturalWidth > 0 ? existing : null;
      }
      const img = new Image();
      img.onload = () => scheduleRedraw();
      img.src = url;
      cache.set(url, img);
      return null;
    },
    [scheduleRedraw]
  );

  // Carrega a imagem de fundo (URL assinada do R2) antes de revelar o mapa.
  // O skeleton cobre o canvas até a imagem estar pronta; erro/timeout mostra
  // fallback com botão de tentar novamente (nunca skeleton infinito).
  const bgUrl = state.background?.imageUrl ?? null;
  useEffect(() => {
    if (!bgUrl) {
      setBgStatus('ready');
      return;
    }
    let cancelled = false;
    const token = ++bgLoadTokenRef.current;
    setBgStatus('loading');

    const cached = imageCacheRef.current.get(bgUrl);
    if (cached && cached.complete && cached.naturalWidth > 0) {
      setBgStatus('ready');
      scheduleRedraw();
      return;
    }

    const img = new Image();
    let timeout = 0;
    const settle = (ok: boolean) => {
      if (cancelled || token !== bgLoadTokenRef.current) return;
      window.clearTimeout(timeout);
      if (ok) {
        imageCacheRef.current.set(bgUrl, img);
        scheduleRedraw();
        setBgStatus('ready');
      } else {
        imageCacheRef.current.delete(bgUrl);
        setBgStatus('error');
      }
    };
    timeout = window.setTimeout(() => settle(false), 15000);
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img
          .decode()
          .then(() => settle(true))
          .catch(() => settle(true));
      } else {
        settle(true);
      }
    };
    img.onerror = () => settle(false);
    img.src = bgUrl;

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [bgUrl, bgRetry, scheduleRedraw]);

  const retryBackground = useCallback(() => {
    if (bgUrl) imageCacheRef.current.delete(bgUrl);
    setBgStatus('loading');
    setBgRetry((n) => n + 1);
  }, [bgUrl]);

  // Foca automaticamente no editor flutuante de texto ao abrir
  useEffect(() => {
    if (!textEditor) return;
    const id = window.requestAnimationFrame(() => {
      textInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [textEditor?.editingId, textEditor?.x, textEditor?.y]);

  // Reconstrói camada offscreen de Fog of War
  useEffect(() => {
    if (!fogCanvasRef.current) {
      fogCanvasRef.current = document.createElement('canvas');
    }
    const fogCanvas = fogCanvasRef.current;
    if (fogCanvas.width !== worldWidth || fogCanvas.height !== worldHeight) {
      fogCanvas.width = worldWidth;
      fogCanvas.height = worldHeight;
    }

    const fogCtx = fogCanvas.getContext('2d');
    if (!fogCtx) return;

    fogCtx.clearRect(0, 0, worldWidth, worldHeight);
    if (state.fog.baseState === 'covered') {
      fogCtx.fillStyle = '#000000';
      fogCtx.fillRect(0, 0, worldWidth, worldHeight);
    }

    for (const stroke of state.fog.strokes) {
      drawFogStrokeOnContext(fogCtx, stroke);
    }
    scheduleRedraw();
  }, [
    worldWidth,
    worldHeight,
    state.fog.baseState,
    state.fog.strokes,
    scheduleRedraw,
  ]);

  // Atalhos globais (V, H, R, F, T, D/P, Ctrl+Z, Espaço, Delete/Backspace, Esc)
  useEffect(() => {
    const isTypingTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target.isContentEditable
      );
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;

      if (e.code === 'Space') {
        e.preventDefault();
        setIsSpacePressed(true);
        return;
      }

      if (isReadOnly) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undoFreehand();
        return;
      }

      const key = e.key.toLowerCase();
      if (key === 'v') {
        engine.setActiveTool('select');
      } else if (key === 'h') {
        engine.setActiveTool('pan');
      } else if (key === 'r') {
        engine.setActiveTool('ruler');
      } else if (key === 'f') {
        engine.setActiveTool('fog');
      } else if (key === 't') {
        engine.setActiveTool('text');
      } else if (key === 'd' || key === 'p') {
        engine.setActiveTool('draw');
      } else if (key === 'delete' || key === 'backspace') {
        if (state.selectedTextId) {
          e.preventDefault();
          deleteTextAnnotation();
        } else if (state.selectedTokenId) {
          e.preventDefault();
          deleteSelectedToken();
        }
      } else if (key === 'escape') {
        setTextEditor(null);
        rulerRef.current = null;
        isDrawingRulerRef.current = false;
        selectToken(null);
        selectText(null);
        scheduleRedraw();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpacePressed(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [
    engine,
    isReadOnly,
    state.selectedTokenId,
    state.selectedTextId,
    deleteSelectedToken,
    deleteTextAnnotation,
    undoFreehand,
    selectToken,
    selectText,
    scheduleRedraw,
  ]);

  // ResizeObserver para recalcular canvas sem distorção
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setViewportDimensions(width, height);
      scheduleRedraw();
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, [setViewportDimensions, scheduleRedraw]);

  // Zoom centrado no cursor
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const zoomFactor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      zoomAtPoint(sx, sy, zoomFactor);
    };

    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', handleWheel);
  }, [zoomAtPoint]);

  const drawAllFreehand = (ctx: CanvasRenderingContext2D) => {
    for (const stroke of state.freehandStrokes) {
      drawFreehandStroke(ctx, stroke);
    }
    if (activeFreehandRef.current) {
      drawFreehandStroke(ctx, activeFreehandRef.current);
    }
  };

  // =========================================================================
  // RENDERIZAÇÃO DAS CAMADAS
  // 1. Mapa de fundo
  // 2. Grid tático
  // 3. Desenhos livres (se abaixo dos tokens)
  // 4. Tokens (PNGs)
  // 5. Desenhos livres (se acima dos tokens)
  // 6. Anotações de texto
  // 7. Fog of War
  // 8. Overlay de ferramentas
  // =========================================================================
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const rect = container.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width));
    const height = Math.max(1, Math.floor(rect.height));
    const dpr = window.devicePixelRatio || 1;

    if (
      canvas.width !== Math.floor(width * dpr) ||
      canvas.height !== Math.floor(height * dpr)
    ) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, width, height);

    const { x: camX, y: camY, zoom } = state.camera;

    ctx.save();
    ctx.translate(camX, camY);
    ctx.scale(zoom, zoom);

    // CAMADA 1: MAPA DE FUNDO
    if (state.background) {
      const bgImg = getCachedImage(state.background.imageUrl);
      if (bgImg) {
        ctx.drawImage(bgImg, 0, 0, worldWidth, worldHeight);
      } else {
        ctx.fillStyle = '#18181b';
        ctx.fillRect(0, 0, worldWidth, worldHeight);
      }
    } else {
      ctx.fillStyle = '#141418';
      ctx.fillRect(0, 0, worldWidth, worldHeight);
      ctx.strokeStyle = '#27272a';
      ctx.lineWidth = 2 / zoom;
      ctx.strokeRect(0, 0, worldWidth, worldHeight);
    }

    // CAMADA 2: GRID TÁTICO
    const { cellSize, visible: gridVisible, opacity, color } = state.grid;
    if (gridVisible && cellSize >= 8) {
      const viewLeft = Math.max(0, -camX / zoom);
      const viewTop = Math.max(0, -camY / zoom);
      const viewRight = Math.min(worldWidth, (width - camX) / zoom);
      const viewBottom = Math.min(worldHeight, (height - camY) / zoom);

      const startX = Math.floor(viewLeft / cellSize) * cellSize;
      const startY = Math.floor(viewTop / cellSize) * cellSize;

      ctx.save();
      ctx.strokeStyle =
        color === 'light'
          ? `rgba(255, 255, 255, ${opacity})`
          : `rgba(9, 9, 11, ${opacity})`;
      ctx.lineWidth = 1 / zoom;
      ctx.beginPath();

      for (let gx = startX; gx <= viewRight; gx += cellSize) {
        ctx.moveTo(gx, viewTop);
        ctx.lineTo(gx, viewBottom);
      }
      for (let gy = startY; gy <= viewBottom; gy += cellSize) {
        ctx.moveTo(viewLeft, gy);
        ctx.lineTo(viewRight, gy);
      }
      ctx.stroke();
      ctx.restore();
    }

    // CAMADA 3A: DESENHOS LIVRES (abaixo dos tokens)
    if (state.drawConfig.layerOrder === 'below_tokens') {
      drawAllFreehand(ctx);
    }

    // CAMADA 4: TOKENS
    const draggingToken = tokenDragRef.current;
    for (const token of state.tokens) {
      // Pré-visualização como jogador: tokens ocultos não são desenhados.
      if (isReadOnly && token.isHidden) continue;
      const tx =
        draggingToken?.tokenId === token.id ? draggingToken.currentX : token.x;
      const ty =
        draggingToken?.tokenId === token.id ? draggingToken.currentY : token.y;
      const sizePx = token.sizeInCells * cellSize;
      const cx = tx + sizePx / 2;
      const cy = ty + sizePx / 2;

      const img = getCachedImage(token.imageUrl);
      ctx.save();
      // Para o Mestre, tokens ocultos aparecem translúcidos.
      if (token.isHidden) ctx.globalAlpha = 0.4;
      ctx.translate(cx, cy);
      ctx.rotate((token.rotation * Math.PI) / 180);

      ctx.shadowColor = 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = 10 / zoom;
      ctx.shadowOffsetY = 3 / zoom;

      if (img) {
        const aspect = img.naturalWidth / (img.naturalHeight || 1);
        let drawW = sizePx;
        let drawH = sizePx;
        if (aspect > 1) {
          drawH = sizePx / aspect;
        } else if (aspect < 1) {
          drawW = sizePx * aspect;
        }
        ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      } else {
        ctx.fillStyle = '#27272a';
        ctx.beginPath();
        ctx.arc(0, 0, sizePx * 0.44, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Barras de Vida e Estresse do personagem vinculado (acima do retrato,
      // centralizadas e sem rotacao). Na pre-visualizacao como jogador,
      // respeitam showVitalsToPlayers.
      if (
        token.linkedCharacter &&
        (!isReadOnly || token.showVitalsToPlayers !== false)
      ) {
        drawTokenVitalsBars(ctx, token, tx, ty, sizePx);
      }
    }

    // CAMADA 5A: DESENHOS LIVRES (acima dos tokens, quando alternado)
    if (state.drawConfig.layerOrder === 'above_tokens') {
      drawAllFreehand(ctx);
    }

    // CAMADA 6: ANOTAÇÕES DE TEXTO (acima dos tokens para sempre ficarem legíveis)
    const draggingText = textDragRef.current;
    for (const ann of state.textAnnotations) {
      if (textEditor?.editingId === ann.id) continue;
      const renderAnn: TextAnnotation =
        draggingText?.textId === ann.id
          ? { ...ann, x: draggingText.currentX, y: draggingText.currentY }
          : ann;

      const bounds = getTextBounds(ctx, renderAnn);

      ctx.save();
      if (renderAnn.backgroundColor) {
        ctx.fillStyle = renderAnn.backgroundColor;
        ctx.beginPath();
        ctx.roundRect(bounds.boxX, bounds.boxY, bounds.boxW, bounds.boxH, 6);
        ctx.fill();
      }

      ctx.font = `600 ${renderAnn.fontSize}px Inter, system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = renderAnn.color;
      ctx.textBaseline = 'top';
      ctx.textAlign = renderAnn.align;

      let textX = bounds.boxX + 10;
      if (renderAnn.align === 'center') textX = bounds.boxX + bounds.boxW / 2;
      else if (renderAnn.align === 'right') textX = bounds.boxX + bounds.boxW - 10;

      for (let i = 0; i < bounds.lines.length; i++) {
        ctx.fillText(
          bounds.lines[i],
          textX,
          bounds.boxY + 6 + i * bounds.lineHeight
        );
      }
      ctx.restore();
    }

    // CAMADA 7: FOG OF WAR (60% opacidade para o Mestre, 98% opaco para Jogadores)
    if (fogCanvasRef.current) {
      ctx.save();
      ctx.globalAlpha = isReadOnly ? 0.98 : 0.6;
      ctx.drawImage(fogCanvasRef.current, 0, 0, worldWidth, worldHeight);
      ctx.restore();
    }

    // CAMADA 8: OVERLAY DE FERRAMENTAS (apenas para o Mestre)
    if (!isReadOnly) {

    // 8A. Prévia de Snap ao arrastar token
    if (draggingToken && state.grid.snapToGrid) {
      const draggedToken = state.tokens.find(
        (t) => t.id === draggingToken.tokenId
      );
      if (draggedToken) {
        const sizePx = draggedToken.sizeInCells * cellSize;
        const snapX = snapCoordinateToGrid(draggingToken.currentX, cellSize);
        const snapY = snapCoordinateToGrid(draggingToken.currentY, cellSize);
        ctx.save();
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.8)';
        ctx.fillStyle = 'rgba(52, 211, 153, 0.12)';
        ctx.setLineDash([5 / zoom, 4 / zoom]);
        ctx.lineWidth = 1.5 / zoom;
        ctx.fillRect(snapX, snapY, sizePx, sizePx);
        ctx.strokeRect(snapX, snapY, sizePx, sizePx);
        ctx.restore();
      }
    }

    // 8B. Indicador de Token Selecionado
    if (state.selectedTokenId) {
      const selected = state.tokens.find((t) => t.id === state.selectedTokenId);
      if (selected) {
        const tx =
          draggingToken?.tokenId === selected.id
            ? draggingToken.currentX
            : selected.x;
        const ty =
          draggingToken?.tokenId === selected.id
            ? draggingToken.currentY
            : selected.y;
        const sizePx = selected.sizeInCells * cellSize;
        const cx = tx + sizePx / 2;
        const cy = ty + sizePx / 2;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((selected.rotation * Math.PI) / 180);
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2.2 / zoom;
        ctx.strokeRect(-sizePx / 2, -sizePx / 2, sizePx, sizePx);

        const handleSize = 6 / zoom;
        ctx.fillStyle = '#f59e0b';
        const corners = [
          [-sizePx / 2, -sizePx / 2],
          [sizePx / 2, -sizePx / 2],
          [-sizePx / 2, sizePx / 2],
          [sizePx / 2, sizePx / 2],
        ];
        for (const [hx, hy] of corners) {
          ctx.fillRect(
            hx - handleSize / 2,
            hy - handleSize / 2,
            handleSize,
            handleSize
          );
        }
        ctx.restore();
      }
    }

    // 8C. Indicador de Anotação de Texto Selecionada
    if (state.selectedTextId && textEditor?.editingId !== state.selectedTextId) {
      const selectedAnn = state.textAnnotations.find(
        (t) => t.id === state.selectedTextId
      );
      if (selectedAnn) {
        const renderAnn: TextAnnotation =
          draggingText?.textId === selectedAnn.id
            ? {
                ...selectedAnn,
                x: draggingText.currentX,
                y: draggingText.currentY,
              }
            : selectedAnn;
        const b = getTextBounds(ctx, renderAnn);
        ctx.save();
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.75 / zoom;
        ctx.setLineDash([5 / zoom, 3 / zoom]);
        ctx.strokeRect(b.boxX - 2, b.boxY - 2, b.boxW + 4, b.boxH + 4);
        ctx.restore();
      }
    }

    // 8D. Prévia do Pincel (Fog of War ou Borracha de Desenho Livre)
    const effectiveTool = isSpacePressed ? 'pan' : activeTool;
    if (effectiveTool === 'fog' && pointerWorldRef.current) {
      const { x: px, y: py } = pointerWorldRef.current;
      const isHide = state.fog.brushMode === 'hide';
      ctx.save();
      ctx.strokeStyle = isHide
        ? 'rgba(244, 63, 94, 0.95)'
        : 'rgba(52, 211, 153, 0.95)';
      ctx.fillStyle = isHide
        ? 'rgba(244, 63, 94, 0.14)'
        : 'rgba(52, 211, 153, 0.14)';
      ctx.lineWidth = 1.75 / zoom;
      ctx.setLineDash([6 / zoom, 4 / zoom]);
      ctx.beginPath();
      ctx.arc(px, py, state.fog.brushRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (
      effectiveTool === 'draw' &&
      state.drawConfig.eraser &&
      pointerWorldRef.current
    ) {
      const { x: px, y: py } = pointerWorldRef.current;
      const eraserRadius = Math.max(12 / zoom, state.drawConfig.width * 1.5);
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.95)';
      ctx.fillStyle = 'rgba(251, 113, 133, 0.14)';
      ctx.lineWidth = 1.5 / zoom;
      ctx.setLineDash([4 / zoom, 3 / zoom]);
      ctx.beginPath();
      ctx.arc(px, py, eraserRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 8E. Régua de Medição em Metros
    if (rulerRef.current) {
      const { startX, startY, endX, endY } = rulerRef.current;
      const distPx = Math.hypot(endX - startX, endY - startY);
      const cells = distPx / cellSize;
      const meters = cells * state.grid.metersPerCell;

      ctx.save();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.5 / zoom;
      ctx.setLineDash([8 / zoom, 6 / zoom]);
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(endX, endY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#fbbf24';
      for (const [rx, ry] of [
        [startX, startY],
        [endX, endY],
      ]) {
        ctx.beginPath();
        ctx.arc(rx, ry, 4.5 / zoom, 0, Math.PI * 2);
        ctx.fill();
      }

      const midX = (startX + endX) / 2;
      const midY = (startY + endY) / 2;
      const label = `${meters.toFixed(1)} m`;
      const fontSize = Math.max(12 / zoom, 11 / zoom);
      ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      const textWidth = ctx.measureText(label).width;
      const padX = 8 / zoom;
      const boxW = textWidth + padX * 2;
      const boxH = 22 / zoom;

      ctx.fillStyle = 'rgba(9, 9, 11, 0.92)';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.25 / zoom;
      ctx.beginPath();
      ctx.roundRect(
        midX - boxW / 2,
        midY - boxH - 8 / zoom,
        boxW,
        boxH,
        6 / zoom
      );
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fef3c7';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, midX, midY - boxH / 2 - 8 / zoom);
      ctx.restore();
    }
    } // fim !isReadOnly

    ctx.restore();
  }, [
    state,
    activeTool,
    isReadOnly,
    isSpacePressed,
    textEditor,
    worldWidth,
    worldHeight,
    getCachedImage,
    renderTick,
  ]);

  const screenToWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { sx: 0, sy: 0, wx: 0, wy: 0 };
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const wx = (sx - state.camera.x) / state.camera.zoom;
    const wy = (sy - state.camera.y) / state.camera.zoom;
    return { sx, sy, wx, wy };
  };

  const commitTextEditor = (editorState: ActiveTextEditor | null) => {
    if (!editorState) return;
    const trimmed = editorState.value.trimEnd();
    if (editorState.editingId) {
      if (trimmed.trim()) {
        updateTextAnnotation(editorState.editingId, { text: trimmed });
      } else {
        deleteTextAnnotation(editorState.editingId);
      }
    } else if (trimmed.trim()) {
      addTextAnnotation({
        x: editorState.x,
        y: editorState.y,
        text: trimmed,
      });
    }
    setTextEditor(null);
  };

  const eraseFreehandAt = (wx: number, wy: number) => {
    const eraserRadius = Math.max(
      12 / state.camera.zoom,
      state.drawConfig.width * 1.5
    );
    const hits = state.freehandStrokes
      .filter((s) => strokeHitsPoint(s, wx, wy, eraserRadius))
      .map((s) => s.id);
    if (hits.length > 0) {
      removeFreehandStrokesById(hits);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (textEditor) {
      commitTextEditor(textEditor);
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);

    const { sx, sy, wx, wy } = screenToWorld(e.clientX, e.clientY);
    pointerWorldRef.current = { x: wx, y: wy };

    // No modo somente leitura (Jogador), qualquer arrastar faz Pan na câmera
    if (
      isReadOnly ||
      e.button === 2 ||
      e.button === 1 ||
      isSpacePressed ||
      activeTool === 'pan'
    ) {
      panDragRef.current = {
        startScreenX: sx,
        startScreenY: sy,
        startCamX: state.camera.x,
        startCamY: state.camera.y,
      };
      setIsPanning(true);
      return;
    }

    if (e.button !== 0) return;

    if (activeTool === 'select') {
      const ctx = canvas.getContext('2d');
      const hitText = ctx
        ? hitTestTextAnnotation(ctx, wx, wy, state.textAnnotations)
        : null;
      if (hitText) {
        selectText(hitText.id);
        textDragRef.current = {
          textId: hitText.id,
          offsetX: wx - hitText.x,
          offsetY: wy - hitText.y,
          currentX: hitText.x,
          currentY: hitText.y,
        };
        scheduleRedraw();
        return;
      }

      const hitTok = hitTestToken(
        wx,
        wy,
        isReadOnly
          ? state.tokens.filter((t) => !t.isHidden)
          : state.tokens,
        state.grid.cellSize
      );
      if (hitTok) {
        selectToken(hitTok.id);
        if (!hitTok.isLocked) {
          tokenDragRef.current = {
            tokenId: hitTok.id,
            offsetX: wx - hitTok.x,
            offsetY: wy - hitTok.y,
            currentX: hitTok.x,
            currentY: hitTok.y,
          };
        }
      } else {
        selectToken(null);
        selectText(null);
      }
      scheduleRedraw();
      return;
    }

    if (activeTool === 'text') {
      const ctx = canvas.getContext('2d');
      const hitText = ctx
        ? hitTestTextAnnotation(ctx, wx, wy, state.textAnnotations)
        : null;
      if (hitText) {
        selectText(hitText.id);
        setTextEditor({
          editingId: hitText.id,
          x: hitText.x,
          y: hitText.y,
          value: hitText.text,
        });
      } else {
        setTextEditor({
          editingId: null,
          x: wx,
          y: wy,
          value: '',
        });
      }
      return;
    }

    if (activeTool === 'draw') {
      if (state.drawConfig.eraser) {
        isErasingDrawRef.current = true;
        eraseFreehandAt(wx, wy);
      } else {
        activeFreehandRef.current = {
          id: `draw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          points: [{ x: wx, y: wy }],
          color: state.drawConfig.color,
          width: state.drawConfig.width,
        };
        scheduleRedraw();
      }
      return;
    }

    if (activeTool === 'ruler') {
      isDrawingRulerRef.current = true;
      rulerRef.current = { startX: wx, startY: wy, endX: wx, endY: wy };
      scheduleRedraw();
      return;
    }

    if (activeTool === 'fog') {
      const stroke: FogStroke = {
        id: `fog-${Date.now()}`,
        mode: state.fog.brushMode,
        radius: state.fog.brushRadius,
        points: [{ x: wx, y: wy }],
      };
      activeFogStrokeRef.current = stroke;
      const fogCtx = fogCanvasRef.current?.getContext('2d');
      if (fogCtx) {
        drawFogStrokeOnContext(fogCtx, stroke);
      }
      scheduleRedraw();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { sx, sy, wx, wy } = screenToWorld(e.clientX, e.clientY);
    pointerWorldRef.current = { x: wx, y: wy };

    if (panDragRef.current) {
      const { startScreenX, startScreenY, startCamX, startCamY } =
        panDragRef.current;
      setCamera((prev) => ({
        ...prev,
        x: startCamX + (sx - startScreenX),
        y: startCamY + (sy - startScreenY),
      }));
      return;
    }

    if (textDragRef.current) {
      textDragRef.current.currentX = wx - textDragRef.current.offsetX;
      textDragRef.current.currentY = wy - textDragRef.current.offsetY;
      scheduleRedraw();
      return;
    }

    if (tokenDragRef.current) {
      tokenDragRef.current.currentX = wx - tokenDragRef.current.offsetX;
      tokenDragRef.current.currentY = wy - tokenDragRef.current.offsetY;
      scheduleRedraw();
      return;
    }

    if (isErasingDrawRef.current) {
      eraseFreehandAt(wx, wy);
      scheduleRedraw();
      return;
    }

    if (activeFreehandRef.current) {
      const pts = activeFreehandRef.current.points;
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(wx - last.x, wy - last.y) >= 1.5) {
        pts.push({ x: wx, y: wy });
        scheduleRedraw();
      }
      return;
    }

    if (isDrawingRulerRef.current && rulerRef.current) {
      rulerRef.current.endX = wx;
      rulerRef.current.endY = wy;
      scheduleRedraw();
      return;
    }

    if (activeFogStrokeRef.current) {
      const stroke = activeFogStrokeRef.current;
      const prevPt = stroke.points[stroke.points.length - 1];
      const nextPt = { x: wx, y: wy };
      stroke.points.push(nextPt);

      const fogCtx = fogCanvasRef.current?.getContext('2d');
      if (fogCtx && prevPt) {
        drawFogStrokeOnContext(fogCtx, {
          ...stroke,
          points: [prevPt, nextPt],
        });
      }
      scheduleRedraw();
      return;
    }

    if (activeTool === 'fog' || (activeTool === 'draw' && state.drawConfig.eraser)) {
      scheduleRedraw();
    }
  };

  const finishInteraction = (e?: React.PointerEvent<HTMLCanvasElement>) => {
    if (e && canvasRef.current?.hasPointerCapture(e.pointerId)) {
      canvasRef.current.releasePointerCapture(e.pointerId);
    }

    if (panDragRef.current) {
      panDragRef.current = null;
      setIsPanning(false);
    }

    if (textDragRef.current) {
      const { textId, currentX, currentY } = textDragRef.current;
      textDragRef.current = null;
      moveTextAnnotation(textId, currentX, currentY);
    }

    if (tokenDragRef.current) {
      const { tokenId, currentX, currentY } = tokenDragRef.current;
      tokenDragRef.current = null;
      moveToken(tokenId, currentX, currentY);
    }

    if (isErasingDrawRef.current) {
      isErasingDrawRef.current = false;
    }

    if (activeFreehandRef.current) {
      const completed = activeFreehandRef.current;
      activeFreehandRef.current = null;
      appendFreehandStroke(completed);
    }

    if (isDrawingRulerRef.current) {
      isDrawingRulerRef.current = false;
    }

    if (activeFogStrokeRef.current) {
      const completed = activeFogStrokeRef.current;
      activeFogStrokeRef.current = null;
      appendFogStroke(completed);
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (isReadOnly) return;
    if (activeTool !== 'select' && activeTool !== 'text') return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;
    const { wx, wy } = screenToWorld(e.clientX, e.clientY);
    const hitText = hitTestTextAnnotation(ctx, wx, wy, state.textAnnotations);
    if (hitText) {
      selectText(hitText.id);
      setTextEditor({
        editingId: hitText.id,
        x: hitText.x,
        y: hitText.y,
        value: hitText.text,
      });
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (isReadOnly) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!isFileDragOver) setIsFileDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (isReadOnly) return;
    e.preventDefault();
    setIsFileDragOver(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (isReadOnly) return;
    setIsFileDragOver(false);
    const files = Array.from(e.dataTransfer.files).filter((f) =>
      f.type.startsWith('image/')
    );
    if (files.length === 0) return;
    const { wx, wy } = screenToWorld(e.clientX, e.clientY);
    void addTokensFromFiles(files, { x: wx, y: wy });
  };

  const cursorClass = (() => {
    if (isPanning) return 'cursor-grabbing';
    if (isReadOnly) return 'cursor-grab';
    if (isSpacePressed || activeTool === 'pan') return 'cursor-grab';
    if (activeTool === 'ruler' || (activeTool === 'draw' && !state.drawConfig.eraser)) {
      return 'cursor-crosshair';
    }
    if (activeTool === 'text') return 'cursor-text';
    if (activeTool === 'fog' || (activeTool === 'draw' && state.drawConfig.eraser)) {
      return 'cursor-none';
    }
    return 'cursor-default';
  })();

  return (
    <div
      ref={containerRef}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onContextMenu={(e) => e.preventDefault()}
      className="relative h-full w-full overflow-hidden bg-zinc-950 select-none"
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishInteraction}
        onPointerCancel={finishInteraction}
        onDoubleClick={handleDoubleClick}
        onPointerLeave={() => {
          pointerWorldRef.current = null;
          if (
            activeTool === 'fog' ||
            (activeTool === 'draw' && state.drawConfig.eraser)
          ) {
            scheduleRedraw();
          }
        }}
        onDragStart={(e) => e.preventDefault()}
        className={`block h-full w-full touch-none select-none ${cursorClass}`}
      />

      {/* Skeleton sobre o canvas enquanto a imagem do mapa (R2) carrega */}
      {bgStatus === 'loading' && (
        <div
          role="status"
          aria-busy="true"
          className="epi-fade-in absolute inset-0 z-10 flex items-center justify-center "
        >
          <span className="sr-only">Carregando mapa tático...</span>
          <div className="pointer-events-none absolute inset-0 bg-[#080b0a]/92" />
          <div aria-hidden className="epi-skeleton pointer-events-none absolute inset-0 rounded-none border-0 opacity-30" />
          <div
            aria-hidden
            className="pointer-events-none absolute left-6 top-6 h-8 w-8 rounded-tl border-l-2 border-t-2 border-amber-400/50"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute right-6 top-6 h-8 w-8 rounded-tr border-r-2 border-t-2 border-amber-400/50"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute bottom-24 left-6 h-8 w-8 rounded-bl border-b-2 border-l-2 border-amber-400/50"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute bottom-24 right-6 h-8 w-8 rounded-br border-b-2 border-r-2 border-amber-400/50"
          />
          <p className="relative z-10 rounded-full border border-amber-500/25 bg-[#0b1310]/95 px-4 py-2 text-[11px] font-medium tracking-wide text-amber-100/85 shadow-lg">
            Carregando mapa tático...
          </p>
        </div>
      )}
      {bgStatus === 'error' && <MapErrorFallback onRetry={retryBackground} />}

      {/* Editor flutuante de Texto posicionado exatamente na coordenada do mundo */}
      {textEditor && (() => {
        const editingAnn = textEditor.editingId
          ? state.textAnnotations.find((t) => t.id === textEditor.editingId)
          : undefined;
        const activeFontSize = editingAnn?.fontSize ?? state.textToolConfig.fontSize;
        const activeColor = editingAnn?.color ?? state.textToolConfig.color;
        const activeBg = editingAnn
          ? editingAnn.backgroundColor || 'rgba(9, 9, 11, 0.85)'
          : state.textToolConfig.backgroundColor || 'rgba(9, 9, 11, 0.85)';
        const activeAlign = editingAnn?.align ?? state.textToolConfig.align;

        return (
          <div
            className="absolute z-40"
            style={{
              left: `${state.camera.x + textEditor.x * state.camera.zoom}px`,
              top: `${state.camera.y + textEditor.y * state.camera.zoom}px`,
            }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <textarea
              ref={textInputRef}
              rows={Math.max(1, textEditor.value.split('\n').length)}
              value={textEditor.value}
              onChange={(e) =>
                setTextEditor((prev) =>
                  prev ? { ...prev, value: e.target.value } : null
                )
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  commitTextEditor(textEditor);
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  setTextEditor(null);
                }
              }}
              onBlur={() => commitTextEditor(textEditor)}
              placeholder="Digite a anotação (Enter salva)..."
              style={{
                fontSize: `${Math.max(
                  13,
                  Math.min(32, activeFontSize * state.camera.zoom)
                )}px`,
                color: activeColor,
                backgroundColor: activeBg,
                textAlign: activeAlign,
              }}
              className="min-w-[200px] max-w-[360px] resize-none rounded-lg border-2 border-amber-400 px-2.5 py-1.5 font-semibold shadow-2xl outline-none backdrop-blur-sm placeholder:text-zinc-400"
            />
          </div>
        );
      })()}

      {/* Mensagem sutil quando ainda não há mapa de fundo carregado */}
      {!state.background &&
        state.tokens.length === 0 &&
        state.textAnnotations.length === 0 &&
        state.freehandStrokes.length === 0 && (
          <div
            className={`pointer-events-none absolute inset-0 flex items-center justify-center ${
              isReadOnly ? 'pl-4 pr-24 lg:pr-6' : 'p-4'
            }`}
          >
            <div className="max-w-md rounded-2xl border border-zinc-800 bg-zinc-900/80 px-6 py-5 text-center text-zinc-300 shadow-2xl backdrop-blur-sm">
              <UploadCloud className="mx-auto mb-2.5 h-8 w-8 text-amber-400" />
              <h3 className="text-sm font-semibold text-white">
                {isReadOnly
                  ? 'Aguardando Mapa do Mestre'
                  : 'Mesa Tática do Mestre Pronta'}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                {isReadOnly
                  ? 'O Mestre ainda não enviou o mapa da cena. Assim que ele atualizar, o cenário aparecerá aqui em tempo real.'
                  : 'Clique em Mapa na barra superior para enviar uma imagem de cenário (PNG/JPG/WebP) ou arraste tokens PNG diretamente para o grid.'}
              </p>
            </div>
          </div>
        )}

      {/* Overlay de Drag & Drop */}
      {isFileDragOver && (
        <div className="pointer-events-none absolute inset-3 z-40 flex items-center justify-center rounded-2xl border-2 border-dashed border-amber-400 bg-amber-500/10 backdrop-blur-[1px]">
          <div className="rounded-xl border border-amber-400/50 bg-zinc-900/95 px-5 py-3 text-xs font-semibold text-amber-200 shadow-xl">
            Solte as imagens aqui para adicionar como Tokens no mapa
          </div>
        </div>
      )}
    </div>
  );
};
