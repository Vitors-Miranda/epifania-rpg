import { useCallback, useEffect, useRef, useState } from 'react';
import {
  activateScene as activateSceneApi,
  createScene as createSceneApi,
  createSceneToken,
  deleteScene as deleteSceneApi,
  deleteSceneToken,
  duplicateScene as duplicateSceneApi,
  fetchMusicTracks,
  fetchScene,
  fetchScenes,
  resetSceneFog,
  summonParty as summonPartyApi,
  updateScene,
  updateSceneToken,
} from '../../services/api';
import type { MusicTrackInfo } from '../../types/audio';
import type { CharacterSheetState } from '../../types/character';
import type {
  SceneTokenInfo,
  TacticalScene,
  TokensVitalsUpdatedPayload,
} from '../../types/scene';
import { useHudSound } from '../../sound/SoundProvider';
import type { MapToken } from './types';
import type { MapEngine } from './useMapEngine';
import {
  mapContentSignature,
  mapStateToScenePatch,
  sceneToMapState,
  sceneTokenToMapToken,
} from './sceneMapping';

interface UseMasterScenesArgs {
  campaignId: string | null;
  enabled: boolean;
  engine: MapEngine;
  campaignChars: CharacterSheetState[];
  showToast: (message: string, tone?: 'info' | 'success') => void;
}

export interface CreateSceneForm {
  title: string;
  groupName: string;
  startsWithFullFog: boolean;
  includeCurrentMap: boolean;
}

const tokenDiffPatch = (engineToken: MapToken, serverToken: SceneTokenInfo) => {
  const patch: Record<string, unknown> = {};
  if (Math.abs(engineToken.x - serverToken.x) > 0.001) patch.x = engineToken.x;
  if (Math.abs(engineToken.y - serverToken.y) > 0.001) patch.y = engineToken.y;
  if (Math.abs(engineToken.rotation - serverToken.rotation) > 0.001)
    patch.rotation = engineToken.rotation;
  if (Math.abs(engineToken.sizeInCells - serverToken.size) > 0.001)
    patch.size = engineToken.sizeInCells;
  if (engineToken.name !== serverToken.label) patch.label = engineToken.name;
  if ((engineToken.imageUrl || null) !== (serverToken.imageUrl || null))
    patch.imageUrl = engineToken.imageUrl || null;
  const kind = engineToken.kind ?? serverToken.kind;
  if (kind !== serverToken.kind) patch.kind = kind;
  if (Boolean(engineToken.isHidden) !== serverToken.isHidden)
    patch.isHidden = Boolean(engineToken.isHidden);
  if (Boolean(engineToken.isLocked) !== serverToken.isLocked)
    patch.isLocked = Boolean(engineToken.isLocked);
  if ((engineToken.campaignCharacterId ?? null) !== (serverToken.campaignCharacterId ?? null))
    patch.campaignCharacterId = engineToken.campaignCharacterId ?? null;
  if ((engineToken.characterId ?? null) !== (serverToken.characterId ?? null))
    patch.characterId = engineToken.characterId ?? null;
  if (
    Boolean(engineToken.showVitalsToPlayers ?? true) !==
    (serverToken.showVitalsToPlayers ?? true)
  )
    patch.showVitalsToPlayers = Boolean(engineToken.showVitalsToPlayers ?? true);
  return patch;
};

export function useMasterScenes({
  campaignId,
  enabled,
  engine,
  campaignChars,
  showToast,
}: UseMasterScenesArgs) {
  const { refreshAudioState } = useHudSound();
  const engineRef = useRef(engine);
  engineRef.current = engine;

  const [scenes, setScenes] = useState<TacticalScene[]>([]);
  const [activeSceneId, setActiveSceneId] = useState<string | null>(null);
  const [editingSceneId, setEditingSceneId] = useState<string | null>(null);
  const editingSceneRef = useRef<string | null>(null);
  editingSceneRef.current = editingSceneId;
  const [loadVersion, setLoadVersion] = useState(0);
  const [isBusy, setIsBusy] = useState(false);
  const [tracks, setTracks] = useState<MusicTrackInfo[]>([]);

  const serverTokensRef = useRef<Map<string, SceneTokenInfo>>(new Map());
  const pendingNewRef = useRef<Set<string>>(new Set());
  const pendingDeleteRef = useRef<Set<string>>(new Set());
  const addingCharRef = useRef<Set<string>>(new Set());
  const patchTimersRef = useRef<Map<string, number>>(new Map());
  const loadingRef = useRef(false);
  const lastSavedContentRef = useRef('');
  const campaignRef = useRef<string | null>(campaignId);
  campaignRef.current = campaignId;

  const applyScene = useCallback((scene: TacticalScene, preserveCamera: boolean) => {
    const baseMapState = sceneToMapState(scene);
    const sameScene = editingSceneRef.current === scene.id;
    let mapState = baseMapState;
    if (sameScene) {
      // Recarregar a mesma cena (ex.: reset de Fog ou Trazer Grupo) nao pode
      // descartar tokens locais ainda em criacao nem ressuscitar os que estao
      // sendo removidos. Mantem a fila de sincronizacao em andamento.
      const serverIds = new Set(scene.tokens.map((t) => t.id));
      const pendingDeleted = pendingDeleteRef.current;
      const localTokens = engineRef.current.state.tokens.filter(
        (t) =>
          !serverIds.has(t.id) &&
          !pendingDeleted.has(t.id) &&
          (pendingNewRef.current.has(t.id) || t.id.startsWith('tok-'))
      );
      const keptServerTokens = baseMapState.tokens.filter(
        (t) => !pendingDeleted.has(t.id)
      );
      if (
        localTokens.length > 0 ||
        keptServerTokens.length !== baseMapState.tokens.length
      ) {
        mapState = {
          ...baseMapState,
          tokens: [...keptServerTokens, ...localTokens],
        };
      }
    } else {
      pendingNewRef.current.clear();
      pendingDeleteRef.current.clear();
    }
    serverTokensRef.current = new Map(scene.tokens.map((t) => [t.id, t]));
    lastSavedContentRef.current = mapContentSignature(mapState);
    loadingRef.current = true;
    engineRef.current.loadMapState(mapState, { preserveCamera });
    window.setTimeout(() => {
      loadingRef.current = false;
      setLoadVersion((v) => v + 1);
    }, 0);
  }, []);

  const loadSceneById = useCallback(
    async (sceneId: string, preserveCamera = false) => {
      loadingRef.current = true;
      try {
        const scene = await fetchScene(sceneId);
        applyScene(scene, preserveCamera);
        setEditingSceneId(scene.id);
      } catch (err) {
        loadingRef.current = false;
        showToast(
          err instanceof Error ? err.message : 'Falha ao carregar cena.',
          'info'
        );
      }
    },
    [applyScene, showToast]
  );

  const refreshList = useCallback(
    async (campaignIdToUse?: string) => {
      const id = campaignIdToUse ?? campaignRef.current;
      if (!id) return null;
      const list = await fetchScenes(id);
      setScenes(list.scenes);
      setActiveSceneId(list.activeSceneId);
      return list;
    },
    []
  );

  const flushCurrentScene = useCallback(async () => {
    const sceneId = editingSceneRef.current;
    if (!sceneId) return;
    const state = engineRef.current.state;
    const signature = mapContentSignature(state);
    if (signature === lastSavedContentRef.current) return;
    try {
      await updateScene(sceneId, mapStateToScenePatch(state));
      lastSavedContentRef.current = signature;
    } catch {
      // o autosave tenta novamente
    }
  }, []);

  // Carga inicial: lista de cenas + cena ativa (ou primeira) para edição.
  useEffect(() => {
    if (!enabled || !campaignId) {
      setScenes([]);
      setActiveSceneId(null);
      setEditingSceneId(null);
      lastSavedContentRef.current = '';
      return;
    }
    let cancelled = false;
    loadingRef.current = true;
    setIsBusy(true);
    (async () => {
      try {
        const list = await fetchScenes(campaignId);
        if (cancelled) return;
        setScenes(list.scenes);
        setActiveSceneId(list.activeSceneId);
        const target = list.activeSceneId ?? list.scenes[0]?.id ?? null;
        if (target) {
          const scene = await fetchScene(target);
          if (cancelled) return;
          applyScene(scene, false);
          setEditingSceneId(scene.id);
        }
        const trackList = await fetchMusicTracks().catch(() => []);
        if (!cancelled) setTracks(trackList);
      } catch (err) {
        if (!cancelled) {
          showToast(
            err instanceof Error ? err.message : 'Falha ao carregar cenas.',
            'info'
          );
        }
      } finally {
        if (!cancelled) setIsBusy(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [campaignId, enabled, applyScene, showToast]);

  // Autosave do conteúdo da cena em edição (mapa, grid, fog, desenhos, textos).
  useEffect(() => {
    if (!enabled || !editingSceneId || loadingRef.current) return;
    const signature = mapContentSignature(engine.state);
    if (signature === lastSavedContentRef.current) return;
    const sceneId = editingSceneId;
    const timer = window.setTimeout(async () => {
      try {
        const state = engineRef.current.state;
        const sig = mapContentSignature(state);
        await updateScene(sceneId, mapStateToScenePatch(state));
        if (editingSceneRef.current === sceneId) {
          lastSavedContentRef.current = sig;
        }
      } catch (err) {
        showToast(
          err instanceof Error
            ? `Erro ao salvar cena: ${err.message}`
            : 'Falha ao salvar cena.',
          'info'
        );
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [enabled, editingSceneId, engine.state, loadVersion, showToast]);

  // Sincronização de tokens da cena em edição (criar/editar/remover).
  useEffect(() => {
    if (!enabled || !editingSceneId || loadingRef.current) return;
    const sceneId = editingSceneId;
    const timer = window.setTimeout(() => {
      const currentSceneId = editingSceneRef.current;
      if (currentSceneId !== sceneId || loadingRef.current) return;
      const tokens = engineRef.current.state.tokens;
      const currentIds = new Set(tokens.map((t) => t.id));

      // 1) Novos tokens locais → POST
      for (const token of tokens) {
        if (serverTokensRef.current.has(token.id)) continue;
        if (pendingNewRef.current.has(token.id)) continue;
        pendingNewRef.current.add(token.id);
        const localId = token.id;
        void createSceneToken(sceneId, {
          kind: token.kind ?? 'NPC',
          label: token.name,
          imageUrl: token.imageUrl || null,
          characterId: token.characterId ?? null,
          campaignCharacterId: token.campaignCharacterId ?? null,
          x: token.x,
          y: token.y,
          rotation: token.rotation,
          size: token.sizeInCells,
          isHidden: Boolean(token.isHidden),
          isLocked: Boolean(token.isLocked),
        })
          .then((created) => {
            pendingNewRef.current.delete(localId);
            if (campaignRef.current === null) return;
            if (editingSceneRef.current !== sceneId) return;
            const localStillExists = engineRef.current.state.tokens.some(
              (t) => t.id === localId
            );
            if (!localStillExists) {
              // O token local foi removido/trocado enquanto o POST corria:
              // desfaz no servidor para nao deixar registro orfao na cena.
              void deleteSceneToken(sceneId, created.id)
                .then(() => {
                  if (editingSceneRef.current === sceneId) {
                    serverTokensRef.current.delete(created.id);
                  }
                })
                .catch(() => undefined);
              return;
            }
            serverTokensRef.current.set(created.id, created);
            engineRef.current.replaceTokenId(localId, sceneTokenToMapToken(created));
          })
          .catch((err) => {
            pendingNewRef.current.delete(localId);
            if (editingSceneRef.current === sceneId) {
              engineRef.current.removeToken(localId);
            }
            showToast(
              err instanceof Error
                ? `Erro ao criar token: ${err.message}`
                : 'Falha ao criar token.',
              'info'
            );
          });
      }

      // 2) Tokens removidos localmente → DELETE
      for (const [serverId] of Array.from(serverTokensRef.current.entries())) {
        if (currentIds.has(serverId)) continue;
        if (pendingDeleteRef.current.has(serverId)) continue;
        pendingDeleteRef.current.add(serverId);
        void deleteSceneToken(sceneId, serverId)
          .then(() => {
            pendingDeleteRef.current.delete(serverId);
            serverTokensRef.current.delete(serverId);
          })
          .catch(() => {
            pendingDeleteRef.current.delete(serverId);
          });
      }

      // 3) Tokens alterados → PATCH com debounce
      for (const token of tokens) {
        const serverToken = serverTokensRef.current.get(token.id);
        if (!serverToken) continue;
        const patch = tokenDiffPatch(token, serverToken);
        if (Object.keys(patch).length === 0) continue;
        const existingTimer = patchTimersRef.current.get(token.id);
        if (existingTimer) window.clearTimeout(existingTimer);
        const timerId = window.setTimeout(() => {
          patchTimersRef.current.delete(token.id);
          void updateSceneToken(sceneId, token.id, patch)
            .then((updated) => {
              if (editingSceneRef.current !== sceneId) return;
              serverTokensRef.current.set(updated.id, updated);
            })
            .catch(() => {
              // tenta de novo no próximo movimento
            });
        }, 250);
        patchTimersRef.current.set(token.id, timerId);
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [enabled, editingSceneId, engine.state.tokens, loadVersion, showToast]);

  // Timers pendentes são cancelados ao trocar de cena/campanha.
  useEffect(() => {
    return () => {
      patchTimersRef.current.forEach((timer) => window.clearTimeout(timer));
      patchTimersRef.current.clear();
    };
  }, [campaignId, editingSceneId]);

  // ------------------------------------------------------------------ ações
  const selectScene = useCallback(
    async (sceneId: string) => {
      if (sceneId === editingSceneRef.current) return;
      await flushCurrentScene();
      await loadSceneById(sceneId);
    },
    [flushCurrentScene, loadSceneById]
  );

  const reloadListAndMaybeFix = useCallback(
    async (preferredSceneId?: string | null) => {
      if (!campaignRef.current) return;
      const list = await refreshList();
      if (!list) return;
      const currentEditing = editingSceneRef.current;
      const editingExists = list.scenes.some((s) => s.id === currentEditing);
      if (!editingExists) {
        const fallback =
          preferredSceneId ??
          list.activeSceneId ??
          list.scenes[0]?.id ??
          null;
        if (fallback) await loadSceneById(fallback);
      }
    },
    [loadSceneById, refreshList]
  );

  const activateScene = useCallback(
    async (sceneId: string) => {
      if (!campaignId) return;
      await flushCurrentScene();
      try {
        await activateSceneApi(campaignId, sceneId);
        setActiveSceneId(sceneId);
        setScenes((prev) =>
          prev.map((s) => ({ ...s, isActive: s.id === sceneId }))
        );
        refreshAudioState();
        showToast('Cena ativada para a mesa.', 'success');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Falha ao ativar cena.',
          'info'
        );
      }
    },
    [campaignId, flushCurrentScene, refreshAudioState, showToast]
  );

  const createScene = useCallback(
    async (form: CreateSceneForm) => {
      if (!campaignId) return;
      setIsBusy(true);
      try {
        await flushCurrentScene();
        const payload: Record<string, unknown> = {
          title: form.title.trim() || undefined,
          groupName: form.groupName.trim() || null,
          startsWithFullFog: form.startsWithFullFog,
        };
        if (form.includeCurrentMap) {
          const currentPatch = mapStateToScenePatch(engineRef.current.state);
          Object.assign(payload, currentPatch);
          if (form.startsWithFullFog) {
            payload.fogData = {
              baseState: 'covered',
              brushMode: 'hide',
              brushRadius: 72,
              strokes: [],
            };
          }
        }
        const created = await createSceneApi(campaignId, payload);
        await refreshList();
        await loadSceneById(created.id);
        showToast('Nova cena criada.', 'success');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Falha ao criar cena.',
          'info'
        );
      } finally {
        setIsBusy(false);
      }
    },
    [campaignId, flushCurrentScene, loadSceneById, refreshList, showToast]
  );

  const duplicateScene = useCallback(
    async (sceneId: string) => {
      setIsBusy(true);
      try {
        await flushCurrentScene();
        const copy = await duplicateSceneApi(sceneId);
        await refreshList();
        await loadSceneById(copy.id);
        showToast('Cena duplicada.', 'success');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Falha ao duplicar cena.',
          'info'
        );
      } finally {
        setIsBusy(false);
      }
    },
    [flushCurrentScene, loadSceneById, refreshList, showToast]
  );

  const deleteScene = useCallback(
    async (sceneId: string) => {
      setIsBusy(true);
      try {
        await flushCurrentScene();
        const result = await deleteSceneApi(sceneId);
        await reloadListAndMaybeFix(result.activeSceneId);
        showToast('Cena excluída.', 'success');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Falha ao excluir cena.',
          'info'
        );
      } finally {
        setIsBusy(false);
      }
    },
    [flushCurrentScene, reloadListAndMaybeFix, showToast]
  );

  const updateSceneMeta = useCallback(
    async (sceneId: string, patch: Record<string, unknown>) => {
      try {
        const updated = await updateScene(sceneId, patch);
        setScenes((prev) =>
          prev.map((s) =>
            s.id === sceneId
              ? {
                  ...s,
                  ...updated,
                  tokens: s.tokens,
                  tokenCount: updated.tokenCount,
                }
              : s
          )
        );
        if (patch.defaultMusicMode !== undefined || patch.defaultTrackId !== undefined) {
          showToast('Música padrão da cena atualizada.', 'success');
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Falha ao atualizar cena.',
          'info'
        );
      }
    },
    [showToast]
  );

  const resetFog = useCallback(
    async (sceneId: string, mode: 'cover' | 'reveal') => {
      try {
        const updated = await resetSceneFog(sceneId, mode);
        if (editingSceneRef.current === sceneId) {
          applyScene(updated, true);
        }
        setScenes((prev) =>
          prev.map((s) =>
            s.id === sceneId
              ? { ...s, fogData: updated.fogData, startsWithFullFog: updated.startsWithFullFog }
              : s
          )
        );
        showToast(
          mode === 'cover' ? 'Fog cobrindo toda a cena.' : 'Fog revelado.',
          'success'
        );
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Falha ao resetar Fog.',
          'info'
        );
      }
    },
    [applyScene, showToast]
  );

  const addCharacterToken = useCallback(
    async (sheet: CharacterSheetState) => {
      const sceneId = editingSceneRef.current;
      if (!sceneId || !sheet.id) return;
      // Evita duas requisicoes simultaneas pelo mesmo duplo clique.
      if (addingCharRef.current.has(sheet.id)) return;
      addingCharRef.current.add(sheet.id);
      const state = engineRef.current.state;
      const cell = state.grid.cellSize || 64;
      const center = engineRef.current.getViewportCenterWorld();
      const x = Math.round(center.x / cell) * cell - cell / 2;
      const y = Math.round(center.y / cell) * cell - cell / 2;
      const name =
        [sheet.identity.firstName, sheet.identity.lastName]
          .filter(Boolean)
          .join(' ')
          .trim() || 'Investigador';
      try {
        const created = await createSceneToken(sceneId, {
          kind: sheet.isNpc ? 'NPC' : 'PLAYER',
          label: name,
          imageUrl: sheet.identity.portraitUrl || null,
          characterId: sheet.sourceCharacterId ?? null,
          campaignCharacterId: sheet.id,
          x,
          y,
          rotation: 0,
          size: 1,
        });
        if (editingSceneRef.current !== sceneId) return;
        serverTokensRef.current.set(created.id, created);
        engineRef.current.addToken(sceneTokenToMapToken(created));
        engineRef.current.selectToken(created.id);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Falha ao adicionar token.',
          'info'
        );
      } finally {
        addingCharRef.current.delete(sheet.id);
      }
    },
    [showToast]
  );

  const summonParty = useCallback(async () => {
    const sceneId = editingSceneRef.current;
    if (!sceneId) return;
    const center = engineRef.current.getViewportCenterWorld();
    try {
      const result = await summonPartyApi(sceneId, center.x, center.y);
      if (editingSceneRef.current !== sceneId) return;
      serverTokensRef.current = new Map(result.tokens.map((t) => [t.id, t]));
      const fresh = await fetchScene(sceneId);
      applyScene(fresh, true);
      showToast(
        result.added > 0
          ? `Grupo trazido para a cena (${result.added}).`
          : 'Todos os investigadores já estão nesta cena.',
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Falha ao trazer o grupo.',
        'info'
      );
    }
  }, [applyScene, showToast]);

  const updateToken = useCallback(
    (tokenId: string, patch: Partial<MapToken>) => {
      engineRef.current.updateTokenById(tokenId, patch);
    },
    []
  );

  /**
   * Vincula (ou desvincula) um token a um personagem da campanha via PATCH
   * dedicado; a resposta ja traz linkedCharacter com os vitais atualizados.
   */
  const setTokenCharacter = useCallback(
    async (
      tokenId: string,
      campaignCharacterId: string | null,
      options?: { showVitalsToPlayers?: boolean; useCharacterIdentity?: boolean }
    ) => {
      const sceneId = editingSceneRef.current;
      if (!sceneId) return;
      const sheet = campaignCharacterId
        ? campaignChars.find((c) => c.id === campaignCharacterId) ?? null
        : null;
      const patch: Parameters<typeof updateSceneToken>[2] = {
        campaignCharacterId: campaignCharacterId ?? null,
        characterId: campaignCharacterId ? (sheet?.sourceCharacterId ?? null) : null,
      };
      if (options?.showVitalsToPlayers !== undefined) {
        patch.showVitalsToPlayers = options.showVitalsToPlayers;
      }
      if (sheet && options?.useCharacterIdentity) {
        const name =
          [sheet.identity.firstName, sheet.identity.lastName]
            .filter(Boolean)
            .join(' ')
            .trim() || 'Investigador';
        patch.label = name;
        patch.imageUrl = sheet.identity.portraitUrl || null;
      }
      try {
        const updated = await updateSceneToken(sceneId, tokenId, patch);
        if (editingSceneRef.current !== sceneId) return;
        serverTokensRef.current.set(updated.id, updated);
        engineRef.current.updateTokenById(tokenId, sceneTokenToMapToken(updated));
      } catch (err) {
        showToast(
          err instanceof Error
            ? `Erro ao vincular personagem: ${err.message}`
            : 'Falha ao vincular personagem ao token.',
          'info'
        );
      }
    },
    [campaignChars, showToast]
  );

  const setTokenVitalsVisibility = useCallback(
    async (tokenId: string, showVitalsToPlayers: boolean) => {
      const sceneId = editingSceneRef.current;
      if (!sceneId) return;
      try {
        const updated = await updateSceneToken(sceneId, tokenId, {
          showVitalsToPlayers,
        });
        if (editingSceneRef.current !== sceneId) return;
        serverTokensRef.current.set(updated.id, updated);
        engineRef.current.updateTokenById(tokenId, sceneTokenToMapToken(updated));
      } catch (err) {
        showToast(
          err instanceof Error
            ? `Erro ao atualizar barras: ${err.message}`
            : 'Falha ao atualizar a visibilidade das barras.',
          'info'
        );
      }
    },
    [showToast]
  );

  /** Atualiza na hora os tokens vinculados quando Vida/Estresse mudam. */
  const updateTokenVitals = useCallback(
    (payload: TokensVitalsUpdatedPayload) => {
      for (const token of engineRef.current.state.tokens) {
        const lc = token.linkedCharacter;
        if (!lc) continue;
        const matches =
          lc.id === payload.characterId ||
          token.campaignCharacterId === payload.characterId ||
          token.characterId === payload.characterId;
        if (!matches) continue;
        const next = {
          ...lc,
          hpCurrent: payload.hpCurrent,
          hpMax: payload.hpMax,
          stressCurrent: payload.stressCurrent,
          stressMax: payload.stressMax,
        };
        engineRef.current.updateTokenById(token.id, { linkedCharacter: next });
        const serverToken = serverTokensRef.current.get(token.id);
        if (serverToken) {
          serverTokensRef.current.set(token.id, {
            ...serverToken,
            linkedCharacter: next,
          });
        }
      }
    },
    []
  );

  const removeToken = useCallback((tokenId: string) => {
    engineRef.current.removeToken(tokenId);
  }, []);

  return {
    scenes,
    activeSceneId,
    editingSceneId,
    isBusy,
    tracks,
    campaignChars,
    tokens: engine.state.tokens,
    selectScene,
    activateScene,
    createScene,
    duplicateScene,
    deleteScene,
    updateSceneMeta,
    resetFog,
    addCharacterToken,
    summonParty,
    updateToken,
    setTokenCharacter,
    setTokenVitalsVisibility,
    updateTokenVitals,
    removeToken,
  };
}

export type MasterScenesController = ReturnType<typeof useMasterScenes>;
