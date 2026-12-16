import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Info } from 'lucide-react';
import { campaignConfig, type AttributeKey } from './config/campaignConfig';
import { AtributosTab } from './components/AtributosTab';
import { CharacterHub } from './components/CharacterHub';
import { EquipamentoTab } from './components/EquipamentoTab';
import { EspecialidadesTab } from './components/EspecialidadesTab';
import { FichaTab } from './components/FichaTab';
import { IdentidadeTab } from './components/IdentidadeTab';
import { OnboardingWizard } from './components/OnboardingWizard';
import { Sidebar } from './components/Sidebar';
import { TopNavbar } from './components/TopNavbar';
import { EQUIPMENT_CATALOG } from './data/equipmentCatalog';
import { SPECIALTIES_CATALOG } from './data/specialtiesCatalog';
import {
  createCatalogItem,
  createCharacter,
  deleteCharacter,
  fetchCatalog,
  fetchCharacters,
  updateCharacter,
} from './services/api';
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

type AppViewMode = 'hub' | 'onboarding' | 'sheet';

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
  identidade: {
    eyebrow: `Dossiê Investigativo • ${campaignConfig.ERA}`,
    title: 'Identidade do Agente',
  },
};

export function App() {
  const [viewMode, setViewMode] = useState<AppViewMode>('hub');
  const [characters, setCharacters] = useState<CharacterSheetState[]>([]);
  const [catalogItems, setCatalogItems] =
    useState<EquipmentItem[]>(EQUIPMENT_CATALOG);
  const [catalogAbilities, setCatalogAbilities] =
    useState<CatalogTalent[]>(SPECIALTIES_CATALOG);
  const [isLoadingHub, setIsLoadingHub] = useState<boolean>(true);
  const [apiError, setApiError] = useState<string | null>(null);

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

  const skipNextAutoSaveRef = useRef<boolean>(true);
  const lastSavedJsonRef = useRef<string>('');

  const showToast = useCallback(
    (message: string, tone: 'info' | 'success' = 'info') => {
      setToast({ message, tone });
    },
    []
  );

  const loadHubData = useCallback(async () => {
    setIsLoadingHub(true);
    setApiError(null);
    try {
      const [charsRes, catRes] = await Promise.all([
        fetchCharacters(),
        fetchCatalog(),
      ]);
      setCharacters(charsRes);
      if (catRes.items.length > 0) setCatalogItems(catRes.items);
      if (catRes.abilities.length > 0) setCatalogAbilities(catRes.abilities);
    } catch (err) {
      setApiError(
        err instanceof Error ? err.message : 'Servidor backend indisponível.'
      );
    } finally {
      setIsLoadingHub(false);
    }
  }, []);

  useEffect(() => {
    void loadHubData();
  }, [loadHubData]);

  // Auto-save debounced para o PostgreSQL quando estiver editando uma ficha com id
  useEffect(() => {
    if (viewMode !== 'sheet' || !sheet.id) return;

    if (skipNextAutoSaveRef.current) {
      skipNextAutoSaveRef.current = false;
      lastSavedJsonRef.current = JSON.stringify(sheet);
      return;
    }

    const serialized = JSON.stringify(sheet);
    if (serialized === lastSavedJsonRef.current) return;

    const timer = window.setTimeout(async () => {
      try {
        const updated = await updateCharacter(sheet.id!, sheet);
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
  }, [sheet, viewMode, showToast]);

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

  // Navegação Hub <-> Onboarding <-> Ficha
  const handleSelectCharacter = (selected: CharacterSheetState) => {
    skipNextAutoSaveRef.current = true;
    setSheet(selected);
    setActiveTab('ficha');
    setIdentitySubTab('identificacao');
    setIdentityBannerDismissed(false);
    setOverloadAlert(null);
    setViewMode('sheet');
  };

  const handleReturnToHub = async () => {
    if (sheet.id) {
      try {
        const synced = await updateCharacter(sheet.id, sheet);
        setCharacters((prev) =>
          prev.map((c) => (c.id === synced.id ? synced : c))
        );
      } catch {
        // Mantém estado atual caso offline
      }
    }
    setViewMode('hub');
    void loadHubData();
  };

  const handleDeleteCharacter = async (id: string) => {
    await deleteCharacter(id);
    setCharacters((prev) => prev.filter((c) => c.id !== id));
    showToast('Investigador removido do arquivo da Agência.', 'info');
  };

  const handleCompleteOnboarding = async (newSheet: CharacterSheetState) => {
    const created = await createCharacter(newSheet);
    setCharacters((prev) => [created, ...prev]);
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

  const totalInventoryItems = useMemo(
    () => sheet.inventory.reduce((sum, entry) => sum + entry.quantity, 0),
    [sheet.inventory]
  );

  const headerCopy = TAB_HEADER_COPY[activeTab];
  const fullName = getFullName(
    sheet.identity.firstName,
    sheet.identity.lastName
  );

  if (viewMode === 'hub') {
    return (
      <>
        <CharacterHub
          characters={characters}
          isLoading={isLoadingHub}
          apiError={apiError}
          onRetryConnection={() => void loadHubData()}
          onSelectCharacter={handleSelectCharacter}
          onStartOnboarding={() => setViewMode('onboarding')}
          onDeleteCharacter={handleDeleteCharacter}
        />
        {toast && (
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
        )}
      </>
    );
  }

  if (viewMode === 'onboarding') {
    return (
      <OnboardingWizard
        catalogItems={catalogItems}
        catalogAbilities={catalogAbilities}
        onCancel={() => setViewMode('hub')}
        onComplete={handleCompleteOnboarding}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-parchment-100 text-stone-900">
      <TopNavbar
        usedPoints={usedPoints}
        totalPoints={campaignConfig.STARTING_ATTRIBUTE_POINTS}
      />

      <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col lg:flex-row">
        <Sidebar
          identity={sheet.identity}
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          onReturnToHub={() => void handleReturnToHub()}
          usedPoints={usedPoints}
          totalPoints={campaignConfig.STARTING_ATTRIBUTE_POINTS}
          talentsCount={sheet.talents.length}
          equipmentCount={totalInventoryItems}
        />

        <main className="flex-1 px-4 py-3 sm:px-5 sm:py-3.5">
          {activeTab !== 'equipamento' && (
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

          {activeTab === 'identidade' && (
            <IdentidadeTab
              identity={sheet.identity}
              onUpdateIdentity={handleUpdateIdentity}
              activeSubTab={identitySubTab}
              onChangeSubTab={setIdentitySubTab}
            />
          )}
        </main>
      </div>

      {toast && (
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
      )}
    </div>
  );
}

export default App;
