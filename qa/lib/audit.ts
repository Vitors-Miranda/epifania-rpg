import { Page } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';

export const TARGET = process.env.QA_TARGET ?? 'local';
export const BASE_URL =
  process.env.QA_BASE_URL ??
  (TARGET === 'prod'
    ? 'https://epifania.vitors.workers.dev'
    : 'http://localhost:5173');
export const API_URL =
  process.env.QA_API_URL ??
  (TARGET === 'prod'
    ? 'https://epifania.vitors.workers.dev'
    : 'http://127.0.0.1:3001');
export const WRITES_ENABLED = process.env.QA_ALLOW_WRITES === '1';
export const REPORT_DIR = path.resolve('qa-report');
export const SCREEN_DIR = path.join(REPORT_DIR, 'screens', TARGET);
export const FINDINGS_FILE = path.join(REPORT_DIR, `findings-${TARGET}.jsonl`);

export type Severity = 'Critico' | 'Alto' | 'Medio' | 'Visual' | 'Info';

export interface Finding {
  severity: Severity;
  target: string;
  route: string;
  viewport: string;
  title: string;
  detail?: string;
  screenshot?: string;
}

export interface ViewportSpec {
  name: string;
  width: number;
  height: number;
  touch: boolean;
}

export const VIEWPORTS: ViewportSpec[] = [
  { name: 'mobile-375x812', width: 375, height: 812, touch: true },
  { name: 'tablet-768x1024', width: 768, height: 1024, touch: true },
  { name: 'notebook-1280x720', width: 1280, height: 720, touch: false },
  { name: 'desktop-1920x1080', width: 1920, height: 1080, touch: false },
];

export function record(finding: Finding): void {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.appendFileSync(FINDINGS_FILE, `${JSON.stringify(finding)}\n`, 'utf8');
}

export async function shot(
  page: Page,
  viewport: string,
  name: string
): Promise<string> {
  const dir = path.join(SCREEN_DIR, viewport);
  fs.mkdirSync(dir, { recursive: true });
  const rel = path.join('qa-report', 'screens', TARGET, viewport, `${name}.png`);
  try {
    await page.screenshot({
      path: path.resolve(rel),
      animations: 'disabled',
      timeout: 15000,
    });
  } catch {
    await page.screenshot({ path: path.resolve(rel), timeout: 15000 }).catch(() => undefined);
  }
  return rel.replace(/\\/g, '/');
}

const SAFE_API_GET_IGNORE = [
  /\/api\/health/,
  /\/events(\?|$)/,
  /\/presence(\?|$)/,
  /\/(music|audio)\//,
];

interface BadResponse {
  status: number;
  method: string;
  url: string;
}

export class PageAudit {
  consoleErrors: string[] = [];
  pageErrors: string[] = [];
  badResponses: BadResponse[] = [];
  failedRequests: string[] = [];
  apiGets = new Map<string, number>();
  expectNetworkFailures = false;
  private page: Page | null = null;

  private onConsole = (msg: { type: () => string; text: () => string }) => {
    if (msg.type() === 'error') this.consoleErrors.push(msg.text());
  };
  private onPageError = (err: Error) => {
    this.pageErrors.push(`${err.name}: ${err.message}`);
  };
  private onResponse = (res: {
    status: () => number;
    url: () => string;
    request: () => { method: () => string };
  }) => {
    const url = res.url();
    const status = res.status();
    const method = res.request().method();
    if (status >= 400) {
      this.badResponses.push({ status, method, url });
    }
    if (method === 'GET' && url.includes('/api/')) {
      if (SAFE_API_GET_IGNORE.some((rx) => rx.test(url))) return;
      try {
        const pathname = new URL(url).pathname;
        this.apiGets.set(pathname, (this.apiGets.get(pathname) ?? 0) + 1);
      } catch {
        // URL inválida: ignorar
      }
    }
  };
  private onRequestFailed = (req: {
    url: () => string;
    failure: () => { errorText?: string } | null;
  }) => {
    if (this.expectNetworkFailures) return;
    const failure = req.failure();
    const errorText = failure?.errorText ?? 'falha desconhecida';
    if (errorText.includes('ERR_ABORTED')) return;
    this.failedRequests.push(`${errorText} ${req.url()}`);
  };

  attach(page: Page): this {
    this.page = page;
    page.on('console', this.onConsole);
    page.on('pageerror', this.onPageError);
    page.on('response', this.onResponse);
    page.on('requestfailed', this.onRequestFailed);
    return this;
  }

  detach(): void {
    const page = this.page;
    if (!page) return;
    page.off('console', this.onConsole);
    page.off('pageerror', this.onPageError);
    page.off('response', this.onResponse);
    page.off('requestfailed', this.onRequestFailed);
    this.page = null;
  }

  reset(): void {
    this.consoleErrors = [];
    this.pageErrors = [];
    this.badResponses = [];
    this.failedRequests = [];
    this.apiGets.clear();
  }

  /**
   * Espera a página assentar e registra achados de console, rede, texto e layout.
   */
  async audit(
    page: Page,
    opts: {
      route: string;
      viewport: string;
      shotName?: string;
      settleMs?: number;
      skipLayout?: boolean;
      skipText?: boolean;
      skipNetwork?: boolean;
      notes?: string;
    }
  ): Promise<{ screenshot?: string }> {
    const settleMs = opts.settleMs ?? 900;
    await page
      .waitForLoadState('domcontentloaded', { timeout: 8000 })
      .catch(() => undefined);
    await page
      .waitForLoadState('networkidle', { timeout: 5000 })
      .catch(() => undefined);
    await page.waitForTimeout(settleMs);

    const screenshot = opts.shotName
      ? await shot(page, opts.viewport, opts.shotName)
      : undefined;

    if (!opts.skipNetwork) this.flushNetwork(opts.route, opts.viewport, opts.notes);
    if (!opts.skipLayout) await this.auditLayout(page, opts.route, opts.viewport, screenshot);
    if (!opts.skipText) await this.auditText(page, opts.route, opts.viewport, screenshot);

    this.reset();
    return { screenshot };
  }

  flushNetwork(route: string, viewport: string, notes?: string): void {
    const suffix = notes ? ` (${notes})` : '';

    const uniqueConsole = new Map<string, number>();
    for (const msg of this.consoleErrors) {
      const key = msg.slice(0, 240);
      uniqueConsole.set(key, (uniqueConsole.get(key) ?? 0) + 1);
    }
    for (const [message, count] of uniqueConsole) {
      if (
        message.includes('Failed to load resource') &&
        this.badResponses.length > 0
      ) {
        continue;
      }
      // Falhas de rede simuladas de propósito (ex.: túnel offline) não são erro de app.
      if (
        this.expectNetworkFailures &&
        /Failed to load resource: net::ERR_/.test(message)
      ) {
        continue;
      }
      record({
        severity: 'Alto',
        target: TARGET,
        route,
        viewport,
        title: `console.error${count > 1 ? ` (${count}x)` : ''}`,
        detail: `${message}${suffix}`,
      });
    }

    for (const err of this.pageErrors) {
      record({
        severity: 'Critico',
        target: TARGET,
        route,
        viewport,
        title: 'pageerror (exceção não tratada)',
        detail: `${err}${suffix}`,
      });
    }

    const seenBad = new Set<string>();
    for (const res of this.badResponses) {
      const key = `${res.status} ${res.method} ${res.url}`;
      if (seenBad.has(key)) continue;
      seenBad.add(key);
      const isApiApi = /\/api\/api(\/|$)/.test(res.url);
      const severity: Severity = isApiApi
        ? 'Critico'
        : res.status >= 500
          ? 'Alto'
          : 'Medio';
      record({
        severity,
        target: TARGET,
        route,
        viewport,
        title: isApiApi
          ? 'Rota duplicada /api/api'
          : `HTTP ${res.status} ${res.method}`,
        detail: `${res.url}${suffix}`,
      });
    }

    for (const failed of Array.from(new Set(this.failedRequests))) {
      record({
        severity: 'Medio',
        target: TARGET,
        route,
        viewport,
        title: 'Requisição falhou',
        detail: `${failed}${suffix}`,
      });
    }

    for (const [pathname, count] of this.apiGets) {
      if (count >= 4) {
        record({
          severity: 'Alto',
          target: TARGET,
          route,
          viewport,
          title: 'Requisições GET repetidas na mesma rota',
          detail: `${count}x GET ${pathname}${suffix}`,
        });
      }
    }
  }

  private async auditLayout(
    page: Page,
    route: string,
    viewport: string,
    screenshot?: string
  ): Promise<void> {
    const result = await page.evaluate(() => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const overflow = document.documentElement.scrollWidth > vw + 1;
      const overflowDetail = `${document.documentElement.scrollWidth}px > ${vw}px`;

      const nodes = Array.from(
        document.querySelectorAll<HTMLElement>(
          'button, a[href], [role="button"], [role="tab"], [role="switch"], input, select, textarea'
        )
      );
      interface ClipRect {
        left: number;
        top: number;
        right: number;
        bottom: number;
        width: number;
        height: number;
      }
      /** Recorta o retângulo pelos ancestrais com overflow (evita falso positivo de scroll). */
      const clipRect = (el: HTMLElement): ClipRect => {
        const raw = el.getBoundingClientRect();
        let left = raw.left;
        let top = raw.top;
        let right = raw.right;
        let bottom = raw.bottom;
        let p = el.parentElement;
        while (p && p !== document.documentElement) {
          const pcs = getComputedStyle(p);
          if (/(hidden|auto|scroll|clip)/.test(pcs.overflowX)) {
            const pr = p.getBoundingClientRect();
            left = Math.max(left, pr.left);
            right = Math.min(right, pr.right);
          }
          if (/(hidden|auto|scroll|clip)/.test(pcs.overflowY)) {
            const pr = p.getBoundingClientRect();
            top = Math.max(top, pr.top);
            bottom = Math.min(bottom, pr.bottom);
          }
          p = p.parentElement;
        }
        return {
          left,
          top,
          right,
          bottom,
          width: Math.max(0, right - left),
          height: Math.max(0, bottom - top),
        };
      };

      const visible: Array<{
        el: HTMLElement;
        r: ClipRect;
        label: string;
        tag: string;
        clickable: boolean;
      }> = [];
      const smallButtons: Array<{ label: string; w: number; h: number }> = [];
      const smallInputs: Array<{ label: string; fontSize: number; tag: string }> = [];

      for (const el of nodes) {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const r = clipRect(el);
        if (r.width < 2 || r.height < 2) continue;
        if (r.bottom <= 1 || r.top >= vh - 1 || r.right <= 1 || r.left >= vw - 1) continue;
        if (el.closest('[aria-hidden="true"]')) continue;
        if (
          el.classList.contains('sr-only') ||
          cs.clip === 'rect(0px, 0px, 0px, 0px)'
        ) {
          continue;
        }
        let opacity = 1;
        let n: HTMLElement | null = el;
        while (n && n !== document.documentElement) {
          const value = parseFloat(getComputedStyle(n).opacity || '1');
          if (Number.isFinite(value)) opacity *= value;
          n = n.parentElement;
        }
        if (opacity < 0.05) continue;

        const label = (
          el.getAttribute('aria-label') ||
          el.getAttribute('title') ||
          (el.innerText || '').trim() ||
          el.getAttribute('placeholder') ||
          el.tagName
        )
          .replace(/\s+/g, ' ')
          .slice(0, 48);

        const tag = el.tagName;
        const isField = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';
        visible.push({
          el,
          r,
          label,
          tag,
          clickable: !isField && cs.pointerEvents !== 'none',
        });

        const minDim = Math.min(r.width, r.height);
        if (isField) {
          const fontSize = parseFloat(cs.fontSize) || 0;
          if (fontSize < 16) {
            smallInputs.push({ label, fontSize, tag });
          }
        } else if (tag === 'BUTTON' || el.getAttribute('role') === 'button' || tag === 'A') {
          // Elemento cortado pela borda de um trilho/scroll (>40% oculto) não é alvo pequeno.
          const raw = el.getBoundingClientRect();
          const mostlyClipped =
            (raw.width > 0 && r.width < raw.width * 0.6) ||
            (raw.height > 0 && r.height < raw.height * 0.6);
          if (minDim < 36 && !mostlyClipped) {
            smallButtons.push({
              label,
              w: Math.round(r.width),
              h: Math.round(r.height),
            });
          }
        }
      }

      const overlaps: Array<{ a: string; b: string; ratio: number }> = [];
      const clickable = visible.filter((v) => v.clickable);
      for (let i = 0; i < clickable.length; i++) {
        const a = clickable[i];
        for (let j = i + 1; j < clickable.length; j++) {
          const b = clickable[j];
          if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
          const x =
            Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
          const y =
            Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
          if (x <= 2 || y <= 2) continue;
          const inter = x * y;
          const minArea = Math.min(
            a.r.width * a.r.height,
            b.r.width * b.r.height
          );
          if (minArea < 150) continue;
          const ratio = inter / minArea;
          if (ratio > 0.25) {
            overlaps.push({
              a: a.label,
              b: b.label,
              ratio: Math.round(ratio * 100) / 100,
            });
          }
        }
      }

      const trunc = Array.from(
        document.querySelectorAll<HTMLElement>('.react-flow__node')
      ).map((node) => {
        const titleEl = node.querySelector<HTMLElement>(
          '.font-editorial.whitespace-nowrap'
        );
        if (!titleEl) return null;
        const text = (titleEl.innerText || '').trim();
        return {
          text,
          len: text.length,
          scrollWidth: titleEl.scrollWidth,
          clientWidth: titleEl.clientWidth,
        };
      });

      return {
        overflow,
        overflowDetail,
        overlaps,
        smallButtons,
        smallInputs,
        trunc: trunc.filter((t): t is NonNullable<typeof t> => Boolean(t)),
      };
    });

    if (result.overflow) {
      record({
        severity: 'Alto',
        target: TARGET,
        route,
        viewport,
        title: 'Overflow horizontal',
        detail: `scrollWidth ${result.overflowDetail}`,
        screenshot,
      });
    }

    const uniqueOverlaps = new Map<string, { a: string; b: string; ratio: number }>();
    for (const pair of result.overlaps) {
      const key = [pair.a, pair.b].sort().join(' | ');
      if (!uniqueOverlaps.has(key)) uniqueOverlaps.set(key, pair);
    }
    for (const pair of uniqueOverlaps.values()) {
      record({
        severity: 'Alto',
        target: TARGET,
        route,
        viewport,
        title: 'Sobreposição de controles/HUD',
        detail: `"${pair.a}" x "${pair.b}" (${Math.round(pair.ratio * 100)}% da área menor)`,
        screenshot,
      });
    }

    const isTouchViewport =
      viewport.startsWith('mobile') || viewport.startsWith('tablet');
    if (isTouchViewport && result.smallInputs.length > 0) {
      const unique = new Map<string, { label: string; fontSize: number; tag: string }>();
      for (const item of result.smallInputs) {
        unique.set(`${item.tag}:${item.label}:${item.fontSize}`, item);
      }
      const samples = Array.from(unique.values()).slice(0, 8);
      record({
        severity: 'Medio',
        target: TARGET,
        route,
        viewport,
        title: `Campos com fonte < 16px (${result.smallInputs.length})`,
        detail: samples
          .map((s) => `${s.tag} "${s.label}" ${s.fontSize}px`)
          .join('; '),
        screenshot,
      });
    }

    if (isTouchViewport && result.smallButtons.length > 0) {
      const unique = new Map<string, { label: string; w: number; h: number }>();
      for (const item of result.smallButtons) {
        unique.set(`${item.label}:${item.w}x${item.h}`, item);
      }
      const samples = Array.from(unique.values());
      const under32 = samples.filter((s) => Math.min(s.w, s.h) < 32);
      record({
        severity: under32.length > 0 ? 'Medio' : 'Visual',
        target: TARGET,
        route,
        viewport,
        title: `Alvos de toque pequenos (< 36px): ${result.smallButtons.length} ocorrência(s), ${samples.length} único(s)`,
        detail: samples
          .slice(0, 10)
          .map((s) => `"${s.label}" ${s.w}x${s.h}`)
          .join('; '),
        screenshot,
      });
    }
  }

  private async auditText(
    page: Page,
    route: string,
    viewport: string,
    screenshot?: string
  ): Promise<void> {
    const issues = await page.evaluate(() => {
      const text = document.body.innerText || '';
      const found: Array<{ kind: string; samples: string[] }> = [];
      const emDash: string[] = [];
      let idx = text.indexOf('\u2014');
      while (idx !== -1 && emDash.length < 6) {
        emDash.push(text.slice(Math.max(0, idx - 28), idx + 28).replace(/\s+/g, ' '));
        idx = text.indexOf('\u2014', idx + 1);
      }
      if (emDash.length > 0) found.push({ kind: 'Travessão longo —', samples: emDash });

      const patterns: Array<{ kind: string; rx: RegExp }> = [
        { kind: 'Acento: "+ Novo No"', rx: /\+ Novo No\b/g },
        { kind: 'Acento: "NOS"', rx: /\bNOS\b/g },
        { kind: 'Acento: "ALCA"', rx: /\bALCA\b/g },
      ];
      for (const { kind, rx } of patterns) {
        const samples: string[] = [];
        let m = rx.exec(text);
        while (m && samples.length < 4) {
          samples.push(
            text.slice(Math.max(0, m.index - 24), m.index + 24).replace(/\s+/g, ' ')
          );
          m = rx.exec(text);
        }
        if (samples.length > 0) found.push({ kind, samples });
      }
      return found;
    });

    for (const issue of issues) {
      const isAccent = issue.kind.startsWith('Acento');
      record({
        severity: isAccent ? 'Alto' : 'Visual',
        target: TARGET,
        route,
        viewport,
        title: `Texto: ${issue.kind}`,
        detail: issue.samples.join(' | '),
        screenshot,
      });
    }
  }
}

/** Verifica conteúdo preso em opacity 0 em elementos de texto visíveis. */
export async function auditOpacity(
  page: Page,
  route: string,
  viewport: string,
  screenshot?: string
): Promise<void> {
  const stuck = await page.evaluate(() => {
    const out: Array<{ tag: string; text: string; opacity: number }> = [];
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    const all = Array.from(document.body.querySelectorAll<HTMLElement>('*'));
    for (const el of all) {
      if (el.closest('[aria-hidden="true"]')) continue;
      const ownText = Array.from(el.childNodes)
        .filter((n) => n.nodeType === Node.TEXT_NODE)
        .map((n) => (n.textContent || '').trim())
        .join(' ')
        .trim();
      if (!ownText) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      if (r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) continue;
      if (el.classList.contains('sr-only')) continue;
      let opacity = 1;
      let n: HTMLElement | null = el;
      while (n && n !== document.documentElement) {
        const value = parseFloat(getComputedStyle(n).opacity || '1');
        if (Number.isFinite(value)) opacity *= value;
        n = n.parentElement;
      }
      if (opacity < 0.05) {
        out.push({
          tag: el.tagName,
          text: ownText.slice(0, 60),
          opacity: Math.round(opacity * 100) / 100,
        });
        if (out.length >= 8) break;
      }
    }
    return out;
  });

  if (stuck.length > 0) {
    record({
      severity: 'Medio',
      target: TARGET,
      route,
      viewport,
      title: 'Conteúdo preso em opacity 0',
      detail: stuck
        .map((s) => `${s.tag} "${s.text}" opacity=${s.opacity}`)
        .join('; '),
      screenshot,
    });
  }
}

/** Sanitiza o caminho para nome de arquivo. */
export function slug(value: string): string {
  return value
    .replace(/^\/+/, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase() || 'inicio';
}
