import type { NavTabId } from '../types/character';

export const NAV_ITEMS: {
  id: NavTabId;
  label: string;
  subtitle: string;
}[] = [
  {
    id: 'ficha',
    label: 'Ficha',
    subtitle: 'Sessão de jogo, estado atual e rolador YZE',
  },
  {
    id: 'atributos',
    label: 'Atributos',
    subtitle: 'Distribuição (14 pts), escala e Atributo-Chave',
  },
  {
    id: 'especialidades',
    label: 'Especialidades e Dons',
    subtitle: 'Talentos, disciplinas místicas e invocação paranormal',
  },
  {
    id: 'habilidades',
    label: 'Habilidades',
    subtitle: 'Arvore de habilidades narrativa do investigador',
  },
  {
    id: 'equipamento',
    label: 'Equipamento',
    subtitle: 'Loja de suprimentos, carga máxima e inventário do agente',
  },
  {
    id: 'inventario',
    label: 'Inventário',
    subtitle: 'Itens do agente: em cena, usar e remover',
  },
  {
    id: 'identidade',
    label: 'Identidade',
    subtitle: 'Dossiê 1930, vínculo, traços e conexões',
  },
  {
    id: 'mapa',
    label: 'Mapa Tático',
    subtitle: 'Mesa VTT do Mestre, grid, tokens e Fog of War',
  },
  {
    id: 'gm',
    label: 'Mesa do Mestre',
    subtitle: 'Anotações secretas e chave do Mestre',
  },
];
