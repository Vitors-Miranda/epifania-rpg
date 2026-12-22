/**
 * Tokens visuais extraídos da Tela de Início (HomeCatalog). Usados como
 * referência única para a Ficha de Mesa, o Onboarding e os menus flutuantes.
 */
export const homeTokens = {
  colors: {
    obsidian: '#080b0a',
    deep: '#0a0c0a',
    topGreen: '#10241d',
    midGreen: '#0b1310',
    surface: '#0e1412',
    cta: '#d99b38',
    ctaHover: '#d4a853',
    brassGlow: 'rgba(212, 168, 83, 0.16)',
    emeraldGlow: 'rgba(65, 104, 83, 0.35)',
  },
  /** Gradiente atmosférico do topo (verde-esmeralda escuro → obsidiana). */
  atmosphere:
    'linear-gradient(160deg, #10241d 0%, #0b1310 45%, #080b0a 100%)',
  /** Brilhos radiais + textura diagonal sobre o gradiente. */
  glowOverlay:
    'radial-gradient(circle at 22% 20%, rgba(212,168,83,0.16), transparent 40%), radial-gradient(circle at 78% 10%, rgba(65,104,83,0.35), transparent 45%), repeating-linear-gradient(115deg, rgba(255,255,255,0.02) 0px, rgba(255,255,255,0.02) 1px, transparent 1px, transparent 11px)',
} as const;

/**
 * Atributos de som HUD para o utilitário global (SoundProvider).
 * `hover` = som de hover (só dock inferior e marca-páginas do livro).
 * `click`/`tab`/`confirm` = som de clique explícito numa ação macro.
 */
export const hudSound = {
  hover: { 'data-hud': 'hover' },
  click: { 'data-hud-click': 'click' },
  tab: { 'data-hud-click': 'tab' },
  confirm: { 'data-hud-click': 'confirm' },
} as const;
