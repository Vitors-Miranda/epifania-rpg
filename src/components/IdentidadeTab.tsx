import React, { useRef, useState } from 'react';
import {
  BadgeCheck,
  Camera,
  Compass,
  Eye,
  EyeOff,
  FileText,
  Flame,
  IdCard,
  Lock,
  Upload,
  X,
} from 'lucide-react';
import type {
  CharacterIdentity,
  IdentitySubTab,
  PortraitFilter,
} from '../types/character';
import { getFullName } from '../utils/yzeCalculations';
import { uploadCharacterPortrait } from '../lib/api/charactersApi';

interface IdentidadeTabProps {
  identity: CharacterIdentity;
  onUpdateIdentity: (next: CharacterIdentity) => void;
  activeSubTab?: IdentitySubTab;
  onChangeSubTab?: (subTab: IdentitySubTab) => void;
}

const IDENTITY_SUBTABS: {
  id: IdentitySubTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'identificacao', label: 'Identificação', icon: IdCard },
  { id: 'tracos', label: 'Traços', icon: BadgeCheck },
];

export const IdentidadeTab: React.FC<IdentidadeTabProps> = ({
  identity,
  onUpdateIdentity,
  activeSubTab,
  onChangeSubTab,
}) => {
  const [internalSubTab, setInternalSubTab] =
    useState<IdentitySubTab>('identificacao');
  const subTab = activeSubTab ?? internalSubTab;
  const setSubTab = onChangeSubTab ?? setInternalSubTab;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const fullName = getFullName(identity.firstName, identity.lastName);

  const updateField = <K extends keyof CharacterIdentity>(
    field: K,
    value: CharacterIdentity[K]
  ) => {
    onUpdateIdentity({
      ...identity,
      [field]: value,
    });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    // Produção híbrida: envia direto para o R2 via URL PUT assinada.
    try {
      const publicUrl = await uploadCharacterPortrait(file);
      updateField('portraitUrl', publicUrl);
      return;
    } catch {
      // Dev local sem R2: mantém o fallback local comprimido em DataURL.
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 420;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
          updateField('portraitUrl', dataUrl);
        } else if (typeof reader.result === 'string') {
          updateField('portraitUrl', reader.result);
        }
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const portraitFilterClass =
    identity.portraitFilter === 'bw'
      ? 'grayscale contrast-125 brightness-95'
      : 'sepia-[0.85] contrast-110 brightness-95';

  return (
    <div className="space-y-4">
      {/* Barra de Sub-Abas Horizontais (apenas Identificação e Traços) */}
      <nav
        aria-label="Seções de Identidade"
        className="flex gap-1.5 rounded-2xl border border-parchment-300 bg-parchment-50 p-1.5 shadow-sm sm:w-fit"
      >
        {IDENTITY_SUBTABS.map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                active
                  ? 'bg-argus-900 text-parchment-50 shadow-sm'
                  : 'text-stone-600 hover:bg-parchment-200/70 hover:text-stone-900'
              }`}
            >
              <Icon
                className={`h-3.5 w-3.5 shrink-0 ${
                  active ? 'text-brass-400' : 'text-stone-400'
                }`}
              />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* SUB-ABA 1 — Identificação */}
      {subTab === 'identificacao' && (
        <section
          aria-labelledby="heading-dossier-id"
          className="rounded-2xl border border-parchment-300 bg-parchment-50 p-5 shadow-sm sm:p-6"
        >
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-parchment-200 pb-3.5">
            <div>
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-brass-600">
                Arquivo Pessoal • Anos 1930
              </span>
              <h2
                id="heading-dossier-id"
                className="font-editorial text-xl font-semibold text-stone-900"
              >
                Dossiê de Identificação
              </h2>
            </div>
            <span className="rounded-full border border-parchment-300 bg-parchment-100 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-600">
              Registro Oficial
            </span>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Retrato / Fotografia de Época */}
            <div className="flex flex-col items-center gap-3 lg:col-span-4">
              <div className="relative w-full max-w-[220px] overflow-hidden rounded-xl border-4 border-parchment-200 bg-parchment-200/60 p-1.5 shadow-sm">
                <div className="relative aspect-[3/4] w-full overflow-hidden rounded-lg bg-stone-200">
                  {identity.portraitUrl ? (
                    <img
                      src={identity.portraitUrl}
                      alt={`Retrato de ${fullName}`}
                      className={`h-full w-full object-cover transition duration-300 ${portraitFilterClass}`}
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-parchment-200/80 px-4 text-center text-stone-500">
                      <Camera className="mb-2 h-8 w-8 text-stone-400" />
                      <span className="font-editorial text-sm italic text-stone-600">
                        Fotografia de Arquivo
                      </span>
                      <span className="mt-1 font-mono text-[10px] text-stone-400">
                        Sem retrato anexado
                      </span>
                    </div>
                  )}

                  <div className="pointer-events-none absolute bottom-2 right-2 rounded border border-parchment-100/50 bg-stone-900/65 px-2 py-0.5 font-mono text-[9px] uppercase tracking-widest text-parchment-100">
                    ARGUS • 1934
                  </div>
                </div>
              </div>

              <div className="flex w-full max-w-[220px] items-center gap-1.5 rounded-xl border border-parchment-300 bg-parchment-100 p-1">
                {(
                  [
                    { id: 'sepia', label: 'Sépia 1930' },
                    { id: 'bw', label: 'Preto & Branco' },
                  ] as { id: PortraitFilter; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateField('portraitFilter', opt.id)}
                    className={`flex-1 rounded-lg py-1 font-mono text-[10px] font-semibold transition ${
                      identity.portraitFilter === opt.id
                        ? 'bg-argus-900 text-parchment-50 shadow-sm'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="w-full max-w-[220px] space-y-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-parchment-300 bg-white px-3 py-2 text-xs font-medium text-stone-700 shadow-sm transition hover:bg-parchment-100"
                  >
                    <Upload className="h-3.5 w-3.5 text-argus-700" />
                    <span>Enviar foto</span>
                  </button>
                  {identity.portraitUrl && (
                    <button
                      type="button"
                      onClick={() => updateField('portraitUrl', '')}
                      title="Remover retrato"
                      className="inline-flex items-center justify-center rounded-xl border border-red-200 bg-red-50 px-2.5 py-2 text-red-700 transition hover:bg-red-100"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <input
                  type="url"
                  value={
                    identity.portraitUrl.startsWith('data:')
                      ? ''
                      : identity.portraitUrl
                  }
                  onChange={(e) => updateField('portraitUrl', e.target.value)}
                  placeholder="Ou cole a URL de uma imagem..."
                  className="w-full rounded-xl border border-parchment-300 bg-white px-3 py-1.5 text-xs text-stone-700 placeholder:text-stone-400 outline-none focus:border-argus-700"
                />
              </div>
            </div>

            {/* Nome, Sobrenome, Ocupação e Aparência */}
            <div className="space-y-4 lg:col-span-8">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="identity-first-name"
                    className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500"
                  >
                    Nome
                  </label>
                  <input
                    id="identity-first-name"
                    type="text"
                    value={identity.firstName}
                    onChange={(e) => updateField('firstName', e.target.value)}
                    placeholder="Ex.: Clara"
                    className="w-full rounded-xl border border-parchment-300 bg-white px-3.5 py-2.5 text-sm font-medium text-stone-900 outline-none transition focus:border-argus-700 focus:ring-2 focus:ring-argus-600/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="identity-last-name"
                    className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500"
                  >
                    Sobrenome
                  </label>
                  <input
                    id="identity-last-name"
                    type="text"
                    value={identity.lastName}
                    onChange={(e) => updateField('lastName', e.target.value)}
                    placeholder="Ex.: Vance"
                    className="w-full rounded-xl border border-parchment-300 bg-white px-3.5 py-2.5 text-sm font-medium text-stone-900 outline-none transition focus:border-argus-700 focus:ring-2 focus:ring-argus-600/15"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="identity-archetype"
                  className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500"
                >
                  Ocupação / Papel (Anos 1930)
                </label>
                <input
                  id="identity-archetype"
                  type="text"
                  value={identity.archetype}
                  onChange={(e) => updateField('archetype', e.target.value)}
                  placeholder="Ex.: Investigadora de Campo, Jornalista, Médico Legista"
                  className="w-full rounded-xl border border-parchment-300 bg-white px-3.5 py-2.5 text-sm text-stone-800 outline-none transition focus:border-argus-700 focus:ring-2 focus:ring-argus-600/15"
                />
              </div>

              <div>
                <label
                  htmlFor="identity-appearance"
                  className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500"
                >
                  Aparência &amp; Vestimenta
                </label>
                <textarea
                  id="identity-appearance"
                  rows={3}
                  value={identity.appearance}
                  onChange={(e) => updateField('appearance', e.target.value)}
                  placeholder="Traços físicos, vestuário da década de 1930, cicatrizes ou itens marcantes..."
                  className="w-full resize-y rounded-xl border border-parchment-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-stone-800 outline-none transition focus:border-argus-700 focus:ring-2 focus:ring-argus-600/15"
                />
              </div>

              <div>
                <label
                  htmlFor="identity-notes"
                  className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-stone-500"
                >
                  <FileText className="h-3.5 w-3.5 text-stone-400" />
                  Anotações Gerais da Investigação
                </label>
                <textarea
                  id="identity-notes"
                  rows={2}
                  value={identity.notes}
                  onChange={(e) => updateField('notes', e.target.value)}
                  placeholder="Pistas de vagões, códigos de telegrama ou registros de campo..."
                  className="w-full resize-y rounded-xl border border-parchment-300 bg-white px-3.5 py-2 text-xs leading-relaxed text-stone-800 outline-none transition focus:border-argus-700 focus:ring-2 focus:ring-argus-600/15"
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* SUB-ABA 2 — Traços */}
      {subTab === 'tracos' && (
        <section
          aria-labelledby="heading-personality-traits"
          className="rounded-2xl border border-parchment-300 bg-parchment-50 p-5 shadow-sm sm:p-6"
        >
          <div className="mb-5 border-b border-parchment-200 pb-3.5">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-brass-600">
              Mecânica de XP e Sucesso
            </span>
            <h2
              id="heading-personality-traits"
              className="font-editorial text-xl font-semibold text-stone-900"
            >
              Traços de Personalidade
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Orgulho */}
            <div className="rounded-2xl border border-parchment-300 bg-parchment-100/55 p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="trait-pride"
                  className="flex items-center gap-1.5 text-xs font-semibold text-stone-800"
                >
                  <BadgeCheck className="h-4 w-4 text-brass-600" />
                  Orgulho
                </label>
                <span className="rounded-full bg-brass-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-brass-600">
                  +1 sucesso automático (1×/sessão)
                </span>
              </div>

              <textarea
                id="trait-pride"
                rows={2}
                value={identity.pride}
                onChange={(e) => updateField('pride', e.target.value)}
                placeholder="Convicção que garante 1 sucesso automático quando justificado..."
                className="w-full resize-none rounded-xl border border-parchment-300 bg-white px-3 py-2 text-xs leading-relaxed text-stone-800 outline-none focus:border-argus-700"
              />

              <label className="mt-3 flex cursor-pointer items-center justify-between rounded-xl border border-parchment-300 bg-white px-3 py-2 text-xs transition hover:bg-parchment-50">
                <span className="font-medium text-stone-700">
                  Usar Orgulho na Sessão
                </span>
                <input
                  type="checkbox"
                  checked={identity.prideUsedInSession}
                  onChange={(e) =>
                    updateField('prideUsedInSession', e.target.checked)
                  }
                  className="h-4 w-4 rounded border-parchment-400 text-argus-900 focus:ring-argus-700"
                />
              </label>
            </div>

            {/* Fraqueza */}
            <div className="rounded-2xl border border-parchment-300 bg-parchment-100/55 p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="trait-flaw"
                  className="flex items-center gap-1.5 text-xs font-semibold text-stone-800"
                >
                  <Flame className="h-4 w-4 text-amber-600" />
                  Fraqueza
                </label>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-800">
                  Rende XP extra ao interpretar
                </span>
              </div>

              <textarea
                id="trait-flaw"
                rows={4}
                value={identity.flaw}
                onChange={(e) => updateField('flaw', e.target.value)}
                placeholder="Calcanhar de Aquiles ou falha de caráter que coloca o personagem em risco..."
                className="w-full resize-none rounded-xl border border-parchment-300 bg-white px-3 py-2 text-xs leading-relaxed text-stone-800 outline-none focus:border-argus-700"
              />
            </div>

            {/* Segredo Sombrio */}
            <div className="rounded-2xl border border-parchment-300 bg-parchment-100/55 p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="trait-dark-secret"
                  className="flex items-center gap-1.5 text-xs font-semibold text-stone-800"
                >
                  <Lock className="h-4 w-4 text-stone-600" />
                  Segredo Sombrio
                </label>

                <button
                  type="button"
                  onClick={() =>
                    updateField('darkSecretHidden', !identity.darkSecretHidden)
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-parchment-300 bg-white px-2.5 py-1 font-mono text-[10px] font-semibold text-stone-700 transition hover:bg-parchment-100"
                >
                  {identity.darkSecretHidden ? (
                    <>
                      <Eye className="h-3.5 w-3.5 text-argus-700" />
                      <span>Revelar Spoiler</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="h-3.5 w-3.5 text-stone-500" />
                      <span>Ocultar Spoiler</span>
                    </>
                  )}
                </button>
              </div>

              {identity.darkSecretHidden ? (
                <div className="flex min-h-[86px] flex-col items-center justify-center rounded-xl border border-dashed border-stone-300 bg-stone-900/5 px-4 py-3 text-center">
                  <Lock className="mb-1 h-4 w-4 text-stone-400" />
                  <p className="font-mono text-[11px] font-medium text-stone-600">
                    Conteúdo confidencial ocultado (proteção contra spoilers).
                  </p>
                  <p className="mt-0.5 text-[10px] text-stone-400">
                    Clique em &ldquo;Revelar Spoiler&rdquo; para ler ou editar.
                  </p>
                </div>
              ) : (
                <textarea
                  id="trait-dark-secret"
                  rows={3}
                  value={identity.darkSecret}
                  onChange={(e) => updateField('darkSecret', e.target.value)}
                  placeholder="Verdade comprometedora mantida em sigilo..."
                  className="w-full resize-none rounded-xl border border-parchment-300 bg-white px-3 py-2 text-xs leading-relaxed text-stone-800 outline-none focus:border-argus-700"
                />
              )}
            </div>

            {/* Grande Sonho */}
            <div className="rounded-2xl border border-parchment-300 bg-parchment-100/55 p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="trait-big-dream"
                  className="flex items-center gap-1.5 text-xs font-semibold text-stone-800"
                >
                  <Compass className="h-4 w-4 text-argus-700" />
                  Grande Sonho
                </label>
                <span className="font-mono text-[10px] text-stone-400">
                  Objetivo de longo prazo
                </span>
              </div>

              <textarea
                id="trait-big-dream"
                rows={3}
                value={identity.bigDream}
                onChange={(e) => updateField('bigDream', e.target.value)}
                placeholder="O propósito maior que mantém o investigador seguindo adiante..."
                className="w-full resize-none rounded-xl border border-parchment-300 bg-white px-3 py-2 text-xs leading-relaxed text-stone-800 outline-none focus:border-argus-700"
              />
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
