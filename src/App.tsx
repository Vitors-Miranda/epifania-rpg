import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, Info, TrainFront } from 'lucide-react';
import { campaignConfig, type AttributeKey } from './config/campaignConfig';
import { AgentHub } from './components/AgentHub';
import { AtributosTab } from './components/AtributosTab';
import { CampaignHome } from './components/CampaignHome';
import { CampaignLobby } from './components/CampaignLobby';
import { CharacterHub } from './components/CharacterHub';
import { GmTablesTab } from './components/GmTablesTab';
import { InvestigatorPicker } from './components/InvestigatorPicker';
import { InventarioTab } from './components/InventarioTab';
import { PendingGrantsModal } from './components/PendingGrantsModal';
import {
  MasterWorkspace,
  type MasterSection,
} from './components/MasterWorkspace';
import { EquipamentoTab } from './components/EquipamentoTab';
import { EspecialidadesTab } from './components/EspecialidadesTab';
import { FichaTab } from './components/FichaTab';
import { IdentidadeTab } from './components/IdentidadeTab';
import { OnboardingWizard } from './components/OnboardingWizard';
import { AppShell, type HomeSection } from './components/AppShell';
import { HomeCatalog } from './components/HomeCatalog';
import { PageTransition } from './components/motion/PageTransition';
import { Sidebar } from './components/Sidebar';
import { PlayerFloatingDock } from './components/tactical-map/PlayerFloatingDock';
import { TacticalMapTab } from './components/tactical-map/TacticalMapTab';
import type { TacticalMapState } from './components/tactical-map/types';
import { useMapEngine } from './components/tactical-map/useMapEngine';
import { TopNavbar } from './components/TopNavbar';
import { EQUIPMENT_CATALOG } from './data/equipmentCatalog';
import { SPECIALTIES_CATALOG } from './data/specialtiesCatalog';
import {
  claimCharacter,
  createCampaign,
  acceptPendingGrant,
  createCampaignCharacter,
  createCatalogItem,
  createCharacter,
  deleteCampaignCharacter,
  deleteCharacter,
  dismissPendingGrant,
  fetchCampaign,
  fetchCampaignCharacter,
  fetchCampaignCharacters,
  fetchCampaignMap,
  fetchCampaigns,
  fetchCatalog,
  fetchCharacters,
  fetchMyCampaignNote,
  fetchPendingGrants,
  getSessionId,
  getStoredDisplayName,
  heartbeatCampaignSession,
  joinCampaign,
  leaveCampaign,
  releaseCampaignSession,
  requestGmAccess,
  saveCampaignMap,
  sendPendingGrants,
  saveMyCampaignNote,
  setActiveCampaignContext,
  setStoredDisplayName,
  startCampaign,
  subscribeToCampaignEvents,
  updateCampaignCharacter,
  updateCharacter,
  updateMyCampaignMember,
} from './services/api';
import {
  cacheAgents,
  clearGmToken,
  getActiveAgentId,
  getLastCampaignId,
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

type AppViewMode =
  | 'campaigns'
  | 'agents'
  | 'lobby'
  | 'hub'
  | 'onboarding'
  | 'sheet'
  | 'player-map';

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
      'Talentos adquiridos (teto ⌊(INT+PRE)/2⌋), catálogo oficial de Epifania e invocação paranormal.',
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
  const [viewMode, setViewMode] = useState<AppViewMode>('campaigns');
  /** Aba ativa do shell dark: Início (catálogo), Personagem ou Campanha. */
  const [homeSection, setHomeSection] = useState<HomeSection>('inicio');
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [activeCampaign, setActiveCampaign] = useState<Campaign | null>(null);
  const [displayName, setDisplayName] = useState<string>(
    () => getStoredDisplayName() || 'Investigador Argus'
  );
  const [isLoadingCampaigns, setIsLoadingCampaigns] = useState<boolean>(true);

  const [characters, setCharacters] = useState<CharacterSheetState[]>([]);
  const [catalogItems, setCatalogItems] =
    useState<EquipmentItem[]>(EQUIPMENT_CATALOG);
  const [catalogAbilities, setCatalogAbilities] =
    useState<CatalogTalent[]>(SPECIALTIES_CATALOG);
  const [isLoadingHub, setIsLoadingHub] = useState<boolean>(false);
  const [apiError, setApiError] = useState<string | null>(null);

  // Agentes (pré-lobby), agente ativo neste navegador e entrada em campanha
  const [activeAgentId, setActiveAgentIdState] = useState<string | null>(() =>
    getActiveAgentId()
  );
  const [pendingCampaign, setPendingCampaign] = useState<Campaign | null>(null);
  const [onboardingOrigin, setOnboardingOrigin] = useState<
    'hub' | 'agents' | 'campaign-picker' | 'master-character' | 'master-npc'
  >('hub');
  /** Instâncias de personagem da campanha ativa (cópias por snapshot). */
  const [campaignChars, setCampaignChars] = useState<CharacterSheetState[]>([]);
  const [isLoadingCampaignChars, setIsLoadingCampaignChars] = useState(false);
  const [pickerBusyKey, setPickerBusyKey] = useState<string | null>(null);
  /** Seção ativa do menu principal do Mestre: Personagens ou Mapa Tático. */
  const [masterSection, setMasterSection] = useState<MasterSection>('characters');
  /** Fila de pendências/recompensas (pending_grants) da campanha ativa. */
  const [pendingGrants, setPendingGrants] = useState<PendingGrant[]>([]);
  const [grantBusyId, setGrantBusyId] = useState<string | null>(null);
  const [grantError, setGrantError] = useState<string | null>(null);
  const [hiddenGrantIds, setHiddenGrantIds] = useState<string[]>([]);
  const [usingLocalAgentCache, setUsingLocalAgentCache] = useState<boolean>(false);
  const [agentActionError, setAgentActionError] = useState<string | null>(null);
  const [busyAgentId, setBusyAgentId] = useState<string | null>(null);
  /** Rascunhos locais do catálogo de Personagens (localStorage). */
  const [localDrafts, setLocalDrafts] = useState<CharacterSheetState[]>(() =>
    loadLocalDrafts()
  );
  /** Origem da ficha aberta na tela 'sheet': catálogo global ou campanha. */
  const [sheetContext, setSheetContext] = useState<'catalog' | 'campaign'>(
    'campaign'
  );
  /** Incrementado pelo SSE quando NPCs/anotações do Mestre mudam. */
  const [gmRefreshTick, setGmRefreshTick] = useState<number>(0);

  const [sheet, setSheet] = useState<CharacterSheetState>(() =>
    createInitialSheetState()
  );
  const [activeTab, setActiveTab] = useState<NavTabId>('ficha');
  const [identitySubTab, setIdentitySubTab] =
    useState<IdentitySubTab>('identificacao');
  const [identityBannerDismissed, setIdentityBannerDismissed] =
    useState<boolean>(false);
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
  const lastSavedMapContentRef = useRef<string>('');

  const currentMember = activeCampaign?.currentMember ?? null;
  const currentRole: CampaignRole | null = currentMember?.role ?? null;

  const showToast = useCallback(
    (message: string, tone: 'info' | 'success' = 'info') => {
      setToast({ message, tone });
    },
    []
  );

  const handleChangeDisplayName = useCallback((name: string) => {
    setDisplayName(name);
    setStoredDisplayName(name);
  }, []);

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

  const loadGrants = useCallback(async (campaignId: string) => {
    try {
      const list = await fetchPendingGrants(campaignId);
      setPendingGrants(list);
    } catch {
      // offline ou sem acesso: mantém a lista atual
    }
  }, []);

  const loadInitialData = useCallback(async () => {
    setIsLoadingCampaigns(true);
    setApiError(null);
    try {
      const [campsRes, catRes, charsRes] = await Promise.all([
        fetchCampaigns(),
        fetchCatalog(),
        fetchCharacters(),
      ]);
      setCampaigns(campsRes);
      setCharacters(charsRes);
      cacheAgents(charsRes);
      setLocalDrafts(loadLocalDrafts());
      if (catRes.items.length > 0) setCatalogItems(catRes.items);
      if (catRes.abilities.length > 0) setCatalogAbilities(catRes.abilities);
    } catch (err) {
      setApiError(
        err instanceof Error ? err.message : 'Servidor backend indisponível.'
      );
    } finally {
      setIsLoadingCampaigns(false);
    }
  }, []);

  const loadHubData = useCallback(async (campaignId?: string) => {
    setIsLoadingHub(true);
    setApiError(null);
    try {
      const [charsRes, catRes] = await Promise.all([
        fetchCharacters(campaignId),
        fetchCatalog(),
      ]);
      setCharacters(charsRes);
      cacheAgents(charsRes);
      setUsingLocalAgentCache(false);
      setLocalDrafts(loadLocalDrafts());
      if (catRes.items.length > 0) setCatalogItems(catRes.items);
      if (catRes.abilities.length > 0) setCatalogAbilities(catRes.abilities);
    } catch (err) {
      setApiError(
        err instanceof Error ? err.message : 'Servidor backend indisponível.'
      );
      // Fallback de reconexão rápida: usa o cache local de Agentes se existir
      const cached = readCachedAgents<CharacterSheetState>();
      setCharacters((prev) => {
        if (prev.length > 0 || cached.length === 0) return prev;
        setUsingLocalAgentCache(true);
        return cached;
      });
    } finally {
      setIsLoadingHub(false);
    }
  }, []);

  useEffect(() => {
    void loadInitialData();
  }, [loadInitialData]);

  // Sincronização em tempo real via SSE enquanto houver campanha ativa
  useEffect(() => {
    if (!activeCampaign?.id) return;
    const campaignId = activeCampaign.id;
    const mySessionId = getSessionId();
    // Lembra a última mesa aberta para retomar ao reabrir o navegador
    setLastCampaignId(campaignId);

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
        const synced = attachMyMember(updated);
        setActiveCampaign(synced);
        if (synced.currentMember?.role === 'PLAYER') {
          showToast(
            'O Mestre iniciou a campanha! Clique em "Entrar na Mesa".',
            'success'
          );
        }
      },
      onMapUpdated: (snapshot) => {
        // Apenas jogadores (ou outra aba observando) aplicam atualização remota do mapa
        setActiveCampaign((curr) => {
          if (curr?.currentMember?.role === 'PLAYER') {
            skipNextMapSaveRef.current = true;
            loadMapState(
              snapshot.stateJson as Partial<TacticalMapState>,
              { preserveCamera: true }
            );
          }
          return curr;
        });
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
    showToast,
    loadCampaignCharacters,
    loadGrants,
  ]);

  // Carrega as pendências ao entrar numa campanha (e limpa ao sair)
  useEffect(() => {
    setGrantError(null);
    setHiddenGrantIds([]);
    if (!activeCampaign?.id) {
      setPendingGrants([]);
      return;
    }
    void loadGrants(activeCampaign.id);
  }, [activeCampaign?.id, loadGrants]);

  // Auto-save debounced da Ficha no PostgreSQL (tanto na ficha completa do Mestre quanto no Floating Dock do Jogador)
  useEffect(() => {
    if ((viewMode !== 'sheet' && viewMode !== 'player-map') || !sheet.id) {
      return;
    }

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
        // Rascunho local do catálogo: salva só no localStorage
        if (isLocalDraftId(sheetId)) {
          const saved = saveLocalDraft(sheet);
          lastSavedJsonRef.current = serialized;
          setLocalDrafts((prev) => [
            saved,
            ...prev.filter((d) => d.id !== saved.id),
          ]);
          return;
        }

        // Campanha: salva na instância própria (não toca no catálogo)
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
            ? `Erro ao salvar no PostgreSQL: ${err.message}`
            : 'Falha ao sincronizar alteração com o banco.',
          'info'
        );
      }
    }, 450);

    return () => window.clearTimeout(timer);
  }, [sheet, viewMode, showToast, sheetContext, activeCampaign?.id]);

  // Auto-save debounced do Mapa Tático (exclusivo do MASTER)
  useEffect(() => {
    if (
      !activeCampaign?.id ||
      currentRole !== 'MASTER' ||
      (viewMode !== 'sheet' && viewMode !== 'hub')
    ) {
      return;
    }

    const { camera: _ignoredCam, ...mapContentWithoutCamera } = mapEngine.state;
    const serializedContent = JSON.stringify(mapContentWithoutCamera);

    if (skipNextMapSaveRef.current) {
      skipNextMapSaveRef.current = false;
      lastSavedMapContentRef.current = serializedContent;
      return;
    }

    if (serializedContent === lastSavedMapContentRef.current) return;

    const timer = window.setTimeout(async () => {
      try {
        await saveCampaignMap(activeCampaign.id, mapEngine.state);
        lastSavedMapContentRef.current = serializedContent;
      } catch (err) {
        showToast(
          err instanceof Error
            ? `Erro ao sincronizar mapa: ${err.message}`
            : 'Falha ao salvar Mapa Tático.',
          'info'
        );
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [activeCampaign?.id, currentRole, viewMode, mapEngine.state, showToast]);

  // Auto-save debounced das Anotações do Jogador
  useEffect(() => {
    if (!activeCampaign?.id || viewMode !== 'player-map') return;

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
  }, [activeCampaign?.id, playerNote, viewMode]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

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
  // NAVEGAÇÃO: CAMPANHAS -> LOBBY -> HUB/ONBOARDING -> MESA
  // =========================================================================
  const syncMapFromCampaign = useCallback(
    async (campaignId: string) => {
      try {
        const snapshot = await fetchCampaignMap(campaignId);
        skipNextMapSaveRef.current = true;
        loadMapState(
          snapshot.stateJson as Partial<TacticalMapState>
        );
      } catch {
        // mantém estado padrão caso erro
      }
    },
    [loadMapState]
  );

  const handleCreateCampaign = async (payload: {
    name: string;
    displayName: string;
    joinAs: CampaignRole;
  }) => {
    const created = await createCampaign(payload);
    if (payload.joinAs === 'PLAYER') {
      setActiveCampaign(null);
      openInvestigatorPicker(created);
      showToast(
        `Sala "${created.name}" criada! Escolha seu investigador para entrar.`,
        'success'
      );
      return;
    }
    setActiveCampaignContext(created.id);
    setActiveCampaign(created);
    await syncMapFromCampaign(created.id);
    void loadCampaignCharacters(created.id);
    setViewMode('lobby');
    showToast(`Sala "${created.name}" criada!`, 'success');
  };

  /** Navegação pelo menu lateral global (visível em todas as rotas, exceto mapas). */
  const handleShellNavigate = (section: HomeSection) => {
    setHomeSection(section);
    if (viewMode !== 'campaigns') {
      setViewMode('campaigns');
    }
    if (section === 'personagem') {
      void loadHubData();
    } else {
      void loadInitialData();
    }
  };

  /** Abre a aba Personagem do shell (catálogo, sem campanha). */
  const handleOpenAgents = useCallback(() => {
    setPendingCampaign(null);
    setAgentActionError(null);
    setHomeSection('personagem');
    setViewMode('campaigns');
    void loadHubData();
  }, [loadHubData]);

  /**
   * Abre a escolha de investigador dentro da campanha (Lobby / pré-lobby):
   * vinculados à campanha, + Novo Investigador e Importar do catálogo.
   */
  const openInvestigatorPicker = (camp: Campaign) => {
    setActiveCampaignContext(camp.id);
    setPendingCampaign(camp);
    setAgentActionError(null);
    setViewMode('agents');
    void loadHubData();
    void loadCampaignCharacters(camp.id);
  };

  const handleAgentsBack = () => {
    setAgentActionError(null);
    if (activeCampaign && pendingCampaign?.id === activeCampaign.id) {
      setPendingCampaign(null);
      setViewMode('lobby');
      return;
    }
    if (!activeCampaign) setActiveCampaignContext(null);
    setPendingCampaign(null);
    setHomeSection('campanha');
    setViewMode('campaigns');
  };

  /**
   * Seleciona um personagem do catálogo global (área Personagens). Assume a
   * posse neste navegador e guarda o Agente ativo no localStorage.
   */
  const handleSelectAgent = async (agent: CharacterSheetState) => {
    const agentId = agent.id;
    if (!agentId) return;
    setAgentActionError(null);
    setBusyAgentId(agentId);
    try {
      const claimed = await claimCharacter(agentId);
      const claimedId = claimed.id ?? agentId;
      setActiveAgentId(claimedId);
      setActiveAgentIdState(claimedId);
      setCharacters((prev) =>
        prev.map((c) => (c.id === claimedId ? claimed : c))
      );
      showToast(
        `Agente ${getFullName(claimed.identity.firstName, claimed.identity.lastName)} selecionado.`,
        'success'
      );
    } catch (err) {
      setAgentActionError(
        err instanceof Error
          ? err.message
          : 'Não foi possível selecionar o Agente.'
      );
    } finally {
      setBusyAgentId(null);
    }
  };

  /** Entra no Lobby com uma instância (cópia da campanha) de investigador. */
  const enterLobbyWithInstance = async (
    camp: Campaign,
    instance: CharacterSheetState,
    busyKey: string | null
  ) => {
    if (!instance.id) return;
    setAgentActionError(null);
    if (busyKey) setPickerBusyKey(busyKey);
    try {
      // O backend revalida a trava: bloqueia se outro dispositivo/aba detém a instância
      const joined = await joinCampaign(camp.id, {
        displayName: displayName.trim() || undefined,
        campaignCharacterId: instance.id,
      });
      setActiveCampaignContext(joined.id);
      setActiveCampaign(joined);
      await syncMapFromCampaign(joined.id);
      void loadCampaignCharacters(joined.id);
      setPendingCampaign(null);
      setViewMode('lobby');
      showToast(
        `Você entrou no Lobby como ${getFullName(instance.identity.firstName, instance.identity.lastName)}.`,
        'success'
      );
    } catch (err) {
      setAgentActionError(
        err instanceof Error
          ? err.message
          : 'Não foi possível entrar no Lobby.'
      );
    } finally {
      setPickerBusyKey(null);
    }
  };

  /** Escolhe um investigador já vinculado à campanha. */
  const handlePickCampaignInvestigator = async (
    instance: CharacterSheetState
  ) => {
    const camp = pendingCampaign ?? activeCampaign;
    if (!camp || !instance.id) return;
    await enterLobbyWithInstance(camp, instance, `pick:${instance.id}`);
  };

  /**
   * Importa um personagem do catálogo: cria uma instância própria da campanha
   * (cópia por snapshot) e entra no Lobby com ela.
   */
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
      await enterLobbyWithInstance(camp, created, null);
    } catch (err) {
      setAgentActionError(
        err instanceof Error
          ? err.message
          : 'Falha ao importar personagem do catálogo.'
      );
      setPickerBusyKey(null);
    }
  };

  /** Valida a chave/PIN do Mestre no backend e libera o cargo imediatamente. */
  const handleRequestGmAccess = async (campaign: Campaign, pass: string) => {
    const updated = await requestGmAccess(campaign.id, pass);
    setActiveCampaignContext(updated.id);
    setActiveCampaign(updated);
    await syncMapFromCampaign(updated.id);
    void loadCampaignCharacters(updated.id);
    setPendingCampaign(null);
    setViewMode('lobby');
    showToast('Acesso de Mestre liberado neste dispositivo.', 'success');
  };

  /** Troca o investigador vinculado ao assento do jogador. */
  const handleChangeAgent = () => {
    if (!activeCampaign) return;
    openInvestigatorPicker(activeCampaign);
  };

  const handleEnterExistingCampaign = async (camp: Campaign) => {
    setActiveCampaignContext(camp.id);
    const mySessionId = getSessionId();
    const myMember =
      camp.currentMember ??
      camp.members.find((m) => m.sessionId === mySessionId) ??
      null;

    if (!myMember) {
      openInvestigatorPicker(camp);
      return;
    }
    if (myMember.role === 'PLAYER' && !myMember.campaignCharacterId) {
      openInvestigatorPicker(camp);
      return;
    }

    // Revalida a trava de sessão no servidor: se outro dispositivo/aba detém o
    // investigador, o backend responde 409 e o erro sobe para a lista.
    const resolved = await joinCampaign(camp.id, {
      displayName: displayName.trim() || undefined,
      campaignCharacterId: myMember.campaignCharacterId ?? undefined,
    });
    setActiveCampaign(resolved);
    await syncMapFromCampaign(resolved.id);
    void loadCampaignCharacters(resolved.id);
    setViewMode('lobby');
  };

  /** Entrada pela lista de Campanhas: com vínculo vai ao Lobby; sem vínculo escolhe o investigador. */
  const handleEnterCampaignFromHome = async (camp: Campaign) => {
    if (camp.myMembership || camp.currentMember) {
      await handleEnterExistingCampaign(camp);
      return;
    }
    openInvestigatorPicker(camp);
  };

  const handleSwitchLobbySlot = async (
    role: CampaignRole,
    slotIndex?: number
  ) => {
    if (!activeCampaign) return;
    const updated = await updateMyCampaignMember(activeCampaign.id, {
      role,
      slotIndex,
    });
    setActiveCampaign(updated);
  };

  const handleToggleReady = async () => {
    if (!activeCampaign || !currentMember) return;
    const updated = await updateMyCampaignMember(activeCampaign.id, {
      isReady: !currentMember.isReady,
    });
    setActiveCampaign(updated);
  };

  const handleLobbyDisplayNameChange = async (nextName: string) => {
    handleChangeDisplayName(nextName);
    if (!activeCampaign || !currentMember) return;
    try {
      const updated = await updateMyCampaignMember(activeCampaign.id, {
        displayName: nextName,
      });
      setActiveCampaign(updated);
    } catch {
      // ignora enquanto digita
    }
  };

  const handleLeaveLobby = async () => {
    if (activeCampaign) {
      try {
        await releaseCampaignSession(activeCampaign.id);
        await leaveCampaign(activeCampaign.id);
      } catch {
        // ignore
      }
      // Saiu explicitamente: o token de Mestre deste navegador deixa de valer
      clearGmToken(activeCampaign.id);
    }
    setActiveCampaignContext(null);
    setActiveCampaign(null);
    setLastCampaignId(null);
    setHomeSection('campanha');
    setViewMode('campaigns');
    void loadInitialData();
  };

  // Heartbeat da trava de sessão do Agente (a cada 20s) + liberação ao fechar a aba.
  // Se outro dispositivo/aba assumir o Agente, o servidor responde e esta aba sai.
  useEffect(() => {
    if (!activeCampaign?.id || !currentMember) return;
    if (currentMember.role !== 'PLAYER') return;
    if (viewMode !== 'lobby' && viewMode !== 'player-map') return;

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
          setHomeSection('inicio');
          setViewMode('campaigns');
          showToast(message, 'info');
          void loadInitialData();
        }
      }
    };

    void beat();
    const timer = window.setInterval(() => {
      if (!stopped) void beat();
    }, 20_000);

    const onPageHide = () => {
      // Libera o slot imediatamente ao fechar/recarregar a aba (reconecta ao abrir)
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
    viewMode,
    showToast,
    loadInitialData,
  ]);

  // Ao reabrir o app, retoma automaticamente a última campanha da qual o usuário participa
  const autoResumeAttemptedRef = useRef(false);
  useEffect(() => {
    if (autoResumeAttemptedRef.current) return;
    if (isLoadingCampaigns || apiError) return;
    autoResumeAttemptedRef.current = true;
    // O app abre na tela Início (catálogo); retomar é um clique no card.
    if (viewMode !== 'campaigns' || homeSection !== 'campanha') return;

    const lastId = getLastCampaignId();
    if (!lastId) return;

    const target = campaigns.find((c) => c.id === lastId);
    if (!target || !(target.myMembership || target.currentMember)) {
      setLastCampaignId(null);
      return;
    }

    void handleEnterExistingCampaign(target).catch(() => {
      // Se falhar, o usuário permanece na lista de campanhas
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaigns, isLoadingCampaigns, apiError, viewMode]);

  const handleStartOrEnterTable = async () => {
    if (!activeCampaign || !currentMember) return;

    if (currentMember.role === 'MASTER') {
      let campaignState = activeCampaign;
      if (activeCampaign.status === 'LOBBY') {
        campaignState = await startCampaign(activeCampaign.id);
        setActiveCampaign(campaignState);
      }
      await Promise.all([
        loadHubData(campaignState.id),
        loadCampaignCharacters(campaignState.id),
        syncMapFromCampaign(campaignState.id),
      ]);
      setMasterSection('characters');
      setViewMode('hub');
      return;
    }

    // Jogador entra direto com o investigador (instância) vinculado ao assento
    if (!currentMember.campaignCharacterId) {
      openInvestigatorPicker(activeCampaign);
      return;
    }

    const agent = await fetchCampaignCharacter(
      activeCampaign.id,
      currentMember.campaignCharacterId
    );
    await enterPlayerMapWithCharacter(agent);
    showToast(
      `Conectado ao Mapa Tático como ${getFullName(agent.identity.firstName, agent.identity.lastName)}.`,
      'success'
    );
  };

  const enterPlayerMapWithCharacter = async (selected: CharacterSheetState) => {
    if (!activeCampaign) return;

    await syncMapFromCampaign(activeCampaign.id);

    try {
      const note = await fetchMyCampaignNote(activeCampaign.id);
      skipNextNoteSaveRef.current = true;
      lastSavedNoteRef.current = note.content;
      setPlayerNote(note.content);
      setNoteSavedAt(note.updatedAt);
    } catch {
      skipNextNoteSaveRef.current = true;
      setPlayerNote('');
    }

    setSheetContext('campaign');
    skipNextAutoSaveRef.current = true;
    setSheet(selected);
    setOverloadAlert(null);
    setViewMode('player-map');
  };

  // Navegação Hub <-> Onboarding <-> Ficha / Mapa
  const handleSelectCharacter = async (selected: CharacterSheetState) => {
    if (currentRole === 'PLAYER' && activeCampaign) {
      try {
        await enterPlayerMapWithCharacter(selected);
        showToast(
          `Conectado ao Mapa Tático como ${getFullName(selected.identity.firstName, selected.identity.lastName)}.`,
          'success'
        );
      } catch (err) {
        showToast(
          err instanceof Error
            ? err.message
            : 'Erro ao vincular investigador à campanha.',
          'info'
        );
      }
      return;
    }

    // Instância da campanha → salva na cópia da campanha; catálogo → no catálogo
    const isCampaignInstance = campaignChars.some(
      (c) => c.id === selected.id
    );
    setSheetContext(isCampaignInstance ? 'campaign' : 'catalog');
    skipNextAutoSaveRef.current = true;
    setSheet(selected);
    setActiveTab('ficha');
    setIdentitySubTab('identificacao');
    setIdentityBannerDismissed(false);
    setOverloadAlert(null);
    setViewMode('sheet');
  };

  const handleReturnToHub = async () => {
    // Ficha aberta pelo catálogo de Personagens: volta para a área Personagens
    if (sheetContext === 'catalog') {
      setHomeSection('personagem');
      setViewMode('campaigns');
      void loadHubData();
      return;
    }
    // Jogador: voltar à seleção de Agentes (troca de Agente no Lobby)
    if (currentRole === 'PLAYER' && activeCampaign) {
      handleChangeAgent();
      return;
    }
    // Ficha de instância da campanha: o auto-save já persiste no backend
    if (sheetContext === 'campaign' && activeCampaign) {
      setViewMode('hub');
      void loadCampaignCharacters(activeCampaign.id);
      return;
    }
    if (sheet.id) {
      try {
        if (isLocalDraftId(sheet.id)) {
          const saved = saveLocalDraft(sheet);
          setLocalDrafts((prev) => [saved, ...prev.filter((d) => d.id !== saved.id)]);
        } else {
          const synced = await updateCharacter(sheet.id, sheet);
          setCharacters((prev) =>
            prev.map((c) => (c.id === synced.id ? synced : c))
          );
        }
      } catch {
        // Mantém estado atual caso offline
      }
    }
    setViewMode('hub');
    void loadHubData(activeCampaign?.id);
  };

  const handleReturnToLobby = async () => {
    if (sheet.id && (viewMode === 'sheet' || viewMode === 'player-map')) {
      try {
        await updateCharacter(sheet.id, sheet);
      } catch {
        // ignore
      }
    }
    if (activeCampaign?.id) {
      try {
        const refreshed = await fetchCampaign(activeCampaign.id);
        setActiveCampaign(refreshed);
      } catch {
        // ignore
      }
    }
    setViewMode('lobby');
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

  /** Remove uma instância de personagem da campanha (apenas Mestre). */
  const handleDeleteCampaignCharacter = async (id: string) => {
    if (!activeCampaign) return;
    await deleteCampaignCharacter(activeCampaign.id, id);
    setCampaignChars((prev) => prev.filter((c) => c.id !== id));
    showToast('Personagem removido da campanha.', 'info');
  };

  /** Abre a ficha no catálogo (Personagens) para edição completa. */
  const handleEditCatalogCharacter = (char: CharacterSheetState) => {
    setSheetContext('catalog');
    skipNextAutoSaveRef.current = true;
    lastSavedJsonRef.current = JSON.stringify(char);
    setSheet(char);
    setActiveTab('ficha');
    setIdentitySubTab('identificacao');
    setIdentityBannerDismissed(false);
    setOverloadAlert(null);
    setViewMode('sheet');
  };

  /** Envia um rascunho local do catálogo para o backend. */
  const handlePublishDraft = async (draft: CharacterSheetState) => {
    if (!draft.id) return;
    setBusyAgentId(draft.id);
    try {
      const { id: _localId, ...payload } = draft;
      const created = await createCharacter(payload as CharacterSheetState);
      deleteLocalDraft(draft.id);
      setLocalDrafts((prev) => prev.filter((d) => d.id !== draft.id));
      setCharacters((prev) => [created, ...prev]);
      showToast('Rascunho enviado ao servidor.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Falha ao enviar rascunho ao servidor.',
        'info'
      );
    } finally {
      setBusyAgentId(null);
    }
  };

  /** Guarda o agente em construção (wizard) como rascunho local do catálogo. */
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

    // Criação a partir da área Personagens (catálogo), sem campanha pendente:
    // salva no backend se possível; caso contrário, vira rascunho local.
    if (onboardingOrigin === 'agents' && !pendingCampaign) {
      try {
        const created = await createCharacter(newSheet);
        setCharacters((prev) => [created, ...prev]);
        showToast(`Personagem ${createdFullName} salvo no catálogo.`, 'success');
      } catch {
        const draft = saveLocalDraft(newSheet);
        setLocalDrafts((prev) => [draft, ...prev.filter((d) => d.id !== draft.id)]);
        showToast(
          `Backend indisponível: "${createdFullName}" salvo como rascunho local.`,
          'info'
        );
      }
      setOnboardingOrigin('hub');
      setHomeSection('personagem');
      setViewMode('campaigns');
      return;
    }

    // + Novo Investigador dentro da campanha: cria a instância da campanha
    // (cópia por snapshot) e entra no Lobby com ela.
    if (onboardingOrigin === 'campaign-picker') {
      const camp = pendingCampaign ?? activeCampaign;
      setOnboardingOrigin('hub');
      if (!camp) {
        setViewMode('campaigns');
        return;
      }
      setViewMode('agents');
      setPickerBusyKey('__create__');
      try {
        const created = await createCampaignCharacter(camp.id, {
          snapshot: newSheet,
        });
        setCampaignChars((prev) => [...prev, created]);
        await enterLobbyWithInstance(camp, created, null);
      } catch (err) {
        setAgentActionError(
          err instanceof Error
            ? err.message
            : 'Falha ao criar investigador na campanha.'
        );
        setPickerBusyKey(null);
      }
      return;
    }

    // + Criar Novo Investigador / NPC no menu do Mestre: instância da campanha
    if (
      (onboardingOrigin === 'hub' || onboardingOrigin === 'master-npc') &&
      activeCampaign &&
      currentRole === 'MASTER'
    ) {
      const asNpc =
        onboardingOrigin === 'master-npc' || newSheet.isNpc === true;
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
        setIdentityBannerDismissed(false);
        setOverloadAlert(null);
        setViewMode('sheet');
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

    const created = await createCharacter(newSheet);
    setCharacters((prev) => [created, ...prev]);

    setSheetContext('campaign');
    skipNextAutoSaveRef.current = true;
    setSheet(created);
    setActiveTab('ficha');
    setIdentitySubTab('identificacao');
    setIdentityBannerDismissed(false);
    setOverloadAlert(null);
    setViewMode('sheet');
    showToast(
      `Dossiê de ${getFullName(created.identity.firstName, created.identity.lastName)} salvo no PostgreSQL.`,
      'success'
    );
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
    showToast(
      'Atributos base restaurados para a distribuição inicial.',
      'info'
    );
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
        current: {
          ...prev.current,
          stress: nextStress,
        },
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
    showToast(
      'Azar na Rolagem de Dom (1): perda direta de −1 Sanidade!',
      'info'
    );
  };

  const handleUsePride = () => {
    setSheet((prev) => ({
      ...prev,
      identity: {
        ...prev.identity,
        prideUsedInSession: true,
      },
      lastSavedAt: new Date().toISOString(),
    }));
    showToast(
      'Orgulho usado na sessão: +1 sucesso automático aplicado.',
      'success'
    );
  };

  const handleAddTalent = (talent: AcquiredTalent) => {
    setSheet((prev) => {
      const limit = getMaxTalentsLimit(prev.attributes);
      if (prev.talents.length >= limit) {
        showToast(
          `Limite máximo de ${limit} Especialidades/Dons atingido (⌊(INT+PRE)/2⌋).`,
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
        armorRatings: {
          ...prev.armorRatings,
          [itemId]: nextVal,
        },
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
  const fullName = getFullName(
    sheet.identity.firstName,
    sheet.identity.lastName
  );

  const myOpenGrants = pendingGrants.filter(
    (g) =>
      g.status === 'pending' &&
      g.campaignCharacterId === currentMember?.campaignCharacterId &&
      !hiddenGrantIds.includes(g.id)
  );
  const activeGrant = myOpenGrants[0] ?? null;
  const pendingGrantsModal =
    activeGrant &&
    activeCampaign &&
    currentRole === 'PLAYER' &&
    (viewMode === 'lobby' || viewMode === 'player-map') ? (
      <PendingGrantsModal
        grant={activeGrant}
        totalPending={myOpenGrants.length}
        busy={grantBusyId === activeGrant.id}
        error={grantError}
        onAccept={() => void handleAcceptGrant(activeGrant)}
        onDismiss={() => void handleDismissGrant(activeGrant)}
        onLater={() =>
          setHiddenGrantIds((prev) => [...prev, activeGrant.id])
        }
      />
    ) : null;

  const toastPortal = toast ? (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-lg transition ${
        toast.tone === 'success'
          ? 'border-argus-600/30 bg-argus-900 text-parchment-50'
          : 'border-parchment-300 bg-white text-stone-800'
      }`}
    >
      {toast.tone === 'success' ? (
        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
      ) : (
        <Info className="h-4 w-4 text-brass-500" />
      )}
      <span>{toast.message}</span>
    </div>
  ) : null;

  // Shell dark (Início, Personagem, Campanha) — abas principais do menu lateral
  if (viewMode === 'campaigns') {
    const catalogAgents = [...localDrafts, ...characters];
    return (
      <>
        <AppShell active={homeSection} onChange={handleShellNavigate}>
          <PageTransition routeKey={`home-${homeSection}`}>
          {homeSection === 'inicio' && (
            <HomeCatalog
              campaigns={campaigns}
              characters={catalogAgents}
              isLoadingCampaigns={isLoadingCampaigns}
              isLoadingCharacters={isLoadingHub}
              apiError={apiError}
              displayName={displayName}
              activeAgentId={activeAgentId}
              onEnterCampaign={handleEnterCampaignFromHome}
              onOpenCampaigns={() => setHomeSection('campanha')}
              onOpenCharacters={handleOpenAgents}
              onCreateCharacter={() => {
                setOnboardingOrigin('agents');
                setViewMode('onboarding');
              }}
              onEditCharacter={handleEditCatalogCharacter}
              onRetry={() => void loadInitialData()}
              onCreateCampaign={handleCreateCampaign}
            />
          )}

          {homeSection === 'personagem' && (
            <AgentHub
              agents={catalogAgents}
              isLoading={isLoadingHub}
              apiError={apiError}
              usingLocalCache={usingLocalAgentCache}
              activeAgentId={activeAgentId}
              pendingCampaign={null}
              busyAgentId={busyAgentId}
              actionError={agentActionError}
              onSelectAgent={handleSelectAgent}
              onEditAgent={handleEditCatalogCharacter}
              onPublishDraft={handlePublishDraft}
              onCreateAgent={() => {
                setOnboardingOrigin('agents');
                setViewMode('onboarding');
              }}
              onDeleteAgent={handleDeleteCharacter}
              onRetryConnection={() => void loadHubData()}
            />
          )}

          {homeSection === 'campanha' && (
            <CampaignHome
              campaigns={campaigns}
              isLoading={isLoadingCampaigns}
              apiError={apiError}
              displayName={displayName}
              onChangeDisplayName={handleChangeDisplayName}
              onRetryConnection={() => void loadInitialData()}
              onCreateCampaign={handleCreateCampaign}
              onEnterCampaign={handleEnterCampaignFromHome}
              onRequestGmAccess={handleRequestGmAccess}
            />
          )}
          </PageTransition>
        </AppShell>
        {toastPortal}
      </>
    );
  }

  // Escolha de investigador dentro da campanha (Lobby / pré-lobby)
  if (viewMode === 'agents' && pendingCampaign) {
    const selectedInstanceId =
      activeCampaign?.id === pendingCampaign.id
        ? currentMember?.campaignCharacterId ?? null
        : null;
    return (
      <>
        <AppShell active="campanha" onChange={handleShellNavigate}>
          <PageTransition routeKey={`picker-${pendingCampaign.id}`}>
            <div className="epifania-dark min-h-full">
              <InvestigatorPicker
                campaign={pendingCampaign}
                instances={campaignChars}
                catalog={[...localDrafts, ...characters]}
                isLoading={isLoadingHub || isLoadingCampaignChars}
                apiError={apiError}
                selectedInstanceId={selectedInstanceId}
                busyKey={pickerBusyKey}
                actionError={agentActionError}
                onPick={handlePickCampaignInvestigator}
                onImport={handleImportCatalogToCampaign}
                onCreateNew={() => {
                  setOnboardingOrigin('campaign-picker');
                  setViewMode('onboarding');
                }}
                onBack={handleAgentsBack}
                onRetry={() => {
                  void loadHubData();
                  void loadCampaignCharacters(pendingCampaign.id);
                }}
              />
            </div>
          </PageTransition>
        </AppShell>
        {toastPortal}
      </>
    );
  }

  // Fallback: área Personagens sem campanha pendente dentro do shell
  if (viewMode === 'agents') {
    return (
      <>
        <AppShell active="personagem" onChange={handleShellNavigate}>
          <PageTransition routeKey="catalog">
          <AgentHub
            agents={[...localDrafts, ...characters]}
            isLoading={isLoadingHub}
            apiError={apiError}
            usingLocalCache={usingLocalAgentCache}
            activeAgentId={activeAgentId}
            pendingCampaign={null}
            busyAgentId={busyAgentId}
            actionError={agentActionError}
            onSelectAgent={handleSelectAgent}
            onEditAgent={handleEditCatalogCharacter}
            onPublishDraft={handlePublishDraft}
            onCreateAgent={() => {
              setOnboardingOrigin('agents');
              setViewMode('onboarding');
            }}
            onDeleteAgent={handleDeleteCharacter}
            onRetryConnection={() => void loadHubData()}
          />
          </PageTransition>
        </AppShell>
        {toastPortal}
      </>
    );
  }

  if (viewMode === 'lobby' && activeCampaign) {
    return (
      <>
        <AppShell active="campanha" onChange={handleShellNavigate}>
          <PageTransition routeKey={`lobby-${activeCampaign.id}`}>
            <div className="epifania-dark min-h-full">
              <CampaignLobby
                campaign={activeCampaign}
                displayName={displayName}
                onChangeDisplayName={handleLobbyDisplayNameChange}
                onSwitchSlot={handleSwitchLobbySlot}
                onToggleReady={handleToggleReady}
                onStartOrEnterTable={handleStartOrEnterTable}
                onLeaveLobby={handleLeaveLobby}
                onRequestGmAccess={(pass) =>
                  handleRequestGmAccess(activeCampaign, pass)
                }
                onChangeAgent={handleChangeAgent}
              />
            </div>
          </PageTransition>
        </AppShell>
        {pendingGrantsModal}
        {toastPortal}
      </>
    );
  }

  // Menu principal do Mestre: seções Personagens ↔ Mapa Tático (estado preservado)
  if (viewMode === 'hub' && activeCampaign && currentRole === 'MASTER') {
    const playableChars = campaignChars.filter((c) => !c.isNpc);
    const npcChars = campaignChars.filter((c) => c.isNpc);
    return (
      <>
        <AppShell active="campanha" onChange={handleShellNavigate}>
        <MasterWorkspace
          campaignName={activeCampaign.name}
          campaignCode={activeCampaign.code}
          section={masterSection}
          onSectionChange={setMasterSection}
          onReturnToLobby={() => void handleReturnToLobby()}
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
          notesPanel={
            <div className="epifania-dark">
              <GmTablesTab
                campaignId={activeCampaign.id}
                campaignName={activeCampaign.name}
                refreshTick={gmRefreshTick}
                onToast={showToast}
              />
            </div>
          }
        >
          {masterSection === 'characters' ? (
            <div className="epifania-dark min-h-full">
            <PageTransition routeKey="master-characters" className="h-full">
            <CharacterHub
              embedded
              characters={campaignChars}
              isLoading={isLoadingCampaignChars}
              apiError={apiError}
              campaignName={activeCampaign.name}
              campaignCode={activeCampaign.code}
              memberRole={currentRole}
              showNpcFilter
              onRetryConnection={() => void loadCampaignCharacters(activeCampaign.id)}
              onSelectCharacter={(char) => void handleSelectCharacter(char)}
              onStartOnboarding={() => {
                setOnboardingOrigin('hub');
                setViewMode('onboarding');
              }}
              onCreateNpc={() => {
                setOnboardingOrigin('master-npc');
                setViewMode('onboarding');
              }}
              onDeleteCharacter={handleDeleteCampaignCharacter}
            />
            </PageTransition>
            </div>
          ) : (
            <div className="relative h-full min-h-0 w-full flex-1 overflow-hidden">
              <TacticalMapTab engine={mapEngine} />
            </div>
          )}
        </MasterWorkspace>
        </AppShell>
        {toastPortal}
      </>
    );
  }

  if (viewMode === 'hub') {
    return (
      <>
        <AppShell active="campanha" onChange={handleShellNavigate}>
          <PageTransition routeKey="character-hub">
            <div className="epifania-dark min-h-full">
              <CharacterHub
                characters={characters}
                isLoading={isLoadingHub}
                apiError={apiError}
                campaignName={activeCampaign?.name}
                campaignCode={activeCampaign?.code}
                memberRole={currentRole}
                onReturnToLobby={
                  activeCampaign ? () => void handleReturnToLobby() : undefined
                }
                onRetryConnection={() => void loadHubData(activeCampaign?.id)}
                onSelectCharacter={(char) => void handleSelectCharacter(char)}
                onStartOnboarding={() => {
                  setOnboardingOrigin('hub');
                  setViewMode('onboarding');
                }}
                onDeleteCharacter={handleDeleteCharacter}
              />
            </div>
          </PageTransition>
        </AppShell>
        {toastPortal}
      </>
    );
  }

  if (viewMode === 'onboarding') {
    const onboardingShell: HomeSection =
      onboardingOrigin === 'agents' ? 'personagem' : 'campanha';
    return (
      <>
        <AppShell active={onboardingShell} onChange={handleShellNavigate}>
          <PageTransition routeKey={`wizard-${onboardingOrigin}`}>
            <div className="epifania-dark min-h-full">
              <OnboardingWizard
                catalogItems={catalogItems}
                catalogAbilities={catalogAbilities}
                allowNpcFlag={currentRole === 'MASTER' && Boolean(activeCampaign)}
                initialIsNpc={onboardingOrigin === 'master-npc'}
                onSaveDraft={handleSaveWizardDraft}
                onCancel={() => {
                  const origin = onboardingOrigin;
                  setOnboardingOrigin('hub');
                  setViewMode(
                    origin === 'agents' || origin === 'campaign-picker' ? 'agents' : 'hub'
                  );
                }}
                onComplete={handleCompleteOnboarding}
              />
            </div>
          </PageTransition>
        </AppShell>
        {toastPortal}
      </>
    );
  }

  // Visão exclusiva do Jogador: Mapa Tático full-bleed (100vw x 100vh, sem navbar)
  if (viewMode === 'player-map') {
    return (
      <div className="fixed inset-0 z-30 overflow-hidden bg-zinc-950 text-zinc-100">
        <TacticalMapTab engine={mapEngine} isReadOnly>
          {/* Controles discretos do jogador (substituem a navbar no mapa) */}
          <div
            className="pointer-events-auto absolute left-4 top-4 z-30 flex flex-wrap items-center gap-2 rounded-2xl border border-zinc-700/80 bg-zinc-900/90 px-2.5 py-2 text-zinc-100 shadow-xl backdrop-blur-md"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-argus-900 text-brass-400">
              <TrainFront className="h-4 w-4" />
            </span>
            <div className="mr-1 min-w-0">
              <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-brass-400/85">
                Jogador {activeCampaign?.code ? `• ${activeCampaign.code}` : ''}
              </p>
              <p className="max-w-[190px] truncate font-editorial text-sm font-semibold text-white">
                {activeCampaign?.name ?? campaignConfig.CAMPAIGN_TITLE}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleChangeAgent()}
              className="rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 transition hover:border-brass-400/50 hover:text-white"
            >
              Trocar Investigador
            </button>
            <button
              type="button"
              onClick={() => {
                if (activeCampaign) void handleReturnToLobby();
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 transition hover:border-brass-400/50 hover:text-white"
            >
              <ArrowLeft className="h-3 w-3" />
              Lobby
            </button>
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
          />
        </TacticalMapTab>

        {pendingGrantsModal}
        {toastPortal}
      </div>
    );
  }

  // Ficha com a aba Mapa Tático ativa: mapa em tela cheia, sem navbar nem Sidebar
  if (viewMode === 'sheet' && activeTab === 'mapa') {
    return (
      <div className="fixed inset-0 z-30 overflow-hidden bg-zinc-950">
        <TacticalMapTab engine={mapEngine} />
        <button
          type="button"
          onClick={() => setActiveTab('ficha')}
          className="absolute right-4 top-4 z-40 inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-zinc-900/95 px-3.5 py-2 text-xs font-semibold text-amber-200 shadow-2xl backdrop-blur-md transition hover:bg-zinc-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Voltar à Ficha
        </button>
        {toastPortal}
      </div>
    );
  }

  return (
    <>
    <AppShell
      active={sheetContext === 'catalog' ? 'personagem' : 'campanha'}
      onChange={handleShellNavigate}
    >
    <PageTransition routeKey={`sheet-${sheetContext}-${activeTab}`} className="h-full">
    <div className="epifania-dark flex h-full min-h-full flex-col overflow-hidden bg-parchment-100 text-stone-900">
      <TopNavbar
        usedPoints={usedPoints}
        totalPoints={campaignConfig.STARTING_ATTRIBUTE_POINTS}
        campaignName={activeCampaign?.name}
        campaignCode={activeCampaign?.code}
        role={currentRole}
        onReturnToLobby={
          activeCampaign ? () => void handleReturnToLobby() : undefined
        }
      />

      <div className="flex min-h-0 w-full flex-1 flex-col lg:flex-row">
        <Sidebar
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

        <main
          className={
            activeTab === 'mapa'
              ? 'flex min-h-0 min-w-0 w-full flex-1 flex-col overflow-hidden bg-zinc-950 p-0'
              : 'min-h-0 min-w-0 w-full flex-1 overflow-y-auto px-6 py-5'
          }
        >
          {activeTab !== 'equipamento' && activeTab !== 'mapa' && activeTab !== 'gm' && (
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-brass-600">
                  {headerCopy.eyebrow} • {fullName}
                </p>
                <h1 className="font-editorial text-2xl font-semibold tracking-tight text-stone-900">
                  {headerCopy.title}
                </h1>
              </div>
              {headerCopy.subtitle && (
                <p className="text-xs text-stone-500">{headerCopy.subtitle}</p>
              )}
            </div>
          )}

          {activeTab === 'ficha' && (
            <FichaTab
              identity={sheet.identity}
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
              identityBannerDismissed={identityBannerDismissed}
              onDismissIdentityBanner={() => setIdentityBannerDismissed(true)}
              onCompleteIdentity={(subTab) => {
                setIdentitySubTab(subTab);
                setActiveTab('identidade');
              }}
              onChangeCurrent={handleChangeCurrent}
              onResetCurrent={handleResetCurrent}
              onChangeSkillLevel={handleChangeSkillLevel}
              onPushRoll={handlePushRoll}
              onDomHazardSanityLoss={handleDomHazardSanityLoss}
              onUsePride={handleUsePride}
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
              onChangeAttribute={handleChangeAttribute}
              onSelectKeyAttribute={handleSelectKeyAttribute}
              onResetAttributes={handleResetAttributes}
            />
          )}

          {activeTab === 'especialidades' && (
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
          )}

          {activeTab === 'equipamento' && (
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
          )}

          {activeTab === 'inventario' && (
            <InventarioTab
              inventory={sheet.inventory}
              customEquipment={sheet.customEquipment}
              catalogItems={catalogItems}
              onToggleEquipped={handleToggleEquipped}
              onRemoveItem={handleRemoveInventoryItem}
              onAdjustQuantity={handleAdjustConsumableQty}
              onGoToEquipment={() => setActiveTab('equipamento')}
            />
          )}

          {activeTab === 'identidade' && (
            <IdentidadeTab
              identity={sheet.identity}
              onUpdateIdentity={handleUpdateIdentity}
              activeSubTab={identitySubTab}
              onChangeSubTab={setIdentitySubTab}
            />
          )}

          {activeTab === 'mapa' && <TacticalMapTab engine={mapEngine} />}

          {activeTab === 'gm' &&
            (activeCampaign && currentRole === 'MASTER' ? (
              <GmTablesTab
                campaignId={activeCampaign.id}
                campaignName={activeCampaign.name}
                refreshTick={gmRefreshTick}
                onToast={showToast}
              />
            ) : (
              <div className="rounded-2xl border border-parchment-300 bg-white p-6 text-sm text-stone-600">
                A Mesa do Mestre está disponível apenas para quem entrou como
                Mestre na campanha.
              </div>
            ))}
        </main>
      </div>
    </div>
    </PageTransition>
    </AppShell>
    {toastPortal}
    </>
  );
}

export default App;
