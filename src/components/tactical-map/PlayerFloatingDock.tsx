import React, { useState } from 'react';
import {
  BookOpen,
  Dices,
  FolderOpen,
  IdCard,
  Map as MapIcon,
  Package,
} from 'lucide-react';
import type {
  AcquiredTalent,
  CharacterSheetState,
  CurrentSessionState,
  EquipmentItem,
  RollRequest,
} from '../../types/character';
import { DiceRollerModal } from '../DiceRollerModal';
import {
  JournalBookModal,
  type JournalInitialBookmark,
} from '../JournalBookModal';

interface PlayerFloatingDockProps {
  sheet: CharacterSheetState;
  catalogItems: EquipmentItem[];
  noteContent: string;
  isSavingNote: boolean;
  isNoteDirty: boolean;
  noteSavedAt: string | null;
  onChangeNote: (content: string) => void;
  onSaveNoteNow: () => void;
  onChangeCurrent: (field: keyof CurrentSessionState, delta: number) => void;
  onPushRoll: (stressAdded: number) => void;
  onDomHazardSanityLoss: () => void;
  onUsePride: () => void;
  onInvokeDomWithStress: (talent: AcquiredTalent, stressCost: number) => void;
  /** Inventário em cena: alterna equipado/guardado. */
  onToggleEquipped: (itemId: string) => void;
  /** Remove uma unidade do item do inventário. */
  onRemoveItem: (itemId: string) => void;
  /** Usa uma unidade do item (consumo rápido). */
  onAdjustQuantity: (item: EquipmentItem, delta: number) => void;
  /** Página atual: mapa ou quadro de evidências. */
  activeView?: 'map' | 'evidence';
  /** Navega para o Mapa Tático da campanha. */
  onOpenMap?: () => void;
  /** Navega para o Quadro de Evidências da campanha. */
  onOpenEvidence?: () => void;
}

type DockItemId =
  | 'mapa'
  | 'evidencias'
  | 'ficha'
  | 'rolagem'
  | 'inventario'
  | 'anotacoes';

const DOCK_ITEMS: Array<{
  id: DockItemId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'mapa', label: 'Mapa', icon: MapIcon },
  { id: 'evidencias', label: 'Evidências', icon: FolderOpen },
  { id: 'ficha', label: 'Dossiê / Ficha', icon: IdCard },
  { id: 'rolagem', label: 'Rolagem', icon: Dices },
  { id: 'inventario', label: 'Inventário', icon: Package },
  { id: 'anotacoes', label: 'Anotações', icon: BookOpen },
];

/**
 * Dock flutuante do Jogador no Mapa Tático. Abre o Livro de campo
 * (JournalBookModal) já no marca-página certo e o Modal 3D de dados
 * (DiceRollerModal). Clicar em atributo/perícia no livro fecha o livro e
 * abre o modal 3D com a parada montada.
 */
export const PlayerFloatingDock: React.FC<PlayerFloatingDockProps> = ({
  sheet,
  catalogItems,
  noteContent,
  isSavingNote,
  isNoteDirty,
  noteSavedAt,
  onChangeNote,
  onSaveNoteNow,
  onChangeCurrent,
  onPushRoll,
  onDomHazardSanityLoss,
  onUsePride,
  onInvokeDomWithStress,
  onToggleEquipped,
  onRemoveItem,
  onAdjustQuantity,
  activeView = 'map',
  onOpenMap,
  onOpenEvidence,
}) => {
  const [bookOpen, setBookOpen] = useState(false);
  const [bookmark, setBookmark] =
    useState<JournalInitialBookmark>('ficha');
  const [diceOpen, setDiceOpen] = useState(false);
  const [rollRequest, setRollRequest] = useState<RollRequest | null>(null);

  const activeItem: DockItemId | null = diceOpen
    ? 'rolagem'
    : bookOpen
      ? bookmark
      : null;

  const openBook = (tab: Exclude<JournalInitialBookmark, 'ficha'> | 'ficha') => {
    setDiceOpen(false);
    setRollRequest(null);
    setBookmark(tab);
    setBookOpen(true);
  };

  const openDiceTray = () => {
    setBookOpen(false);
    setRollRequest(null);
    setDiceOpen(true);
  };

  const handleDockClick = (id: DockItemId) => {
    if (id === 'mapa') {
      setBookOpen(false);
      setDiceOpen(false);
      setRollRequest(null);
      onOpenMap?.();
      return;
    }
    if (id === 'evidencias') {
      setBookOpen(false);
      setDiceOpen(false);
      setRollRequest(null);
      onOpenEvidence?.();
      return;
    }
    if (id === 'rolagem') {
      openDiceTray();
      return;
    }
    openBook(id);
  };

  /** Clique em atributo/perícia/dom/ataque dentro do livro. */
  const handleRollRequestFromBook = (request: RollRequest) => {
    setBookOpen(false);
    setRollRequest(request);
    setDiceOpen(true);
  };

  return (
    <>
      <div
        className="epifania-dark pointer-events-none fixed right-4 top-1/2 z-30 -translate-y-1/2 flex flex-col gap-2 select-text"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Dock Vertical Flutuante na borda direita, centralizada */}
        <nav
          aria-label="Menu rápido do jogador"
          className="epi-popover pointer-events-auto flex flex-col items-stretch gap-1.5 rounded-xl border border-white/12 bg-[#0d1512]/85 p-1.5 shadow-[0_18px_44px_-16px_rgba(0,0,0,0.95)] backdrop-blur-md"
        >
          {DOCK_ITEMS.map((item) => {
            const Icon = item.icon;
            const modalOpen = bookOpen || diceOpen;
            const isOpen =
              item.id === 'mapa'
                ? !modalOpen && activeView === 'map'
                : item.id === 'evidencias'
                  ? !modalOpen && activeView === 'evidence'
                  : activeItem === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleDockClick(item.id)}
                aria-pressed={isOpen}
                aria-label={item.label}
                data-hud="hover"
                data-hud-click="click"
                className={`group relative flex flex-col items-center justify-center gap-1 rounded-lg px-2.5 py-2 text-[10px] font-semibold leading-tight transition ${
                  isOpen
                    ? 'bg-[#d99b38] text-[#0b0f0d] shadow-[0_8px_20px_-10px_rgba(217,155,56,0.9)]'
                    : 'text-stone-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isOpen ? 'text-[#0b0f0d]' : 'text-[#d99b38]'
                  }`}
                />
                <span className="max-w-[68px] truncate">{item.label}</span>

                {/* Tooltip abrindo à esquerda no hover */}
                <span
                  role="tooltip"
                  className="pointer-events-none absolute right-full top-1/2 mr-2.5 -translate-y-1/2 whitespace-nowrap rounded-lg border border-white/12 bg-[#0d1512]/95 px-2.5 py-1 text-[11px] font-medium text-stone-100 opacity-0 shadow-xl transition-opacity duration-150 group-hover:opacity-100"
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Livro de campo (modal central em duas páginas) */}
      <JournalBookModal
        open={bookOpen}
        initialBookmark={bookmark}
        onClose={() => setBookOpen(false)}
        sheet={sheet}
        catalogItems={catalogItems}
        noteContent={noteContent}
        isSavingNote={isSavingNote}
        isNoteDirty={isNoteDirty}
        noteSavedAt={noteSavedAt}
        onChangeNote={onChangeNote}
        onSaveNoteNow={onSaveNoteNow}
        onRollRequest={handleRollRequestFromBook}
        onChangeCurrent={onChangeCurrent}
        onInvokeDomWithStress={onInvokeDomWithStress}
        onToggleEquipped={onToggleEquipped}
        onRemoveItem={onRemoveItem}
        onAdjustQuantity={onAdjustQuantity}
      />

      {/* Mesa de rolagem 3D (modal principal amplo) */}
      <DiceRollerModal
        open={diceOpen}
        onClose={() => {
          setDiceOpen(false);
          setRollRequest(null);
        }}
        rollRequest={rollRequest}
        pride={sheet.identity.pride}
        prideUsedInSession={sheet.identity.prideUsedInSession}
        onPushRoll={onPushRoll}
        onDomHazardSanityLoss={onDomHazardSanityLoss}
        onUsePride={onUsePride}
      />
    </>
  );
};
