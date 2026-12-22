/**
 * Tokens de design do Epifania (dark editorial / catálogo).
 * Fonte única para cores, superfícies, bordas e classes base reutilizadas
 * nas telas novas. Os mesmos valores estão expostos como CSS variables em
 * `src/index.css` (prefixo --epi-*).
 */

export const colors = {
  deep: '#080b0a',
  surface: '#0e1412',
  surfaceRaised: '#111815',
  surfaceHover: 'rgba(255, 255, 255, 0.04)',
  border: 'rgba(255, 255, 255, 0.08)',
  borderStrong: 'rgba(255, 255, 255, 0.14)',
  text: '#f4f4f5',
  textMuted: '#a1a1aa',
  textFaint: '#71717a',
  accent: '#d4a853',
  accentStrong: '#b98732',
  accentSoft: 'rgba(212, 168, 83, 0.12)',
  success: '#6ee7b7',
  warning: '#fcd34d',
  danger: '#fda4af',
} as const;

export const surfaces = {
  page: 'mx-auto w-full max-w-[1440px] px-5 py-7 sm:px-8 sm:py-9',
  card: 'rounded-2xl border border-white/[0.08] bg-[#0e1412] shadow-xl',
  panel: 'rounded-2xl border border-white/[0.08] bg-[#0e1412]/95 backdrop-blur-md',
  inset: 'rounded-xl border border-white/[0.07] bg-white/[0.025]',
  modal: 'overflow-hidden rounded-2xl border border-brass-500/30 bg-[#0d1210] text-zinc-100 shadow-2xl',
  overlay: 'fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm',
} as const;

export const typography = {
  eyebrow: 'font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-brass-400/90',
  eyebrowMuted: 'font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500',
  title: 'font-editorial text-3xl font-semibold tracking-tight text-white sm:text-4xl',
  subtitle: 'mt-1.5 max-w-2xl text-sm text-zinc-400',
  mono: 'font-mono tabular-nums',
} as const;

export const buttons = {
  primary:
    'inline-flex items-center justify-center gap-1.5 rounded-xl bg-brass-500 px-4 py-2 text-xs font-bold text-argus-950 shadow-sm transition hover:bg-brass-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brass-400/60 disabled:cursor-not-allowed disabled:opacity-50',
  secondary:
    'inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:border-brass-400/40 hover:bg-white/[0.07] focus:outline-none focus-visible:ring-2 focus-visible:ring-brass-400/50 disabled:opacity-50',
  ghost:
    'inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-zinc-300 transition hover:bg-white/[0.06] hover:text-white',
} as const;

export const badges = {
  success: 'inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-950/30 px-3 py-1 font-mono text-[10px] font-medium text-emerald-200',
  warning: 'inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-950/30 px-3 py-1 font-mono text-[10px] font-medium text-amber-200',
  neutral: 'inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-zinc-400',
  accent: 'inline-flex items-center gap-1.5 rounded-full border border-brass-400/40 bg-brass-500/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-brass-200',
} as const;

export const layout = {
  maxWidth: 'max-w-[1440px]',
  sidebarWidthExpanded: 216,
  sidebarWidthCollapsed: 68,
} as const;
