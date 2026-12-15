import React, { useRef, useState } from 'react';
import {
  BadgeCheck,
  Camera,
  Check,
  Compass,
  Eye,
  EyeOff,
  FileText,
  Flame,
  HeartHandshake,
  IdCard,
  Lock,
  Plus,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  AgencyAffiliation,
  CharacterIdentity,
  PortraitFilter,
  RelationshipEntry,
} from '../types/character';
import { getFullName } from '../utils/yzeCalculations';

interface IdentidadeTabProps {
  identity: CharacterIdentity;
  onUpdateIdentity: (next: CharacterIdentity) => void;
}

type IdentitySubTab = 'identificacao' | 'agencia' | 'tracos' | 'conexoes';

const IDENTITY_SUBTABS: {
  id: IdentitySubTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'identificacao', label: 'Identificação', icon: IdCard },
  { id: 'agencia', label: 'Agência e Dom', icon: Shield },
  { id: 'tracos', label: 'Traços', icon: BadgeCheck },
  { id: 'conexoes', label: 'Conexões', icon: Users },
];

export const IdentidadeTab: React.FC<IdentidadeTabProps> = ({
  identity,
  onUpdateIdentity,
}) => {
  const [subTab, setSubTab] = useState<IdentitySubTab>('identificacao');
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

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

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

  const handleAddRelationship = () => {
    const nextItem: RelationshipEntry = {
      id: `rel-${Date.now()}`,
      characterName: '',
      bond: '',
    };
    updateField('relationships', [...identity.relationships, nextItem]);
  };

  const handleUpdateRelationship = (
    id: string,
    field: 'characterName' | 'bond',
    value: string
  ) => {
    updateField(
      'relationships',
      identity.relationships.map((rel) =>
        rel.id === id ? { ...rel, [field]: value } : rel
      )
    );
  };

  const handleRemoveRelationship = (id: string) => {
    updateField(
      'relationships',
      identity.relationships.filter((rel) => rel.id !== id)
    );
  };

  const portraitFilterClass =
    identity.portraitFilter === 'bw'
      ? 'grayscale contrast-125 brightness-95'
      : 'sepia-[0.85] contrast-110 brightness-95';

  return (
    <div className="space-y-4">
      {/* Barra de Sub-Abas Horizontais */}
      <nav
        aria-label="Seções de Identidade"
        className="flex flex-wrap gap-1.5 rounded-2xl border border-parchment-300 bg-parchment-50 p-1.5 shadow-sm"
      >
        {IDENTITY_SUBTABS.map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition sm:min-w-[130px] ${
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
              <span className="truncate">{tab.label}</span>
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

              {/* Seletor de Filtro Sépia vs Preto e Branco */}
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

              {/* Upload e URL do Retrato */}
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

            {/* Campos de Nome, Sobrenome e Aparência */}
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
                  rows={4}
                  value={identity.appearance}
                  onChange={(e) => updateField('appearance', e.target.value)}
                  placeholder="Traços físicos, vestuário da década de 1930, cicatrizes ou itens marcantes..."
                  className="w-full resize-y rounded-xl border border-parchment-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-stone-800 outline-none transition focus:border-argus-700 focus:ring-2 focus:ring-argus-600/15"
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* SUB-ABA 2 — Agência e Dom */}
      {subTab === 'agencia' && (
        <section
          aria-labelledby="heading-agency-veil"
          className="rounded-2xl border border-parchment-300 bg-parchment-50 p-5 shadow-sm sm:p-6"
        >
          <div className="mb-5 border-b border-parchment-200 pb-3.5">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-brass-600">
              Vínculo &amp; Despertar
            </span>
            <h2
              id="heading-agency-veil"
              className="font-editorial text-xl font-semibold text-stone-900"
            >
              Vínculo com a Agência e o Véu
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {(
              [
                {
                  id: 'civil',
                  title: 'Civil',
                  subtitle: 'Envolvido à força em um incidente sobrenatural',
                  detail:
                    'Passageiro, jornalista, erudito ou testemunha arrastada para além do Véu sem respaldo institucional.',
                  icon: UserCheck,
                },
                {
                  id: 'agente',
                  title: 'Agente',
                  subtitle: 'Operativo oficial da Agência Argus',
                  detail:
                    'Agente credenciado nos protocolos ferroviários e de contenção, sujeito às diretrizes sigilosas da Argus.',
                  icon: Shield,
                },
              ] as {
                id: AgencyAffiliation;
                title: string;
                subtitle: string;
                detail: string;
                icon: React.ComponentType<{ className?: string }>;
              }[]
            ).map((card) => {
              const Icon = card.icon;
              const selected = identity.affiliation === card.id;

              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => updateField('affiliation', card.id)}
                  className={`flex flex-col justify-between rounded-2xl border-2 p-4 text-left transition ${
                    selected
                      ? 'border-argus-800 bg-argus-900 text-parchment-50 shadow-md'
                      : 'border-parchment-300 bg-parchment-100/65 text-stone-800 hover:border-parchment-400 hover:bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                          selected
                            ? 'bg-argus-800 text-brass-400'
                            : 'bg-white text-argus-700 ring-1 ring-parchment-300'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div>
                        <span className="block text-sm font-bold">{card.title}</span>
                        <span
                          className={`block text-xs ${
                            selected ? 'text-parchment-200' : 'text-stone-500'
                          }`}
                        >
                          {card.subtitle}
                        </span>
                      </div>
                    </div>

                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                        selected
                          ? 'border-brass-400 bg-brass-500 text-white'
                          : 'border-parchment-400 bg-white'
                      }`}
                    >
                      {selected && <Check className="h-3 w-3" />}
                    </span>
                  </div>

                  <p
                    className={`mt-3 text-xs leading-relaxed ${
                      selected ? 'text-parchment-300' : 'text-stone-500'
                    }`}
                  >
                    {card.detail}
                  </p>
                </button>
              );
            })}
          </div>

          <div
            className={`mt-5 flex flex-col justify-between gap-4 rounded-2xl border p-4 transition sm:flex-row sm:items-center ${
              identity.hasGift
                ? 'border-brass-500/50 bg-brass-100/50'
                : 'border-parchment-300 bg-parchment-100/55'
            }`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  identity.hasGift
                    ? 'bg-brass-500 text-white shadow-sm'
                    : 'bg-white text-stone-400 ring-1 ring-parchment-300'
                }`}
              >
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-stone-900">
                    Portador de Dom
                  </h3>
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                      identity.hasGift
                        ? 'bg-argus-900 text-brass-400'
                        : 'bg-parchment-200 text-stone-500'
                    }`}
                  >
                    {identity.hasGift ? 'Desperto • Dons Liberados' : 'Inativo'}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-stone-600">
                  O despertar sobrenatural libera o acesso aos{' '}
                  <strong>Dons Paranormais</strong> na ficha, que consomem{' '}
                  <strong>Estresse</strong> e podem corroer a{' '}
                  <strong>Sanidade</strong> quando sobrecarregados.
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={identity.hasGift}
              aria-label="Alternar Status de Portador de Dom"
              onClick={() => updateField('hasGift', !identity.hasGift)}
              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-argus-700 focus:ring-offset-2 ${
                identity.hasGift ? 'bg-argus-900' : 'bg-stone-300'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  identity.hasGift ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>
        </section>
      )}

      {/* SUB-ABA 3 — Traços */}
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

      {/* SUB-ABA 4 — Conexões */}
      {subTab === 'conexoes' && (
        <section
          aria-labelledby="heading-connections-notes"
          className="rounded-2xl border border-parchment-300 bg-parchment-50 p-5 shadow-sm sm:p-6"
        >
          <div className="mb-5 border-b border-parchment-200 pb-3.5">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-brass-600">
              Grupo &amp; Caderno de Campo
            </span>
            <h2
              id="heading-connections-notes"
              className="font-editorial text-xl font-semibold text-stone-900"
            >
              Conexões no Expresso Argus e Anotações
            </h2>
          </div>

          <div className="space-y-6">
            {/* Companheiro em destaque */}
            <div className="rounded-2xl border-2 border-brass-500/35 bg-brass-100/35 p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="identity-companion"
                  className="flex items-center gap-1.5 text-xs font-semibold text-stone-900"
                >
                  <HeartHandshake className="h-4 w-4 text-brass-600" />
                  Companheiro (Aliado Mais Próximo)
                </label>
                <span className="rounded-full bg-brass-100 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-brass-600">
                  Risco ou sacrifício rende XP extra
                </span>
              </div>
              <input
                id="identity-companion"
                type="text"
                value={identity.companion}
                onChange={(e) => updateField('companion', e.target.value)}
                placeholder="Nome do companheiro de grupo mais próximo..."
                className="w-full rounded-xl border border-parchment-300 bg-white px-3.5 py-2.5 text-sm font-medium text-stone-900 outline-none focus:border-argus-700"
              />
            </div>

            {/* Lista dinâmica de Relacionamentos */}
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-argus-700" />
                  <h3 className="text-sm font-semibold text-stone-900">
                    Relacionamentos com Outros Personagens
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={handleAddRelationship}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-argus-900 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-argus-800"
                >
                  <Plus className="h-3.5 w-3.5 text-brass-400" />
                  <span>Adicionar Relacionamento</span>
                </button>
              </div>

              {identity.relationships.length === 0 ? (
                <div className="rounded-xl border border-dashed border-parchment-300 bg-parchment-100/50 p-5 text-center text-xs text-stone-500">
                  Nenhum relacionamento registrado. Clique em{' '}
                  <strong>+ Adicionar Relacionamento</strong> para criar um laço com
                  outro personagem.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {identity.relationships.map((rel) => (
                    <div
                      key={rel.id}
                      className="grid grid-cols-1 items-center gap-2.5 rounded-xl border border-parchment-300 bg-parchment-100/55 p-3 sm:grid-cols-12"
                    >
                      <div className="sm:col-span-4">
                        <input
                          type="text"
                          value={rel.characterName}
                          onChange={(e) =>
                            handleUpdateRelationship(
                              rel.id,
                              'characterName',
                              e.target.value
                            )
                          }
                          placeholder="Nome do outro PJ..."
                          className="w-full rounded-lg border border-parchment-300 bg-white px-3 py-2 text-xs font-semibold text-stone-800 outline-none focus:border-argus-700"
                        />
                      </div>
                      <div className="sm:col-span-7">
                        <input
                          type="text"
                          value={rel.bond}
                          onChange={(e) =>
                            handleUpdateRelationship(rel.id, 'bond', e.target.value)
                          }
                          placeholder="Frase curta definindo o laço entre vocês..."
                          className="w-full rounded-lg border border-parchment-300 bg-white px-3 py-2 text-xs text-stone-700 outline-none focus:border-argus-700"
                        />
                      </div>
                      <div className="flex justify-end sm:col-span-1">
                        <button
                          type="button"
                          onClick={() => handleRemoveRelationship(rel.id)}
                          aria-label="Remover relacionamento"
                          className="rounded-lg border border-red-200 bg-red-50 p-2 text-red-700 transition hover:bg-red-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Anotações Gerais da Investigação */}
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
                rows={4}
                value={identity.notes}
                onChange={(e) => updateField('notes', e.target.value)}
                placeholder="Pistas de vagões, códigos de telegrama, suspeitos ou registros de campo..."
                className="w-full resize-y rounded-xl border border-parchment-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-stone-800 outline-none transition focus:border-argus-700 focus:ring-2 focus:ring-argus-600/15"
              />
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
