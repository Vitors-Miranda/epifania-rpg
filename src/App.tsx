import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { ArrowLeft, CheckCircle2, Info, Loader2, TrainFront } from 'lucide-react';
import { campaignConfig, type AttributeKey } from './config/campaignConfig';
import { AgentHub } from './components/AgentHub';
import { AtributosTab } from './components/AtributosTab';
import { CharacterHub } from './components/CharacterHub';
import { GmTablesTab } from './components/GmTablesTab';
import { InvestigatorPicker } from './components/InvestigatorPicker';
import { MasterPanel } from './components/MasterPanel';
import { OnlineAvatars } from './components/OnlineAvatars';
import { PendingGrantsModal } from './components/PendingGrantsModal';
import {
  MasterWorkspace,
  type MasterSection,
} from './components/MasterWorkspace';
import { EquipamentoTab } from './components/EquipamentoTab';
import { EspecialidadesTab } from './components/EspecialidadesTab';
import { EvidenceBoardModal } from './components/evidence/EvidenceBoardModal';
import { FichaTab } from './components/FichaTab';
import { IdentidadeTab } from './components/IdentidadeTab';
import { OnboardingWizard } from './components/OnboardingWizard';
import { AppShell, type HomeSection } from './components/AppShell';
import { AudioMixer } from './components/AudioMixer';
import { HomeCatalog } from './components/HomeCatalog';
import { FadeUp, SoftScaleIn } from './components/motion/MotionPrimitives';
import { PageTransition } from './components/motion/PageTransition';
import {
  EvidenceBoardSkeleton,
  MasterPanelSkeleton,
  SheetSkeleton,
  TacticalMapSkeleton,
} from './components/ui/LoadingSkeletons';
import { SheetDock } from './components/SheetDock';
import { PlayerFloatingDock } from './components/tactical-map/PlayerFloatingDock';
import { TacticalMapTab } from './components/tactical-map/TacticalMapTab';
import type { TacticalMapState } from './components/tactical-map/types';
import { useMapEngine } from './components/tactical-map/useMapEngine';
import { sceneToMapState } from './components/tactical-map/sceneMapping';
import { useMasterScenes } from './components/tactical-map/useMasterScenes';
import { useHudSound } from './sound/SoundProvider';
import { useTableStatus } from './lib/TableConnectionProvider';
import { TablePausedScreen } from './components/TablePausedScreen';
import { EQUIPMENT_CATALOG } from './data/equipmentCatalog';
import { SPECIALTIES_CATALOG } from './data/specialtiesCatalog';
import {
  acceptPendingGrant,
  adminLogin,
  adminLogout,
  createCampaign,
  createCampaignCharacter,
  createCatalogItem,
  createCharacter,
  deleteCampaign,
  deleteCampaignCharacter,
  deleteCharacter,
  dismissPendingGrant,
  fetchAdminMe,
  fetchCampaign,
  fetchCampaignCharacter,
  fetchCampaignCharacters,
  fetchActiveScene,
  fetchCampaigns,
  fetchCatalog,
  fetchCharacters,
  fetchMyCampaignNote,
  fetchPendingGrants,
  getSessionId,
  getStoredDisplayName,
  heartbeatCampaignSession,
  releaseCampaignSession,
  renameCampaign,
  saveMyCampaignNote,
  selectCampaignCharacter,
  sendPendingGrants,
  setActiveCampaignContext,
  subscribeToCampaignEvents,
  updateCampaignCharacter,
  updateCharacter,
} from './services/api';
import {
  cacheAgents,
  getActiveAgentId,
  readCachedAgents,
  setActiveAgentId,
  setLastCampaignId,
} from './utils/session';
import {
  deleteLocalDraft,
  isLocalDraftId,
  loadLocalDrafts,
  saveLocalDraft,
} from './utils/localCatalog';
import type {
  Campaign,
  CampaignRole,
  PendingGrant,
  SendGrantRequest,
} from './types/campaign';
import type {
  AcquiredTalent,
  CatalogTalent,
  CharacterIdentity,
  CharacterSheetState,
  CurrentSessionState,
  EquipmentItem,
  IdentitySubTab,
  NavTabId,
} from './types/character';
import {
  calculateDerivedMaximums,
  clampCurrentState,
  createInitialSheetState,
  DEFAULT_ATTRIBUTES,
  getAttributeMaxForKey,
  getFullName,
  getMaxTalentsLimit,
  sumAttributePoints,
  sumSkillPoints,
} from './utils/yzeCalculations';

interface ToastState {
  message: string;
  tone: 'info' | 'success';
}

type Subview = null | 'sheet' | 'onboarding';
type OnboardingOrigin =
  | 'master-character'
  | 'master-npc'
  | 'campaign-picker'
  | 'catalog';

const TAB_HEADER_COPY: Record<
  NavTabId,
  { eyebrow: string; title: string; subtitle?: string }
> = {
  ficha: {
    eyebrow: `Sessão de Jogo • ${campaignConfig.ERA}`,
    title: 'Ficha de Mesa',
  },
  atributos: {
    eyebrow: `Configuração Base • ${campaignConfig.ERA}`,
    title: 'Atributos & Escala',
    subtitle:
      'Distribuição dos 14 pontos iniciais, seleção de Atributo-Chave e detalhamento mecânico.',
  },
  especialidades: {
    eyebrow: `Capacidades & Véu • ${campaignConfig.ERA}`,
    title: 'Especialidades e Dons',
    subtitle:
      'Talentos adquiridos, catálogo oficial de Epifania e invocação paranormal.',
  },
  equipamento: {
    eyebrow: `Suprimentos & Carga • ${campaignConfig.ERA}`,
    title: 'Equipamento',
  },
  inventario: {
    eyebrow: `Posse do Agente • ${campaignConfig.ERA}`,
    title: 'Inventário',
  },
  identidade: {
    eyebrow: `Dossiê Investigativo • ${campaignConfig.ERA}`,
    title: 'Identidade do Agente',
  },
  mapa: {
    eyebrow: `Visão do Mestre (VTT) • ${campaignConfig.ERA}`,
    title: 'Mapa Tático',
  },
  gm: {
    eyebrow: `Visão do Mestre (VTT) • ${campaignConfig.ERA}`,
    title: 'Mesa do Mestre',
  },
};

export function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const pathname = location.pathname;
  const { playClueReveal } = useHudSound();
  const { status: tableStatus, retry: retryTable } = useTableStatus();

  const pickerMatch = /^\/campanha\/([^/]+)\/personagens\/?$/.exec(pathname);
  const playerMapMatch = /^\/campanha\/([^/]+)\/mapa\/?$/.exec(pathname);
  const playerEvidenceMatch =
    /^\/campanha\/([^/]+)\/evidencias\/?$/.exec(pathname);
  const masterCampaignMatch =
    /^\/mestre\/campanha\/([^/]+)\/(mapa|fichas|evidencias)\/?$/.exec(pathname);
  const masterCampaignId = masterCampaignMatch?.[1] ?? null;
  const masterSection: MasterSection =
    masterCampaignMatch?.[2] === 'mapa'
      ? 'map'
      : masterCampaignMatch?.[2] === 'evidencias'
        ? 'evidence'
        : 'characters';
  const isPersonagemRoute = /^\/personage(m|ns)\/?$/.test(pathname);
  const isMasterRoot = /^\/mestre\/?$/.test(pathname);
  const isMasterArea = pathname === '/mestre' || pathname.startsWith('/mestre/');

  const [subview, setSubview] = useState<Subview>(null);
  const [onboardingOrigin, setOnboardingOrigin] =
    useState<OnboardingOrigin>('master-character');

  const [isMaster, setIsMaster] = useState(false);
  const [adminChecking, setAdminChecking] = useState(true);

  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [activeCampaign, setActiveCampaign] = useState<Campaign | null>(null);
  const [displayName] = useState<string>(
    () => getStoredDisplayName() || 'Investigador Argus'
  );
  const [isLoadingCampaigns, setIsLoadingCampaigns] = useState<boolean>(true);
  const [pageLoading, setPageLoading] = useState<boolean>(false);
  const [previewAsPlayer, setPreviewAsPlayer] = useState<boolean>(false);

  const [characters, setCharacters] = useState<CharacterSheetState[]>([]);
  const [catalogItems, setCatalogItems] =
    useState<EquipmentItem[]>(EQUIPMENT_CATALOG);
  const [catalogAbilities, setCatalogAbilities] =
    useState<CatalogTalent[]>(SPECIALTIES_CATALOG);
  const [isLoadingHub, setIsLoadingHub] = useState<boolean>(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const [activeAgentId, setActiveAgentIdState] = useState<string | null>(() =>
    getActiveAgentId()
  );
  const [campaignChars, setCampaignChars] = useState<CharacterSheetState[]>([]);
  const [isLoadingCampaignChars, setIsLoadingCampaignChars] = useState(false);
  const [pickerBusyKey, setPickerBusyKey] = useState<string | null>(null);
  const [pendingGrants, setPendingGrants] = useState<PendingGrant[]>([]);
  const [grantBusyId, setGrantBusyId] = useState<string | null>(null);
  const [grantError, setGrantError] = useState<string | null>(null);
  const [hiddenGrantIds, setHiddenGrantIds] = useState<string[]>([]);
  const [usingLocalAgentCache, setUsingLocalAgentCache] = useState<boolean>(false);
  const [agentActionError, setAgentActionError] = useState<string | null>(null);
  const busyAgentId: string | null = null;
  const [localDrafts, setLocalDrafts] = useState<CharacterSheetState[]>(() =>
    loadLocalDrafts()
  );
  const [sheetContext, setSheetContext] = useState<'catalog' | 'campaign'>(
    'campaign'
  );
  const [gmRefreshTick, setGmRefreshTick] = useState<number>(0);

  const [sheet, setSheet] = useState<CharacterSheetState>(() =>
    createInitialSheetState()
  );
  const [activeTab, setActiveTab] = useState<NavTabId>('ficha');
  const [identitySubTab, setIdentitySubTab] =
    useState<IdentitySubTab>('identificacao');
  const [toast, setToast] = useState<ToastState | null>(null);
  const [overloadAlert, setOverloadAlert] = useState<string | null>(null);

  // Notas do Jogador na Campanha
  const [playerNote, setPlayerNote] = useState<string>('');
  const [isSavingNote, setIsSavingNote] = useState<boolean>(false);
  const [noteSavedAt, setNoteSavedAt] = useState<string | null>(null);
  const skipNextNoteSaveRef = useRef<boolean>(true);
  const lastSavedNoteRef = useRef<string>('');

  const mapEngine = useMapEngine();
  const { loadMapState } = mapEngine;

  const skipNextAutoSaveRef = useRef<boolean>(true);
  const lastSavedJsonRef = useRef<string>('');
  const skipNextMapSaveRef = useRef<boolean>(true);
  const [sceneCover, setSceneCover] = useState<boolean>(false);
  const playerSceneRef = useRef<{ sceneId: string | null; updatedAt: string }>({
    sceneId: null,
    updatedAt: '',
  });
  const sceneSwapTokenRef = useRef<number>(0);

  const currentMember = activeCampaign?.currentMember ?? null;
  const isMasterContext = Boolean(
    isMaster && masterCampaignId && activeCampaign?.id === masterCampaignId
  );
  const currentRole: CampaignRole | null = isMasterContext
    ? 'MASTER'
    : currentMember?.role ?? null;
  const pendingCampaign: Campaign | null = pickerMatch
    ? activeCampaign?.id === pickerMatch[1]
      ? activeCampaign
      : campaigns.find((c) => c.id === pickerMatch[1]) ?? null
    : null;
  const isPickerRoute = Boolean(pickerMatch) && subview === null;
  const isPlayerMapRoute = Boolean(playerMapMatch) && subview === null;
  const isPlayerEvidenceRoute =
    Boolean(playerEvidenceMatch) && subview === null;
  const isPlayerCampaignView =
    isPlayerMapRoute || isPlayerEvidenceRoute;

  const showToast = useCallback(
    (message: string, tone: 'info' | 'success' = 'info') => {
      setToast({ message, tone });
    },
    []
  );

  // Cenas do Mapa Tático (Mestre): edição em bastidores, biblioteca e tokens.
  const masterScenes = useMasterScenes({
    campaignId: activeCampaign?.id ?? null,
    enabled: isMasterContext && masterSection === 'map' && subview === null,
    engine: mapEngine,
    campaignChars,
    showToast,
  });

  const preloadSceneImage = useCallback((url: string | null) => {
    if (!url) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const img = new Image();
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      img.onload = done;
      img.onerror = done;
      img.src = url;
      window.setTimeout(done, 2500);
    });
  }, []);

  // Aplica a cena ativa ao jogador. Com fade: cobre a tela, busca e
  // pré-carrega o fundo, aplica fogData + tokens e só então revela.
  const applyPlayerScene = useCallback(
    async (
      campaignId: string,
      options?: { fade?: boolean; preserveCamera?: boolean }
    ) => {
      const swapToken = ++sceneSwapTokenRef.current;
      if (options?.fade) {
        setSceneCover(true);
        await new Promise((resolve) => window.setTimeout(resolve, 380));
      }
      try {
        const scene = await fetchActiveScene(campaignId);
        await preloadSceneImage(scene.backgroundUrl);
        if (swapToken !== sceneSwapTokenRef.current) return;
        skipNextMapSaveRef.current = true;
        loadMapState(sceneToMapState(scene), {
          preserveCamera: Boolean(options?.preserveCamera),
        });
        playerSceneRef.current = {
          sceneId: scene.id,
          updatedAt: scene.updatedAt,
        };
        if (options?.fade) {
          await new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
          );
          if (swapToken === sceneSwapTokenRef.current) {
            setSceneCover(false);
          }
        }
      } catch {
        if (swapToken === sceneSwapTokenRef.current) {
          setSceneCover(false);
        }
      }
    },
    [loadMapState, preloadSceneImage]
  );

  const loadCampaignCharacters = useCallback(async (campaignId: string) => {
    setIsLoadingCampaignChars(true);
    try {
      const list = await fetchCampaignCharacters(campaignId);
      setCampaignChars(list);
    } catch (err) {
      setAgentActionError(
        err instanceof Error
          ? err.message
          : 'Falha ao carregar investigadores da campanha.'
      );
    } finally {
      setIsLoadingCampaignChars(false);
    }
  }, []);

  const grantsSnapshotRef = useRef<{
    campaignId: string | null;
    hydrated: boolean;
    ids: Set<string>;
  }>({ campaignId: null, hydrated: false, ids: new Set() });
  const grantMemberRef = useRef<{
    charId: string | null;
    role: CampaignRole | null;
  }>({ charId: null, role: null });
  grantMemberRef.current = {
    charId: currentMember?.campaignCharacterId ?? null,
    role: currentMember?.role ?? null,
  };

  const loadGrants = useCallback(
    async (campaignId: string) => {
      try {
        const list = await fetchPendingGrants(campaignId);
        const snap = grantsSnapshotRef.current;
        const pending = list.filter((g) => g.status === 'pending');
        if (snap.campaignId !== campaignId || !snap.hydrated) {
          snap.campaignId = campaignId;
          snap.ids = new Set(pending.map((g) => g.id));
          snap.hydrated = true;
        } else {
          const member = grantMemberRef.current;
          const newForMe = pending.some(
            (g) =>
              g.campaignCharacterId === member.charId &&
              !snap.ids.has(g.id)
          );
          snap.ids = new Set(pending.map((g) => g.id));
          if (newForMe && member.role === 'PLAYER') {
            playClueReveal();
          }
        }
        setPendingGrants(list);
      } catch {
        // offline ou sem acesso: mantém a lista atual
      }
    },
    [playClueReveal]
  );

  const loadInitialData = useCallback(async () => {
    setIsLoadingCampaigns(true);
    setApiError(null);
    try {
      // Fichas vêm do serviço 24/7 (ou do proxy local) — independente da mesa.
      const charsRes = await fetchCharacters();
      setCharacters(charsRes);
      cacheAgents(charsRes);
      setLocalDrafts(loadLocalDrafts());
    } catch {
      const cached = readCachedAgents<CharacterSheetState>();
      if (cached.length > 0) {
        setCharacters((prev) => (prev.length > 0 ? prev : cached));
        setUsingLocalAgentCache(true);
      }
      setLocalDrafts(loadLocalDrafts());
    }

    // Dados da mesa ao vivo só são pedidos quando o backend está online.
    if (tableStatus === 'online') {
      try {
        const [me, campsRes, catRes] = await Promise.all([
          fetchAdminMe(),
          fetchCampaigns(),
          fetchCatalog(),
        ]);
        setIsMaster(me);
        setCampaigns(campsRes);
        if (catRes.items.length > 0) setCatalogItems(catRes.items);
        if (catRes.abilities.length > 0) setCatalogAbilities(catRes.abilities);
      } catch (err) {
        setApiError(
          err instanceof Error
            ? err.message
            : 'Serviço de arquivos indisponível no momento.'
        );
      }
    } else {
      setIsMaster(false);
      setCampaigns([]);
    }
    setAdminChecking(false);
    setIsLoadingCampaigns(false);
  }, [tableStatus]);

  const loadHubData = useCallback(async (campaignId?: string) => {
    setIsLoadingHub(true);
    try {
      const charsRes = await fetchCharacters(campaignId);
      setCharacters(charsRes);
      cacheAgents(charsRes);
      setUsingLocalAgentCache(false);
      setLocalDrafts(loadLocalDrafts());
    } catch {
      // Fallback de reconexão rápida: usa o cache local de Agentes se existir
      const cached = readCachedAgents<CharacterSheetState>();
      setCharacters((prev) => {
        if (prev.length > 0 || cached.length === 0) return prev;
        setUsingLocalAgentCache(true);
        return cached;
      });
    }
    if (tableStatus === 'online') {
      try {
        const catRes = await fetchCatalog();
        if (catRes.items.length > 0) setCatalogItems(catRes.items);
        if (catRes.abilities.length > 0) setCatalogAbilities(catRes.abilities);
      } catch {
        // catálogo local embutido permanece disponível
      }
    }
    setIsLoadingHub(false);
  }, [tableStatus]);

  useEffect(() => {
    void loadInitialData();
  }, [loadInitialData]);

  // =========================================================================
  // ROTAS POR URL: /, /personagem, /campanha/:id/personagens, /campanha/:id/mapa,
  // /mestre, /mestre/campanha/:id/fichas, /mestre/campanha/:id/mapa
  // =========================================================================
  useEffect(() => {
    if (subview) return;
    let cancelled = false;

    const run = async () => {
      // Rotas da mesa ao vivo: enquanto offline, a tela de pausa assume.
      if (
        tableStatus !== 'online' &&
        (isMasterArea || Boolean(playerMapMatch) || Boolean(playerEvidenceMatch))
      ) {
        setPageLoading(false);
        return;
      }

      // --- Seleção / criação de investigador (jogador) ---
      if (pickerMatch) {
        const id = pickerMatch[1];
        setPageLoading(true);
        setAgentActionError(null);
        setActiveCampaignContext(id);
        try {
          const camp = await fetchCampaign(id);
          if (cancelled) return;
          setActiveCampaign(camp);
          setLastCampaignId(id);
          void loadHubData();
          void loadCampaignCharacters(id);
        } catch (err) {
          if (!cancelled) {
            setApiError(
              err instanceof Error ? err.message : 'Campanha indisponível.'
            );
          }
        } finally {
          if (!cancelled) setPageLoading(false);
        }
        return;
      }

      // --- Mapa Tático / Quadro de Evidências do jogador ---
      if (playerMapMatch || playerEvidenceMatch) {
        const id = (playerMapMatch?.[1] ?? playerEvidenceMatch?.[1]) as string;
        setPageLoading(true);
        setActiveCampaignContext(id);
        try {
          const camp = await fetchCampaign(id);
          if (cancelled) return;
          const mySessionId = getSessionId();
          const mine =
            camp.currentMember ??
            camp.members.find((m) => m.sessionId === mySessionId) ??
            null;
          const charId = mine?.campaignCharacterId ?? null;
          if (!charId) {
            navigate(`/campanha/${id}/personagens`, { replace: true });
            return;
          }
          // Revalida o vínculo silencioso (também renova a trava de sessão)
          const joined = await selectCampaignCharacter(
            id,
            charId,
            displayName.trim() || undefined
          );
          if (cancelled) return;
          setActiveCampaign(joined);
          setLastCampaignId(id);
          const [activeScene, note, agent] = await Promise.all([
            fetchActiveScene(id).catch(() => null),
            fetchMyCampaignNote(id).catch(() => null),
            fetchCampaignCharacter(id, charId),
          ]);
          if (cancelled) return;
          if (activeScene) {
            skipNextMapSaveRef.current = true;
            loadMapState(sceneToMapState(activeScene));
            playerSceneRef.current = {
              sceneId: activeScene.id,
              updatedAt: activeScene.updatedAt,
            };
          }
          skipNextNoteSaveRef.current = true;
          lastSavedNoteRef.current = note?.content ?? '';
          setPlayerNote(note?.content ?? '');
          setNoteSavedAt(note?.updatedAt ?? null);
          setSheetContext('campaign');
          skipNextAutoSaveRef.current = true;
          lastSavedJsonRef.current = JSON.stringify(agent);
          setSheet(agent);
          setOverloadAlert(null);
          void loadHubData(id);
          void loadGrants(id);
        } catch (err) {
          if (cancelled) return;
          const message =
            err instanceof Error ? err.message : 'Falha ao entrar na mesa.';
          showToast(message, 'info');
          if (err instanceof Error && /em uso|limite|NPCs|vaga/i.test(message)) {
            navigate(`/campanha/${id}/personagens`, { replace: true });
          }
        } finally {
          if (!cancelled) setPageLoading(false);
        }
        return;
      }

      // --- Área do Mestre: campanha (fichas ou mapa) ---
      if (masterCampaignId) {
        if (!isMaster) {
          setPageLoading(false);
          return;
        }
        const id = masterCampaignId;
        setPageLoading(true);
        setActiveCampaignContext(id);
        try {
          const [camp] = await Promise.all([fetchCampaign(id), fetchCatalog()]);
          if (cancelled) return;
          setActiveCampaign(camp);
          setLastCampaignId(id);
          setPreviewAsPlayer(false);
          // As cenas do Mestre são carregadas pelo useMasterScenes.
          await Promise.all([
            loadHubData(id),
            loadCampaignCharacters(id),
            loadGrants(id),
          ]);
        } catch (err) {
          if (!cancelled) {
            setApiError(
              err instanceof Error ? err.message : 'Campanha indisponível.'
            );
          }
        } finally {
          if (!cancelled) setPageLoading(false);
        }
        return;
      }

      // --- Início / Personagem ---
      setPageLoading(false);
      setActiveCampaign(null);
      setActiveCampaignContext(null);
      void loadInitialData();
      if (isPersonagemRoute) void loadHubData();
    };

    void run();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, subview, isMaster, tableStatus]);

  // Sincronização em tempo real via SSE enquanto houver campanha ativa
  useEffect(() => {
    if (!activeCampaign?.id) return;
    const campaignId = activeCampaign.id;
    const mySessionId = getSessionId();

    const attachMyMember = (camp: Campaign): Campaign => ({
      ...camp,
      currentMember:
        camp.members.find((m) => m.sessionId === mySessionId) ??
        camp.currentMember ??
        null,
    });

    const unsubscribe = subscribeToCampaignEvents(campaignId, {
      onLobbyUpdated: (updated) => {
        setActiveCampaign(attachMyMember(updated));
      },
      onCampaignStarted: (updated) => {
        setActiveCampaign(attachMyMember(updated));
      },
      onMapUpdated: (snapshot) => {
        // Jogadores aplicam atualização remota do mapa legado; o Mestre não sobrescreve o editor
        setActiveCampaign((curr) => {
          if (curr?.currentMember?.role === 'PLAYER') {
            skipNextMapSaveRef.current = true;
            loadMapState(snapshot.stateJson as Partial<TacticalMapState>, {
              preserveCamera: true,
            });
          }
          return curr;
        });
      },
      onSceneChanged: () => {
        // Troca ao vivo de cena: fade escuro + preload + fog antes de revelar.
        const playerMapPath = new RegExp(
          `^/campanha/${campaignId}/mapa/?$`
        ).test(window.location.pathname);
        const playerCampaignPath = new RegExp(
          `^/campanha/${campaignId}/`
        ).test(window.location.pathname);
        if (playerMapPath) {
          void applyPlayerScene(campaignId, { fade: true });
        } else if (playerCampaignPath) {
          void applyPlayerScene(campaignId, { preserveCamera: true });
        }
      },
      onSceneUpdated: () => {
        const playerCampaignPath = new RegExp(
          `^/campanha/${campaignId}/`
        ).test(window.location.pathname);
        if (playerCampaignPath) {
          void applyPlayerScene(campaignId, { preserveCamera: true });
        }
      },
      onCharacterUpdated: ({ characterId, character }) => {
        setCharacters((prev) =>
          prev.map((c) => (c.id === characterId ? character : c))
        );
        setCampaignChars((prev) =>
          prev.map((c) => (c.id === characterId ? character : c))
        );
        setSheet((prev) => {
          if (prev.id === characterId) {
            skipNextAutoSaveRef.current = true;
            lastSavedJsonRef.current = JSON.stringify(character);
            return character;
          }
          return prev;
        });
      },
      onCharactersUpdated: () => {
        void loadCampaignCharacters(campaignId);
      },
      onGrantsUpdated: () => {
        void loadGrants(campaignId);
      },
      onGmUpdated: () => {
        setGmRefreshTick((tick) => tick + 1);
      },
    });

    return () => unsubscribe();
  }, [
    activeCampaign?.id,
    loadMapState,
    loadCampaignCharacters,
    loadGrants,
    applyPlayerScene,
  ]);

  // Carrega as pendências ao entrar numa campanha (e limpa ao sair)
  useEffect(() => {
    setGrantError(null);
    setHiddenGrantIds([]);
    grantsSnapshotRef.current = {
      campaignId: activeCampaign?.id ?? null,
      hydrated: false,
      ids: new Set(),
    };
    if (!activeCampaign?.id) {
      setPendingGrants([]);
      return;
    }
    void loadGrants(activeCampaign.id);
  }, [activeCampaign?.id, loadGrants]);

  // Auto-save debounced da Ficha (tela de ficha do Mestre ou Mapa do Jogador)
  useEffect(() => {
    const fichaActive = subview === 'sheet' || isPlayerCampaignView;
    if (!fichaActive || !sheet.id) return;

    if (skipNextAutoSaveRef.current) {
      skipNextAutoSaveRef.current = false;
      lastSavedJsonRef.current = JSON.stringify(sheet);
      return;
    }

    const serialized = JSON.stringify(sheet);
    if (serialized === lastSavedJsonRef.current) return;

    const timer = window.setTimeout(async () => {
      const sheetId = sheet.id!;
      try {
        if (isLocalDraftId(sheetId)) {
          const saved = saveLocalDraft(sheet);
          lastSavedJsonRef.current = serialized;
          setLocalDrafts((prev) => [
            saved,
            ...prev.filter((d) => d.id !== saved.id),
          ]);
          return;
        }

        if (sheetContext === 'campaign' && activeCampaign?.id) {
          const updated = await updateCampaignCharacter(
            activeCampaign.id,
            sheetId,
            sheet
          );
          lastSavedJsonRef.current = serialized;
          setCampaignChars((prev) =>
            prev.map((c) => (c.id === updated.id ? updated : c))
          );
          return;
        }

        const updated = await updateCharacter(sheetId, sheet);
        lastSavedJsonRef.current = serialized;
        setCharacters((prev) =>
          prev.map((c) => (c.id === updated.id ? updated : c))
        );
      } catch (err) {
        showToast(
          err instanceof Error
            ? `Não foi possível salvar: ${err.message}`
            : 'Falha ao salvar as alterações.',
          'info'
        );
      }
    }, 450);

    return () => window.clearTimeout(timer);
  }, [sheet, subview, isPlayerCampaignView, showToast, sheetContext, activeCampaign?.id]);

  // Auto-save debounced do Mapa Tático legado removido: o Mestre salva por cena
  // no hook useMasterScenes (PATCH /api/scenes/:sceneId + sincronização de tokens).

  // Polling leve do jogador no mapa: garante troca de cena/atualizações mesmo
  // se algum evento SSE for perdido.
  useEffect(() => {
    if (!isPlayerMapRoute || !activeCampaign?.id || pageLoading || !sheet.id) {
      return;
    }
    const campaignId = activeCampaign.id;
    let cancelled = false;
    let inFlight = false;
    const check = async () => {
      if (cancelled || inFlight) return;
      inFlight = true;
      try {
        const scene = await fetchActiveScene(campaignId);
        if (cancelled) return;
        const prev = playerSceneRef.current;
        if (scene.id !== prev.sceneId) {
          await applyPlayerScene(campaignId, { fade: true });
        } else if (scene.updatedAt !== prev.updatedAt) {
          await applyPlayerScene(campaignId, { preserveCamera: true });
        }
      } catch {
        // silencioso; tenta no próximo ciclo
      } finally {
        inFlight = false;
      }
    };
    const timer = window.setInterval(() => void check(), 8000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [
    isPlayerMapRoute,
    activeCampaign?.id,
    pageLoading,
    sheet.id,
    applyPlayerScene,
  ]);

  // Auto-save debounced das Anotações do Jogador
  useEffect(() => {
    if (!activeCampaign?.id || !isPlayerCampaignView) return;

    if (skipNextNoteSaveRef.current) {
      skipNextNoteSaveRef.current = false;
      lastSavedNoteRef.current = playerNote;
      return;
    }
    if (playerNote === lastSavedNoteRef.current) return;

    const timer = window.setTimeout(async () => {
      setIsSavingNote(true);
      try {
        const saved = await saveMyCampaignNote(activeCampaign.id, playerNote);
        lastSavedNoteRef.current = playerNote;
        setNoteSavedAt(saved.updatedAt);
      } catch {
        // silent fallback
      } finally {
        setIsSavingNote(false);
      }
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [activeCampaign?.id, playerNote, isPlayerCampaignView]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Heartbeat da trava de sessão do Agente (a cada 20s) + liberação ao fechar a aba.
  useEffect(() => {
    if (!isPlayerCampaignView || !activeCampaign?.id || !currentMember) return;
    if (currentMember.role !== 'PLAYER') return;

    const campaignId = activeCampaign.id;
    let stopped = false;

    const beat = async () => {
      try {
        await heartbeatCampaignSession(campaignId);
      } catch (err) {
        if (stopped) return;
        const message =
          err instanceof Error ? err.message : 'Sessão encerrada.';
        if (
          message.includes('outro dispositivo') ||
          message.includes('não está mais ativa')
        ) {
          stopped = true;
          setActiveAgentId(null);
          setActiveCampaignContext(null);
          setActiveCampaign(null);
          setLastCampaignId(null);
          setSubview(null);
          showToast(message, 'info');
          navigate('/', { replace: true });
          void loadInitialData();
        }
      }
    };

    void beat();
    const timer = window.setInterval(() => {
      if (!stopped) void beat();
    }, 20_000);

    const onPageHide = () => {
      window.setTimeout(() => void releaseCampaignSession(campaignId), 0);
    };
    window.addEventListener('pagehide', onPageHide);

    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [
    activeCampaign?.id,
    currentMember,
    isPlayerCampaignView,
    showToast,
    navigate,
    loadInitialData,
  ]);

  const derived = useMemo(
    () => calculateDerivedMaximums(sheet.attributes),
    [sheet.attributes]
  );
  const usedPoints = useMemo(
    () => sumAttributePoints(sheet.attributes),
    [sheet.attributes]
  );
  const maxTalentsLimit = useMemo(
    () => getMaxTalentsLimit(sheet.attributes),
    [sheet.attributes]
  );

  // =========================================================================
  // NAVEGAÇÃO E VÍNCULO SILENCIOSO
  // =========================================================================
  const handleShellNavigate = (section: HomeSection) => {
    setSubview(null);
    navigate(section === 'personagem' ? '/personagem' : '/');
  };

  /** Início: 1 clique retoma o Mapa Tático se já houver investigador vinculado. */
  const handleEnterCampaignFromHome = async (camp: Campaign) => {
    const mySessionId = getSessionId();
    const mine =
      camp.myMembership ??
      (camp.currentMember?.sessionId === mySessionId
        ? {
            campaignCharacterId: camp.currentMember.campaignCharacterId ?? null,
          }
        : null);
    setActiveCampaignContext(camp.id);
    if (mine?.campaignCharacterId) {
      navigate(`/campanha/${camp.id}/mapa`);
    } else {
      navigate(`/campanha/${camp.id}/personagens`);
    }
  };

  /** Chama o vínculo transacional no servidor e redireciona ao Mapa Tático. */
  const bindAndEnterMap = async (
    camp: Campaign,
    instance: CharacterSheetState,
    busyKey: string | null
  ) => {
    if (!instance.id) return;
    setAgentActionError(null);
    if (busyKey) setPickerBusyKey(busyKey);
    try {
      const joined = await selectCampaignCharacter(
        camp.id,
        instance.id,
        displayName.trim() || undefined
      );
      setActiveCampaignContext(joined.id);
      setActiveCampaign(joined);
      setSubview(null);
      navigate(`/campanha/${joined.id}/mapa`);
      showToast(
        `Você entrou como ${getFullName(instance.identity.firstName, instance.identity.lastName)}.`,
        'success'
      );
    } catch (err) {
      setAgentActionError(
        err instanceof Error
          ? err.message
          : 'Não foi possível vincular o investigador.'
      );
    } finally {
      setPickerBusyKey(null);
    }
  };

  const handlePickCampaignInvestigator = async (
    instance: CharacterSheetState
  ) => {
    const camp = pendingCampaign ?? activeCampaign;
    if (!camp || !instance.id) return;
    await bindAndEnterMap(camp, instance, `pick:${instance.id}`);
  };

  const handleImportCatalogToCampaign = async (
    catalogChar: CharacterSheetState
  ) => {
    const camp = pendingCampaign ?? activeCampaign;
    if (!camp || !catalogChar.id) return;
    setAgentActionError(null);
    setPickerBusyKey(`import:${catalogChar.id}`);
    try {
      const created = isLocalDraftId(catalogChar.id)
        ? await createCampaignCharacter(camp.id, { snapshot: catalogChar })
        : await createCampaignCharacter(camp.id, {
            sourceCharacterId: catalogChar.id,
          });
      setCampaignChars((prev) => [...prev, created]);
      await bindAndEnterMap(camp, created, null);
    } catch (err) {
      setAgentActionError(
        err instanceof Error
          ? err.message
          : 'Falha ao importar personagem do catálogo.'
      );
      setPickerBusyKey(null);
    }
  };

  const handleChangeAgent = () => {
    if (!activeCampaign) return;
    setSubview(null);
    navigate(`/campanha/${activeCampaign.id}/personagens`);
  };

  const handlePickerBack = () => {
    setAgentActionError(null);
    setPendingGrants([]);
    navigate('/');
  };

  // =========================================================================
  // ÁREA DO MESTRE (Admin Universal)
  // =========================================================================
  const handleAdminLogin = async (password: string) => {
    await adminLogin(password);
    setIsMaster(true);
    await loadInitialData();
    showToast('Bem-vindo, Mestre.', 'success');
  };

  const handleAdminLogout = async () => {
    try {
      await adminLogout();
    } catch {
      // ignore
    }
    setIsMaster(false);
    setCampaigns([]);
    setActiveCampaign(null);
    setActiveCampaignContext(null);
    setSubview(null);
    navigate('/mestre');
    void loadInitialData();
  };

  const handleMasterCreateCampaign = async (name: string) => {
    await createCampaign({ name, displayName: 'Mestre', joinAs: 'MASTER' });
    await loadInitialData();
    showToast(`Campanha "${name}" criada (ACTIVE).`, 'success');
  };

  const handleMasterRenameCampaign = async (id: string, name: string) => {
    await renameCampaign(id, name);
    await loadInitialData();
    showToast('Campanha renomeada.', 'success');
  };

  const handleMasterDeleteCampaign = async (id: string) => {
    await deleteCampaign(id);
    setCampaigns((prev) => prev.filter((c) => c.id !== id));
    if (activeCampaign?.id === id) {
      setActiveCampaign(null);
      setActiveCampaignContext(null);
    }
    showToast('Campanha excluída.', 'info');
  };

  // =========================================================================
  // FICHA / ONBOARDING
  // =========================================================================
  const handleSelectCharacter = async (selected: CharacterSheetState) => {
    const isCampaignInstance = campaignChars.some((c) => c.id === selected.id);
    setSheetContext(isCampaignInstance ? 'campaign' : 'catalog');
    skipNextAutoSaveRef.current = true;
    lastSavedJsonRef.current = JSON.stringify(selected);
    setSheet(selected);
    setActiveTab('ficha');
    setIdentitySubTab('identificacao');
    setOverloadAlert(null);
    setSubview('sheet');
  };

  const handleReturnToHub = async () => {
    if (sheetContext === 'catalog') {
      setSubview(null);
      navigate('/personagem');
      void loadHubData();
      return;
    }
    if (currentRole === 'PLAYER' && activeCampaign) {
      handleChangeAgent();
      return;
    }
    if (sheetContext === 'campaign' && activeCampaign) {
      setSubview(null);
      void loadCampaignCharacters(activeCampaign.id);
      return;
    }
    setSubview(null);
    void loadHubData(activeCampaign?.id);
  };

  const handleDeleteCharacter = async (id: string) => {
    if (isLocalDraftId(id)) {
      deleteLocalDraft(id);
      setLocalDrafts((prev) => prev.filter((d) => d.id !== id));
    } else {
      await deleteCharacter(id);
      setCharacters((prev) => prev.filter((c) => c.id !== id));
    }
    if (activeAgentId === id) {
      setActiveAgentId(null);
      setActiveAgentIdState(null);
    }
    showToast('Investigador removido do arquivo da Agência.', 'info');
  };

  const handleDeleteCampaignCharacter = async (id: string) => {
    if (!activeCampaign) return;
    await deleteCampaignCharacter(activeCampaign.id, id);
    setCampaignChars((prev) => prev.filter((c) => c.id !== id));
    showToast('Personagem removido da campanha.', 'info');
  };

  const handleEditCatalogCharacter = (char: CharacterSheetState) => {
    setSheetContext('catalog');
    skipNextAutoSaveRef.current = true;
    lastSavedJsonRef.current = JSON.stringify(char);
    setSheet(char);
    setActiveTab('ficha');
    setIdentitySubTab('identificacao');
    setOverloadAlert(null);
    setSubview('sheet');
  };

  const handleSaveWizardDraft = (draftSheet: CharacterSheetState) => {
    const prepared: CharacterSheetState = {
      ...draftSheet,
      identity: {
        ...draftSheet.identity,
        firstName: draftSheet.identity.firstName.trim() || 'Novo',
        lastName: draftSheet.identity.lastName.trim() || 'Investigador',
        archetype:
          draftSheet.identity.archetype.trim() || 'Investigador de Campo',
      },
    };
    const saved = saveLocalDraft(prepared);
    setLocalDrafts((prev) => [saved, ...prev.filter((d) => d.id !== saved.id)]);
    showToast(
      `Rascunho "${getFullName(saved.identity.firstName, saved.identity.lastName)}" guardado no catálogo local.`,
      'success'
    );
  };

  const handleCompleteOnboarding = async (newSheet: CharacterSheetState) => {
    const createdFullName = getFullName(
      newSheet.identity.firstName,
      newSheet.identity.lastName
    );

    // + Novo Investigador dentro da campanha (jogador): cria a instância e entra na mesa
    if (onboardingOrigin === 'campaign-picker') {
      const camp = pendingCampaign ?? activeCampaign;
      if (!camp) {
        setSubview(null);
        navigate('/');
        return;
      }
      setPickerBusyKey('__create__');
      try {
        const created = await createCampaignCharacter(camp.id, {
          snapshot: newSheet,
        });
        setCampaignChars((prev) => [...prev, created]);
        await bindAndEnterMap(camp, created, null);
      } catch (err) {
        setAgentActionError(
          err instanceof Error
            ? err.message
            : 'Falha ao criar investigador na campanha.'
        );
        setPickerBusyKey(null);
        setSubview(null);
      }
      return;
    }

    // + Criar Investigador / NPC no painel do Mestre (instância da campanha)
    if (activeCampaign && currentRole === 'MASTER') {
      const asNpc = onboardingOrigin === 'master-npc' || newSheet.isNpc === true;
      try {
        const created = await createCampaignCharacter(activeCampaign.id, {
          snapshot: { ...newSheet, isNpc: asNpc },
          isNpc: asNpc,
        });
        setCampaignChars((prev) => [...prev, created]);
        setSheetContext('campaign');
        skipNextAutoSaveRef.current = true;
        lastSavedJsonRef.current = JSON.stringify(created);
        setSheet(created);
        setActiveTab('ficha');
        setIdentitySubTab('identificacao');
        setOverloadAlert(null);
        setSubview('sheet');
        showToast(
          asNpc
            ? `NPC/Criatura ${createdFullName} criado nesta campanha.`
            : `Investigador ${createdFullName} criado nesta campanha.`,
          'success'
        );
      } catch (err) {
        showToast(
          err instanceof Error
            ? err.message
            : 'Falha ao criar investigador na campanha.',
          'info'
        );
      }
      return;
    }

    // + Criar Investigador no catálogo global (/personagem ou /personagens) — disponível para jogadores e Mestre
    if (onboardingOrigin === 'catalog') {
      const safeSheet: CharacterSheetState = {
        ...newSheet,
        isNpc: isMaster ? Boolean(newSheet.isNpc) : false,
      };
      try {
        const created = await createCharacter(safeSheet);
        setCharacters((prev) => [created, ...prev]);
        setSheetContext('catalog');
        skipNextAutoSaveRef.current = true;
        lastSavedJsonRef.current = JSON.stringify(created);
        setSheet(created);
        setActiveTab('ficha');
        setIdentitySubTab('identificacao');
        setOverloadAlert(null);
        setSubview('sheet');
        showToast(
          `Investigador ${createdFullName} criado e salvo no arquivo.`,
          'success'
        );
      } catch (err) {
        showToast(
          err instanceof Error
            ? err.message
            : 'Não foi possível registrar o novo investigador.',
          'info'
        );
        throw err;
      }
      return;
    }

    setSubview(null);
  };

  // Handlers da Ficha
  const handleUpdateIdentity = (identity: CharacterIdentity) => {
    setSheet((prev) => ({
      ...prev,
      identity,
      lastSavedAt: new Date().toISOString(),
    }));
  };

  const handleChangeAttribute = (key: AttributeKey, delta: number) => {
    setSheet((prev) => {
      const currentVal = prev.attributes[key];
      const nextVal = currentVal + delta;
      const maxAllowed = getAttributeMaxForKey(key, prev.keyAttribute);

      if (
        nextVal < campaignConfig.MIN_BASE_ATTRIBUTE ||
        nextVal > maxAllowed
      ) {
        return prev;
      }

      const nextAttributes = {
        ...prev.attributes,
        [key]: nextVal,
      };

      if (
        sumAttributePoints(nextAttributes) >
        campaignConfig.STARTING_ATTRIBUTE_POINTS
      ) {
        return prev;
      }

      const nextMaxTalents = getMaxTalentsLimit(nextAttributes);
      if (prev.talents.length > nextMaxTalents) {
        showToast(
          `Remova Especialidades/Dons antes de reduzir INT/PRE (teto atual: ${nextMaxTalents}).`,
          'info'
        );
        return prev;
      }

      const nextDerived = calculateDerivedMaximums(nextAttributes);

      return {
        ...prev,
        attributes: nextAttributes,
        current: clampCurrentState(prev.current, nextDerived),
        lastSavedAt: new Date().toISOString(),
      };
    });
  };

  const handleSelectKeyAttribute = (key: AttributeKey) => {
    let clamped = false;
    setSheet((prev) => {
      const nextAttributes = { ...prev.attributes };
      (Object.keys(nextAttributes) as AttributeKey[]).forEach((k) => {
        if (
          k !== key &&
          nextAttributes[k] > campaignConfig.MAX_NORMAL_ATTRIBUTE
        ) {
          nextAttributes[k] = campaignConfig.MAX_NORMAL_ATTRIBUTE;
          clamped = true;
        }
      });

      const nextDerived = calculateDerivedMaximums(nextAttributes);

      return {
        ...prev,
        keyAttribute: key,
        attributes: nextAttributes,
        current: clampCurrentState(prev.current, nextDerived),
        lastSavedAt: new Date().toISOString(),
      };
    });

    if (clamped) {
      showToast(
        'O atributo anterior foi ajustado para o limite comum (4) ao trocar o Atributo-Chave.',
        'info'
      );
    }
  };

  const handleResetAttributes = () => {
    setSheet((prev) => {
      const nextAttributes = { ...DEFAULT_ATTRIBUTES };
      const nextDerived = calculateDerivedMaximums(nextAttributes);
      const nextMaxTalents = getMaxTalentsLimit(nextAttributes);

      return {
        ...prev,
        attributes: nextAttributes,
        keyAttribute: 'INT',
        talents: prev.talents.slice(0, nextMaxTalents),
        current: clampCurrentState(prev.current, nextDerived),
        lastSavedAt: new Date().toISOString(),
      };
    });
    showToast('Atributos base restaurados para a distribuição inicial.', 'info');
  };

  const handleChangeCurrent = (
    field: keyof CurrentSessionState,
    delta: number
  ) => {
    setSheet((prev) => {
      const nextCurrent = clampCurrentState(
        {
          ...prev.current,
          [field]: prev.current[field] + delta,
        },
        derived
      );
      return {
        ...prev,
        current: nextCurrent,
        lastSavedAt: new Date().toISOString(),
      };
    });
  };

  const handleResetCurrent = () => {
    setSheet((prev) => ({
      ...prev,
      current: {
        ...prev.current,
        health: derived.maxHealth,
        stress: 0,
        sanity: derived.maxSanity,
      },
      lastSavedAt: new Date().toISOString(),
    }));
    showToast(
      'Estado Atual restaurado (Vida e Sanidade no máximo, Estresse em 0).',
      'success'
    );
  };

  const handleChangeSkillLevel = (skillId: string, delta: number) => {
    setSheet((prev) => {
      const curr = prev.skills[skillId] ?? 0;
      const next = curr + delta;

      if (next < 0 || next > campaignConfig.MAX_SKILL_CREATION_LEVEL) {
        return prev;
      }

      const nextSkills = {
        ...prev.skills,
        [skillId]: next,
      };

      if (sumSkillPoints(nextSkills) > campaignConfig.STARTING_SKILL_POINTS) {
        showToast(
          `Limite máximo de ${campaignConfig.STARTING_SKILL_POINTS} pontos de perícias atingido.`,
          'info'
        );
        return prev;
      }

      return {
        ...prev,
        skills: nextSkills,
        lastSavedAt: new Date().toISOString(),
      };
    });
  };

  const handlePushRoll = (stressAdded: number) => {
    setSheet((prev) => {
      const nextStress = Math.min(
        derived.maxStress,
        prev.current.stress + stressAdded
      );
      return {
        ...prev,
        current: { ...prev.current, stress: nextStress },
        lastSavedAt: new Date().toISOString(),
      };
    });
    if (stressAdded > 0) {
      showToast('Rolagem forçada tirou 1: +1 Estresse adicionado.', 'info');
    } else {
      showToast(
        'Rolagem forçada sem nenhum 1: nenhum Estresse adicionado.',
        'success'
      );
    }
  };

  const handleDomHazardSanityLoss = () => {
    setSheet((prev) => ({
      ...prev,
      current: {
        ...prev.current,
        sanity: Math.max(0, prev.current.sanity - 1),
      },
      lastSavedAt: new Date().toISOString(),
    }));
    showToast('Azar na Rolagem de Dom (1): perda direta de −1 Sanidade!', 'info');
  };

  const handleUsePride = () => {
    setSheet((prev) => ({
      ...prev,
      identity: { ...prev.identity, prideUsedInSession: true },
      lastSavedAt: new Date().toISOString(),
    }));
    showToast('Orgulho usado na sessão: +1 sucesso automático aplicado.', 'success');
  };

  const handleAddTalent = (talent: AcquiredTalent) => {
    setSheet((prev) => {
      const limit = getMaxTalentsLimit(prev.attributes);
      if (prev.talents.length >= limit) {
        showToast(
          `Limite máximo de ${limit} Especialidades/Dons atingido.`,
          'info'
        );
        return prev;
      }
      return {
        ...prev,
        talents: [...prev.talents, talent],
        lastSavedAt: new Date().toISOString(),
      };
    });
    showToast(`"${talent.name}" adicionado à ficha.`, 'success');
  };

  const handleRemoveTalent = (instanceId: string) => {
    setSheet((prev) => ({
      ...prev,
      talents: prev.talents.filter((t) => t.instanceId !== instanceId),
      lastSavedAt: new Date().toISOString(),
    }));
  };

  const handleUpdateTalentPotency = (instanceId: string, potency: number) => {
    setSheet((prev) => ({
      ...prev,
      talents: prev.talents.map((t) =>
        t.instanceId === instanceId ? { ...t, selectedPotency: potency } : t
      ),
      lastSavedAt: new Date().toISOString(),
    }));
  };

  const applyDomStressAndOverload = (stressCost: number): number => {
    const rawStress = sheet.current.stress + stressCost;
    const overload = Math.max(0, rawStress - derived.maxStress);

    setSheet((prev) => {
      const prevRaw = prev.current.stress + stressCost;
      const drain = Math.max(0, prevRaw - derived.maxStress);
      return {
        ...prev,
        current: {
          ...prev.current,
          stress: Math.min(derived.maxStress, prevRaw),
          sanity: Math.max(0, prev.current.sanity - drain),
        },
        lastSavedAt: new Date().toISOString(),
      };
    });

    if (overload > 0) {
      const msg = `Sobrecarga Mental! -${overload} Sanidade e role na Tabela de Pânico`;
      setOverloadAlert(msg);
      showToast(msg, 'info');
    } else {
      setOverloadAlert(null);
    }
    return overload;
  };

  const handleInvokeDomFromCatalog = (
    talent: AcquiredTalent,
    stressCost: number,
    dice: number[]
  ): { sanityDrain: number } => {
    const sanityDrain = applyDomStressAndOverload(stressCost);
    const hasOne = dice.includes(1);
    const successes = dice.filter((d) => d === 6).length;

    if (hasOne) {
      setSheet((prev) => ({
        ...prev,
        current: {
          ...prev.current,
          sanity: Math.max(0, prev.current.sanity - 1),
        },
        lastSavedAt: new Date().toISOString(),
      }));
    }

    if (sanityDrain > 0) {
      showToast(
        `Sobrecarga Mental! -${sanityDrain} Sanidade e role na Tabela de Pânico`,
        'info'
      );
    } else if (hasOne) {
      showToast(
        `Azar ao invocar ${talent.name} (1): −1 Sanidade! (${successes} sucessos)`,
        'info'
      );
    } else {
      showToast(
        `${talent.name} invocado: ${successes} sucesso(s) • +${stressCost} Estresse.`,
        'success'
      );
    }
    return { sanityDrain };
  };

  const handleBuyItem = (item: EquipmentItem, quantity: number) => {
    const totalCost = item.price * quantity;
    if (sheet.moneyBalance < totalCost) {
      showToast(
        `Saldo insuficiente para adquirir ${item.name} ($${totalCost}).`,
        'info'
      );
      return;
    }
    setSheet((prev) => {
      const existing = prev.inventory.find((entry) => entry.itemId === item.id);
      const nextInventory = existing
        ? prev.inventory.map((entry) =>
            entry.itemId === item.id
              ? { ...entry, quantity: entry.quantity + quantity }
              : entry
          )
        : [...prev.inventory, { itemId: item.id, quantity }];

      return {
        ...prev,
        inventory: nextInventory,
        moneyBalance: Math.max(0, prev.moneyBalance - totalCost),
        moneySpent: prev.moneySpent + totalCost,
        lastSavedAt: new Date().toISOString(),
      };
    });
    showToast(
      `${quantity}× ${item.name} adicionado ao inventário (−$${totalCost}).`,
      'success'
    );
  };

  const handleSellOrRemoveItem = (
    item: EquipmentItem,
    quantityToSell: number
  ) => {
    const refund = item.price * quantityToSell;
    setSheet((prev) => {
      const nextInventory = prev.inventory
        .map((entry) =>
          entry.itemId === item.id
            ? { ...entry, quantity: entry.quantity - quantityToSell }
            : entry
        )
        .filter((entry) => entry.quantity > 0);
      return {
        ...prev,
        inventory: nextInventory,
        moneyBalance: prev.moneyBalance + refund,
        moneySpent: Math.max(0, prev.moneySpent - refund),
        lastSavedAt: new Date().toISOString(),
      };
    });
    showToast(
      `${quantityToSell}× ${item.name} removido (+$${refund} devolvidos ao saldo).`,
      'info'
    );
  };

  const handleAddCustomItem = async (item: EquipmentItem) => {
    let savedItem = item;
    try {
      savedItem = await createCatalogItem(item);
      setCatalogItems((prev) => [...prev, savedItem]);
    } catch {
      // Fallback local caso servidor momentaneamente indisponível
    }
    setSheet((prev) => ({
      ...prev,
      customEquipment: [...prev.customEquipment, savedItem],
      inventory: [...prev.inventory, { itemId: savedItem.id, quantity: 1 }],
      lastSavedAt: new Date().toISOString(),
    }));
    showToast(
      `"${savedItem.name}" cadastrado no catálogo e adicionado ao inventário.`,
      'success'
    );
  };

  const handleUpdateMoneyBalance = (nextBalance: number) => {
    setSheet((prev) => ({
      ...prev,
      moneyBalance: Math.max(0, nextBalance),
      lastSavedAt: new Date().toISOString(),
    }));
    showToast(`Saldo atualizado para $${Math.max(0, nextBalance)}.`, 'success');
  };

  const handleInvokeDomWithStress = (
    talent: AcquiredTalent,
    stressCost: number
  ) => {
    const overload = applyDomStressAndOverload(stressCost);
    if (overload === 0) {
      showToast(
        `Invocando ${talent.name} (+${stressCost} Estresse) • Ocultismo enviado ao rolador.`,
        'success'
      );
    }
  };

  const handleAdjustArmorRating = (
    itemId: string,
    delta: number,
    defaultRating: number
  ) => {
    setSheet((prev) => {
      const currentVal = prev.armorRatings[itemId] ?? defaultRating;
      const nextVal = Math.min(10, Math.max(0, currentVal + delta));
      return {
        ...prev,
        armorRatings: { ...prev.armorRatings, [itemId]: nextVal },
        lastSavedAt: new Date().toISOString(),
      };
    });
  };

  const handleAdjustConsumableQty = (item: EquipmentItem, delta: number) => {
    setSheet((prev) => {
      const nextInventory = prev.inventory
        .map((entry) =>
          entry.itemId === item.id
            ? { ...entry, quantity: entry.quantity + delta }
            : entry
        )
        .filter((entry) => entry.quantity > 0);
      return {
        ...prev,
        inventory: nextInventory,
        lastSavedAt: new Date().toISOString(),
      };
    });
  };

  // =========================================================================
  // PENDÊNCIAS / RECOMPENSAS DO MESTRE
  // =========================================================================
  const handleSendGrants = async (body: SendGrantRequest) => {
    if (!activeCampaign) return;
    const created = await sendPendingGrants(activeCampaign.id, body);
    setPendingGrants((prev) => [...created, ...prev]);
    showToast(
      created.length > 1
        ? `Recompensa enviada para ${created.length} investigadores.`
        : 'Recompensa enviada ao jogador.',
      'success'
    );
  };

  const handleAcceptGrant = async (grant: PendingGrant) => {
    if (!activeCampaign) return;
    setGrantBusyId(grant.id);
    setGrantError(null);
    try {
      const res = await acceptPendingGrant(activeCampaign.id, grant.id);
      setPendingGrants((prev) =>
        prev.map((g) => (g.id === grant.id ? res.grant : g))
      );
      setCampaignChars((prev) =>
        prev.map((c) => (c.id === res.character.id ? res.character : c))
      );
      if (sheet.id === res.character.id) {
        skipNextAutoSaveRef.current = true;
        lastSavedJsonRef.current = JSON.stringify(res.character);
        setSheet(res.character);
      }
      showToast(
        grant.type === 'item'
          ? 'Item adicionado ao Inventário.'
          : grant.type === 'skill'
            ? 'Perícia aplicada à ficha.'
            : 'Atributo aplicado à ficha.',
        'success'
      );
    } catch (err) {
      setGrantError(
        err instanceof Error ? err.message : 'Falha ao aceitar a pendência.'
      );
    } finally {
      setGrantBusyId(null);
    }
  };

  const handleDismissGrant = async (grant: PendingGrant) => {
    if (!activeCampaign) return;
    setGrantBusyId(grant.id);
    setGrantError(null);
    try {
      const res = await dismissPendingGrant(activeCampaign.id, grant.id);
      setPendingGrants((prev) =>
        prev.map((g) => (g.id === grant.id ? res.grant : g))
      );
    } catch (err) {
      setGrantError(
        err instanceof Error ? err.message : 'Falha ao descartar a pendência.'
      );
    } finally {
      setGrantBusyId(null);
    }
  };

  const handleToggleEquipped = (itemId: string) => {
    setSheet((prev) => ({
      ...prev,
      inventory: prev.inventory.map((entry) =>
        entry.itemId === itemId
          ? { ...entry, equipped: !entry.equipped }
          : entry
      ),
      lastSavedAt: new Date().toISOString(),
    }));
  };

  const handleRemoveInventoryItem = (itemId: string) => {
    setSheet((prev) => ({
      ...prev,
      inventory: prev.inventory.flatMap((entry) => {
        if (entry.itemId !== itemId) return [entry];
        if (entry.quantity > 1) return [{ ...entry, quantity: entry.quantity - 1 }];
        return [];
      }),
      lastSavedAt: new Date().toISOString(),
    }));
    showToast('Item removido do inventário.', 'info');
  };

  const totalInventoryItems = useMemo(
    () => sheet.inventory.reduce((sum, entry) => sum + entry.quantity, 0),
    [sheet.inventory]
  );

  const headerCopy = TAB_HEADER_COPY[activeTab];
  const fullName = getFullName(sheet.identity.firstName, sheet.identity.lastName);

  const myOpenGrants = pendingGrants.filter(
    (g) =>
      g.status === 'pending' &&
      g.campaignCharacterId === currentMember?.campaignCharacterId &&
      !hiddenGrantIds.includes(g.id)
  );
  const activeGrant = myOpenGrants[0] ?? null;
  const pendingGrantsModal = (
    <AnimatePresence>
      {activeGrant && activeCampaign && isPlayerCampaignView && (
        <PendingGrantsModal
          key={activeGrant.id}
          grant={activeGrant}
          totalPending={myOpenGrants.length}
          busy={grantBusyId === activeGrant.id}
          error={grantError}
          onAccept={() => void handleAcceptGrant(activeGrant)}
          onDismiss={() => void handleDismissGrant(activeGrant)}
          onLater={() => setHiddenGrantIds((prev) => [...prev, activeGrant.id])}
        />
      )}
    </AnimatePresence>
  );

  const toastPortal = (
    <AnimatePresence>
      {toast && (
        <SoftScaleIn
          key={toast.message + toast.tone}
          role="status"
          aria-label={toast.message}
          className={`fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-4 z-[95] flex max-w-[calc(100vw-2rem)] items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-lg sm:right-5 ${
            toast.tone === 'success'
              ? 'border-emerald-400/35 bg-[#10251c]/95 text-stone-100 backdrop-blur-md'
              : 'border-[#d99b38]/40 bg-[#0d1512]/95 text-stone-100 backdrop-blur-md'
          }`}
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          ) : (
            <Info className="h-4 w-4 text-[#d99b38]" />
          )}
          <span>{toast.message}</span>
        </SoftScaleIn>
      )}
    </AnimatePresence>
  );

  const loadingScreen = (label: string) => (
    <div className="epi-atmos epi-min-h-dvh flex w-full items-center justify-center text-zinc-300">
      <div className="flex items-center gap-2.5 text-sm">
        <Loader2 className="h-5 w-5 animate-spin text-brass-400" />
        {label}
      </div>
    </div>
  );

  // =========================================================================
  // MESA AO VIVO OFFLINE: pausa elegante para Mapa, Evidências e /mestre
  // =========================================================================
  if (isMasterArea || isPlayerMapRoute || isPlayerEvidenceRoute) {
    if (tableStatus === 'checking') {
      if (isPlayerMapRoute) {
        return (
          <div className="fixed inset-0 z-30 overflow-hidden bg-zinc-950 text-zinc-100">
            <TacticalMapSkeleton
              variant="player"
              label="Verificando conexão com a mesa..."
            />
          </div>
        );
      }
      if (isPlayerEvidenceRoute) {
        return (
          <div className="fixed inset-0 z-30 overflow-hidden bg-[#080b0a] text-zinc-100">
            <EvidenceBoardSkeleton label="Verificando conexão com a mesa..." />
          </div>
        );
      }
      if (masterCampaignId && masterSection === 'map') {
        return (
          <div className="fixed inset-0 z-40 overflow-hidden bg-zinc-950 text-zinc-100">
            <TacticalMapSkeleton
              variant="master"
              label="Verificando conexão com a mesa..."
            />
          </div>
        );
      }
      if (masterCampaignId && masterSection === 'evidence') {
        return (
          <div className="fixed inset-0 z-40 overflow-hidden bg-[#080b0a] text-zinc-100">
            <EvidenceBoardSkeleton label="Verificando conexão com a mesa..." />
          </div>
        );
      }
      if (masterCampaignId) {
        return (
          <div className="fixed inset-0 z-40 overflow-auto bg-[#080b0a] text-zinc-100">
            <SheetSkeleton label="Verificando conexão com a mesa..." />
          </div>
        );
      }
      return (
        <div className="epi-atmos epi-min-h-dvh w-full overflow-x-clip text-zinc-100">
          <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8">
            <MasterPanelSkeleton label="Verificando conexão com a mesa..." />
          </div>
        </div>
      );
    }
    if (tableStatus === 'offline') {
      return (
        <>
          <TablePausedScreen
            checking={false}
            onRetry={retryTable}
            onGoCharacters={() => {
              setSubview(null);
              navigate('/personagem');
            }}
          />
          {toastPortal}
        </>
      );
    }
  }

  // =========================================================================
  // ÁREA ISOLADA DO MESTRE (/mestre)
  // =========================================================================
  if (isMasterArea) {
    if (!masterCampaignId) {
      if (!isMasterRoot) {
        navigate('/mestre', { replace: true });
        return null;
      }
      return (
        <>
          <PageTransition
            routeKey={isMaster ? 'master-panel-auth' : 'master-panel-login'}
            variant="page"
            initial={false}
          >
            <MasterPanel
              isMaster={isMaster}
              checking={adminChecking || (isMaster && isLoadingCampaigns)}
              campaigns={campaigns}
              onLogin={handleAdminLogin}
              onLogout={handleAdminLogout}
              onCreateCampaign={handleMasterCreateCampaign}
              onRenameCampaign={handleMasterRenameCampaign}
              onDeleteCampaign={handleMasterDeleteCampaign}
              onOpenMap={(id) => navigate(`/mestre/campanha/${id}/mapa`)}
              onOpenSheets={(id) => navigate(`/mestre/campanha/${id}/fichas`)}
              onOpenEvidence={(id) =>
                navigate(`/mestre/campanha/${id}/evidencias`)
              }
              onRefresh={() => void loadInitialData()}
            />
          </PageTransition>
          {toastPortal}
        </>
      );
    }

    if (!isMaster) {
      return (
        <>
          <PageTransition
            routeKey="master-panel-login"
            variant="page"
            initial={false}
          >
            <MasterPanel
              isMaster={false}
              checking={adminChecking}
              campaigns={[]}
              onLogin={handleAdminLogin}
              onLogout={handleAdminLogout}
              onCreateCampaign={handleMasterCreateCampaign}
              onRenameCampaign={handleMasterRenameCampaign}
              onDeleteCampaign={handleMasterDeleteCampaign}
              onOpenMap={(id) => navigate(`/mestre/campanha/${id}/mapa`)}
              onOpenSheets={(id) => navigate(`/mestre/campanha/${id}/fichas`)}
              onOpenEvidence={(id) =>
                navigate(`/mestre/campanha/${id}/evidencias`)
              }
              onRefresh={() => void loadInitialData()}
            />
          </PageTransition>
          {toastPortal}
        </>
      );
    }

    if (
      pageLoading ||
      !activeCampaign ||
      activeCampaign.id !== masterCampaignId ||
      adminChecking
    ) {
      if (masterSection === 'map') {
        return (
          <div className="fixed inset-0 z-40 overflow-hidden bg-zinc-950 text-zinc-100">
            <TacticalMapSkeleton variant="master" />
          </div>
        );
      }
      if (masterSection === 'evidence') {
        return (
          <div className="fixed inset-0 z-40 overflow-hidden bg-[#080b0a] text-zinc-100">
            <EvidenceBoardSkeleton />
          </div>
        );
      }
      return (
        <div className="fixed inset-0 z-40 overflow-auto bg-[#080b0a] text-zinc-100">
          <SheetSkeleton label="Carregando fichas da mesa..." />
        </div>
      );
    }

    const playableChars = campaignChars.filter((c) => !c.isNpc);
    const npcChars = campaignChars.filter((c) => c.isNpc);

    return (
      <>
        <MasterWorkspace
          campaignName={activeCampaign.name}
          campaignCode={activeCampaign.code}
          section={masterSection}
          onSectionChange={(section) =>
            navigate(
              `/mestre/campanha/${activeCampaign.id}/${
                section === 'map'
                  ? 'mapa'
                  : section === 'evidence'
                    ? 'evidencias'
                    : 'fichas'
              }`
            )
          }
          onReturnToLobby={() => navigate('/mestre')}
          charactersCount={playableChars.length}
          npcsCount={npcChars.length}
          apiError={apiError}
          grantTargets={playableChars
            .filter((c) => Boolean(c.id))
            .map((c) => ({
              id: c.id!,
              name: getFullName(c.identity.firstName, c.identity.lastName),
            }))}
          catalogItems={catalogItems}
          pendingGrantsCount={
            pendingGrants.filter((g) => g.status === 'pending').length
          }
          onSendGrants={handleSendGrants}
          mapOverlay={
            <>
              <button
                type="button"
                onClick={() => setPreviewAsPlayer((v) => !v)}
                className={`pointer-events-auto rounded-xl border px-3.5 py-2 text-xs font-semibold shadow-xl backdrop-blur-md transition ${
                  previewAsPlayer
                    ? 'border-brass-400 bg-brass-450 text-argus-950'
                    : 'border-white/15 bg-zinc-900/90 text-zinc-100 hover:border-brass-400/60'
                }`}
              >
                {previewAsPlayer
                  ? 'Voltar à Edição do Mestre'
                  : 'Pré-visualizar como Jogador'}
              </button>
              <OnlineAvatars campaignId={activeCampaign.id} />
            </>
          }
          renderMap={() => (
            <TacticalMapTab
              engine={mapEngine}
              isReadOnly={previewAsPlayer}
              scenesController={masterScenes}
            />
          )}
          renderEvidence={() => (
            <EvidenceBoardModal
              campaignId={activeCampaign.id}
              campaignName={activeCampaign.name}
              isMaster
              previewAsPlayer={previewAsPlayer}
            />
          )}
        >
          {masterSection === 'characters' ? (
            <div className="epifania-dark min-h-full">
              <PageTransition routeKey="master-characters" variant="page" className="h-full">
                <CharacterHub
                  embedded
                  characters={campaignChars}
                  isLoading={isLoadingCampaignChars}
                  apiError={apiError}
                  campaignName={activeCampaign.name}
                  campaignCode={activeCampaign.code}
                  memberRole="MASTER"
                  showNpcFilter
                  onRetryConnection={() =>
                    void loadCampaignCharacters(activeCampaign.id)
                  }
                  onSelectCharacter={(char) => void handleSelectCharacter(char)}
                  onStartOnboarding={() => {
                    setOnboardingOrigin('master-character');
                    setSubview('onboarding');
                  }}
                  onCreateNpc={() => {
                    setOnboardingOrigin('master-npc');
                    setSubview('onboarding');
                  }}
                  onDeleteCharacter={handleDeleteCampaignCharacter}
                />
              </PageTransition>
            </div>
          ) : null}
        </MasterWorkspace>
        {toastPortal}
      </>
    );
  }

  // =========================================================================
  // JOGADOR: /campanha/:id/mapa (read-only + dock + livro + rolagem 3D)
  // =========================================================================
  if (isPlayerMapRoute && playerMapMatch) {
    const campId = playerMapMatch[1];
    if (
      pageLoading ||
      !activeCampaign ||
      activeCampaign.id !== campId ||
      !sheet.id
    ) {
      return (
        <div className="fixed inset-0 z-30 overflow-hidden bg-zinc-950 text-zinc-100">
          <TacticalMapSkeleton
            variant="player"
            label="Conectando ao Mapa Tático..."
          />
        </div>
      );
    }
    return (
      <div className="fixed inset-0 z-30 overflow-hidden bg-zinc-950 text-zinc-100">
        <PageTransition
          routeKey={`player-map-${campId}`}
          variant="canvas"
          className="h-full w-full"
        >
          <TacticalMapTab engine={mapEngine} isReadOnly>
            <div
              className="pointer-events-auto absolute left-3 top-[max(0.75rem,env(safe-area-inset-top))] z-30 flex max-w-[calc(100vw-1.5rem)] flex-wrap items-center gap-2 rounded-2xl border border-zinc-700/80 bg-zinc-900/90 px-2.5 py-2 text-zinc-100 shadow-xl backdrop-blur-md sm:left-4 sm:top-[max(1rem,env(safe-area-inset-top))]"
              onMouseDown={(e) => e.stopPropagation()}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-argus-900 text-brass-400">
                <TrainFront className="h-4 w-4" />
              </span>
              <div className="mr-1 min-w-0">
                <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-brass-400/85">
                  Jogador {activeCampaign.code ? `• ${activeCampaign.code}` : ''}
                </p>
                <p className="max-w-[190px] truncate font-editorial text-sm font-semibold text-white">
                  {activeCampaign.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] font-semibold text-zinc-200 transition hover:border-brass-400/50 hover:text-white"
              >
                <ArrowLeft className="h-3 w-3" />
                Início
              </button>
              <button
                type="button"
                onClick={() => void handleChangeAgent()}
                className="min-h-[40px] rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] font-semibold text-zinc-200 transition hover:border-brass-400/50 hover:text-white"
              >
                Trocar Investigador
              </button>
              <AudioMixer variant="compact" />
              <OnlineAvatars campaignId={activeCampaign.id} className="ml-1" />
            </div>

            <PlayerFloatingDock
              sheet={sheet}
              catalogItems={catalogItems}
              noteContent={playerNote}
              isSavingNote={isSavingNote}
              isNoteDirty={playerNote !== lastSavedNoteRef.current}
              noteSavedAt={noteSavedAt}
              onChangeNote={setPlayerNote}
              onSaveNoteNow={() => {
                if (!activeCampaign?.id) return;
                setIsSavingNote(true);
                void saveMyCampaignNote(activeCampaign.id, playerNote)
                  .then((saved) => {
                    lastSavedNoteRef.current = playerNote;
                    setNoteSavedAt(saved.updatedAt);
                    showToast('Anotações salvas.', 'success');
                  })
                  .finally(() => setIsSavingNote(false));
              }}
              onChangeCurrent={handleChangeCurrent}
              onPushRoll={handlePushRoll}
              onDomHazardSanityLoss={handleDomHazardSanityLoss}
              onUsePride={handleUsePride}
              onInvokeDomWithStress={handleInvokeDomWithStress}
              onToggleEquipped={handleToggleEquipped}
              onRemoveItem={handleRemoveInventoryItem}
              onAdjustQuantity={handleAdjustConsumableQty}
              activeView="map"
              onOpenMap={() => navigate(`/campanha/${activeCampaign.id}/mapa`)}
              onOpenEvidence={() =>
                navigate(`/campanha/${activeCampaign.id}/evidencias`)
              }
            />
          </TacticalMapTab>
        </PageTransition>

        {/* Cortina escura da troca de cena (fade ~380ms; nunca revela o mapa sem fog) */}
        <div
          aria-hidden="true"
          className={`pointer-events-none fixed inset-0 z-[70] bg-[#070a09] transition-opacity duration-[380ms] ease-out ${
            sceneCover ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {pendingGrantsModal}
        {toastPortal}
      </div>
    );
  }

  // =========================================================================
  // JOGADOR: /campanha/:id/evidencias (Quadro de Evidências em tela cheia)
  // =========================================================================
  if (isPlayerEvidenceRoute && playerEvidenceMatch) {
    const campId = playerEvidenceMatch[1];
    if (
      pageLoading ||
      !activeCampaign ||
      activeCampaign.id !== campId ||
      !sheet.id
    ) {
      return (
        <div className="fixed inset-0 z-30 overflow-hidden bg-[#080b0a] text-zinc-100">
          <EvidenceBoardSkeleton />
        </div>
      );
    }
    return (
      <div className="fixed inset-0 z-30 overflow-hidden bg-[#080b0a] text-zinc-100">
        <PageTransition
          routeKey={`player-evidence-${campId}`}
          variant="canvas"
          className="h-full w-full"
        >
          <EvidenceBoardModal
            campaignId={activeCampaign.id}
            campaignName={activeCampaign.name}
            isMaster={false}
          />
        </PageTransition>

        <div
          className="pointer-events-auto absolute left-3 top-[max(0.75rem,env(safe-area-inset-top))] z-30 flex max-w-[calc(100vw-1.5rem)] flex-wrap items-center gap-2 rounded-xl border border-zinc-700/80 bg-zinc-900/90 px-2.5 py-2 text-zinc-100 shadow-xl backdrop-blur-md sm:left-4 sm:top-[max(1rem,env(safe-area-inset-top))]"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-argus-900 text-brass-400">
            <TrainFront className="h-4 w-4" />
          </span>
          <div className="mr-1 min-w-0">
            <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-brass-400/85">
              Jogador {activeCampaign.code ? `• ${activeCampaign.code}` : ''}
            </p>
            <p className="max-w-[190px] truncate font-editorial text-sm font-semibold text-white">
              {activeCampaign.name}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleChangeAgent()}
            className="min-h-[40px] rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] font-semibold text-zinc-200 transition hover:border-brass-400/50 hover:text-white"
          >
            Trocar Investigador
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] font-semibold text-zinc-200 transition hover:border-brass-400/50 hover:text-white"
          >
            <ArrowLeft className="h-3 w-3" />
            Início
          </button>
          <AudioMixer variant="compact" />
          <OnlineAvatars campaignId={activeCampaign.id} className="ml-1" />
        </div>

        <PlayerFloatingDock
          sheet={sheet}
          catalogItems={catalogItems}
          noteContent={playerNote}
          isSavingNote={isSavingNote}
          isNoteDirty={playerNote !== lastSavedNoteRef.current}
          noteSavedAt={noteSavedAt}
          onChangeNote={setPlayerNote}
          onSaveNoteNow={() => {
            if (!activeCampaign?.id) return;
            setIsSavingNote(true);
            void saveMyCampaignNote(activeCampaign.id, playerNote)
              .then((saved) => {
                lastSavedNoteRef.current = playerNote;
                setNoteSavedAt(saved.updatedAt);
                showToast('Anotações salvas.', 'success');
              })
              .finally(() => setIsSavingNote(false));
          }}
          onChangeCurrent={handleChangeCurrent}
          onPushRoll={handlePushRoll}
          onDomHazardSanityLoss={handleDomHazardSanityLoss}
          onUsePride={handleUsePride}
          onInvokeDomWithStress={handleInvokeDomWithStress}
          onToggleEquipped={handleToggleEquipped}
          onRemoveItem={handleRemoveInventoryItem}
          onAdjustQuantity={handleAdjustConsumableQty}
          activeView="evidence"
          onOpenMap={() => navigate(`/campanha/${activeCampaign.id}/mapa`)}
          onOpenEvidence={() =>
            navigate(`/campanha/${activeCampaign.id}/evidencias`)
          }
        />

        {pendingGrantsModal}
        {toastPortal}
      </div>
    );
  }

  // =========================================================================
  // VIEWS COM SHELL LATERAL PERSISTENTE (Home, Personagens, Picker, Ficha, Onboarding)
  // Mantém AppShell montado e aplica PageTransition mode="wait" com entrada e saída.
  // =========================================================================
  if (subview !== 'sheet' && subview !== 'onboarding' && isPickerRoute && pickerMatch) {
    const campId = pickerMatch[1];
    const camp =
      activeCampaign?.id === campId
        ? activeCampaign
        : campaigns.find((c) => c.id === campId) ?? null;
    if (!camp) {
      return loadingScreen(
        pageLoading ? 'Carregando campanha...' : 'Campanha não encontrada.'
      );
    }
  }

  let shellActive: HomeSection = 'inicio';
  let shellRouteKey = 'home-inicio';
  let shellWrapperClass = '';
  let shellContent: React.ReactNode = null;

  if (subview === 'sheet') {
    shellActive = sheetContext === 'catalog' ? 'personagem' : 'inicio';
    shellRouteKey = `sheet-${sheetContext}-${sheet.id ?? 'novo'}`;
    shellWrapperClass = 'h-full';
    shellContent = pageLoading ? (
      <SheetSkeleton />
    ) : (
      <div className="epifania-dark epi-atmos min-h-full text-zinc-100">
        <SheetDock
          identity={sheet.identity}
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          onReturnToHub={() => void handleReturnToHub()}
          usedPoints={usedPoints}
          totalPoints={campaignConfig.STARTING_ATTRIBUTE_POINTS}
          talentsCount={sheet.talents.length}
          equipmentCount={totalInventoryItems}
          role={currentRole}
        />

        <div className="px-4 pb-12 pt-3 sm:px-6">
          <div className="mx-auto max-w-[1440px]">
            {activeTab !== 'inventario' && activeTab !== 'gm' && (
              <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-brass-400/90">
                    {headerCopy.eyebrow} • {fullName}
                  </p>
                  <h1 className="mt-1 font-editorial text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                    {headerCopy.title}
                  </h1>
                </div>
                {headerCopy.subtitle && (
                  <p className="max-w-xl text-xs leading-relaxed text-zinc-400">
                    {headerCopy.subtitle}
                  </p>
                )}
              </div>
            )}

            <PageTransition routeKey={activeTab} variant="tab" initial={false}>
              {activeTab === 'ficha' && (
                <FichaTab
                  attributes={sheet.attributes}
                  keyAttribute={sheet.keyAttribute}
                  skills={sheet.skills}
                  talents={sheet.talents}
                  catalogItems={catalogItems}
                  customEquipment={sheet.customEquipment}
                  inventory={sheet.inventory}
                  armorRatings={sheet.armorRatings}
                  derived={derived}
                  current={sheet.current}
                  overloadAlert={overloadAlert}
                  onDismissOverloadAlert={() => setOverloadAlert(null)}
                  onChangeCurrent={handleChangeCurrent}
                  onResetCurrent={handleResetCurrent}
                  onChangeSkillLevel={handleChangeSkillLevel}
                  onUpdateTalentPotency={handleUpdateTalentPotency}
                  onInvokeDomWithStress={handleInvokeDomWithStress}
                  onAdjustArmorRating={handleAdjustArmorRating}
                  onAdjustConsumableQty={handleAdjustConsumableQty}
                  onNavigateTab={setActiveTab}
                />
              )}

              {activeTab === 'atributos' && (
                <AtributosTab
                  attributes={sheet.attributes}
                  keyAttribute={sheet.keyAttribute}
                  derived={derived}
                  usedPoints={usedPoints}
                  totalPoints={campaignConfig.STARTING_ATTRIBUTE_POINTS}
                  skills={sheet.skills}
                  onChangeAttribute={handleChangeAttribute}
                  onSelectKeyAttribute={handleSelectKeyAttribute}
                  onResetAttributes={handleResetAttributes}
                />
              )}

              {activeTab === 'especialidades' && (
                <FadeUp distance={10} duration={0.28}>
                <EspecialidadesTab
                  talents={sheet.talents}
                  catalogAbilities={catalogAbilities}
                  maxTalentsLimit={maxTalentsLimit}
                  intelecto={sheet.attributes.INT}
                  occultSkillLevel={sheet.skills.occult ?? 0}
                  currentStress={sheet.current.stress}
                  maxStress={derived.maxStress}
                  currentSanity={sheet.current.sanity}
                  maxSanity={derived.maxSanity}
                  onAddTalent={handleAddTalent}
                  onRemoveTalent={handleRemoveTalent}
                  onUpdatePotency={handleUpdateTalentPotency}
                  onInvokeDom={handleInvokeDomFromCatalog}
                />
                </FadeUp>
              )}

              {activeTab === 'inventario' && (
                <FadeUp distance={10} duration={0.28}>
                <EquipamentoTab
                  forca={sheet.attributes.FOR}
                  catalogItems={catalogItems}
                  customEquipment={sheet.customEquipment}
                  inventory={sheet.inventory}
                  moneyBalance={sheet.moneyBalance}
                  moneySpent={sheet.moneySpent}
                  onBuyItem={handleBuyItem}
                  onSellOrRemoveItem={handleSellOrRemoveItem}
                  onAddCustomItem={(item) => void handleAddCustomItem(item)}
                  onUpdateMoneyBalance={handleUpdateMoneyBalance}
                />
                </FadeUp>
              )}

              {activeTab === 'identidade' && (
                <FadeUp distance={10} duration={0.28}>
                <IdentidadeTab
                  identity={sheet.identity}
                  onUpdateIdentity={handleUpdateIdentity}
                  activeSubTab={identitySubTab}
                  onChangeSubTab={setIdentitySubTab}
                />
                </FadeUp>
              )}

              {activeTab === 'gm' &&
                (activeCampaign && currentRole === 'MASTER' ? (
                  <GmTablesTab
                    campaignId={activeCampaign.id}
                    campaignName={activeCampaign.name}
                    refreshTick={gmRefreshTick}
                    onToast={showToast}
                  />
                ) : (
                  <div className="rounded-2xl border border-white/10 bg-[#0e1412] p-6 text-sm text-zinc-400">
                    A Mesa do Mestre está disponível apenas na área do Mestre.
                  </div>
                ))}
            </PageTransition>
          </div>
        </div>
      </div>
    );
  } else if (subview === 'onboarding') {
    shellActive = onboardingOrigin === 'catalog' ? 'personagem' : 'inicio';
    shellRouteKey = `wizard-${onboardingOrigin}`;
    shellWrapperClass = 'lg:h-full lg:overflow-hidden';
    shellContent = (
      <div className="epifania-dark min-h-full lg:h-full lg:min-h-0">
        <OnboardingWizard
          catalogItems={catalogItems}
          catalogAbilities={catalogAbilities}
          allowNpcFlag={isMaster && currentRole === 'MASTER' && Boolean(activeCampaign)}
          initialIsNpc={isMaster && onboardingOrigin === 'master-npc'}
          onSaveDraft={handleSaveWizardDraft}
          onCancel={() => setSubview(null)}
          onComplete={handleCompleteOnboarding}
        />
      </div>
    );
  } else if (isPickerRoute && pickerMatch) {
    const campId = pickerMatch[1];
    const camp =
      activeCampaign?.id === campId
        ? activeCampaign
        : campaigns.find((c) => c.id === campId)!;
    const mySessionId = getSessionId();
    const inUseIds = camp.members
      .filter(
        (m) =>
          m.role === 'PLAYER' &&
          m.sessionId !== mySessionId &&
          Boolean(m.campaignCharacterId)
      )
      .map((m) => m.campaignCharacterId as string);
    const myCharacterId =
      camp.myMembership?.campaignCharacterId ??
      camp.currentMember?.campaignCharacterId ??
      null;
    shellActive = 'inicio';
    shellRouteKey = `picker-${camp.id}`;
    shellContent = (
      <div className="epifania-dark min-h-full">
        <InvestigatorPicker
          campaign={camp}
          instances={campaignChars}
          catalog={[...localDrafts, ...characters]}
          isLoading={isLoadingHub || isLoadingCampaignChars}
          apiError={apiError}
          selectedInstanceId={myCharacterId}
          busyKey={pickerBusyKey}
          actionError={agentActionError}
          inUseIds={inUseIds}
          myCharacterId={myCharacterId}
          onPick={handlePickCampaignInvestigator}
          onImport={handleImportCatalogToCampaign}
          onCreateNew={() => {
            setOnboardingOrigin('campaign-picker');
            setSubview('onboarding');
          }}
          onBack={handlePickerBack}
          onRetry={() => {
            void loadHubData();
            void loadCampaignCharacters(camp.id);
          }}
        />
      </div>
    );
  } else if (isPersonagemRoute) {
    shellActive = 'personagem';
    shellRouteKey = 'catalog';
    shellContent = (
      <AgentHub
        agents={[...localDrafts, ...characters].filter((c) => isMaster || !c.isNpc)}
        isLoading={isLoadingHub}
        apiError={apiError}
        usingLocalCache={usingLocalAgentCache}
        activeAgentId={activeAgentId}
        pendingCampaign={null}
        busyAgentId={busyAgentId}
        actionError={agentActionError}
        onSelectAgent={async (agent) => handleEditCatalogCharacter(agent)}
        onEditAgent={handleEditCatalogCharacter}
        onCreateAgent={() => {
          setOnboardingOrigin('catalog');
          setSubview('onboarding');
        }}
        onDeleteCharacter={handleDeleteCharacter}
        onDeleteAgent={handleDeleteCharacter}
        onRetryConnection={() => void loadHubData()}
      />
    );
  } else {
    const catalogAgents = [...localDrafts, ...characters];
    shellActive = 'inicio';
    shellRouteKey = 'home-inicio';
    shellContent = (
      <HomeCatalog
        campaigns={campaigns}
        characters={catalogAgents}
        isLoadingCampaigns={isLoadingCampaigns}
        isLoadingCharacters={isLoadingHub}
        apiError={apiError}
        activeAgentId={activeAgentId}
        onEnterCampaign={handleEnterCampaignFromHome}
        onOpenCharacters={() => navigate('/personagem')}
        onEditCharacter={handleEditCatalogCharacter}
        onRetry={() => void loadInitialData()}
      />
    );
  }

  return (
    <>
      <AppShell active={shellActive} onChange={handleShellNavigate}>
        <PageTransition
          routeKey={shellRouteKey}
          variant="page"
          initial={false}
          className={shellWrapperClass}
        >
          {shellContent}
        </PageTransition>
      </AppShell>
      {toastPortal}
    </>
  );
}

export default App;
