import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Info } from 'lucide-react';
import { campaignConfig, type AttributeKey } from './config/campaignConfig';
import { AtributosTab } from './components/AtributosTab';
import { FichaTab } from './components/FichaTab';
import { IdentidadeTab } from './components/IdentidadeTab';
import { Sidebar } from './components/Sidebar';
import { TopNavbar } from './components/TopNavbar';
import type {
  CharacterIdentity,
  CharacterSheetState,
  CurrentSessionState,
  NavTabId,
} from './types/character';
import {
  calculateDerivedMaximums,
  clampCurrentState,
  DEFAULT_ATTRIBUTES,
  getFullName,
  loadSheetFromStorage,
  saveSheetToStorage,
  sumAttributePoints,
} from './utils/yzeCalculations';

interface ToastState {
  message: string;
  tone: 'info' | 'success';
}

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
  identidade: {
    eyebrow: `Dossiê Investigativo • ${campaignConfig.ERA}`,
    title: 'Identidade do Agente',
    subtitle:
      'Registro fotográfico de época, vínculo com a Agência Argus, traços de XP e conexões.',
  },
};

export function App() {
  const [sheet, setSheet] = useState<CharacterSheetState>(() =>
    loadSheetFromStorage()
  );
  const [activeTab, setActiveTab] = useState<NavTabId>('ficha');
  const [toast, setToast] = useState<ToastState | null>(null);

  const derived = useMemo(
    () => calculateDerivedMaximums(sheet.attributes),
    [sheet.attributes]
  );

  const usedPoints = useMemo(
    () => sumAttributePoints(sheet.attributes),
    [sheet.attributes]
  );

  useEffect(() => {
    saveSheetToStorage(sheet);
  }, [sheet]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = (message: string, tone: 'info' | 'success' = 'info') => {
    setToast({ message, tone });
  };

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

      if (
        nextVal < campaignConfig.MIN_BASE_ATTRIBUTE ||
        nextVal > campaignConfig.MAX_BASE_ATTRIBUTE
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
    setSheet((prev) => ({
      ...prev,
      keyAttribute: key,
      lastSavedAt: new Date().toISOString(),
    }));
  };

  const handleResetAttributes = () => {
    setSheet((prev) => {
      const nextAttributes = { ...DEFAULT_ATTRIBUTES };
      const nextDerived = calculateDerivedMaximums(nextAttributes);

      return {
        ...prev,
        attributes: nextAttributes,
        keyAttribute: 'INT',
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
      const next = Math.min(5, Math.max(0, curr + delta));
      return {
        ...prev,
        skills: {
          ...prev.skills,
          [skillId]: next,
        },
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
      const nextWillpower = prev.identity.hasGift
        ? Math.min(derived.maxWillpower, prev.current.willpower + 1)
        : prev.current.willpower;

      return {
        ...prev,
        current: {
          ...prev.current,
          stress: nextStress,
          willpower: nextWillpower,
        },
        lastSavedAt: new Date().toISOString(),
      };
    });

    if (stressAdded > 0 && sheet.identity.hasGift) {
      showToast(
        'Rolagem forçada tirou 1: +1 Estresse e +1 PVo (Portador de Dom).',
        'info'
      );
    } else if (stressAdded > 0) {
      showToast('Rolagem forçada tirou 1: +1 Estresse adicionado.', 'info');
    } else if (sheet.identity.hasGift) {
      showToast(
        'Rolagem forçada sem 1: sem Estresse extra e +1 PVo (Portador de Dom).',
        'success'
      );
    } else {
      showToast(
        'Rolagem forçada sem nenhum 1: nenhum Estresse adicionado.',
        'success'
      );
    }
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
    showToast('Orgulho usado na sessão: +1 sucesso automático aplicado.', 'success');
  };

  const headerCopy = TAB_HEADER_COPY[activeTab];
  const fullName = getFullName(sheet.identity.firstName, sheet.identity.lastName);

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
          usedPoints={usedPoints}
          totalPoints={campaignConfig.STARTING_ATTRIBUTE_POINTS}
        />

        <main className="flex-1 px-4 py-4 sm:px-6 sm:py-5">
          {/* Cabeçalho enxuto da Aba Ativa */}
          <div className="mb-4">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-brass-600">
              {headerCopy.eyebrow} • {fullName}
            </p>
            <h1 className="mt-0.5 font-editorial text-2xl font-semibold tracking-tight text-stone-900 sm:text-3xl">
              {headerCopy.title}
            </h1>
            {headerCopy.subtitle && (
              <p className="mt-0.5 text-xs text-stone-500 sm:text-sm">
                {headerCopy.subtitle}
              </p>
            )}
          </div>

          {/* Conteúdo das 3 Abas Principais */}
          {activeTab === 'ficha' && (
            <FichaTab
              identity={sheet.identity}
              attributes={sheet.attributes}
              keyAttribute={sheet.keyAttribute}
              skills={sheet.skills}
              derived={derived}
              current={sheet.current}
              onChangeCurrent={handleChangeCurrent}
              onResetCurrent={handleResetCurrent}
              onChangeSkillLevel={handleChangeSkillLevel}
              onPushRoll={handlePushRoll}
              onUsePride={handleUsePride}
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

          {activeTab === 'identidade' && (
            <IdentidadeTab
              identity={sheet.identity}
              onUpdateIdentity={handleUpdateIdentity}
            />
          )}
        </main>
      </div>

      {/* Toast discreto */}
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
