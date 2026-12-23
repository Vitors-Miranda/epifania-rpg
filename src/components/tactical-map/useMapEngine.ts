import { useCallback, useRef, useState } from 'react';
import { useHudSound } from '../../sound/SoundProvider';
import type {
  DrawConfig,
  FogBrushMode,
  FogStroke,
  FreehandStroke,
  GridConfig,
  MapBackground,
  MapCamera,
  MapToken,
  MapTool,
  TacticalMapState,
  TextAnnotation,
  TextToolConfig,
} from './types';

export const MIN_ZOOM = 0.2;
export const MAX_ZOOM = 4.0;
export const DEFAULT_WORLD_WIDTH = 2400;
export const DEFAULT_WORLD_HEIGHT = 1600;

const INITIAL_MAP_STATE: TacticalMapState = {
  background: null,
  camera: { x: 80, y: 60, zoom: 0.75 },
  grid: {
    visible: true,
    snapToGrid: true,
    cellSize: 64,
    opacity: 0.35,
    color: 'light',
    metersPerCell: 1.5,
  },
  tokens: [],
  selectedTokenId: null,
  textAnnotations: [],
  selectedTextId: null,
  textToolConfig: {
    fontSize: 18,
    color: '#fef3c7',
    backgroundColor: 'rgba(9, 9, 11, 0.78)',
    align: 'left',
  },
  freehandStrokes: [],
  drawConfig: {
    color: '#f59e0b',
    width: 6,
    eraser: false,
    layerOrder: 'below_tokens',
  },
  fog: {
    baseState: 'clear',
    brushMode: 'hide',
    brushRadius: 72,
    strokes: [],
  },
};

function fileToDataUrl(
  file: File,
  maxSide: number
): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const natW = img.naturalWidth || 1280;
      const natH = img.naturalHeight || 800;
      const scale = Math.min(1, maxSide / Math.max(natW, natH));
      const targetW = Math.max(1, Math.round(natW * scale));
      const targetH = Math.max(1, Math.round(natH * scale));
      try {
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const mime =
            file.type === 'image/png' ? 'image/png' : 'image/jpeg';
          const dataUrl = canvas.toDataURL(
            mime,
            mime === 'image/jpeg' ? 0.84 : undefined
          );
          URL.revokeObjectURL(objectUrl);
          resolve({ dataUrl, width: natW, height: natH });
          return;
        }
      } catch {
        // fallback below
      }
      const reader = new FileReader();
      reader.onload = () => {
        URL.revokeObjectURL(objectUrl);
        resolve({
          dataUrl: typeof reader.result === 'string' ? reader.result : objectUrl,
          width: natW,
          height: natH,
        });
      };
      reader.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Falha ao ler imagem.'));
      };
      reader.readAsDataURL(file);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Falha ao carregar imagem.'));
    };
    img.src = objectUrl;
  });
}

export function snapCoordinateToGrid(
  value: number,
  cellSize: number
): number {
  return Math.round(value / cellSize) * cellSize;
}

export function useMapEngine() {
  const { play } = useHudSound();
  const [state, setState] = useState<TacticalMapState>(INITIAL_MAP_STATE);
  const [activeTool, setActiveToolRaw] = useState<MapTool>('select');
  const setActiveTool = useCallback(
    (tool: MapTool) => {
      if (tool === 'fog') play('fogSwitch');
      setActiveToolRaw(tool);
    },
    [play]
  );
  const freehandUndoStackRef = useRef<FreehandStroke[][]>([]);
  const viewportSizeRef = useRef<{ width: number; height: number }>({
    width: 1000,
    height: 700,
  });

  const setViewportDimensions = useCallback((width: number, height: number) => {
    if (width > 0 && height > 0) {
      viewportSizeRef.current = { width, height };
    }
  }, []);

  const getWorldDimensions = useCallback((bg: MapBackground | null) => {
    return {
      width: bg?.width ?? DEFAULT_WORLD_WIDTH,
      height: bg?.height ?? DEFAULT_WORLD_HEIGHT,
    };
  }, []);

  const resetView = useCallback(
    (overrideBg?: MapBackground | null) => {
      setState((prev) => {
        const bg = overrideBg !== undefined ? overrideBg : prev.background;
        const { width: vw, height: vh } = viewportSizeRef.current;
        const { width: mw, height: mh } = getWorldDimensions(bg);

        const pad = 48;
        const fitZoom = Math.min(
          Math.max(MIN_ZOOM, Math.min((vw - pad) / mw, (vh - pad) / mh)),
          1.25
        );
        const zoom = Number.isFinite(fitZoom) ? fitZoom : 1;
        const x = (vw - mw * zoom) / 2;
        const y = (vh - mh * zoom) / 2;

        return {
          ...prev,
          camera: { x, y, zoom },
        };
      });
    },
    [getWorldDimensions]
  );

  const setCamera = useCallback(
    (updater: MapCamera | ((prev: MapCamera) => MapCamera)) => {
      setState((prev) => {
        const next =
          typeof updater === 'function' ? updater(prev.camera) : updater;
        return {
          ...prev,
          camera: {
            ...next,
            zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next.zoom)),
          },
        };
      });
    },
    []
  );

  const zoomAtPoint = useCallback(
    (screenX: number, screenY: number, zoomFactor: number) => {
      setState((prev) => {
        const nextZoom = Math.min(
          MAX_ZOOM,
          Math.max(MIN_ZOOM, prev.camera.zoom * zoomFactor)
        );
        if (Math.abs(nextZoom - prev.camera.zoom) < 0.0001) return prev;

        const worldX = (screenX - prev.camera.x) / prev.camera.zoom;
        const worldY = (screenY - prev.camera.y) / prev.camera.zoom;

        return {
          ...prev,
          camera: {
            zoom: nextZoom,
            x: screenX - worldX * nextZoom,
            y: screenY - worldY * nextZoom,
          },
        };
      });
    },
    []
  );

  const uploadBackground = useCallback(async (file: File) => {
    const { dataUrl, width, height } = await fileToDataUrl(file, 2048);
    const bg: MapBackground = {
      imageUrl: dataUrl,
      fileName: file.name,
      width,
      height,
    };
    setState((prev) => {
      const { width: vw, height: vh } = viewportSizeRef.current;
      const fitZoom = Math.min(
        Math.max(MIN_ZOOM, Math.min((vw - 48) / width, (vh - 48) / height)),
        1.25
      );
      const zoom = Number.isFinite(fitZoom) ? fitZoom : 1;
      return {
        ...prev,
        background: bg,
        camera: {
          zoom,
          x: (vw - width * zoom) / 2,
          y: (vh - height * zoom) / 2,
        },
      };
    });
  }, []);

  const addTokensFromFiles = useCallback(
    async (
      files: File[],
      dropWorldCoords?: { x: number; y: number }
    ): Promise<void> => {
      const imageFiles = files.filter((f) => f.type.startsWith('image/'));
      if (imageFiles.length === 0) return;

      const created: Array<{ name: string; url: string }> = [];
      for (const file of imageFiles) {
        try {
          const { dataUrl } = await fileToDataUrl(file, 320);
          const cleanName = file.name.replace(/\.[^/.]+$/, '');
          created.push({ name: cleanName || 'Token', url: dataUrl });
        } catch {
          // ignore invalid image
        }
      }

      if (created.length === 0) return;

      setState((prev) => {
        const { width: vw, height: vh } = viewportSizeRef.current;
        const centerWorldX =
          dropWorldCoords?.x ?? (vw / 2 - prev.camera.x) / prev.camera.zoom;
        const centerWorldY =
          dropWorldCoords?.y ?? (vh / 2 - prev.camera.y) / prev.camera.zoom;

        const cellSize = prev.grid.cellSize;
        const newTokens: MapToken[] = created.map((entry, idx) => {
          const offset = idx * Math.round(cellSize * 0.4);
          const rawX = centerWorldX - cellSize / 2 + offset;
          const rawY = centerWorldY - cellSize / 2 + offset;
          return {
            id: `tok-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
            name: entry.name,
            imageUrl: entry.url,
            x: prev.grid.snapToGrid ? snapCoordinateToGrid(rawX, cellSize) : rawX,
            y: prev.grid.snapToGrid ? snapCoordinateToGrid(rawY, cellSize) : rawY,
            sizeInCells: 1,
            rotation: 0,
          };
        });

        return {
          ...prev,
          tokens: [...prev.tokens, ...newTokens],
          selectedTokenId: newTokens[newTokens.length - 1].id,
          selectedTextId: null,
        };
      });
    },
    []
  );

  const selectToken = useCallback((tokenId: string | null) => {
    setState((prev) => ({
      ...prev,
      selectedTokenId: tokenId,
      selectedTextId: tokenId ? null : prev.selectedTextId,
    }));
  }, []);

  const moveToken = useCallback(
    (tokenId: string, x: number, y: number, shouldSnap?: boolean) => {
      setState((prev) => {
        const snap = shouldSnap ?? prev.grid.snapToGrid;
        const cell = prev.grid.cellSize;
        const finalX = snap ? snapCoordinateToGrid(x, cell) : x;
        const finalY = snap ? snapCoordinateToGrid(y, cell) : y;

        return {
          ...prev,
          tokens: prev.tokens.map((t) =>
            t.id === tokenId ? { ...t, x: finalX, y: finalY } : t
          ),
        };
      });
    },
    []
  );

  const updateSelectedToken = useCallback(
    (patch: Partial<Pick<MapToken, 'sizeInCells' | 'rotation' | 'name'>>) => {
      setState((prev) => {
        if (!prev.selectedTokenId) return prev;
        return {
          ...prev,
          tokens: prev.tokens.map((t) =>
            t.id === prev.selectedTokenId ? { ...t, ...patch } : t
          ),
        };
      });
    },
    []
  );

  const duplicateSelectedToken = useCallback(() => {
    setState((prev) => {
      const source = prev.tokens.find((t) => t.id === prev.selectedTokenId);
      if (!source) return prev;
      const copy: MapToken = {
        ...source,
        id: `tok-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: `${source.name} (Cópia)`,
        x: source.x + prev.grid.cellSize,
        y: source.y + prev.grid.cellSize * 0.5,
      };
      return {
        ...prev,
        tokens: [...prev.tokens, copy],
        selectedTokenId: copy.id,
        selectedTextId: null,
      };
    });
  }, []);

  const deleteSelectedToken = useCallback(() => {
    setState((prev) => {
      if (!prev.selectedTokenId) return prev;
      return {
        ...prev,
        tokens: prev.tokens.filter((t) => t.id !== prev.selectedTokenId),
        selectedTokenId: null,
      };
    });
  }, []);

  const replaceTokenId = useCallback((oldId: string, token: MapToken) => {
    setState((prev) => ({
      ...prev,
      tokens: prev.tokens.map((t) => (t.id === oldId ? token : t)),
      selectedTokenId:
        prev.selectedTokenId === oldId ? token.id : prev.selectedTokenId,
    }));
  }, []);

  const addToken = useCallback((token: MapToken) => {
    setState((prev) => ({ ...prev, tokens: [...prev.tokens, token] }));
  }, []);

  const updateTokenById = useCallback(
    (tokenId: string, patch: Partial<MapToken>) => {
      setState((prev) => ({
        ...prev,
        tokens: prev.tokens.map((t) =>
          t.id === tokenId ? { ...t, ...patch } : t
        ),
      }));
    },
    []
  );

  const removeToken = useCallback((tokenId: string) => {
    setState((prev) => ({
      ...prev,
      tokens: prev.tokens.filter((t) => t.id !== tokenId),
      selectedTokenId:
        prev.selectedTokenId === tokenId ? null : prev.selectedTokenId,
    }));
  }, []);

  const getViewportCenterWorld = useCallback(() => {
    const { width, height } = viewportSizeRef.current;
    const { x, y, zoom } = state.camera;
    return { x: (width / 2 - x) / zoom, y: (height / 2 - y) / zoom };
  }, [state.camera]);

  // =========================================================================
  // ANOTAÇÕES DE TEXTO
  // =========================================================================
  const selectText = useCallback((textId: string | null) => {
    setState((prev) => ({
      ...prev,
      selectedTextId: textId,
      selectedTokenId: textId ? null : prev.selectedTokenId,
    }));
  }, []);

  const updateTextToolConfig = useCallback((patch: Partial<TextToolConfig>) => {
    setState((prev) => {
      const nextConfig = { ...prev.textToolConfig, ...patch };
      const nextAnnotations = prev.selectedTextId
        ? prev.textAnnotations.map((t) =>
            t.id === prev.selectedTextId ? { ...t, ...patch } : t
          )
        : prev.textAnnotations;
      return {
        ...prev,
        textToolConfig: nextConfig,
        textAnnotations: nextAnnotations,
      };
    });
  }, []);

  const addTextAnnotation = useCallback(
    (payload: { x: number; y: number; text: string }) => {
      const trimmed = payload.text.trimEnd();
      if (!trimmed.trim()) return;
      setState((prev) => {
        const entry: TextAnnotation = {
          id: `txt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          x: payload.x,
          y: payload.y,
          text: trimmed,
          fontSize: prev.textToolConfig.fontSize,
          color: prev.textToolConfig.color,
          backgroundColor: prev.textToolConfig.backgroundColor || undefined,
          align: prev.textToolConfig.align,
        };
        return {
          ...prev,
          textAnnotations: [...prev.textAnnotations, entry],
          selectedTextId: entry.id,
          selectedTokenId: null,
        };
      });
    },
    []
  );

  const updateTextAnnotation = useCallback(
    (id: string, patch: Partial<TextAnnotation>) => {
      setState((prev) => ({
        ...prev,
        textAnnotations: prev.textAnnotations.map((t) =>
          t.id === id ? { ...t, ...patch } : t
        ),
      }));
    },
    []
  );

  const moveTextAnnotation = useCallback(
    (id: string, x: number, y: number, shouldSnap?: boolean) => {
      setState((prev) => {
        const snap = shouldSnap ?? prev.grid.snapToGrid;
        const cell = prev.grid.cellSize;
        const finalX = snap ? snapCoordinateToGrid(x, cell) : x;
        const finalY = snap ? snapCoordinateToGrid(y, cell) : y;
        return {
          ...prev,
          textAnnotations: prev.textAnnotations.map((t) =>
            t.id === id ? { ...t, x: finalX, y: finalY } : t
          ),
        };
      });
    },
    []
  );

  const deleteTextAnnotation = useCallback((id?: string) => {
    setState((prev) => {
      const targetId = id ?? prev.selectedTextId;
      if (!targetId) return prev;
      return {
        ...prev,
        textAnnotations: prev.textAnnotations.filter((t) => t.id !== targetId),
        selectedTextId:
          prev.selectedTextId === targetId ? null : prev.selectedTextId,
      };
    });
  }, []);

  // =========================================================================
  // DESENHO LIVRE (FREEHAND)
  // =========================================================================
  const updateDrawConfig = useCallback((patch: Partial<DrawConfig>) => {
    setState((prev) => ({
      ...prev,
      drawConfig: { ...prev.drawConfig, ...patch },
    }));
  }, []);

  const appendFreehandStroke = useCallback((stroke: FreehandStroke) => {
    if (stroke.points.length === 0) return;
    setState((prev) => {
      freehandUndoStackRef.current.push(prev.freehandStrokes);
      if (freehandUndoStackRef.current.length > 40) {
        freehandUndoStackRef.current.shift();
      }
      return {
        ...prev,
        freehandStrokes: [...prev.freehandStrokes, stroke],
      };
    });
  }, []);

  const removeFreehandStrokesById = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    const removeSet = new Set(ids);
    setState((prev) => {
      const next = prev.freehandStrokes.filter((s) => !removeSet.has(s.id));
      if (next.length === prev.freehandStrokes.length) return prev;
      freehandUndoStackRef.current.push(prev.freehandStrokes);
      if (freehandUndoStackRef.current.length > 40) {
        freehandUndoStackRef.current.shift();
      }
      return {
        ...prev,
        freehandStrokes: next,
      };
    });
  }, []);

  const undoFreehand = useCallback(() => {
    setState((prev) => {
      const previousSnapshot = freehandUndoStackRef.current.pop();
      if (previousSnapshot) {
        return {
          ...prev,
          freehandStrokes: previousSnapshot,
        };
      }
      if (prev.freehandStrokes.length === 0) return prev;
      return {
        ...prev,
        freehandStrokes: prev.freehandStrokes.slice(0, -1),
      };
    });
  }, []);

  const clearFreehand = useCallback(() => {
    setState((prev) => {
      if (prev.freehandStrokes.length === 0) return prev;
      freehandUndoStackRef.current.push(prev.freehandStrokes);
      if (freehandUndoStackRef.current.length > 40) {
        freehandUndoStackRef.current.shift();
      }
      return {
        ...prev,
        freehandStrokes: [],
      };
    });
  }, []);

  // =========================================================================
  // GRID & FOG OF WAR
  // =========================================================================
  const updateGrid = useCallback((patch: Partial<GridConfig>) => {
    setState((prev) => ({
      ...prev,
      grid: {
        ...prev.grid,
        ...patch,
      },
    }));
  }, []);

  const setFogBrushMode = useCallback(
    (brushMode: FogBrushMode) => {
      setState((prev) => ({
        ...prev,
        fog: { ...prev.fog, brushMode },
      }));
      play('fogSwitch');
    },
    [play]
  );

  const setFogBrushRadius = useCallback((brushRadius: number) => {
    setState((prev) => ({
      ...prev,
      fog: { ...prev.fog, brushRadius },
    }));
  }, []);

  const appendFogStroke = useCallback((stroke: FogStroke) => {
    if (stroke.points.length === 0) return;
    setState((prev) => ({
      ...prev,
      fog: {
        ...prev.fog,
        strokes: [...prev.fog.strokes, stroke],
      },
    }));
  }, []);

  const coverAllWithFog = useCallback(() => {
    setState((prev) => ({
      ...prev,
      fog: {
        ...prev.fog,
        baseState: 'covered',
        strokes: [],
      },
    }));
    play('fogSwitch');
  }, [play]);

  const revealAllFog = useCallback(() => {
    setState((prev) => ({
      ...prev,
      fog: {
        ...prev.fog,
        baseState: 'clear',
        strokes: [],
      },
    }));
    play('fogSwitch');
  }, [play]);

  const serializeMap = useCallback((): string => {
    return JSON.stringify(state, null, 2);
  }, [state]);

  const loadMapState = useCallback(
    (
      snapshot: Partial<TacticalMapState> | null | undefined,
      options?: { preserveCamera?: boolean }
    ) => {
      if (!snapshot || typeof snapshot !== 'object') {
        setState(INITIAL_MAP_STATE);
        return;
      }
      setState((prev) => ({
        background:
          snapshot.background !== undefined
            ? snapshot.background
            : prev.background,
        camera: options?.preserveCamera
          ? prev.camera
          : snapshot.camera ?? INITIAL_MAP_STATE.camera,
        grid: snapshot.grid
          ? { ...INITIAL_MAP_STATE.grid, ...snapshot.grid }
          : INITIAL_MAP_STATE.grid,
        tokens: Array.isArray(snapshot.tokens) ? snapshot.tokens : [],
        selectedTokenId: options?.preserveCamera ? null : snapshot.selectedTokenId ?? null,
        textAnnotations: Array.isArray(snapshot.textAnnotations)
          ? snapshot.textAnnotations
          : [],
        selectedTextId: options?.preserveCamera ? null : snapshot.selectedTextId ?? null,
        textToolConfig: snapshot.textToolConfig
          ? { ...INITIAL_MAP_STATE.textToolConfig, ...snapshot.textToolConfig }
          : INITIAL_MAP_STATE.textToolConfig,
        freehandStrokes: Array.isArray(snapshot.freehandStrokes)
          ? snapshot.freehandStrokes
          : [],
        drawConfig: snapshot.drawConfig
          ? { ...INITIAL_MAP_STATE.drawConfig, ...snapshot.drawConfig }
          : INITIAL_MAP_STATE.drawConfig,
        fog: snapshot.fog
          ? {
              ...INITIAL_MAP_STATE.fog,
              ...snapshot.fog,
              strokes: Array.isArray(snapshot.fog.strokes)
                ? snapshot.fog.strokes
                : [],
            }
          : INITIAL_MAP_STATE.fog,
      }));
    },
    []
  );

  return {
    state,
    activeTool,
    setActiveTool,
    setViewportDimensions,
    setCamera,
    zoomAtPoint,
    resetView,
    uploadBackground,
    addTokensFromFiles,
    selectToken,
    moveToken,
    updateSelectedToken,
    duplicateSelectedToken,
    deleteSelectedToken,
    replaceTokenId,
    addToken,
    updateTokenById,
    removeToken,
    getViewportCenterWorld,
    selectText,
    updateTextToolConfig,
    addTextAnnotation,
    updateTextAnnotation,
    moveTextAnnotation,
    deleteTextAnnotation,
    updateDrawConfig,
    appendFreehandStroke,
    removeFreehandStrokesById,
    undoFreehand,
    clearFreehand,
    updateGrid,
    setFogBrushMode,
    setFogBrushRadius,
    appendFogStroke,
    coverAllWithFog,
    revealAllFog,
    loadMapState,
    serializeMap,
  };
}

export type MapEngine = ReturnType<typeof useMapEngine>;
