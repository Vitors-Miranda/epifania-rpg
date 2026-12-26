import {
  test,
  expect,
  request as playwrightRequest,
  type Browser,
  type BrowserContext,
  type Page,
  type APIRequestContext,
  type Response as PWResponse,
  type ConsoleMessage,
  type Route,
} from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  BASE_URL,
  TARGET,
  VIEWPORTS,
  WRITES_ENABLED,
  PageAudit,
  REPORT_DIR,
  record,
  shot,
} from './lib/audit';

/**
 * Suíte autenticada com escrita: roda SOMENTE no ambiente local
 * (QA_ALLOW_WRITES=1, backend local + banco local via docker).
 * TODO dado criado usa o prefixo [QA] e é removido no afterAll.
 */
const MASTER_PASSWORD = process.env.MASTER_PASSWORD ?? '';
const canRun = WRITES_ENABLED && Boolean(MASTER_PASSWORD) && TARGET === 'local';

const QA_CAMPAIGN_NAME = '[QA] Mesa de Testes Automatizados';
const QA_FIRST = '[QA] Piloto';
const QA_LAST = 'Teste';
const QA_FULL = `${QA_FIRST} ${QA_LAST}`;

let masterContext: BrowserContext;
let masterPage: Page;
let playerContext: BrowserContext;
let playerPage: Page;
let qaCampaignId = '';
let campaignCharacterId = '';
let globalCharacterId = '';
const QA_DOM_NAME = '[QA] Dom Espectral';
let sceneId = '';
let hiddenTokenId = '';

// ---- Estado dos testes complementares (Bloco 3) ----
let bContext: BrowserContext | null = null;
let bPage: Page | null = null;
let bInstanceId = '';
let bGlobalCharacterId = '';
let aToken = '';
let bToken = '';
let bGlobalPayload: Record<string, unknown> | null = null;
const QA_B_FIRST = '[QA] Piloto B';
const QA_B_FULL = `${QA_B_FIRST} Teste`;

type JsonRecord = Record<string, any>;

/** Lê o token de sessão persistente do jogador (localStorage). */
async function sessionTokenFrom(page: Page): Promise<string> {
  try {
    return (
      (await page.evaluate(() =>
        window.localStorage.getItem('argus_session_token')
      )) ?? ''
    );
  } catch {
    return '';
  }
}

/** Chamada direta à API usando o token de sessão do Jogador. */
async function apiSession<T>(
  req: APIRequestContext,
  method: string,
  pathname: string,
  token: string,
  data?: unknown
): Promise<{ status: number; body: T }> {
  const res = await req.fetch(`${BASE_URL}${pathname}`, {
    method,
    headers: {
      ...(data !== undefined ? { 'Content-Type': 'application/json' } : {}),
      'x-session-token': token,
      'x-session-id': token,
      'x-client-id': token,
    },
    data: data !== undefined ? JSON.stringify(data) : undefined,
  });
  let body: T;
  try {
    body = (await res.json()) as T;
  } catch {
    body = undefined as T;
  }
  return { status: res.status(), body };
}

interface NetBag {
  http500: string[];
  consoleErrors: string[];
}

/** Coleta respostas 5xx de /api e erros de console relevantes. */
function watchNet(page: Page, label: string, bag: NetBag): () => void {
  const onResp = (res: PWResponse) => {
    if (res.status() >= 500 && res.url().includes('/api/')) {
      bag.http500.push(
        `${label}: ${res.request().method()} ${res.url().replace(BASE_URL, '')} => ${res.status()}`
      );
    }
  };
  const onConsole = (msg: ConsoleMessage) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    if (/Failed to load resource|net::ERR_|ERR_ABORTED|ResizeObserver/i.test(text)) {
      return;
    }
    bag.consoleErrors.push(`${label}: ${text.slice(0, 180)}`);
  };
  page.on('response', onResp);
  page.on('console', onConsole);
  return () => {
    page.off('response', onResp);
    page.off('console', onConsole);
  };
}

/** Converte um personagem formatado da API em payload aceito por POST/PUT. */
function toCharacterPayload(src: JsonRecord, firstName?: string): JsonRecord {
  return {
    identity: { ...(src.identity ?? {}), ...(firstName ? { firstName } : {}) },
    attributes: src.attributes,
    keyAttribute: src.keyAttribute,
    skills: src.skills ?? {},
    talents: (src.talents ?? []).map((t: JsonRecord) => ({
      catalogId: t.catalogId,
      name: t.name,
      category: t.category,
      discipline: t.discipline,
      costLabel: t.costLabel,
      minCost: t.minCost,
      maxCost: t.maxCost,
      selectedPotency: t.selectedPotency,
      description: t.description,
      isCustom: t.isCustom,
    })),
    inventory: (src.inventory ?? []).map((i: JsonRecord) => ({
      itemId: i.itemId,
      quantity: i.quantity,
      equipped: i.equipped,
    })),
    customEquipment: (src.customEquipment ?? []).map((c: JsonRecord) => ({
      id: c.id,
      name: c.name,
      category: c.category,
      price: c.price,
      weight: c.weight,
      description: c.description,
      summary: c.summary,
      stats: c.stats,
      imageUrl: c.imageUrl,
    })),
    armorRatings: src.armorRatings ?? {},
    moneyBalance: src.moneyBalance ?? 0,
    moneySpent: src.moneySpent ?? 0,
    current: src.current ?? { health: 1, stress: 0, sanity: 1 },
  };
}

/** Cria a instância e a sessão de navegador do Jogador B (uma única vez). */
async function ensurePlayerB(browser: Browser): Promise<boolean> {
  if (bPage && bContext && bInstanceId && bToken) return true;
  if (!globalCharacterId || !qaCampaignId) return false;
  // Jogador B usa uma ficha própria do catálogo; a campanha só guarda a referência.
  const src = await apiJson<JsonRecord>(
    masterContext.request,
    'GET',
    `/api/characters/${globalCharacterId}`
  );
  if (src.status >= 400) {
    record({
      severity: 'Alto',
      target: TARGET,
      route: `/api/characters/${globalCharacterId}`,
      viewport: 'notebook-1280x720',
      title: 'Falha ao ler personagem base do Jogador B [QA]',
      detail: `GET /api/characters => HTTP ${src.status}`,
    });
    return false;
  }
  const payloadB = toCharacterPayload(src.body ?? {}, QA_B_FIRST);
  payloadB.identity = { ...(payloadB.identity ?? {}), lastName: 'Teste' };
  const bChar = await apiJson<{ id?: string }>(
    masterContext.request,
    'POST',
    '/api/characters',
    payloadB
  );
  if (bChar.status >= 400 || !bChar.body?.id) {
    record({
      severity: 'Alto',
      target: TARGET,
      route: '/api/characters',
      viewport: 'notebook-1280x720',
      title: 'Falha ao criar ficha do Jogador B [QA] no catálogo',
      detail: `POST /api/characters => HTTP ${bChar.status}`,
    });
    return false;
  }
  const created = await apiJson<{ id?: string }>(
    masterContext.request,
    'POST',
    `/api/campaigns/${qaCampaignId}/characters`,
    { sourceCharacterId: bChar.body.id }
  );
  if (created.status >= 400 || !created.body?.id) {
    record({
      severity: 'Alto',
      target: TARGET,
      route: '/api/campaigns/:id/characters',
      viewport: 'notebook-1280x720',
      title: 'Falha ao criar vínculo do Jogador B [QA]',
      detail: `POST /api/campaigns/:id/characters => HTTP ${created.status}`,
    });
    return false;
  }
  bInstanceId = created.body.id;
  bContext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  bPage = await bContext.newPage();
  await bPage.goto(`${BASE_URL}/campanha/${qaCampaignId}/personagens`, {
    waitUntil: 'domcontentloaded',
  });
  try {
    await expect(bPage.getByText('Escolha seu Investigador').first()).toBeVisible({
      timeout: 20_000,
    });
    await bPage.waitForTimeout(900);
    await bPage
      .locator('[role="button"]')
      .filter({ hasText: QA_B_FIRST })
      .first()
      .click();
    await expect(bPage).toHaveURL(new RegExp(`/campanha/${qaCampaignId}/mapa`), {
      timeout: 20_000,
    });
    await expect(
      bPage.locator('[aria-label="Mapa Tático (Visualização)"]')
    ).toBeVisible({ timeout: 20_000 });
    await bPage.waitForTimeout(1200);
  } catch (err) {
    record({
      severity: 'Alto',
      target: TARGET,
      route: '/campanha/:id/personagens (Jogador B)',
      viewport: 'notebook-1280x720',
      title: 'Jogador B [QA] não entrou na campanha pelo seletor',
      detail: String(err).slice(0, 220),
    });
    return false;
  }
  bToken = await sessionTokenFrom(bPage);
  if (!bToken) {
    record({
      severity: 'Alto',
      target: TARGET,
      route: '/campanha/:id/mapa (Jogador B)',
      viewport: 'notebook-1280x720',
      title: 'Jogador B sem token de sessão persistente',
      detail: 'localStorage.argus_session_token vazio após entrar na campanha.',
    });
    return false;
  }
  return true;
}

function apiFrom(ctx: BrowserContext) {
  return ctx.request;
}

async function apiJson<T>(
  req: APIRequestContext,
  method: string,
  pathname: string,
  data?: unknown
): Promise<{ status: number; body: T }> {
  const res = await req.fetch(`${BASE_URL}${pathname}`, {
    method,
    headers: data ? { 'Content-Type': 'application/json' } : undefined,
    data: data ? JSON.stringify(data) : undefined,
  });
  let body: T;
  try {
    body = (await res.json()) as T;
  } catch {
    body = undefined as T;
  }
  return { status: res.status(), body };
}

async function cleanupQA(req: APIRequestContext): Promise<{
  campaignsDeleted: string[];
  charactersDeleted: string[];
  leftovers: string[];
}> {
  const campaignsDeleted: string[] = [];
  const charactersDeleted: string[] = [];
  const leftovers: string[] = [];

  const login = await apiJson<{ isMaster?: boolean }>(
    req,
    'POST',
    '/api/admin/login',
    { password: MASTER_PASSWORD }
  );
  if (login.status >= 400) {
    throw new Error(`Falha no login admin para limpeza: HTTP ${login.status}`);
  }

  const camps = await apiJson<Array<{ id: string; name: string }>>(
    req,
    'GET',
    '/api/campaigns'
  );
  for (const camp of camps.body ?? []) {
    if (camp.name.startsWith('[QA]')) {
      const del = await apiJson(req, 'DELETE', `/api/campaigns/${camp.id}`);
      if (del.status < 400) campaignsDeleted.push(`${camp.id} (${camp.name})`);
    }
  }

  const chars = await apiJson<
    Array<{ id: string; status?: string; identity?: { firstName?: string; lastName?: string } }>
  >(req, 'GET', '/api/characters');
  for (const ch of chars.body ?? []) {
    const first = ch.identity?.firstName ?? '';
    const last = ch.identity?.lastName ?? '';
    if (first.startsWith('[QA]') || last.includes('[QA]')) {
      const del = await apiJson(req, 'DELETE', `/api/characters/${ch.id}`);
      if (del.status < 400) charactersDeleted.push(`${ch.id} (${first} ${last})`);
    }
  }

  const campsAfter = await apiJson<Array<{ id: string; name: string }>>(
    req,
    'GET',
    '/api/campaigns'
  );
  for (const camp of campsAfter.body ?? []) {
    if (camp.name.startsWith('[QA]')) leftovers.push(`campanha ${camp.name}`);
  }
  const charsAfter = await apiJson<
    Array<{ id: string; identity?: { firstName?: string; lastName?: string } }>
  >(req, 'GET', '/api/characters');
  for (const ch of charsAfter.body ?? []) {
    const first = ch.identity?.firstName ?? '';
    const last = ch.identity?.lastName ?? '';
    if (first.startsWith('[QA]') || last.includes('[QA]')) {
      leftovers.push(`personagem ${first} ${last}`);
    }
  }
  return { campaignsDeleted, charactersDeleted, leftovers };
}

async function createCleanupContext(browser: Browser): Promise<APIRequestContext> {
  const ctx = await browser.newContext({ baseURL: BASE_URL });
  const req = ctx.request;
  // Guarda o contexto para fechar depois via request.dispose()
  void ctx;
  return req;
}

test.describe('Autenticado [QA] (local, escrita permitida)', () => {
  test.skip(
    !canRun,
    'Requer QA_ALLOW_WRITES=1, MASTER_PASSWORD (server/.env) e QA_TARGET=local'
  );
  test.describe.configure({ mode: 'serial' });
  test.setTimeout(180_000);

  test.beforeAll(async ({ browser }) => {
    // 1) Limpa resíduos [QA] de execuções anteriores
    const cleanupReq = await createCleanupContext(browser);
    const pre = await cleanupQA(cleanupReq);
    await cleanupReq.dispose();
    if (pre.campaignsDeleted.length || pre.charactersDeleted.length) {
      fs.mkdirSync(REPORT_DIR, { recursive: true });
      fs.appendFileSync(
        path.join(REPORT_DIR, `cleanup-${TARGET}.log`),
        `Pré-limpeza: campanhas=${JSON.stringify(pre.campaignsDeleted)} personagens=${JSON.stringify(pre.charactersDeleted)}\n`
      );
    }

    // 2) Contexto do Mestre (autorizado pelo teste)
    masterContext = await browser.newContext({
      viewport: { width: 1280, height: 720 },
    });
    masterPage = await masterContext.newPage();
  });

  test.afterAll(async ({ browser }) => {
    // Limpeza final de tudo que foi criado com [QA]
    let summary: Awaited<ReturnType<typeof cleanupQA>> | null = null;
    try {
      if (masterContext) {
        summary = await cleanupQA(masterContext.request);
      } else {
        const req = await createCleanupContext(browser);
        summary = await cleanupQA(req);
        await req.dispose();
      }
    } catch (err) {
      fs.mkdirSync(REPORT_DIR, { recursive: true });
      fs.appendFileSync(
        path.join(REPORT_DIR, `cleanup-${TARGET}.log`),
        `ERRO na limpeza: ${err instanceof Error ? err.message : String(err)}\n`
      );
    }
    if (summary) {
      fs.mkdirSync(REPORT_DIR, { recursive: true });
      fs.writeFileSync(
        path.join(REPORT_DIR, `cleanup-${TARGET}.json`),
        JSON.stringify(
          { cleanedAt: new Date().toISOString(), ...summary },
          null,
          2
        )
      );
      if (summary.leftovers.length > 0) {
        record({
          severity: 'Critico',
          target: TARGET,
          route: '/cleanup',
          viewport: 'n/a',
          title: 'Dados [QA] remanescentes após a limpeza',
          detail: summary.leftovers.join('; '),
        });
      }
    }
    await bContext?.close().catch(() => undefined);
    await playerContext?.close().catch(() => undefined);
    await masterContext?.close().catch(() => undefined);
  });

  test('01 login do Mestre e criação da campanha [QA]', async () => {
    const audit = new PageAudit().attach(masterPage);
    await masterPage.goto(`${BASE_URL}/mestre`, { waitUntil: 'domcontentloaded' });
    await expect(masterPage.getByText('Mesa do Mestre').first()).toBeVisible({
      timeout: 15_000,
    });
    await masterPage.locator('input[type="password"]').fill(MASTER_PASSWORD);
    await masterPage
      .getByRole('button', { name: 'Entrar como Mestre' })
      .click();
    await expect(masterPage.getByText('Painel do Mestre')).toBeVisible({
      timeout: 15_000,
    });

    await masterPage
      .getByRole('button', { name: /Criar Nova Campanha/i })
      .click();
    await masterPage
      .getByPlaceholder('Ex.: O Mistério do Farol')
      .fill(QA_CAMPAIGN_NAME);
    await masterPage.getByRole('button', { name: 'Criar Campanha' }).click();
    await expect(masterPage.getByText(QA_CAMPAIGN_NAME).first()).toBeVisible({
      timeout: 15_000,
    });

    const camps = await apiJson<Array<{ id: string; name: string }>>(
      masterContext.request,
      'GET',
      '/api/campaigns'
    );
    const qa = (camps.body ?? []).find((c) => c.name === QA_CAMPAIGN_NAME);
    expect(qa, 'campanha [QA] criada').toBeTruthy();
    qaCampaignId = qa!.id;

    await audit.audit(masterPage, {
      route: '/mestre (autenticado)',
      viewport: 'notebook-1280x720',
      shotName: 'mestre-painel-autenticado',
    });
    audit.detach();
  });

  test('02 matriz do Mestre: fichas, mapa, evidências e habilidades', async () => {
    const audit = new PageAudit().attach(masterPage);
    const sections = [
      { path: 'fichas', label: 'mestre-fichas' },
      { path: 'mapa', label: 'mestre-mapa' },
      { path: 'evidencias', label: 'mestre-evidencias' },
      { path: 'habilidades', label: 'mestre-habilidades' },
    ];
    for (const vp of VIEWPORTS) {
      await masterPage.setViewportSize({ width: vp.width, height: vp.height });
      for (const section of sections) {
        audit.reset();
        await masterPage.goto(
          `${BASE_URL}/mestre/campanha/${qaCampaignId}/${section.path}`,
          { waitUntil: 'domcontentloaded' }
        );
        await masterPage
          .waitForLoadState('networkidle', { timeout: 6000 })
          .catch(() => undefined);
        await masterPage.waitForTimeout(1400);

        if (section.path === 'habilidades') {
          await expect(
            masterPage.getByRole('button', { name: /Novo Nó/i }).first()
          ).toBeVisible({ timeout: 15_000 });
          // Títulos de até 15 caracteres não podem truncar
          const truncated = await masterPage.evaluate(() => {
            const out: Array<{ text: string; sw: number; cw: number }> = [];
            document
              .querySelectorAll<HTMLElement>(
                '.react-flow__node .font-editorial.whitespace-nowrap'
              )
              .forEach((el) => {
                const text = (el.innerText || '').trim();
                if (text.length > 0 && text.length <= 15 && el.scrollWidth > el.clientWidth + 1) {
                  out.push({ text, sw: el.scrollWidth, cw: el.clientWidth });
                }
              });
            return out;
          });
          if (truncated.length > 0) {
            record({
              severity: 'Medio',
              target: TARGET,
              route: '/mestre/campanha/:id/habilidades',
              viewport: vp.name,
              title: 'Título de nó (<=15 chars) truncado',
              detail: truncated
                .slice(0, 6)
                .map((t) => `"${t.text}" scroll=${t.sw} client=${t.cw}`)
                .join('; '),
              screenshot: `qa-report/screens/${TARGET}/${vp.name}/mestre-habilidades.png`,
            });
          }
          const hint = await masterPage
            .getByText(/Puxe a alça dourada/i)
            .count();
          if (vp.width >= 1280 && hint === 0) {
            record({
              severity: 'Visual',
              target: TARGET,
              route: '/mestre/campanha/:id/habilidades',
              viewport: vp.name,
              title: 'Dica da alça dourada ausente no editor',
              detail: 'Texto "Puxe a alça dourada para conectar." não encontrado.',
            });
          }
        }
        if (section.path === 'mapa') {
          await expect(
            masterPage.locator('[aria-label="Mapa Tático do Mestre"]')
          ).toBeVisible({ timeout: 15_000 });
        }
        // Menu do Mestre padronizado: mesma barra fixa em todas as secoes.
        const masterBar = masterPage.locator('.master-bar').first();
        if ((await masterBar.count()) === 0 || !(await masterBar.isVisible().catch(() => false))) {
          record({
            severity: 'Alto',
            target: TARGET,
            route: `/mestre/campanha/:id/${section.path}`,
            viewport: vp.name,
            title: 'Barra de navegacao do Mestre ausente na tela',
            detail: 'O componente .master-bar nao foi encontrado/visivel nesta secao.',
            screenshot: `qa-report/screens/${TARGET}/${vp.name}/${section.label}.png`,
          });
        } else {
          const barText = (await masterBar.innerText().catch(() => '')).replace(/\s+/g, ' ');
          const missing = ['Mapa Tático', 'Evidências', 'Habilidades', 'Personagens'].filter(
            (label) => !barText.includes(label)
          );
          if (missing.length > 0) {
            record({
              severity: 'Alto',
              target: TARGET,
              route: `/mestre/campanha/:id/${section.path}`,
              viewport: vp.name,
              title: 'Menu do Mestre incompleto ou fora do padrao',
              detail: `Itens ausentes na barra: ${missing.join(', ')}. Texto: ${barText.slice(0, 180)}`,
              screenshot: `qa-report/screens/${TARGET}/${vp.name}/${section.label}.png`,
            });
          }
        }
        await audit.audit(masterPage, {
          route: `/mestre/campanha/:id/${section.path}`,
          viewport: vp.name,
          shotName: section.label,
          settleMs: 500,
        });
      }
    }
    audit.detach();
  });

  test('03 onboarding [QA]: rascunho local, customs, bloqueio INT e conclusão', async () => {
    const audit = new PageAudit().attach(masterPage);
    await masterPage.setViewportSize({ width: 1280, height: 720 });
    await masterPage.goto(`${BASE_URL}/personagem`, {
      waitUntil: 'domcontentloaded',
    });
    const createBtn = masterPage
      .getByRole('button', { name: /Criar Novo Investigador/i })
      .first();
    await expect(createBtn).toBeVisible({ timeout: 15_000 });
    await createBtn.click();
    await expect(masterPage.getByText('Identificação').first()).toBeVisible();

    // 01 Identificação
    await masterPage.getByPlaceholder('Ex.: Arthur').fill(QA_FIRST);
    await masterPage.getByPlaceholder('Ex.: Pendelton').fill(QA_LAST);
    await masterPage.getByRole('button', { name: 'Próxima etapa' }).click();

    // 02 Atributos: 14 pontos (FOR 4, AGI 4, INT 4, PRE 2) => teto de dons 3
    await expect(masterPage.getByText('14 PTS').first()).toBeVisible();
    for (const name of ['Força', 'Agilidade', 'Intelecto']) {
      const btn = masterPage.getByRole('button', { name: `Aumentar ${name}` });
      await btn.click();
      await btn.click();
    }
    await masterPage.getByRole('button', { name: 'Próxima etapa' }).click();
    // 03 Perícias: 15 oficiais em grid plano de 2 colunas, com tags por atributo
    await expect(masterPage.locator('[data-qa="skill-card-brawl"]')).toContainText('FOR');
    await expect(masterPage.locator('[data-qa="skill-card-brawl"]')).toContainText('Combate Corpo a Corpo');
    await expect(masterPage.locator('[data-qa="skill-card-brawl"]')).toContainText('Parada:');
    await expect(masterPage.locator('[data-qa="skill-card-driving"]')).toContainText('AGI');
    await expect(masterPage.locator('[data-qa="skill-card-survival"]')).toContainText('INT');
    await expect(masterPage.locator('[data-qa="skill-card-medicine"]')).toContainText('PRE');
    await expect(masterPage.locator('[data-qa="skill-card-sleight"]')).toContainText('Ofícios');
    await expect(masterPage.locator('[data-qa^="skill-card-"]')).toHaveCount(15);
    await expect(masterPage.locator('[data-qa^="skill-group-"]')).toHaveCount(0);
    await expect(masterPage.getByText('Tecnologia & Mecânica')).toHaveCount(0);
    await expect(masterPage.getByText('Liderança & Sangue-Frio')).toHaveCount(0);
    await masterPage.getByRole('button', { name: 'Próxima etapa' }).click();

    // 04 Dons: dom personalizado com custo 3
    const addDom = masterPage.getByRole('button', {
      name: /Adicionar dom personalizado/i,
    });
    await expect(addDom).toBeVisible({ timeout: 8000 });
    await expect(masterPage.locator('[data-qa="ability-tab-disponiveis"]')).toBeVisible();
    await expect(masterPage.locator('[data-qa="ability-tab-selecionadas"]')).toBeVisible();
    await expect(masterPage.getByText('TREINO & TÉCNICA')).toHaveCount(0);
    await expect(masterPage.getByText('O VÉU & ANOMALIAS')).toHaveCount(0);
    await expect(masterPage.getByText('Expandir em grid')).toHaveCount(0);
    await expect(masterPage.getByRole('tab', { name: 'Todos' })).toHaveCount(0);
    await addDom.click();
    await masterPage.locator('#custom-talent-name').fill('[QA] Dom Espectral');
    await masterPage.locator('#custom-talent-type').selectOption('dom');
    await masterPage.locator('#custom-talent-slot').fill('3');
    await masterPage
      .locator('#custom-talent-desc')
      .fill('Dom de QA para validar bloqueio de INT/PRE.');
    await masterPage.getByRole('button', { name: 'Salvar dom' }).click();
    await expect(
      masterPage.getByText('[QA] Dom Espectral').first()
    ).toBeVisible();
    await expect(masterPage.getByText('Personalizado').first()).toBeVisible();
    await expect(masterPage.locator('[data-qa="ability-selected-count"]')).toHaveText('1');
    await expect(masterPage.getByText('Paranormal')).toHaveCount(0);
    await expect(masterPage.getByText('1 a 3 Estresse')).toHaveCount(0);
    const removeDom = masterPage.getByRole('button', {
      name: 'Remover [QA] Dom Espectral',
      exact: true,
    });
    await expect(removeDom).toBeVisible();
    await removeDom.click();
    await expect(masterPage.getByText('[QA] Dom Espectral')).toHaveCount(0);
    await expect(masterPage.locator('[data-qa="ability-selected-count"]')).toHaveText('0');
    // Re-adiciona
    await addDom.click();
    await masterPage.locator('#custom-talent-name').fill('[QA] Dom Espectral');
    await masterPage.locator('#custom-talent-type').selectOption('dom');
    await masterPage.locator('#custom-talent-slot').fill('3');
    await masterPage
      .locator('#custom-talent-desc')
      .fill('Dom de QA para validar bloqueio de INT/PRE.');
    await masterPage.getByRole('button', { name: 'Salvar dom' }).click();
    await expect(
      masterPage.getByText('[QA] Dom Espectral').first()
    ).toBeVisible();

    // Tenta reduzir Intelecto com 3 vagas ocupadas: deve bloquear com alerta
    await masterPage
      .getByRole('button', { name: 'Etapa 02: Atributos' })
      .click();
    await expect(masterPage.getByText('14 PTS').first()).toBeVisible();
    await masterPage.getByRole('button', { name: 'Diminuir Intelecto' }).click();
    const alert = masterPage.getByRole('alert').filter({
      hasText: 'Ação bloqueada',
    });
    await expect(alert).toBeVisible({ timeout: 6000 });
    await expect(alert).toContainText('Intelecto');
    await expect(alert).toContainText('teto atual: 2');
    await expect(
      masterPage.locator('[data-qa="attribute-card-INT"]')
    ).toHaveClass(/epi-block-flash/);
    await expect(
      masterPage.getByRole('button', { name: 'Ir para Especialidades e Dons' })
    ).toBeVisible();
    await masterPage
      .getByRole('button', { name: 'Ir para Especialidades e Dons' })
      .click();
    await expect(
      masterPage.getByText('[QA] Dom Espectral').first()
    ).toBeVisible();

    // 05 Equipamento: tabs Loja/Inventário, sem Armaduras e item personalizado em cards
    await masterPage.getByRole('button', { name: 'Próxima etapa' }).click();
    const addItem = masterPage.getByRole('button', {
      name: /Adicionar Novo Item/i,
    });
    await expect(addItem).toBeVisible({ timeout: 8000 });
    await expect(
      masterPage.locator('select[aria-label="Categoria de equipamento"] option')
    ).toHaveText(['Todos os tipos', 'Armas', 'Equipamentos']);
    await expect(masterPage.getByText('Armaduras')).toHaveCount(0);
    const addCustomItem = async () => {
      await addItem.click();
      await masterPage.locator('#custom-item-name').fill('[QA] Lanterna QA');
      await masterPage.locator('#custom-item-price').fill('0');
      await masterPage.locator('#custom-item-weight').fill('0.5');
      await masterPage.locator('#custom-item-qty').fill('2');
      await masterPage
        .locator('#custom-item-desc')
        .fill('Item de QA para validar remoção visível.');
      await masterPage.getByRole('button', { name: 'Salvar item' }).click();
      await expect(
        masterPage.getByText('[QA] Lanterna QA').first()
      ).toBeVisible();
    };
    await addCustomItem();
    await expect(masterPage.getByText('Personalizado').first()).toBeVisible();
    await expect(
      masterPage.locator('[data-qa="equip-inventory-count"]')
    ).toHaveText('2');
    await masterPage.locator('[data-qa="equip-tab-inventario"]').click();
    await expect(masterPage.locator('[data-qa="inventory-list"]')).toBeVisible();
    const removeItem = masterPage.getByRole('button', {
      name: 'Remover [QA] Lanterna QA do inventário',
    });
    await expect(removeItem).toHaveCount(1);
    await removeItem.first().click();
    await expect(
      masterPage.locator('[data-qa="equip-inventory-count"]')
    ).toHaveText('1');
    await removeItem.first().click();
    await expect(removeItem).toHaveCount(0);
    await expect(
      masterPage.locator('[data-qa="equip-inventory-count"]')
    ).toHaveText('0');
    await masterPage.locator('[data-qa="equip-tab-loja"]').click();
    await addCustomItem();

    // 06 Revisão: rascunho apenas local (localStorage) + conclusão
    await masterPage.getByRole('button', { name: 'Próxima etapa' }).click();
    await expect(
      masterPage.getByText('Revisão do dossiê').first()
    ).toBeVisible();
    await expect(
      masterPage.getByRole('button', { name: 'Enviar rascunho para o servidor' })
    ).toHaveCount(0);
    await masterPage.getByRole('button', { name: 'Guardar rascunho' }).click();
    await expect(
      masterPage.getByRole('button', { name: 'Rascunho guardado' })
    ).toBeVisible({ timeout: 10_000 });
    const localDraftSaved = await masterPage.evaluate((firstName) => {
      try {
        const raw = window.localStorage.getItem('argus_catalog_drafts_v1');
        const list = raw
          ? (JSON.parse(raw) as Array<{ identity?: { firstName?: string } }>)
          : [];
        return (
          Array.isArray(list) &&
          list.some((d) => d.identity?.firstName === firstName)
        );
      } catch {
        return false;
      }
    }, QA_FIRST);
    if (!localDraftSaved) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/onboarding/06-revisao (rascunho local)',
        viewport: 'notebook-1280x720',
        title: 'Rascunho local não persistido no localStorage',
        detail: 'argus_catalog_drafts_v1 não contém o rascunho [QA] ao guardar.',
      });
    }
    await audit.audit(masterPage, {
      route: '/onboarding/06-revisao (rascunho local)',
      viewport: 'notebook-1280x720',
      shotName: 'onboarding-06-rascunho-local',
      settleMs: 500,
    });
    await masterPage.getByRole('button', { name: 'Concluir agente' }).click();
    await expect(masterPage.getByText('Ficha de Mesa').first()).toBeVisible({
      timeout: 20_000,
    });
    const localDraftCleared = await masterPage.evaluate((firstName) => {
      try {
        const raw = window.localStorage.getItem('argus_catalog_drafts_v1');
        const list = raw
          ? (JSON.parse(raw) as Array<{ identity?: { firstName?: string } }>)
          : [];
        return !(
          Array.isArray(list) &&
          list.some((d) => d.identity?.firstName === firstName)
        );
      } catch {
        return false;
      }
    }, QA_FIRST);
    if (!localDraftCleared) {
      record({
        severity: 'Baixo',
        target: TARGET,
        route: '/personagem (conclusão de rascunho local)',
        viewport: 'notebook-1280x720',
        title: 'Rascunho local permaneceu após concluir agente',
        detail: 'O rascunho em localStorage não foi removido ao virar ficha final.',
      });
    }

    // Ficha final aparece no catálogo (servidor recebe apenas o personagem final)
    await masterPage.goto(`${BASE_URL}/personagem`, {
      waitUntil: 'domcontentloaded',
    });
    await masterPage.waitForTimeout(1500);

    const chars = await apiJson<
      Array<{
        id: string;
        status?: string;
        identity?: { firstName?: string; lastName?: string };
        talents?: Array<{ name: string }>;
        customEquipment?: Array<{ name: string }>;
        inventory?: unknown[];
      }>
    >(masterContext.request, 'GET', '/api/characters');
    const qaChar = (chars.body ?? []).find(
      (c) =>
        (c.identity?.firstName ?? '') === QA_FIRST &&
        (c.identity?.lastName ?? '') === QA_LAST &&
        c.status !== 'draft'
    );
    if (!qaChar) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/personagem (conclusão de rascunho)',
        viewport: 'notebook-1280x720',
        title: 'Personagem [QA] não encontrado após concluir rascunho',
        detail: 'GET /api/characters não retornou o investigador concluído.',
      });
    } else {
      globalCharacterId = qaChar.id;
      const hasDom = (qaChar.talents ?? []).some(
        (t) => t.name === '[QA] Dom Espectral'
      );
      const hasItem =
        (qaChar.customEquipment ?? []).some(
          (i) => i.name === '[QA] Lanterna QA'
        ) && (qaChar.inventory ?? []).length > 0;
      if (!hasDom || !hasItem) {
        record({
          severity: 'Alto',
          target: TARGET,
          route: '/personagem (conclusão de rascunho)',
          viewport: 'notebook-1280x720',
          title: 'Customs perdidos ao retomar rascunho',
          detail: `dom=${hasDom} item=${hasItem}`,
        });
      }
    }
    // Rascunho remanescente do mesmo nome deve ter sido consumido
    const remainingDraft = (chars.body ?? []).some(
      (c) =>
        c.status === 'draft' &&
        (c.identity?.firstName ?? '') === QA_FIRST
    );
    if (remainingDraft) {
      record({
        severity: 'Medio',
        target: TARGET,
        route: '/personagem (conclusão de rascunho)',
        viewport: 'notebook-1280x720',
        title: 'Rascunho duplicado permanece após concluir',
        detail: 'Há um registro status=draft com o mesmo nome após a conclusão.',
      });
    }
    audit.detach();
  });

  test('04 Ficha de Mesa: abas, customs e matriz de resoluções', async () => {
    test.skip(!globalCharacterId, 'Personagem global [QA] não foi criado');
    const audit = new PageAudit().attach(masterPage);
    await masterPage.setViewportSize({ width: 1280, height: 720 });
    await masterPage.goto(`${BASE_URL}/personagem`, {
      waitUntil: 'domcontentloaded',
    });
    // Card do personagem concluído (não é rascunho)
    const card = masterPage
      .locator('[role="button"]')
      .filter({ hasText: QA_FULL })
      .filter({ hasNotText: 'Rascunho' })
      .first();
    await expect(card).toBeVisible({ timeout: 15_000 });
    await card.click();
    await expect(masterPage.getByText('Ficha de Mesa').first()).toBeVisible({
      timeout: 15_000,
    });

    for (const vp of VIEWPORTS) {
      await masterPage.setViewportSize({ width: vp.width, height: vp.height });
      await masterPage.waitForTimeout(800);
      audit.reset();
      await audit.audit(masterPage, {
        route: '/personagem/:id (Ficha de Mesa)',
        viewport: vp.name,
        shotName: 'ficha-mesa',
        settleMs: 400,
      });
    }

    await masterPage.setViewportSize({ width: 1280, height: 720 });
    const tabs = [
      {
        label: 'Especialidades e Dons',
        expectText: '[QA] Dom Espectral',
        shotName: 'ficha-aba-especialidades',
      },
      {
        label: 'Inventário',
        expectText: '[QA] Lanterna QA',
        shotName: 'ficha-aba-inventario',
      },
      {
        label: 'Atributos',
        expectText: 'Atributos',
        shotName: 'ficha-aba-atributos',
      },
      {
        label: 'Identidade',
        expectText: 'Identidade',
        shotName: 'ficha-aba-identidade',
      },
    ];
    for (const tab of tabs) {
      await masterPage.setViewportSize({ width: 1280, height: 720 });
      const tabBtn = masterPage
        .locator('[aria-label="Seções da ficha"] button[role="tab"]')
        .filter({ hasText: tab.label })
        .first();
      if ((await tabBtn.count()) === 0) {
        record({
          severity: 'Medio',
          target: TARGET,
          route: '/personagem/:id (Ficha de Mesa)',
          viewport: 'notebook-1280x720',
          title: `Aba "${tab.label}" não encontrada`,
          detail: 'Não foi possível abrir a aba na ficha de mesa.',
        });
        continue;
      }
      await tabBtn.click();
      await masterPage.waitForTimeout(700);
      const body = await masterPage.evaluate(() => document.body.innerText);
      if (!body.includes(tab.expectText)) {
        record({
          severity: 'Alto',
          target: TARGET,
          route: '/personagem/:id (Ficha de Mesa)',
          viewport: 'notebook-1280x720',
          title: `Conteúdo esperado ausente na aba ${tab.label}`,
          detail: `Texto "${tab.expectText}" não encontrado.`,
        });
      }
      audit.reset();
      await audit.audit(masterPage, {
        route: `/personagem/:id (Ficha / aba ${tab.label})`,
        viewport: 'notebook-1280x720',
        shotName: tab.shotName,
        settleMs: 300,
      });
    }

    // Aba "Atributos & Escala": bloqueio de INT com banner evidente, destaque de borda,
    // respeito a reduced-motion, fechamento por Escape e sem overflow em 375/768.
    const attrTab = masterPage
      .locator('[aria-label="Seções da ficha"] button[role="tab"]')
      .filter({ hasText: 'Atributos' })
      .first();
    if ((await attrTab.count()) > 0) {
      await attrTab.click();
      await masterPage.waitForTimeout(500);
      const minusInt = masterPage
        .getByRole('button', { name: 'Diminuir Intelecto' })
        .first();
      if ((await minusInt.count()) > 0) {
        await minusInt.click();
        const blockAlert = masterPage
          .getByRole('alert')
          .filter({ hasText: 'Ação bloqueada' })
          .first();
        await expect(blockAlert).toBeVisible({ timeout: 5000 });
        await expect(blockAlert).toContainText('teto atual: 2');
        await expect(
          blockAlert.getByRole('button', { name: 'Ir para Especialidades e Dons' })
        ).toBeVisible();
        await expect(
          masterPage.locator('[data-qa="attribute-card-INT"]')
        ).toHaveClass(/epi-block-flash/);
        await shot(masterPage, 'notebook-1280x720', 'atributos-bloqueio-int');

        for (const vp of [
          { width: 375, height: 667 },
          { width: 768, height: 1024 },
        ]) {
          await masterPage.setViewportSize(vp);
          await masterPage.waitForTimeout(400);
          const overflow = await masterPage.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth
          );
          const rect = await blockAlert
            .evaluate((el) => {
              const r = el.getBoundingClientRect();
              return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
            })
            .catch(() => null);
          if (
            overflow > 1 ||
            !rect ||
            rect.left < -1 ||
            rect.right > vp.width + 1 ||
            rect.top < 0 ||
            rect.bottom > vp.height + 1
          ) {
            record({
              severity: 'Visual',
              target: TARGET,
              route: '/personagem/:id (Ficha / aba Atributos & Escala)',
              viewport: `${vp.width}x${vp.height}`,
              title: 'Banner de bloqueio de atributo causa overflow ou sai da tela',
              detail: `overflow=${overflow}; rect=${JSON.stringify(rect)}`,
              screenshot: await shot(masterPage, `${vp.width}x${vp.height}`, 'atributos-bloqueio-overflow'),
            });
          }
        }

        // reduced-motion: sem shake (animation none), borda de erro mantida
        await masterPage.setViewportSize({ width: 1280, height: 720 });
        await masterPage.emulateMedia({ reducedMotion: 'reduce' });
        await minusInt.click();
        await masterPage.waitForTimeout(150);
        const animName = await masterPage
          .locator('[data-qa="attribute-card-INT"]')
          .evaluate((el) => getComputedStyle(el).animationName);
        const flashClass = await masterPage
          .locator('[data-qa="attribute-card-INT"]')
          .evaluate((el) => el.classList.contains('epi-block-flash'));
        if (animName !== 'none' || !flashClass) {
          record({
            severity: 'Baixo',
            target: TARGET,
            route: '/personagem/:id (Ficha / aba Atributos & Escala)',
            viewport: 'notebook-1280x720',
            title: 'Bloqueio de atributo não respeita prefers-reduced-motion',
            detail: `animationName=${animName}; epi-block-flash=${flashClass}`,
          });
        }
        await masterPage.emulateMedia({ reducedMotion: 'no-preference' });

        // Escape fecha o banner
        await masterPage.keyboard.press('Escape');
        await expect(blockAlert).toBeHidden({ timeout: 3000 }).catch(async () => {
          record({
            severity: 'Baixo',
            target: TARGET,
            route: '/personagem/:id (Ficha / aba Atributos & Escala)',
            viewport: 'notebook-1280x720',
            title: 'Banner de bloqueio não fecha com Escape',
            detail: 'A tecla Escape não removeu o alerta de atributo bloqueado.',
          });
        });
      }
    }
    audit.detach();
  });

  test('05 cria personagem [QA] na campanha para tokens', async () => {
    const audit = new PageAudit().attach(masterPage);
    await masterPage.setViewportSize({ width: 1280, height: 720 });
    await masterPage.goto(
      `${BASE_URL}/mestre/campanha/${qaCampaignId}/fichas`,
      { waitUntil: 'domcontentloaded' }
    );
    const createBtn = masterPage
      .getByRole('button', { name: /Criar Novo Investigador/i })
      .first();
    await expect(createBtn).toBeVisible({ timeout: 15_000 });
    await createBtn.click();
    await masterPage.waitForTimeout(1800);
    const wizardOpened =
      (await masterPage.getByPlaceholder('Ex.: Arthur').count()) > 0;
    if (!wizardOpened) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/mestre/campanha/:id/fichas',
        viewport: 'notebook-1280x720',
        title: 'Botão "+ Criar Novo Investigador" do Mestre não abre o Onboarding',
        detail:
          'Clique no card do Mestre em /mestre/campanha/:id/fichas não abriu o wizard (campo "Ex.: Arthur" ausente). O ramo isMasterArea retorna o MasterWorkspace antes do ramo subview === onboarding no App.tsx.',
        screenshot: await shot(
          masterPage,
          'notebook-1280x720',
          'mestre-fichas-botao-criar-sem-resposta'
        ),
      });
      // Recarrega para limpar o estado subview preso e cria a instância via API
      await masterPage.reload({ waitUntil: 'domcontentloaded' });
    }
    const created = await apiJson<{ id?: string }>(
      masterContext.request,
      'POST',
      `/api/campaigns/${qaCampaignId}/characters`,
      { sourceCharacterId: globalCharacterId }
    );
    if (created.status >= 400) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/api/campaigns/:id/characters',
        viewport: 'notebook-1280x720',
        title: 'Falha ao criar instância [QA] de campanha via API',
        detail: `HTTP ${created.status}`,
      });
    }
    await masterPage.waitForTimeout(600);
    const res = await apiJson<
      Array<{ id: string; identity?: { firstName?: string; lastName?: string } }>
    >(masterContext.request, 'GET', `/api/campaigns/${qaCampaignId}/characters`);
    const inst = (res.body ?? []).find(
      (c) =>
        `${c.identity?.firstName ?? ''} ${c.identity?.lastName ?? ''}`.trim() ===
        QA_FULL
    );
    if (!inst) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/mestre/campanha/:id/fichas',
        viewport: 'notebook-1280x720',
        title: 'Personagem de campanha [QA] não criado',
        detail: 'GET /api/campaigns/:id/characters não retornou a instância.',
      });
    } else {
      campaignCharacterId = inst.id;
    }
    audit.detach();
  });

  test('06 dupla sessão: jogador entra, recebe JSON sem segredos e mapa/evidências', async ({
    browser,
  }) => {
    test.skip(!campaignCharacterId, 'Personagem de campanha [QA] ausente');
    playerContext = await browser.newContext({
      viewport: { width: 1280, height: 720 },
    });
    playerPage = await playerContext.newPage();

    const playerJson: Array<{ url: string; body: unknown }> = [];
    playerPage.on('response', async (res) => {
      const url = res.url();
      if (!url.includes('/api/')) return;
      const ct = res.headers()['content-type'] ?? '';
      if (!ct.includes('json')) return;
      try {
        const body = await res.json();
        playerJson.push({ url, body });
      } catch {
        // ignore
      }
    });
    const audit = new PageAudit().attach(playerPage);

    // Picker da campanha
    audit.reset();
    await playerPage.goto(
      `${BASE_URL}/campanha/${qaCampaignId}/personagens`,
      { waitUntil: 'domcontentloaded' }
    );
    await expect(
      playerPage.getByText('Escolha seu Investigador').first()
    ).toBeVisible({ timeout: 20_000 });
    await playerPage.waitForTimeout(800);
    await audit.audit(playerPage, {
      route: '/campanha/:id/personagens (jogador)',
      viewport: 'notebook-1280x720',
      shotName: 'jogador-picker',
    });
    await playerPage.setViewportSize({ width: 375, height: 812 });
    await playerPage.waitForTimeout(500);
    audit.reset();
    await audit.audit(playerPage, {
      route: '/campanha/:id/personagens (jogador)',
      viewport: 'mobile-375x812',
      shotName: 'jogador-picker',
    });

    // Entra com a instância [QA]
    await playerPage.setViewportSize({ width: 1280, height: 720 });
    const pickCard = playerPage
      .locator('[role="button"]')
      .filter({ hasText: QA_FULL })
      .first();
    await expect(pickCard).toBeVisible({ timeout: 10_000 });
    await pickCard.click();
    await expect(playerPage).toHaveURL(
      new RegExp(`/campanha/${qaCampaignId}/mapa`),
      { timeout: 20_000 }
    );
    await expect(
      playerPage.locator('[aria-label="Mapa Tático (Visualização)"]')
    ).toBeVisible({ timeout: 20_000 });
    await playerPage.waitForTimeout(1600);

    // Inventário é um modal totalmente separado do Dossiê: abre sozinho.
    await playerPage
      .getByRole('button', { name: 'Inventário', exact: true })
      .click();
    const invDialog = playerPage.getByRole('dialog', {
      name: 'Inventário do investigador',
    });
    const bookDialog = playerPage.getByRole('dialog', {
      name: 'Livro de campo do investigador',
    });
    await expect(invDialog).toBeVisible({ timeout: 8000 });
    await expect(bookDialog).toHaveCount(0);
    await expect(invDialog).toContainText('[QA] Lanterna QA');
    await expect(invDialog).toContainText('Peso:');
    await expect(
      invDialog.locator('[data-qa="inventory-add-item-card"]')
    ).toBeVisible();

    // Card pontilhado: adiciona item da missão direto na ficha real do backend.
    await invDialog.locator('[data-qa="inventory-add-item-card"]').click();
    await invDialog.locator('[data-qa="inventory-add-name"]').fill('[QA] Item da Missão');
    await invDialog.locator('[data-qa="inventory-add-weight"]').fill('0.5');
    await invDialog.locator('[data-qa="inventory-add-quantity"]').fill('2');
    await invDialog
      .locator('[data-qa="inventory-add-description"]')
      .fill('Achado na missão de QA.');
    await invDialog.locator('[data-qa="inventory-add-submit"]').click();
    await expect(invDialog).toContainText('[QA] Item da Missão');
    await expect(
      invDialog.locator('[data-qa="inventory-modal-summary"]')
    ).toContainText('4 itens');
    await expect(
      invDialog.locator('[data-qa="inventory-modal-summary"]')
    ).toContainText('2/8');
    await shot(playerPage, 'notebook-1280x720', 'inventario-modal-adicionar');

    // Persistiu na ficha do catálogo (fonte única).
    const charAfterAdd = await apiJson<JsonRecord>(
      masterContext.request,
      'GET',
      `/api/characters/${globalCharacterId}`
    );
    const addedInBackend = (charAfterAdd.body?.customEquipment ?? []).some(
      (i: JsonRecord) => i.name === '[QA] Item da Missão'
    );
    const addedInvEntry = (charAfterAdd.body?.inventory ?? []).some(
      (i: JsonRecord) => i.quantity === 2 && String(i.itemId ?? '').startsWith('camp-item-')
    );
    if (!addedInBackend || !addedInvEntry) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/api/campaigns/:id/characters/:instanceId/items',
        viewport: 'notebook-1280x720',
        title: 'Item adicionado no Inventário não chegou à ficha do catálogo',
        detail: `custom=${addedInBackend} inventory=${addedInvEntry}`,
      });
    }
    await playerPage.keyboard.press('Escape');
    await expect(invDialog).toHaveCount(0);
    await expect(bookDialog).toHaveCount(0);

    // Dossiê / Ficha: Perícias no topo da página direita, sem bloco Inventário.
    await playerPage
      .getByRole('button', { name: 'Dossiê / Ficha', exact: true })
      .click();
    await expect(bookDialog).toBeVisible({ timeout: 8000 });
    await expect(bookDialog.getByText('Perícias').first()).toBeVisible();
    await expect(
      bookDialog.getByText('Especialidades & Dons').first()
    ).toBeVisible();
    await expect(
      bookDialog.getByText('Inventário', { exact: true })
    ).toHaveCount(0);
    await expect(
      bookDialog.locator('[data-qa="open-inventory-modal"]')
    ).toHaveCount(0);
    const rightOrder = await bookDialog.evaluate((el) => {
      const sections = Array.from(el.querySelectorAll('section[aria-label^="Página direita"]'));
      const root = sections[0];
      if (!root) return { skillsY: 0, talentsY: 0 };
      const findY = (label: string) => {
        const node = Array.from(root.querySelectorAll('h3')).find(
          (h) => (h.textContent ?? '').toLowerCase().includes(label)
        );
        return node ? node.getBoundingClientRect().top : 0;
      };
      return { skillsY: findY('perícias'), talentsY: findY('especialidades') };
    });
    if (!rightOrder.skillsY || rightOrder.skillsY >= rightOrder.talentsY) {
      record({
        severity: 'Visual',
        target: TARGET,
        route: '/campanha/:id/mapa (Dossiê do jogador)',
        viewport: 'notebook-1280x720',
        title: 'Perícias não está no topo da página direita do Dossiê',
        detail: JSON.stringify(rightOrder),
      });
    }
    const leftOverflow = await bookDialog
      .locator('section[aria-label^="Página esquerda"]')
      .evaluate((el) => el.scrollHeight - el.clientHeight);
    if (leftOverflow > 2) {
      record({
        severity: 'Visual',
        target: TARGET,
        route: '/campanha/:id/mapa (Dossiê do jogador)',
        viewport: 'notebook-1280x720',
        title: 'Página esquerda do dossiê com scroll vertical',
        detail: `Overflow de ${leftOverflow}px na página esquerda do dossiê.`,
      });
    }
    await shot(playerPage, 'notebook-1280x720', 'dossie-ficha');
    await playerPage.keyboard.press('Escape');
    await expect(bookDialog).toHaveCount(0);

    for (const vp of VIEWPORTS) {
      await playerPage.setViewportSize({ width: vp.width, height: vp.height });
      await playerPage.waitForTimeout(900);
      audit.reset();
      await audit.audit(playerPage, {
        route: '/campanha/:id/mapa (jogador)',
        viewport: vp.name,
        shotName: 'jogador-mapa',
        settleMs: 400,
      });
    }

    // Evidências (navegação interna; reload/direto exige nova seleção manual)
    await playerPage.setViewportSize({ width: 1280, height: 720 });
    await expect(
      playerPage.locator('[aria-label="Mapa Tático (Visualização)"]')
    ).toBeVisible({ timeout: 20_000 });
    await playerPage
      .getByRole('button', { name: 'Evidências', exact: true })
      .click();
    await expect(playerPage).toHaveURL(
      new RegExp(`/campanha/${qaCampaignId}/evidencias`),
      { timeout: 20_000 }
    );
    await playerPage.waitForTimeout(1600);
    for (const vp of VIEWPORTS) {
      await playerPage.setViewportSize({ width: vp.width, height: vp.height });
      await playerPage.waitForTimeout(900);
      audit.reset();
      await audit.audit(playerPage, {
        route: '/campanha/:id/evidencias (jogador)',
        viewport: vp.name,
        shotName: 'jogador-evidencias',
        settleMs: 400,
      });
    }

    // Volta ao mapa pela navegação interna para o teste de tokens/segurança
    await playerPage.setViewportSize({ width: 1280, height: 720 });
    await playerPage
      .getByRole('button', { name: 'Mapa', exact: true })
      .click();
    await expect(
      playerPage.locator('[aria-label="Mapa Tático (Visualização)"]')
    ).toBeVisible({ timeout: 20_000 });
    await playerPage.waitForTimeout(1200);

    // Acessar a URL do mapa sem seleção nesta entrada (reload) volta à lista.
    await playerPage.goto(`${BASE_URL}/campanha/${qaCampaignId}/mapa`, {
      waitUntil: 'domcontentloaded',
    });
    await expect(playerPage).toHaveURL(
      new RegExp(`/campanha/${qaCampaignId}/personagens`),
      { timeout: 20_000 }
    );
    await expect(
      playerPage.getByText('Escolha seu Investigador').first()
    ).toBeVisible({ timeout: 20_000 });
    await playerPage.waitForTimeout(900);
    await playerPage
      .locator('[role="button"]')
      .filter({ hasText: QA_FULL })
      .first()
      .click();
    await expect(playerPage).toHaveURL(
      new RegExp(`/campanha/${qaCampaignId}/mapa`),
      { timeout: 20_000 }
    );
    await expect(
      playerPage.locator('[aria-label="Mapa Tático (Visualização)"]')
    ).toBeVisible({ timeout: 20_000 });
    await playerPage.waitForTimeout(1200);

    // Sonda direta: rotas exclusivas do Mestre devem ser negadas ao jogador
    const probe = async (
      method: string,
      pathname: string,
      data?: unknown
    ): Promise<{ status: number; body: unknown }> =>
      apiJson(playerContext.request, method, pathname, data);

    const probes: Array<{
      label: string;
      method: string;
      path: string;
      data?: unknown;
      expectDenied: boolean;
    }> = [
      { label: 'admin/me', method: 'GET', path: '/api/admin/me', expectDenied: false },
      { label: 'scenes (Mestre)', method: 'GET', path: `/api/campaigns/${qaCampaignId}/scenes`, expectDenied: true },
      { label: 'scenes/:id (Mestre)', method: 'GET', path: `/api/scenes/${sceneId || 'inexistente'}`, expectDenied: true },
      { label: 'tokens (Mestre)', method: 'POST', path: `/api/scenes/${sceneId || 'inexistente'}/tokens`, data: { label: '[QA] invasão' }, expectDenied: true },
    ];
    for (const p of probes) {
      const res = await probe(p.method, p.path, p.data);
      if (p.label === 'admin/me') {
        const isMaster = (res.body as { isMaster?: boolean } | undefined)?.isMaster;
        if (isMaster === true) {
          record({
            severity: 'Critico',
            target: TARGET,
            route: '/api/admin/me (jogador)',
            viewport: 'notebook-1280x720',
            title: 'Jogador anônimo reconhecido como Mestre',
            detail: 'GET /api/admin/me retornou isMaster=true no contexto do jogador.',
          });
        }
      } else if (p.expectDenied && res.status < 400) {
        record({
          severity: 'Critico',
          target: TARGET,
          route: p.path,
          viewport: 'notebook-1280x720',
          title: `Rota de Mestre acessível ao jogador (${p.label})`,
          detail: `${p.method} ${p.path} => HTTP ${res.status}`,
        });
      }
    }

    // Scanner de vazamento nos JSONs entregues ao jogador
    const leaks: Array<{ url: string; where: string; value: string }> = [];
    const SECRET_KEYS = [
      'gmPass',
      'password',
      'masterPassword',
      'adminSessionSecret',
      'storageKey',
      'r2Key',
      'databaseUrl',
      'directUrl',
    ];
    const scan = (value: unknown, url: string, where: string): void => {
      if (Array.isArray(value)) {
        value.forEach((v, i) => scan(v, url, `${where}[${i}]`));
        return;
      }
      if (value && typeof value === 'object') {
        for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
          const next = where ? `${where}.${k}` : k;
          if (
            (k === 'isHidden' && v === true) ||
            (k === 'isMasterOnly' && v === true) ||
            (k === 'isRevealed' && v === false) ||
            (k === 'isMaster' && v === true) ||
            (SECRET_KEYS.includes(k) && v !== null && v !== undefined && v !== '')
          ) {
            leaks.push({ url, where: next, value: JSON.stringify(v) });
          }
          if (
            typeof v === 'string' &&
            /r2\.cloudflarestorage\.com|supabase\.co\/storage|storage\/v1\/object/i.test(v)
          ) {
            leaks.push({ url, where: next, value: v.slice(0, 120) });
          }
          scan(v, url, next);
        }
      }
    };
    for (const item of playerJson) {
      // Só auditoria de respostas da campanha/API da mesa
      if (!/\/api\/(campaigns|scenes|characters)/.test(item.url)) continue;
      scan(item.body, item.url, '');
    }
    const seenLeak = new Set<string>();
    for (const leak of leaks) {
      const key = `${leak.url}|${leak.where}`;
      if (seenLeak.has(key)) continue;
      seenLeak.add(key);
      const isSecret = SECRET_KEYS.some((k) => leak.where.endsWith(k)) ||
        /r2\.cloudflarestorage|supabase\.co/.test(leak.value);
      record({
        severity: isSecret ? 'Critico' : 'Alto',
        target: TARGET,
        route: '/api/* (contexto do jogador)',
        viewport: 'notebook-1280x720',
        title: 'Vazamento em JSON entregue ao jogador',
        detail: `${leak.where}=${leak.value} em ${leak.url.replace(BASE_URL, '')}`,
      });
    }
    audit.detach();
  });

  test('07 tokens 1x1, 2x2 e 3x3: não somem, não duplicam e barras no grid', async () => {
    test.skip(!campaignCharacterId, 'Personagem de campanha [QA] ausente');
    const audit = new PageAudit().attach(masterPage);
    await masterPage.setViewportSize({ width: 1280, height: 720 });
    await masterPage.goto(
      `${BASE_URL}/mestre/campanha/${qaCampaignId}/mapa`,
      { waitUntil: 'domcontentloaded' }
    );
    await expect(
      masterPage.locator('[aria-label="Mapa Tático do Mestre"]')
    ).toBeVisible({ timeout: 20_000 });
    await masterPage.waitForTimeout(2000);

    // Abre a gaveta de tokens
    const drawerBtn = masterPage
      .locator('button[title="Gaveta de tokens: jogadores, NPCs, ocultar, travar e Trazer Grupo"]')
      .first();
    await drawerBtn.click();
    await expect(
      masterPage.locator('[aria-label="Cenas e Tokens do Mapa"]')
    ).toBeVisible({ timeout: 10_000 });

    // Token vinculado (1x1) ao investigador [QA]
    const addTokenBtn = masterPage
      .locator('button[title="Adicionar token no centro da câmera"]')
      .filter({ hasText: QA_FULL })
      .first();
    await expect(addTokenBtn).toBeVisible({ timeout: 10_000 });
    await addTokenBtn.click();
    await expect(
      masterPage.getByText(/Tokens nesta cena \(1\)/)
    ).toBeVisible({ timeout: 10_000 });
    await masterPage.waitForTimeout(2500);

    const scenesRes = await apiJson<{
      scenes: Array<{ id: string; isActive?: boolean }>;
    }>(masterContext.request, 'GET', `/api/campaigns/${qaCampaignId}/scenes`);
    sceneId =
      (scenesRes.body.scenes ?? []).find((s) => s.isActive)?.id ??
      scenesRes.body.scenes?.[0]?.id ??
      '';
    if (!sceneId) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/mestre/campanha/:id/mapa',
        viewport: 'notebook-1280x720',
        title: 'Cena ativa não encontrada via API',
        detail: 'GET /api/campaigns/:id/scenes não retornou cenas.',
      });
      audit.detach();
      return;
    }

    const active1 = await apiJson<{
      tokens: Array<{ id: string; label: string; size: number }>;
    }>(masterContext.request, 'GET', `/api/campaigns/${qaCampaignId}/scenes/active`);
    const linkedCount = (active1.body.tokens ?? []).filter((t) =>
      t.label.includes(QA_FULL)
    ).length;
    if (linkedCount !== 1) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/mestre/campanha/:id/mapa',
        viewport: 'notebook-1280x720',
        title: 'Token vinculado duplicado ou ausente',
        detail: `Tokens com rótulo [QA] Ficha Campanha: ${linkedCount}`,
      });
    }

    // Recarrega e confirma que o token não some nem duplica
    await masterPage.reload({ waitUntil: 'domcontentloaded' });
    await expect(
      masterPage.locator('[aria-label="Mapa Tático do Mestre"]')
    ).toBeVisible({ timeout: 20_000 });
    await masterPage.waitForTimeout(1800);
    await masterPage
      .locator('button[title="Gaveta de tokens: jogadores, NPCs, ocultar, travar e Trazer Grupo"]')
      .first()
      .click();
    await expect(
      masterPage.locator('[aria-label="Cenas e Tokens do Mapa"]')
    ).toBeVisible({ timeout: 10_000 });
    const tokensText = await masterPage
      .locator('[aria-label="Cenas e Tokens do Mapa"]')
      .innerText();
    const countMatch = /Tokens nesta cena \((\d+)\)/i.exec(tokensText);
    const tokenCountAfterReload = countMatch ? Number(countMatch[1]) : -1;
    if (tokenCountAfterReload !== 1) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/mestre/campanha/:id/mapa',
        viewport: 'notebook-1280x720',
        title: 'Token some ou duplica após recarregar o mapa',
        detail: `Tokens nesta cena após reload: ${tokenCountAfterReload} (esperado 1).`,
        screenshot: await shot(masterPage, 'notebook-1280x720', 'mapa-tokens-reload'),
      });
    }
    await shot(masterPage, 'notebook-1280x720', 'mapa-token-1x1');

    // Fecha a gaveta e seleciona o token no canvas (centro da câmera)
    await masterPage
      .locator('[aria-label="Cenas e Tokens do Mapa"] button[aria-label="Fechar painel"]')
      .click()
      .catch(async () => {
        await masterPage
          .locator('button[title="Gaveta de tokens: jogadores, NPCs, ocultar, travar e Trazer Grupo"]')
          .first()
          .click();
      });
    await masterPage.waitForTimeout(400);

    const canvas = masterPage
      .locator('[aria-label="Mapa Tático do Mestre"] canvas')
      .first();
    const box = await canvas.boundingBox();
    if (box) {
      await masterPage.mouse.click(
        box.x + box.width / 2,
        box.y + box.height / 2
      );
    }
    const controls = masterPage.locator('.epi-popover').filter({
      hasText: /células/,
    });
    let controlsVisible = true;
    try {
      await expect(controls.first()).toBeVisible({ timeout: 6000 });
    } catch {
      controlsVisible = false;
    }
    if (!controlsVisible) {
      record({
        severity: 'Medio',
        target: TARGET,
        route: '/mestre/campanha/:id/mapa',
        viewport: 'notebook-1280x720',
        title: 'Não foi possível selecionar o token pelo canvas (controles de tamanho)',
        detail: 'Clique no centro do canvas não abriu o popover com "células".',
      });
    } else {
      const sizeChecks: Array<{ label: string; size: number }> = [
        { label: '2×2', size: 2 },
        { label: '3×3', size: 3 },
        { label: '1×1', size: 1 },
      ];
      for (const check of sizeChecks) {
        await controls
          .getByRole('button', { name: check.label, exact: true })
          .click();
        await expect(controls).toContainText(`${check.label} células`);
        await masterPage.waitForTimeout(1800);
        const scene = await apiJson<{
          tokens: Array<{ label: string; size: number }>;
        }>(masterContext.request, 'GET', `/api/campaigns/${qaCampaignId}/scenes/active`);
        const tk = (scene.body.tokens ?? []).find((t) =>
          t.label.includes(QA_FULL)
        );
        if (!tk || Math.abs((tk?.size ?? 0) - check.size) > 0.001) {
          record({
            severity: 'Alto',
            target: TARGET,
            route: '/mestre/campanha/:id/mapa',
            viewport: 'notebook-1280x720',
            title: `Tamanho ${check.label} não persistiu no token`,
            detail: `API retornou size=${tk?.size ?? 'ausente'} (esperado ${check.size}).`,
          });
        }
        // Screenshot para inspeção visual das barras de Vida/Estresse
        await shot(
          masterPage,
          'notebook-1280x720',
          `mapa-token-${check.size}x${check.size}`
        );
      }
    }

    // Token livre + oculto (para testar filtro do jogador)
    const free = await apiJson<{ id?: string }>(
      masterContext.request,
      'POST',
      `/api/scenes/${sceneId}/tokens`,
      {
        kind: 'NPC',
        label: '[QA] Token Livre Oculto',
        x: 220,
        y: 220,
        size: 1,
        isHidden: true,
      }
    );
    if (free.status >= 400) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: `/api/scenes/:id/tokens`,
        viewport: 'notebook-1280x720',
        title: 'Falha ao criar token livre [QA]',
        detail: `HTTP ${free.status}`,
      });
    } else {
      hiddenTokenId = free.body.id ?? '';
      await masterPage.waitForTimeout(800);
      const scene = await apiJson<{
        tokens: Array<{ label: string; isHidden?: boolean }>;
      }>(masterContext.request, 'GET', `/api/campaigns/${qaCampaignId}/scenes/active`);
      const freeTokens = (scene.body.tokens ?? []).filter((t) =>
        t.label.includes('[QA] Token Livre Oculto')
      );
      if (freeTokens.length !== 1) {
        record({
          severity: 'Alto',
          target: TARGET,
          route: '/mestre/campanha/:id/mapa',
          viewport: 'notebook-1280x720',
          title: 'Token livre duplicado ou ausente',
          detail: `Tokens livres [QA]: ${freeTokens.length}`,
        });
      }
    }

    // Player recarrega: token oculto não pode aparecer na resposta nem na tela
    if (playerPage) {
      const playerLeak: Array<{ url: string; hasHidden: boolean }> = [];
      const handler = async (res: {
        url: () => string;
        headers: () => Record<string, string>;
        json: () => Promise<unknown>;
      }) => {
        const url = res.url();
        if (!url.includes('/scenes/active') && !url.includes('/evidence/board')) return;
        try {
          const body = await res.json();
          const text = JSON.stringify(body);
          if (
            text.includes('[QA] Token Livre Oculto') ||
            /"isHidden":true/.test(text)
          ) {
            playerLeak.push({ url, hasHidden: true });
          }
        } catch {
          // ignore
        }
      };
      playerPage.on('response', handler);
      await playerPage.setViewportSize({ width: 1280, height: 720 });
      await playerPage.reload({ waitUntil: 'domcontentloaded' });
      await playerPage.waitForTimeout(2500);
      await shot(playerPage, 'notebook-1280x720', 'jogador-mapa-token-oculto');
      playerPage.off('response', handler);
      if (playerLeak.length > 0) {
        record({
          severity: 'Critico',
          target: TARGET,
          route: '/api/campaigns/:id/scenes/active (jogador)',
          viewport: 'notebook-1280x720',
          title: 'Token oculto (isHidden:true) vazou para o jogador',
          detail: playerLeak.map((l) => l.url).join('; '),
        });
      }
    }

    audit.detach();
  });

  test('08 concorrência: Mestre + 2 jogadores convergem no mapa e nas evidências', async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    test.skip(!qaCampaignId || !campaignCharacterId || !sceneId, 'Campanha/cena [QA] ausente');
    const okB = await ensurePlayerB(browser);
    test.skip(!okB || !bPage || !bContext, 'Jogador B [QA] não pôde entrar');
    if (!aToken) aToken = await sessionTokenFrom(playerPage);
    test.skip(!aToken, 'Sessão do Jogador A ausente');

    const bag: NetBag = { http500: [], consoleErrors: [] };
    const offs = [
      watchNet(masterPage, 'Mestre', bag),
      watchNet(playerPage, 'Jogador A', bag),
      watchNet(bPage!, 'Jogador B', bag),
    ];
    const mapMaster = `${BASE_URL}/mestre/campanha/${qaCampaignId}/mapa`;
    const mapPlayer = `${BASE_URL}/campanha/${qaCampaignId}/mapa`;
    const evMaster = `${BASE_URL}/mestre/campanha/${qaCampaignId}/evidencias`;
    const evPlayer = `${BASE_URL}/campanha/${qaCampaignId}/evidencias`;
    const missingOn: string[] = [];
    const expectVisible = async (page: Page, label: string, title: string, timeout = 12_000) => {
      try {
        await expect(page.getByText(title).first()).toBeVisible({ timeout });
      } catch {
        missingOn.push(`${label}: ${title}`);
      }
    };

    // Entrada manual obrigatória: URL direta cai no seletor e exige escolha.
    const enterByPicker = async (
      page: Page,
      expectedName: string,
      target: 'map' | 'evidence'
    ) => {
      await page.goto(target === 'map' ? mapPlayer : evPlayer, {
        waitUntil: 'domcontentloaded',
      });
      await expect(page).toHaveURL(
        new RegExp(`/campanha/${qaCampaignId}/personagens`),
        { timeout: 20_000 }
      );
      await expect(page.getByText('Escolha seu Investigador').first()).toBeVisible({
        timeout: 20_000,
      });
      await page.waitForTimeout(700);
      await page
        .locator('[role="button"]')
        .filter({ hasText: expectedName })
        .first()
        .click();
      await expect(
        page.locator('[aria-label="Mapa Tático (Visualização)"]')
      ).toBeVisible({ timeout: 20_000 });
      if (target === 'evidence') {
        await page
          .getByRole('button', { name: 'Evidências', exact: true })
          .click();
        await expect(page).toHaveURL(
          new RegExp(`/campanha/${qaCampaignId}/evidencias`),
          { timeout: 20_000 }
        );
      }
      await page.waitForTimeout(1500);
    };

    // 1) Os três contextos no mesmo mapa, ao mesmo tempo
    await masterPage.setViewportSize({ width: 1280, height: 720 });
    await masterPage.goto(mapMaster, { waitUntil: 'domcontentloaded' });
    await masterPage.waitForTimeout(1500);
    await enterByPicker(playerPage, QA_FULL, 'map');
    await enterByPicker(bPage!, QA_B_FIRST, 'map');

    // 2) Tokens diferentes movidos ao mesmo tempo
    const mkToken = async (label: string, x: number, y: number): Promise<string> => {
      const r = await apiJson<{ id?: string }>(
        masterContext.request,
        'POST',
        `/api/scenes/${sceneId}/tokens`,
        { kind: 'NPC', label, x, y, size: 1 }
      );
      if (r.status >= 400) {
        record({
          severity: 'Alto',
          target: TARGET,
          route: `/api/scenes/:id/tokens`,
          viewport: 'notebook-1280x720',
          title: 'Falha ao criar token concorrente [QA]',
          detail: `POST => HTTP ${r.status}`,
        });
      }
      return r.body?.id ?? '';
    };
    const tokA = await mkToken('[QA] Conc Token A', 120, 120);
    const tokB = await mkToken('[QA] Conc Token B', 260, 120);
    const patchTok = (req: APIRequestContext, id: string, x: number, y: number) =>
      req.patch(`${BASE_URL}/api/scenes/${sceneId}/tokens/${id}`, { data: { x, y } });
    const [mvA, mvB] = await Promise.all([
      patchTok(masterContext.request, tokA, 130, 150),
      patchTok(masterContext.request, tokB, 270, 150),
    ]);
    if (mvA.status() >= 400 || mvB.status() >= 400) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: `/api/scenes/:id/tokens/:tokenId`,
        viewport: 'notebook-1280x720',
        title: 'Movimentos concorrentes de tokens diferentes falharam',
        detail: `A=${mvA.status()} B=${mvB.status()}`,
      });
    }

    // 3) Mesmo token movido em duas abas do Mestre ao mesmo tempo
    const tab2 = await masterContext.newPage();
    await tab2.goto(mapMaster, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
    await tab2.waitForTimeout(1200);
    const req2 = await playwrightRequest.newContext({
      baseURL: BASE_URL,
      storageState: await masterContext.storageState(),
    });
    const [same1, same2] = await Promise.all([
      patchTok(masterContext.request, tokA, 320, 310),
      patchTok(req2, tokA, 340, 330),
    ]);
    await req2.dispose();
    await tab2.close().catch(() => undefined);
    if (same1.status() >= 400 || same2.status() >= 400) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: `/api/scenes/:id/tokens/:tokenId`,
        viewport: 'notebook-1280x720',
        title: 'Mesmo token movido em duas abas gerou erro',
        detail: `aba1=${same1.status()} aba2=${same2.status()}`,
      });
    }
    await masterPage.waitForTimeout(1500);
    const sceneNow = await apiJson<{ tokens: Array<JsonRecord> }>(
      masterContext.request,
      'GET',
      `/api/campaigns/${qaCampaignId}/scenes/active`
    );
    const toks = sceneNow.body?.tokens ?? [];
    // O servidor sufixa labels NPC repetidos com um número ("... 1").
    const listA = toks.filter((t) => String(t.label ?? '').startsWith('[QA] Conc Token A'));
    const listB = toks.filter((t) => String(t.label ?? '').startsWith('[QA] Conc Token B'));
    const okPosA =
      listA.length === 1 &&
      ((listA[0].x === 320 && listA[0].y === 310) || (listA[0].x === 340 && listA[0].y === 330));
    const okPosB = listB.length === 1 && listB[0].x === 270 && listB[0].y === 150;
    if (!okPosA || !okPosB) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: `/api/scenes/:id/tokens`,
        viewport: 'notebook-1280x720',
        title: 'Estado de tokens não convergiu após edições concorrentes',
        detail: `A: n=${listA.length} pos=${listA.map((t) => `${t.x},${t.y}`).join('|')}; B: n=${listB.length} pos=${listB.map((t) => `${t.x},${t.y}`).join('|')}`,
        screenshot: await shot(masterPage, 'notebook-1280x720', 'concorrencia-mapa-tokens'),
      });
    }

    // 4) Quadro de Evidências: os três contextos ao mesmo tempo
    await apiJson(masterContext.request, 'PATCH', `/api/campaigns/${qaCampaignId}/evidence/settings`, {
      playersCanEditEvidenceBoard: true,
    });
    await masterPage.goto(evMaster, { waitUntil: 'domcontentloaded' });
    await enterByPicker(playerPage, QA_FULL, 'evidence');
    await enterByPicker(bPage!, QA_B_FIRST, 'evidence');
    await masterPage.waitForTimeout(2200);
    // Espera o SSE e a presença dos três contextos antes de criar notas, para não
    // perder o evento node-created entre a conexão e o snapshot inicial.
    for (const page of [masterPage, playerPage, bPage!]) {
      await expect(page.locator('[title*="(Mestre)"]').first()).toBeVisible({ timeout: 15_000 }).catch(() => undefined);
    }

    // 5) Notas de hipótese criadas ao mesmo tempo pelos dois jogadores
    const [noteA, noteB] = await Promise.all([
      apiSession<JsonRecord>(playerContext.request, 'POST', `/api/campaigns/${qaCampaignId}/evidence/nodes`, aToken, {
        kind: 'NOTE', title: '[QA] Nota Conc A', content: 'Hipótese concorrente A', x: 120, y: 140,
      }),
      apiSession<JsonRecord>(bContext!.request, 'POST', `/api/campaigns/${qaCampaignId}/evidence/nodes`, bToken, {
        kind: 'NOTE', title: '[QA] Nota Conc B', content: 'Hipótese concorrente B', x: 260, y: 200,
      }),
    ]);
    if (noteA.status >= 300 || noteB.status >= 300) {
      record({
        severity: 'Medio',
        target: TARGET,
        route: `/api/campaigns/:id/evidence/nodes`,
        viewport: 'notebook-1280x720',
        title: 'Jogadores não conseguiram criar notas simultâneas no quadro',
        detail: `A=${noteA.status} B=${noteB.status}`,
      });
    }
    const noteAId = noteA.body?.id ?? noteA.body?.node?.id ?? '';
    const noteBId = noteB.body?.id ?? noteB.body?.node?.id ?? '';
    await expectVisible(masterPage, 'Mestre', '[QA] Nota Conc A');
    await expectVisible(masterPage, 'Mestre', '[QA] Nota Conc B');
    await expectVisible(playerPage, 'Jogador A (outra nota)', '[QA] Nota Conc B');
    await expectVisible(playerPage, 'Jogador A (nota própria)', '[QA] Nota Conc A');
    await expectVisible(bPage!, 'Jogador B (outra nota)', '[QA] Nota Conc A');
    await expectVisible(bPage!, 'Jogador B (nota própria)', '[QA] Nota Conc B');
    await shot(masterPage, 'notebook-1280x720', 'concorrencia-evidencias');

    // 6) Notas editadas ao mesmo tempo (cada jogador na sua)
    const [edA, edB] = await Promise.all([
      noteAId
        ? apiSession<JsonRecord>(playerContext.request, 'PATCH', `/api/campaigns/${qaCampaignId}/evidence/nodes/${noteAId}`, aToken, { title: '[QA] Nota Conc A (editada)' })
        : Promise.resolve({ status: 0, body: undefined as any }),
      noteBId
        ? apiSession<JsonRecord>(bContext!.request, 'PATCH', `/api/campaigns/${qaCampaignId}/evidence/nodes/${noteBId}`, bToken, { title: '[QA] Nota Conc B (editada)' })
        : Promise.resolve({ status: 0, body: undefined as any }),
    ]);
    if (edA.status >= 400 || edB.status >= 400) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: `/api/campaigns/:id/evidence/nodes/:nodeId`,
        viewport: 'notebook-1280x720',
        title: 'Edições simultâneas de notas próprias falharam',
        detail: `A=${edA.status} B=${edB.status}`,
      });
    }
    await expectVisible(masterPage, 'Mestre', '[QA] Nota Conc A (editada)');
    await expectVisible(masterPage, 'Mestre', '[QA] Nota Conc B (editada)');
    await expectVisible(playerPage, 'Jogador A', '[QA] Nota Conc B (editada)');
    await expectVisible(bPage!, 'Jogador B', '[QA] Nota Conc A (editada)');
    if (missingOn.length > 0) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/campanha/:id/evidencias (tempo real)',
        viewport: 'notebook-1280x720',
        title: 'Estado não convergiu em tempo real no quadro de evidências',
        detail: `Não apareceu sem recarregar em 12s: ${missingOn.join('; ')}`,
        screenshot: await shot(masterPage, 'notebook-1280x720', 'concorrencia-evidencias-tempo-real'),
      });
    }

    // 7) Sem duplicatas e sem alterações apagadas no quadro
    const board = await apiJson<JsonRecord>(
      masterContext.request,
      'GET',
      `/api/campaigns/${qaCampaignId}/evidence/board`
    );
    const nodes: Array<JsonRecord> = board.body?.nodes ?? [];
    const concNodes = nodes.filter((n) => String(n.title ?? '').startsWith('[QA] Nota Conc'));
    const titlesOk =
      concNodes.filter((n) => n.title === '[QA] Nota Conc A (editada)').length === 1 &&
      concNodes.filter((n) => n.title === '[QA] Nota Conc B (editada)').length === 1 &&
      concNodes.length === 2;
    if (!titlesOk || (noteA.status >= 300 && noteB.status >= 300)) {
      if (noteA.status < 300 || noteB.status < 300) {
        record({
          severity: 'Alto',
          target: TARGET,
          route: `/api/campaigns/:id/evidence/board`,
          viewport: 'notebook-1280x720',
          title: 'Notas concorrentes duplicadas ou perdidas no quadro',
          detail: `Nós [QA] Nota Conc: ${concNodes.map((n) => n.title).join(' | ') || 'nenhum'}`,
        });
      }
    }

    // 8) Erros de console e HTTP 500 durante toda a concorrência
    for (const off of offs) off();
    if (bag.http500.length > 0) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/api/* (concorrência)',
        viewport: 'notebook-1280x720',
        title: 'HTTP 500 durante edições concorrentes',
        detail: bag.http500.slice(0, 6).join('; '),
      });
    }
    if (bag.consoleErrors.length > 0) {
      record({
        severity: 'Medio',
        target: TARGET,
        route: '/campanha/:id/evidencias (concorrência)',
        viewport: 'notebook-1280x720',
        title: 'Erro de console durante edições concorrentes',
        detail: bag.consoleErrors.slice(0, 5).join('; '),
      });
    }
  });

  test('09 IDOR: Jogador A não altera ficha, notas, evidências nem tokens alheios', async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    test.skip(
      !qaCampaignId || !sceneId || !globalCharacterId || !campaignCharacterId,
      'Campanha/personagens [QA] ausentes'
    );
    if (!aToken) aToken = await sessionTokenFrom(playerPage);
    test.skip(!aToken, 'Sessão do Jogador A ausente');
    const okB = await ensurePlayerB(browser);
    test.skip(!okB || !bContext || !bInstanceId, 'Jogador B [QA] não pôde entrar');

    const base = `/api/campaigns/${qaCampaignId}`;

    // Ficha global do Jogador B (dona: sessão de B)
    if (!bGlobalCharacterId) {
      const src = await apiJson<JsonRecord>(masterContext.request, 'GET', `/api/characters/${globalCharacterId}`);
      if (src.status === 200 && src.body) {
        bGlobalPayload = toCharacterPayload(src.body, QA_B_FIRST);
        const cg = await apiSession<JsonRecord>(bContext.request, 'POST', '/api/characters', bToken, bGlobalPayload);
        if (cg.status < 300 && cg.body?.id) bGlobalCharacterId = cg.body.id;
        else
          record({
            severity: 'Medio',
            target: TARGET,
            route: '/api/characters',
            viewport: 'notebook-1280x720',
            title: 'Não foi possível criar a ficha global do Jogador B para o teste de IDOR',
            detail: `POST /api/characters (sessão de B) => HTTP ${cg.status}`,
          });
      }
    }

    // Pré-condições: edição de notas liberada, nota de B, nota exclusiva e documento do Mestre
    await apiJson(masterContext.request, 'PATCH', `${base}/evidence/settings`, { playersCanEditEvidenceBoard: true });
    let bNoteId = '';
    const bn = await apiSession<JsonRecord>(bContext.request, 'POST', `${base}/evidence/nodes`, bToken, {
      kind: 'NOTE', title: '[QA] Nota do Jogador B', content: 'Nota de B', x: 420, y: 320,
    });
    if (bn.status < 300) bNoteId = bn.body?.id ?? bn.body?.node?.id ?? '';
    const gmPut = await apiJson(masterContext.request, 'PUT', `${base}/notes/gm`, { content: '[QA] Nota Secreta do Mestre' });
    let masterOnlyNodeId = '';
    const mn = await apiJson<JsonRecord>(masterContext.request, 'POST', `${base}/evidence/nodes`, {
      kind: 'NOTE', title: '[QA] Nota Exclusiva Mestre', content: 'segredo do mestre', x: 520, y: 420, isMasterOnly: true,
    });
    if (mn.status < 300) masterOnlyNodeId = mn.body?.id ?? mn.body?.node?.id ?? '';
    let docId = '';
    try {
      const up = await masterContext.request.post(`${BASE_URL}${base}/evidence/documents`, {
        multipart: {
          title: '[QA] Doc IDOR Mestre',
          textContent: 'documento do mestre',
          isRevealed: 'false',
          addToBoard: 'false',
        },
      });
      const ub = (await up.json().catch(() => ({}))) as JsonRecord;
      if (up.status() < 300 && ub?.document?.id) docId = ub.document.id;
      else
        record({
          severity: 'Medio',
          target: TARGET,
          route: `${base}/evidence/documents`,
          viewport: 'notebook-1280x720',
          title: 'Mestre não conseguiu criar documento [QA] para o teste de IDOR',
          detail: `POST multipart => HTTP ${up.status()} ${JSON.stringify(ub).slice(0, 140)}`,
        });
    } catch (err) {
      record({
        severity: 'Medio',
        target: TARGET,
        route: `${base}/evidence/documents`,
        viewport: 'notebook-1280x720',
        title: 'Erro ao criar documento [QA] para o teste de IDOR',
        detail: String(err).slice(0, 180),
      });
    }

    const getScene = async () =>
      (await apiJson<JsonRecord>(masterContext.request, 'GET', `${base}/scenes/active`)).body ?? {};
    const getBoard = async () =>
      (await apiJson<JsonRecord>(masterContext.request, 'GET', `${base}/evidence/board`)).body ?? {};
    const getGm = async () =>
      (await apiJson<JsonRecord>(masterContext.request, 'GET', `${base}/notes/gm`)).body ?? {};
    const getInst = async (id: string) =>
      (await apiJson<JsonRecord>(masterContext.request, 'GET', `${base}/characters/${id}`)).body ?? {};

    const sceneBefore = await getScene();
    const boardBefore = await getBoard();
    const gmBefore = await getGm();
    const instBefore = await getInst(bInstanceId);
    const globBBefore = bGlobalCharacterId
      ? (await apiJson<JsonRecord>(masterContext.request, 'GET', `/api/characters/${bGlobalCharacterId}`)).body ?? {}
      : null;
    const globQaBefore =
      (await apiJson<JsonRecord>(masterContext.request, 'GET', `/api/characters/${globalCharacterId}`)).body ?? {};
    const sceneTokens: Array<JsonRecord> = sceneBefore.tokens ?? [];
    const tokA = (sceneTokens.find((t) => String(t.label ?? '').includes(QA_FULL))?.id as string) ?? '';
    const hiddenTok = (sceneTokens.find((t) => String(t.label ?? '').includes('Token Livre Oculto'))?.id as string) ?? hiddenTokenId;
    const tBeforeA = sceneTokens.find((t) => t.id === tokA);

    // Payloads completos usados nas tentativas de escrita
    const srcQa = globQaBefore;
    const aCharPayload = toCharacterPayload(srcQa, QA_FIRST);
    const bGlobalAttack = bGlobalPayload
      ? { ...bGlobalPayload, identity: { ...((bGlobalPayload.identity as JsonRecord) ?? {}), firstName: '[QA] INVADIDO' } }
      : null;
    const instSnapshot = { ...instBefore };
    delete instSnapshot.id;
    delete instSnapshot.campaignId;
    delete instSnapshot.sourceCharacterId;
    delete instSnapshot.isNpc;
    delete instSnapshot.lastSavedAt;
    const instAttack = {
      ...instSnapshot,
      identity: { ...(instBefore.identity ?? {}), firstName: '[QA] INVADIDO' },
    };

    const attacks: Array<{ label: string; method: string; path: string; data?: unknown }> = [];
    if (bGlobalCharacterId && bGlobalAttack) {
      attacks.push({ label: 'editar ficha global do Jogador B', method: 'PUT', path: `/api/characters/${bGlobalCharacterId}`, data: bGlobalAttack });
      attacks.push({ label: 'excluir ficha global do Jogador B', method: 'DELETE', path: `/api/characters/${bGlobalCharacterId}` });
    }
    attacks.push(
      { label: 'editar ficha global [QA] de outro participante', method: 'PUT', path: `/api/characters/${globalCharacterId}`, data: aCharPayload },
      { label: 'excluir ficha global [QA] de outro participante', method: 'DELETE', path: `/api/characters/${globalCharacterId}` },
      { label: 'editar ficha da campanha do Jogador B', method: 'PUT', path: `${base}/characters/${bInstanceId}`, data: { snapshot: instAttack } },
      { label: 'excluir ficha da campanha do Jogador B', method: 'DELETE', path: `${base}/characters/${bInstanceId}` },
      { label: 'ler notas do Mestre', method: 'GET', path: `${base}/notes/gm` },
      { label: 'alterar notas do Mestre', method: 'PUT', path: `${base}/notes/gm`, data: { content: '[QA] INVADIDO' } },
      { label: 'alterar configurações do quadro', method: 'PATCH', path: `${base}/evidence/settings`, data: { playersCanEditEvidenceBoard: false } },
      { label: 'criar cartão de documento (não permitido a jogador)', method: 'POST', path: `${base}/evidence/nodes`, data: { kind: 'DOCUMENT', title: '[QA] Doc Forjado', documentId: docId || 'inexistente' } },
      { label: 'mover token vinculado ao próprio Jogador A (rota do Mestre)', method: 'PATCH', path: `/api/scenes/${sceneId}/tokens/${tokA || 'inexistente'}`, data: { x: 999, y: 999 } },
      { label: 'revelar token oculto do Mestre', method: 'PATCH', path: `/api/scenes/${sceneId}/tokens/${hiddenTok || 'inexistente'}`, data: { isHidden: false } },
      { label: 'excluir token do Mestre', method: 'DELETE', path: `/api/scenes/${sceneId}/tokens/${hiddenTok || 'inexistente'}` },
      { label: 'criar token no mapa', method: 'POST', path: `/api/scenes/${sceneId}/tokens`, data: { kind: 'NPC', label: '[QA] Token Forjado', x: 10, y: 10 } },
      { label: 'alterar cena do Mestre (fog/nome)', method: 'PATCH', path: `/api/scenes/${sceneId}`, data: { name: '[QA] INVADIDO' } },
      { label: 'alterar mapa da campanha', method: 'PUT', path: `${base}/map`, data: {} },
      { label: 'listar cenas do Mestre', method: 'GET', path: `${base}/scenes` }
    );
    if (masterOnlyNodeId) {
      attacks.push(
        { label: 'editar/ocultar nota exclusiva do Mestre', method: 'PATCH', path: `${base}/evidence/nodes/${masterOnlyNodeId}`, data: { title: '[QA] INVADIDO', isMasterOnly: false } },
        { label: 'excluir nota exclusiva do Mestre', method: 'DELETE', path: `${base}/evidence/nodes/${masterOnlyNodeId}` }
      );
    }
    if (docId) {
      attacks.push(
        { label: 'editar documento do Mestre', method: 'PATCH', path: `${base}/evidence/documents/${docId}`, data: { title: '[QA] INVADIDO', isRevealed: true } },
        { label: 'excluir documento do Mestre', method: 'DELETE', path: `${base}/evidence/documents/${docId}` }
      );
    }

    // Controle positivo: a sessão de A é válida e escreve no próprio espaço
    const selfNote = await apiSession<JsonRecord>(playerContext.request, 'PUT', `${base}/notes/me`, aToken, {
      content: '[QA] Anotação do Jogador A',
    });
    if (selfNote.status >= 400) {
      record({
        severity: 'Medio',
        target: TARGET,
        route: `${base}/notes/me`,
        viewport: 'notebook-1280x720',
        title: 'Controle positivo falhou: Jogador A não salva a própria anotação',
        detail: `PUT /notes/me => HTTP ${selfNote.status}`,
      });
    }

    const results: Array<{ label: string; method: string; path: string; status: number }> = [];
    for (const atk of attacks) {
      let status = -1;
      try {
        const res = await apiSession<JsonRecord>(playerContext.request, atk.method, atk.path, aToken, atk.data);
        status = res.status;
      } catch {
        status = -1;
      }
      results.push({ label: atk.label, method: atk.method, path: atk.path, status });
      if (status >= 200 && status < 400) {
        record({
          severity: 'Critico',
          target: TARGET,
          route: atk.path,
          viewport: 'notebook-1280x720',
          title: `IDOR: Jogador A executou ${atk.method} com sucesso (${atk.label})`,
          detail: `${atk.method} ${atk.path.replace(qaCampaignId, ':id')} com sessão do Jogador A => HTTP ${status}. Deveria ser 401/403.`,
        });
      } else if (status >= 500 || status === -1) {
        record({
          severity: 'Medio',
          target: TARGET,
          route: atk.path,
          viewport: 'notebook-1280x720',
          title: `IDOR: requisição do Jogador A devolveu HTTP ${status} (${atk.label})`,
          detail: `${atk.method} ${atk.path.replace(qaCampaignId, ':id')} => HTTP ${status} (esperado 401/403).`,
        });
      }
    }

    // Jogador A tentando editar/excluir nota de hipótese do Jogador B
    if (bNoteId) {
      const editB = await apiSession<JsonRecord>(playerContext.request, 'PATCH', `${base}/evidence/nodes/${bNoteId}`, aToken, {
        title: '[QA] Nota do Jogador B (editada por A)',
      });
      if (editB.status >= 200 && editB.status < 300) {
        record({
          severity: 'Medio',
          target: TARGET,
          route: `${base}/evidence/nodes/:nodeId`,
          viewport: 'notebook-1280x720',
          title: 'Jogador A edita nota de hipótese criada pelo Jogador B',
          detail: `PATCH /evidence/nodes/:nodeId (nota de B) com sessão de A => HTTP ${editB.status}. O servidor não verifica a autoria; qualquer jogador edita notas de jogador (quadro colaborativo).`,
        });
      }
      // Regra atual: qualquer jogador pode excluir cards/notas de jogadores.
      const delB = await apiSession<JsonRecord>(playerContext.request, 'DELETE', `${base}/evidence/nodes/${bNoteId}`, aToken);
      if (delB.status < 200 || delB.status >= 300) {
        record({
          severity: 'Alto',
          target: TARGET,
          route: `${base}/evidence/nodes/:nodeId`,
          viewport: 'notebook-1280x720',
          title: 'Jogador não conseguiu excluir nota criada por outro jogador',
          detail: `DELETE /evidence/nodes/:nodeId (nota de B) com sessão de A => HTTP ${delB.status} (esperado 200).`,
        });
      }
    }

    // Estado do banco depois das tentativas negadas
    const changed: string[] = [];
    const sceneAfter = await getScene();
    const boardAfter = await getBoard();
    const gmAfter = await getGm();
    const instAfter = await getInst(bInstanceId);
    const pickInst = (x: JsonRecord) =>
      JSON.stringify({ identity: x.identity, current: x.current, moneyBalance: x.moneyBalance, talents: (x.talents ?? []).map((t: JsonRecord) => t.name) });
    if (pickInst(instAfter) !== pickInst(instBefore)) changed.push('ficha da campanha do Jogador B');
    if (JSON.stringify(gmAfter?.content ?? '') !== JSON.stringify(gmBefore?.content ?? '')) changed.push('notas do Mestre');
    if (String(gmAfter?.content ?? '').includes('INVADIDO')) changed.push('notas do Mestre contêm INVADIDO');
    const nodesAfter: Array<JsonRecord> = boardAfter.nodes ?? [];
    const mNode = nodesAfter.find((n) => n.id === masterOnlyNodeId);
    if (masterOnlyNodeId && (!mNode || mNode.title !== '[QA] Nota Exclusiva Mestre' || mNode.isMasterOnly !== true)) {
      changed.push('nota exclusiva do Mestre');
    }
    if (nodesAfter.some((n) => /INVADIDO|Doc Forjado/.test(String(n.title ?? '')))) changed.push('cartão forjado no quadro');
    const docAfter = (boardAfter.documents ?? []).find((d: JsonRecord) => d.id === docId);
    if (docId && (!docAfter || docAfter.title !== '[QA] Doc IDOR Mestre' || docAfter.isRevealed === true)) {
      changed.push('documento do Mestre');
    }
    const toksAfter: Array<JsonRecord> = sceneAfter.tokens ?? [];
    if (toksAfter.length !== sceneTokens.length) changed.push('quantidade de tokens');
    const tAfterA = toksAfter.find((t) => t.id === tokA);
    if (tBeforeA && (!tAfterA || tAfterA.x !== tBeforeA.x || tAfterA.y !== tBeforeA.y)) changed.push('posição do token do Jogador A');
    const hAfter = toksAfter.find((t) => t.id === hiddenTok);
    if (hiddenTok && (!hAfter || hAfter.isHidden !== true)) changed.push('token oculto do Mestre');
    if (toksAfter.some((t) => t.label === '[QA] Token Forjado')) changed.push('token forjado no mapa');
    if (sceneAfter.name !== sceneBefore.name) changed.push('nome da cena');
    if (bGlobalCharacterId && globBBefore) {
      const gb = (await apiJson<JsonRecord>(masterContext.request, 'GET', `/api/characters/${bGlobalCharacterId}`)).body ?? {};
      if (JSON.stringify(gb.identity ?? {}) !== JSON.stringify(globBBefore.identity ?? {})) changed.push('identidade da ficha global do Jogador B');
      if ((gb.talents ?? []).length !== (globBBefore.talents ?? []).length) changed.push('dons da ficha global do Jogador B');
    }
    const gq = (await apiJson<JsonRecord>(masterContext.request, 'GET', `/api/characters/${globalCharacterId}`)).body ?? {};
    if (JSON.stringify(gq.identity ?? {}) !== JSON.stringify(globQaBefore.identity ?? {})) changed.push('ficha global [QA]');
    if (changed.length > 0) {
      record({
        severity: 'Critico',
        target: TARGET,
        route: '/api/* (IDOR)',
        viewport: 'notebook-1280x720',
        title: 'IDOR: estado do banco mudou após tentativas negadas',
        detail: `Alterado: ${changed.join('; ')}. Status: ${results.map((r) => `${r.method} ${r.label}=${r.status}`).join(' | ')}`,
      });
    }
    void gmPut;
  });

  test('10 resiliência: falha de rede no salvamento da ficha e no upload de documento', async () => {
    test.setTimeout(240_000);
    test.skip(!qaCampaignId || !campaignCharacterId, 'Campanha [QA] ausente');
    const base = `/api/campaigns/${qaCampaignId}`;
    const getInst = async () =>
      (await apiJson<JsonRecord>(masterContext.request, 'GET', `${base}/characters/${campaignCharacterId}`)).body ?? {};

    // ---------- 1) Queda de rede no meio do salvamento da ficha (Jogador A) ----------
    await playerPage.setViewportSize({ width: 1280, height: 720 });
    await playerPage.goto(`${BASE_URL}/campanha/${qaCampaignId}/mapa`, { waitUntil: 'domcontentloaded' });
    await expect(playerPage.getByText('Escolha seu Investigador').first()).toBeVisible({ timeout: 20_000 });
    await playerPage.waitForTimeout(700);
    await playerPage
      .locator('[role="button"]')
      .filter({ hasText: QA_FULL })
      .first()
      .click();
    await expect(playerPage.locator('[aria-label="Mapa Tático (Visualização)"]')).toBeVisible({ timeout: 20_000 });
    await playerPage.waitForTimeout(1800);
    const instBefore = await getInst();
    const stressBefore = Number(instBefore?.current?.stress ?? 0);
    const sanityBefore = Number(instBefore?.current?.sanity ?? 0);

    const dockBtn = playerPage
      .locator('[aria-label="Menu rápido do jogador"] button')
      .filter({ hasText: 'Dossiê / Ficha' })
      .first();
    await dockBtn.click();
    await expect(playerPage.locator('[aria-label="Livro de campo do investigador"]')).toBeVisible({ timeout: 10_000 });
    await playerPage.waitForTimeout(500);

    const instUrl = `${base}/characters/${campaignCharacterId}`;
    const putPattern = `**/api/campaigns/${qaCampaignId}/characters/${campaignCharacterId}`;
    let aborted = 0;
    const abortPut = async (route: Route) => {
      if (route.request().method() === 'PUT') {
        aborted += 1;
        await route.abort('failed');
      } else {
        await route.continue();
      }
    };
    await playerPage.route(putPattern, abortPut);

    const stressSlider = playerPage.locator('[role="slider"][aria-label="Estresse"]').first();
    const stressUi = async () => Number((await stressSlider.getAttribute('aria-valuenow')) ?? 'NaN');
    const incBtn = playerPage.getByRole('button', { name: 'Aumentar Estresse' }).first();
    await incBtn.click();

    const errToast = playerPage.getByText(/Não foi possível salvar/).first();
    let toastShown = true;
    try {
      await expect(errToast).toBeVisible({ timeout: 8000 });
    } catch {
      toastShown = false;
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/campanha/:id/mapa (salvar ficha)',
        viewport: 'notebook-1280x720',
        title: 'Falha de rede no salvamento da ficha não mostra feedback de erro',
        detail: 'Nenhum aviso "Não foi possível salvar" apareceu em 8s após abortar o PUT da ficha.',
        screenshot: await shot(playerPage, 'notebook-1280x720', 'resiliencia-ficha-sem-feedback'),
      });
    }
    if (toastShown) {
      const toastText = (await errToast.innerText().catch(() => '')) || '';
      if (/Failed to fetch|NetworkError|Load failed/i.test(toastText)) {
        record({
          severity: 'Baixo',
          target: TARGET,
          route: '/campanha/:id/mapa (salvar ficha)',
          viewport: 'notebook-1280x720',
          title: 'Aviso de falha de rede no salvamento usa mensagem técnica em inglês',
          detail: `Texto exibido: "${toastText.slice(0, 120)}".`,
        });
      }
    }
    await playerPage.waitForTimeout(400);
    const busyCount = await playerPage.locator('[aria-busy="true"]').count();
    if (busyCount > 0) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/campanha/:id/mapa (salvar ficha)',
        viewport: 'notebook-1280x720',
        title: 'Salvamento da ficha fica em estado de carregamento após erro de rede',
        detail: `${busyCount} elemento(s) com aria-busy=true permanecem na tela.`,
      });
    }
    const stressUiAfterFail = await stressUi().catch(() => NaN);
    const instAfterFail = await getInst();
    if (aborted < 1) {
      record({
        severity: 'Medio',
        target: TARGET,
        route: '/campanha/:id/mapa (salvar ficha)',
        viewport: 'notebook-1280x720',
        title: 'Autosave da ficha não tentou enviar após alteração no diário',
        detail: 'O PUT da ficha não foi interceptado em 8s.',
      });
    }
    if (Number.isFinite(stressUiAfterFail) && stressUiAfterFail !== stressBefore + 1) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/campanha/:id/mapa (salvar ficha)',
        viewport: 'notebook-1280x720',
        title: 'Estado local da ficha foi corrompido após falha de rede',
        detail: `Estresse na tela=${stressUiAfterFail}; esperado ${stressBefore + 1} (antes ${stressBefore}).`,
      });
    }
    if (Number(instAfterFail?.current?.stress ?? NaN) !== stressBefore) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: `${instUrl.replace(qaCampaignId, ':id')}`,
        viewport: 'notebook-1280x720',
        title: 'Servidor alterou a ficha mesmo com o PUT abortado',
        detail: `stress no servidor=${instAfterFail?.current?.stress}; antes=${stressBefore}.`,
      });
    }
    await shot(playerPage, 'notebook-1280x720', 'resiliencia-ficha-erro-rede');

    // Reconecta e tenta de novo
    await playerPage.unroute(putPattern, abortPut);
    const putOk = playerPage
      .waitForResponse(
        (r) => r.url().includes(`/api/campaigns/${qaCampaignId}/characters/${campaignCharacterId}`) && r.request().method() === 'PUT' && r.status() < 400,
        { timeout: 12_000 }
      )
      .catch(() => null);
    await incBtn.click();
    const retryRes = await putOk;
    if (!retryRes) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/campanha/:id/mapa (salvar ficha)',
        viewport: 'notebook-1280x720',
        title: 'Não foi possível salvar a ficha novamente após a rede voltar',
        detail: 'Nenhum PUT com sucesso em 12s após nova alteração.',
      });
    }
    await playerPage.waitForTimeout(700);
    const instAfterRetry = await getInst();
    if (Number(instAfterRetry?.current?.stress ?? NaN) !== stressBefore + 2) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/campanha/:id/mapa (salvar ficha)',
        viewport: 'notebook-1280x720',
        title: 'Alterações da ficha não foram persistidas por completo após reconectar',
        detail: `stress no servidor=${instAfterRetry?.current?.stress}; esperado ${stressBefore + 2}.`,
      });
    }
    const chars = await apiJson<Array<JsonRecord>>(masterContext.request, 'GET', `${base}/characters`);
    const qaInstances = (chars.body ?? []).filter((c) => String(c.identity?.firstName ?? '').startsWith('[QA]'));
    if (qaInstances.length > 2) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/api/campaigns/:id/characters',
        viewport: 'notebook-1280x720',
        title: 'Nova tentativa de salvamento duplicou a ficha na campanha',
        detail: `Instâncias [QA] na campanha: ${qaInstances.length} (esperado 2).`,
      });
    }
    await playerPage.getByRole('button', { name: 'Fechar livro' }).click().catch(() => undefined);
    await playerPage.waitForTimeout(500);
    void sanityBefore;

    // ---------- 2) Queda de rede no meio do upload de imagem (Mestre) ----------
    await masterPage.setViewportSize({ width: 1280, height: 720 });
    await masterPage.goto(`${BASE_URL}/mestre/campanha/${qaCampaignId}/evidencias`, { waitUntil: 'domcontentloaded' });
    await masterPage.waitForTimeout(2000);
    await masterPage.getByRole('button', { name: /\+ Subir Documento/ }).first().click();
    const form = masterPage.locator('form').filter({ hasText: 'Título *' }).first();
    await expect(form).toBeVisible({ timeout: 8000 });
    await form.getByPlaceholder('Ex.: Recorte de jornal: O Farol').fill('[QA] Doc Resiliência');
    await form.locator('input[type="file"]').setInputFiles({
      name: 'qa-resiliencia.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
        'base64'
      ),
    });
    const upPattern = `**/api/campaigns/${qaCampaignId}/evidence/documents`;
    let abortedUp = 0;
    const abortUp = async (route: Route) => {
      if (route.request().method() === 'POST') {
        abortedUp += 1;
        await route.abort('failed');
      } else {
        await route.continue();
      }
    };
    await masterPage.route(upPattern, abortUp);
    const submit = form.locator('button[type="submit"]');
    await submit.click();

    const formErr = form.locator('p.text-rose-200').first();
    let upErrShown = true;
    try {
      await expect(formErr).toBeVisible({ timeout: 8000 });
    } catch {
      upErrShown = false;
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/mestre/campanha/:id/evidencias (upload)',
        viewport: 'notebook-1280x720',
        title: 'Falha de rede no upload de documento não mostra feedback de erro',
        detail: 'Nenhuma mensagem de erro apareceu no formulário em 8s após abortar o POST.',
        screenshot: await shot(masterPage, 'notebook-1280x720', 'resiliencia-upload-sem-feedback'),
      });
    }
    if (upErrShown) {
      const errText = (await formErr.innerText().catch(() => '')) || '';
      if (/Failed to fetch|NetworkError|Load failed/i.test(errText)) {
        record({
          severity: 'Medio',
          target: TARGET,
          route: '/mestre/campanha/:id/evidencias (upload)',
          viewport: 'notebook-1280x720',
          title: 'Erro de rede no upload exibe mensagem técnica em inglês',
          detail: `Texto exibido: "${errText.slice(0, 120)}".`,
        });
      }
    }
    let stuck = false;
    try {
      await expect(submit).toBeEnabled({ timeout: 5000 });
    } catch {
      stuck = true;
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/mestre/campanha/:id/evidencias (upload)',
        viewport: 'notebook-1280x720',
        title: 'Upload fica travado em carregamento após erro de rede',
        detail: 'Botão "Subir Documento" permanece desabilitado após a falha.',
        screenshot: await shot(masterPage, 'notebook-1280x720', 'resiliencia-upload-travado'),
      });
    }
    const titleValue = await form.getByPlaceholder('Ex.: Recorte de jornal: O Farol').inputValue().catch(() => '');
    if (titleValue !== '[QA] Doc Resiliência') {
      record({
        severity: 'Medio',
        target: TARGET,
        route: '/mestre/campanha/:id/evidencias (upload)',
        viewport: 'notebook-1280x720',
        title: 'Formulário de upload perde o título após falha de rede',
        detail: `Valor restante: "${titleValue}".`,
      });
    }
    const boardDuring = await apiJson<JsonRecord>(masterContext.request, 'GET', `${base}/evidence/board`);
    const docsDuring = ((boardDuring.body?.documents ?? []) as Array<JsonRecord>).filter((d) => d.title === '[QA] Doc Resiliência');
    if (docsDuring.length !== 0) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: `${base}/evidence/documents`,
        viewport: 'notebook-1280x720',
        title: 'Documento foi criado mesmo com o upload abortado',
        detail: `Documentos [QA] Doc Resiliência no servidor: ${docsDuring.length}.`,
      });
    }
    await shot(masterPage, 'notebook-1280x720', 'resiliencia-upload-erro-rede');
    if (abortedUp < 1) {
      record({
        severity: 'Medio',
        target: TARGET,
        route: '/mestre/campanha/:id/evidencias (upload)',
        viewport: 'notebook-1280x720',
        title: 'POST de upload não foi disparado ao enviar o formulário',
        detail: 'Nenhuma requisição de upload interceptada.',
      });
    }

    // Reconecta e reenvia
    await masterPage.unroute(upPattern, abortUp);
    if (!stuck) {
      await submit.click();
      let closed = true;
      try {
        await expect(form).toBeHidden({ timeout: 20_000 });
      } catch {
        closed = false;
        record({
          severity: 'Alto',
          target: TARGET,
          route: '/mestre/campanha/:id/evidencias (upload)',
          viewport: 'notebook-1280x720',
          title: 'Upload não conclui após a rede voltar',
          detail: 'O formulário de upload não fechou em 20s após nova tentativa.',
          screenshot: await shot(masterPage, 'notebook-1280x720', 'resiliencia-upload-retry-falhou'),
        });
      }
      if (closed) {
        await masterPage.waitForTimeout(1500);
        const boardAfter = await apiJson<JsonRecord>(masterContext.request, 'GET', `${base}/evidence/board`);
        const docsAfter = ((boardAfter.body?.documents ?? []) as Array<JsonRecord>).filter((d) => d.title === '[QA] Doc Resiliência');
        const nodesAfter = ((boardAfter.body?.nodes ?? []) as Array<JsonRecord>).filter((n) => n.title === '[QA] Doc Resiliência');
        if (docsAfter.length !== 1 || nodesAfter.length > 1) {
          record({
            severity: 'Alto',
            target: TARGET,
            route: `${base}/evidence/documents`,
            viewport: 'notebook-1280x720',
            title: 'Documento ausente ou duplicado após nova tentativa de upload',
            detail: `Documentos com o título: ${docsAfter.length} (esperado 1); cartões no quadro: ${nodesAfter.length} (esperado 1).`,
          });
        }
        const shown = await masterPage.getByText('[QA] Doc Resiliência').first().isVisible().catch(() => false);
        if (!shown) {
          record({
            severity: 'Medio',
            target: TARGET,
            route: '/mestre/campanha/:id/evidencias',
            viewport: 'notebook-1280x720',
            title: 'Documento enviado após reconexão não aparece no quadro',
            detail: 'O título "[QA] Doc Resiliência" não está visível na tela 1,5s após o envio.',
            screenshot: await shot(masterPage, 'notebook-1280x720', 'resiliencia-upload-ok'),
          });
        } else {
          await shot(masterPage, 'notebook-1280x720', 'resiliencia-upload-ok');
        }
      }
    }
  });

  test('11 regras: Estresse/Pânico, Dons sem rolagem, nodos iniciais e Vida 0', async () => {
    test.setTimeout(300_000);
    test.skip(!globalCharacterId || !campaignCharacterId || !qaCampaignId, 'Personagens [QA] ausentes');
    if (!aToken) aToken = await sessionTokenFrom(playerPage);
    const BASE_R = `/api/campaigns/${qaCampaignId}`;

    // ---------- A) Estresse acima do máximo + Sobrecarga/Pânico (ficha do Mestre) ----------
    await masterPage.setViewportSize({ width: 1280, height: 720 });
    await masterPage.goto(`${BASE_URL}/personagem`, { waitUntil: 'domcontentloaded' });
    const card = masterPage
      .locator('[role="button"]')
      .filter({ hasText: QA_FULL })
      .filter({ hasNotText: 'Rascunho' })
      .first();
    await expect(card).toBeVisible({ timeout: 15_000 });
    await card.click();
    await expect(masterPage.getByText('Ficha de Mesa').first()).toBeVisible({ timeout: 15_000 });
    await masterPage.waitForTimeout(700);

    const slider = (label: string) =>
      masterPage.locator(`[role="slider"][aria-label="${label}"]`).first();
    const valNow = async (label: string) => Number((await slider(label).getAttribute('aria-valuenow')) ?? 'NaN');
    const valMax = async (label: string) => Number((await slider(label).getAttribute('aria-valuemax')) ?? 'NaN');
    const getChar = async () =>
      (await apiJson<JsonRecord>(masterContext.request, 'GET', `/api/characters/${globalCharacterId}`)).body ?? {};
    const clickReset = async () => {
      await masterPage.getByRole('button', { name: 'Resetar' }).first().click();
      await masterPage.waitForTimeout(350);
    };

    await clickReset();
    const maxStress = await valMax('Estresse');
    if (maxStress !== 6) {
      record({
        severity: 'Medio',
        target: TARGET,
        route: '/personagem/:id (Ficha de Mesa)',
        viewport: 'notebook-1280x720',
        title: 'Limite de Estresse diferente de 6',
        detail: `aria-valuemax do medidor de Estresse = ${maxStress} (esperado 6).`,
      });
    }
    await masterPage
      .locator(`button[aria-label="Definir Estresse para ${maxStress} de ${maxStress}"]`)
      .first()
      .click();
    await masterPage.waitForTimeout(250);
    const stressFull = await valNow('Estresse');
    await masterPage.getByRole('button', { name: 'Aumentar Estresse' }).first().isDisabled().then((dis) => {
      if (!dis) {
        record({
          severity: 'Medio',
          target: TARGET,
          route: '/personagem/:id (Ficha de Mesa)',
          viewport: 'notebook-1280x720',
          title: 'Botão "Aumentar Estresse" ativo no limite máximo',
          detail: `Estresse=${stressFull}/${maxStress} e o botão de aumentar continua habilitado.`,
        });
      }
    });
    await slider('Estresse').focus();
    await masterPage.keyboard.press('ArrowRight');
    await masterPage.waitForTimeout(200);
    const stressAfterKey = await valNow('Estresse');
    if (stressAfterKey !== maxStress) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/personagem/:id (Ficha de Mesa)',
        viewport: 'notebook-1280x720',
        title: 'Medidor de Estresse passa do máximo pelo teclado',
        detail: `Estresse ${stressFull} → ${stressAfterKey} com ArrowRight (máximo ${maxStress}).`,
      });
    }

    // Ficha resumida: Dons/Especialidades nao tem botao de rolagem nem Invocar.
    const fichaInvoke = await masterPage.getByRole('button', { name: /Invocar/i }).count();
    if (fichaInvoke > 0) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/personagem/:id (Ficha de Mesa)',
        viewport: 'notebook-1280x720',
        title: 'Dom ainda tem gatilho de rolagem na ficha',
        detail: `Encontrados ${fichaInvoke} botoes "Invocar" na Ficha de Mesa.`,
      });
    }
    const domRow = masterPage
      .locator('[data-qa^="ficha-talent-"]')
      .filter({ hasText: QA_DOM_NAME })
      .first();
    if ((await domRow.count()) === 0 || !(await domRow.isVisible().catch(() => false))) {
      record({
        severity: 'Medio',
        target: TARGET,
        route: '/personagem/:id (Ficha de Mesa)',
        viewport: 'notebook-1280x720',
        title: 'Dom [QA] resumido ausente na ficha',
        detail: 'A linha resumida com data-qa="ficha-talent-*" nao apareceu na aba Ficha.',
      });
    }
    await masterPage.getByRole('button', { name: 'Fechar aviso de sobrecarga' }).click().catch(() => undefined);

    // ---------- B) Vida em 0 (Crítico / Quebrado) sem negativos e sem quebra de layout ----------
    await clickReset();
    const maxHealth = await valMax('Vida Atual');
    const decHealth = masterPage.getByRole('button', { name: 'Diminuir Vida' }).first();
    for (let i = 0; i < maxHealth + 3; i += 1) {
      const cur = await valNow('Vida Atual');
      if (cur <= 0 || (await decHealth.isDisabled())) break;
      await decHealth.click();
      await masterPage.waitForTimeout(130);
    }
    const healthZero = await valNow('Vida Atual');
    const decDisabledAtZero = await decHealth.isDisabled();
    if (healthZero !== 0) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/personagem/:id (Ficha de Mesa)',
        viewport: 'notebook-1280x720',
        title: 'Vida não chega a 0 pelo botão Diminuir Vida',
        detail: `Vida=${healthZero} após ${maxHealth + 3} cliques (máximo ${maxHealth}).`,
      });
    }
    const criticalShown = (await masterPage.getByText(/À Beira da Morte|Crítico \/ Quebrado/).first().isVisible().catch(() => false));
    if (!criticalShown) {
      record({
        severity: 'Medio',
        target: TARGET,
        route: '/personagem/:id (Ficha de Mesa)',
        viewport: 'notebook-1280x720',
        title: 'Estado crítico de Vida (Quebrado) não é exibido com Vida 0',
        detail: 'Nenhum texto "À Beira da Morte" ou "Crítico / Quebrado" visível.',
      });
    }
    if (!decDisabledAtZero) {
      await decHealth.click();
      await masterPage.waitForTimeout(150);
      if ((await valNow('Vida Atual')) < 0) {
        record({
          severity: 'Alto',
          target: TARGET,
          route: '/personagem/:id (Ficha de Mesa)',
          viewport: 'notebook-1280x720',
          title: 'Vida aceita valor negativo pela interface',
          detail: `Vida=${await valNow('Vida Atual')} após clicar em Diminuir Vida com Vida 0.`,
        });
      } else if (!decDisabledAtZero) {
        record({
          severity: 'Baixo',
          target: TARGET,
          route: '/personagem/:id (Ficha de Mesa)',
          viewport: 'notebook-1280x720',
          title: 'Botão "Diminuir Vida" não fica desabilitado com Vida 0',
          detail: 'O clique em Vida 0 não altera o valor, mas o botão continua habilitado.',
        });
      }
    }
    await slider('Vida Atual').focus();
    await masterPage.keyboard.press('ArrowLeft');
    await masterPage.waitForTimeout(200);
    if ((await valNow('Vida Atual')) < 0) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/personagem/:id (Ficha de Mesa)',
        viewport: 'notebook-1280x720',
        title: 'Vida fica negativa pelo teclado',
        detail: `ArrowLeft em Vida 0 => ${await valNow('Vida Atual')}.`,
      });
    }
    await masterPage.waitForTimeout(1800);
    const persistedZero = await getChar();
    if (Number(persistedZero?.current?.health) !== 0) {
      record({
        severity: 'Medio',
        target: TARGET,
        route: '/api/characters/:id',
        viewport: 'notebook-1280x720',
        title: 'Vida 0 (Crítico / Quebrado) não persistiu na ficha',
        detail: `Servidor: health=${persistedZero?.current?.health} (esperado 0).`,
      });
    }
    const layoutAt = async (vpName: string, viewport: { width: number; height: number }) => {
      await masterPage.setViewportSize(viewport);
      await masterPage.waitForTimeout(500);
      const info = await masterPage.evaluate(() => ({
        sw: document.documentElement.scrollWidth,
        iw: window.innerWidth,
      }));
      const box = await masterPage.locator('[role="group"][aria-label="Vida Atual"]').first().boundingBox();
      const badBox = !box || box.x < -1 || box.x + box.width > viewport.width + 1;
      if (info.sw > info.iw + 1 || badBox) {
        record({
          severity: 'Medio',
          target: TARGET,
          route: '/personagem/:id (Ficha de Mesa, Vida 0)',
          viewport: vpName,
          title: 'Quebra de layout com Vida 0 (Crítico / Quebrado)',
          detail: `scrollWidth=${info.sw} innerWidth=${info.iw}; card Vida=${box ? `${Math.round(box.x)},${Math.round(box.width)}` : 'ausente'}.`,
          screenshot: await shot(masterPage, vpName, 'regras-vida-zero-quebra'),
        });
      } else {
        await shot(masterPage, vpName, 'regras-vida-zero');
      }
    };
    await layoutAt('notebook-1280x720', { width: 1280, height: 720 });
    await layoutAt('mobile-375x812', { width: 375, height: 812 });
    await masterPage.setViewportSize({ width: 1280, height: 720 });

    // Sonda de API: Vida negativa na instância da campanha
    const curInst = (await apiJson<JsonRecord>(masterContext.request, 'GET', `${BASE_R}/characters/${campaignCharacterId}`)).body ?? {};
    const snap = { ...curInst } as JsonRecord;
    delete snap.id;
    delete snap.campaignId;
    delete snap.sourceCharacterId;
    delete snap.isNpc;
    delete snap.lastSavedAt;
    const negPut = await apiJson<JsonRecord>(masterContext.request, 'PUT', `${BASE_R}/characters/${campaignCharacterId}`, {
      snapshot: { ...snap, current: { ...(curInst.current ?? {}), health: -5 } },
    });
    if (negPut.status < 300) {
      const after = (await apiJson<JsonRecord>(masterContext.request, 'GET', `${BASE_R}/characters/${campaignCharacterId}`)).body ?? {};
      const h = Number(after?.current?.health);
      if (Number.isFinite(h) && h < 0) {
        record({
          severity: 'Medio',
          target: TARGET,
          route: `/api/campaigns/:id/characters/:instanceId`,
          viewport: 'notebook-1280x720',
          title: 'API aceita Vida negativa sem validação',
          detail: `PUT snapshot com current.health=-5 => HTTP ${negPut.status}; valor gravado: ${h}. A interface bloqueia, mas o backend não limita a 0.`,
        });
      }
    }
    await apiJson(masterContext.request, 'PUT', `${BASE_R}/characters/${campaignCharacterId}`, { snapshot: snap });

    // ---------- C) Dons sem rolagem, nodos iniciais idempotentes e permissao do Mestre ----------
    // C1) Arvore do personagem [QA]: nodos iniciais automaticos ligados ao ID do talento
    const getTree = async (req: APIRequestContext, charId: string) =>
      apiJson<JsonRecord>(req, 'GET', `/api/characters/${charId}/skill-tree`);
    const readTree = async (req: APIRequestContext) => {
      const res = await getTree(req, globalCharacterId);
      const nodes = Array.isArray(res.body?.nodes) ? (res.body.nodes as JsonRecord[]) : [];
      const edges = Array.isArray(res.body?.edges) ? (res.body.edges as JsonRecord[]) : [];
      return { status: res.status, nodes, edges };
    };
    const charRes = await apiJson<JsonRecord>(
      masterContext.request,
      'GET',
      `/api/characters/${globalCharacterId}`
    );
    const talents = Array.isArray(charRes.body?.talents)
      ? (charRes.body.talents as JsonRecord[])
      : [];
    const qaDom = talents.find((t) => String(t.name ?? '').includes(QA_DOM_NAME)) || talents[0];
    if (!qaDom) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/api/characters/:id/skill-tree',
        viewport: 'n/a',
        title: 'Personagem [QA] sem Dom/Especialidade para gerar nodo inicial',
        detail: 'Nenhum talento retornado por GET /api/characters/:id.',
      });
      return;
    }
    const treeA = await readTree(masterContext.request);
    const seeds = treeA.nodes.filter(
      (n) => n.characterId === globalCharacterId && Boolean(n.sourceTalentId)
    );
    const domSeed = seeds.find((n) => n.sourceTalentId === qaDom.catalogId) || seeds[0];
    if (treeA.status !== 200) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/api/characters/:id/skill-tree',
        viewport: 'n/a',
        title: 'Arvore de habilidades do personagem [QA] nao carregou',
        detail: `GET skill-tree => HTTP ${treeA.status}.`,
      });
    }
    if (!domSeed) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/api/characters/:id/skill-tree',
        viewport: 'n/a',
        title: 'Nodo inicial do Dom/Especialidade nao foi criado automaticamente',
        detail: `Nenhum nodo com characterId=${globalCharacterId} e sourceTalentId encontrado (${seeds.length} seeds).`,
      });
    }
    if (seeds.length < talents.length) {
      record({
        severity: 'Medio',
        target: TARGET,
        route: '/api/characters/:id/skill-tree',
        viewport: 'n/a',
        title: 'Nem todo Dom/Especialidade virou nodo inicial',
        detail: `Talentos=${talents.length}; nodos iniciais=${seeds.length}.`,
      });
    }
    // Idempotencia: reabrir a arvore e salvar a ficha de novo nao pode duplicar nodos
    await readTree(masterContext.request);
    const treeB = await readTree(masterContext.request);
    const seedKeyCounts = new Map<string, number>();
    for (const n of treeB.nodes.filter((x) => x.characterId === globalCharacterId)) {
      const key = String(n.sourceTalentId ?? '');
      seedKeyCounts.set(key, (seedKeyCounts.get(key) ?? 0) + 1);
    }
    const duplicated = [...seedKeyCounts.entries()].filter(([, c]) => c > 1);
    if (duplicated.length > 0) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/api/characters/:id/skill-tree',
        viewport: 'n/a',
        title: 'Nodos iniciais duplicados na Arvore de Habilidades',
        detail: duplicated.map(([k, c]) => `${k} x${c}`).join('; '),
      });
    }
    const snapPut = await apiJson<JsonRecord>(
      masterContext.request,
      'PATCH',
      `/api/characters/${globalCharacterId}`,
      charRes.body
    );
    if (snapPut.status >= 400) {
      record({
        severity: 'Medio',
        target: TARGET,
        route: '/api/characters/:id',
        viewport: 'n/a',
        title: 'Salvar a ficha novamente falhou durante o teste de idempotencia',
        detail: `PATCH /api/characters/:id => HTTP ${snapPut.status}.`,
      });
    }
    const treeC = await readTree(masterContext.request);
    const countByKeyAfter = new Map<string, number>();
    for (const n of treeC.nodes.filter((x) => x.characterId === globalCharacterId)) {
      const key = String(n.sourceTalentId ?? '');
      countByKeyAfter.set(key, (countByKeyAfter.get(key) ?? 0) + 1);
    }
    const grew = [...countByKeyAfter.entries()].filter(
      ([k, c]) => c > (seedKeyCounts.get(k) ?? 1)
    );
    if (grew.length > 0) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/api/characters/:id/skill-tree',
        viewport: 'n/a',
        title: 'Salvar a ficha duplicou nodos iniciais',
        detail: grew.map(([k, c]) => `${k} passou a x${c}`).join('; '),
      });
    }

    // C2) Somente o Mestre cria/edita/remove: Jogador recebe 401/403
    const childTitle = `[QA] Evolucao ${Date.now().toString().slice(-5)}`;
    const childPayload: JsonRecord = {
      characterId: globalCharacterId,
      branch: domSeed?.branch ?? 'dons',
      title: childTitle,
      description: 'Evolucao de QA criada pelo Mestre.',
      icon: domSeed?.icon ?? 'star',
      maxRank: 1,
      defaultCost: 1,
      posX: Number(domSeed?.posX ?? 0) + 280,
      posY: Number(domSeed?.posY ?? 0) + 60,
      isStarter: false,
      isHidden: false,
      rankDescriptions: [],
    };
    const playerCreate = await apiJson<JsonRecord>(
      playerContext!.request,
      'POST',
      '/api/master/skill-tree/nodes',
      childPayload
    );
    if (playerCreate.status < 400) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/api/master/skill-tree/nodes',
        viewport: 'n/a',
        title: 'Jogador conseguiu criar nodo na Arvore de Habilidades',
        detail: `POST como Jogador => HTTP ${playerCreate.status} (esperado 401/403).`,
      });
      const rogueId = String((playerCreate.body?.node as JsonRecord | undefined)?.id ?? '');
      if (rogueId) {
        await apiJson(masterContext.request, 'DELETE', `/api/master/skill-tree/nodes/${rogueId}`);
      }
    }
    const masterCreate = await apiJson<JsonRecord>(
      masterContext.request,
      'POST',
      '/api/master/skill-tree/nodes',
      childPayload
    );
    const child = masterCreate.body?.node as JsonRecord | undefined;
    if (masterCreate.status >= 400 || !child?.id) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/api/master/skill-tree/nodes',
        viewport: 'n/a',
        title: 'Mestre nao conseguiu criar nodo filho',
        detail: `POST como Mestre => HTTP ${masterCreate.status}: ${JSON.stringify(masterCreate.body).slice(0, 160)}`,
      });
    } else {
      if (child.characterId !== globalCharacterId) {
        record({
          severity: 'Medio',
          target: TARGET,
          route: '/api/master/skill-tree/nodes',
          viewport: 'n/a',
          title: 'Nodo criado pelo Mestre nao ficou no escopo do personagem',
          detail: `characterId=${String(child.characterId)} (esperado ${globalCharacterId}).`,
        });
      }
      let edgeId = '';
      if (domSeed?.id) {
        const edgeRes = await apiJson<JsonRecord>(
          masterContext.request,
          'POST',
          '/api/master/skill-tree/edges',
          { sourceId: domSeed.id, targetId: child.id }
        );
        edgeId = String((edgeRes.body?.edge as JsonRecord | undefined)?.id ?? '');
        if (edgeRes.status >= 400) {
          record({
            severity: 'Medio',
            target: TARGET,
            route: '/api/master/skill-tree/edges',
            viewport: 'n/a',
            title: 'Falha ao conectar nodo filho ao nodo inicial',
            detail: `POST edges => HTTP ${edgeRes.status}.`,
          });
        }
      }
      // Jogador ve a arvore atualizada, mas nao pode editar/remover
      const playerView = await readTree(playerContext!.request);
      const playerSeesChild = playerView.nodes.some((n) => n.id === child.id);
      const playerSeesSeed = Boolean(domSeed && playerView.nodes.some((n) => n.id === domSeed.id));
      if (!playerSeesChild || !playerSeesSeed) {
        record({
          severity: 'Alto',
          target: TARGET,
          route: '/api/characters/:id/skill-tree',
          viewport: 'n/a',
          title: 'Jogador nao ve os nodos iniciais/filho na propria arvore',
          detail: `seed=${playerSeesSeed}; filho=${playerSeesChild}; status=${playerView.status}.`,
        });
      }
      const playerPatch = await apiJson<JsonRecord>(
        playerContext!.request,
        'PATCH',
        `/api/master/skill-tree/nodes/${child.id}`,
        { title: 'Hackeado' }
      );
      const playerDelete = await apiJson<JsonRecord>(
        playerContext!.request,
        'DELETE',
        `/api/master/skill-tree/nodes/${child.id}`
      );
      const playerEdgeDelete = edgeId
        ? await apiJson<JsonRecord>(
            playerContext!.request,
            'DELETE',
            `/api/master/skill-tree/edges/${edgeId}`
          )
        : { status: 403 };
      if (
        playerPatch.status < 400 ||
        playerDelete.status < 400 ||
        playerEdgeDelete.status < 400
      ) {
        record({
          severity: 'Alto',
          target: TARGET,
          route: '/api/master/skill-tree/*',
          viewport: 'n/a',
          title: 'Jogador conseguiu editar/remover nodos ou conexoes do Mestre',
          detail: `PATCH=${playerPatch.status}; DELETE no=${playerDelete.status}; DELETE edge=${playerEdgeDelete.status}.`,
        });
      }
      // UI do Jogador: arvore mostra badge Inicial e nao oferece edicao
      await playerPage.setViewportSize({ width: 1280, height: 720 });
      await playerPage.goto(`${BASE_URL}/personagens/${globalCharacterId}/habilidades`, {
        waitUntil: 'domcontentloaded',
      });
      await playerPage.waitForTimeout(2000);
      const playerTreeText = await playerPage.locator('body').innerText().catch(() => '');
      if (!/Inicial/i.test(playerTreeText)) {
        record({
          severity: 'Medio',
          target: TARGET,
          route: '/personagens/:id/habilidades (Jogador)',
          viewport: 'notebook-1280x720',
          title: 'Nodo inicial sem identificacao visivel para o Jogador',
          detail: 'Badge "Inicial" nao apareceu na Arvore de Habilidades do Jogador.',
          screenshot: await shot(playerPage, 'notebook-1280x720', 'arvore-jogador-sem-inicial'),
        });
      }
      if (/Novo Nó|Excluir no|Adicionar evolução/i.test(playerTreeText)) {
        record({
          severity: 'Alto',
          target: TARGET,
          route: '/personagens/:id/habilidades (Jogador)',
          viewport: 'notebook-1280x720',
          title: 'Controles de edicao do Mestre visiveis na arvore do Jogador',
          detail: 'Textos de edicao encontrados na tela do Jogador.',
          screenshot: await shot(playerPage, 'notebook-1280x720', 'arvore-jogador-controles-edicao'),
        });
      }
      // UI do Mestre: escopo/arvore carregam com a barra padrao do Mestre
      await masterPage.setViewportSize({ width: 1280, height: 720 });
      await masterPage.goto(`${BASE_URL}/mestre/campanha/${qaCampaignId}/habilidades`, {
        waitUntil: 'domcontentloaded',
      });
      await masterPage.waitForTimeout(1800);
      const scopeSelect = masterPage.locator('select[aria-label="Escopo da arvore"]').first();
      if ((await scopeSelect.count()) === 0) {
        record({
          severity: 'Medio',
          target: TARGET,
          route: '/mestre/campanha/:id/habilidades',
          viewport: 'notebook-1280x720',
          title: 'Editor do Mestre sem seletor de escopo da arvore',
          detail: 'select[aria-label="Escopo da arvore"] nao encontrado.',
        });
      } else {
        await scopeSelect.selectOption(globalCharacterId).catch(() => undefined);
        await masterPage.waitForTimeout(800);
        const scopeText = await masterPage.locator('body').innerText().catch(() => '');
        if (!/Inicial/i.test(scopeText)) {
          record({
            severity: 'Medio',
            target: TARGET,
            route: '/mestre/campanha/:id/habilidades',
            viewport: 'notebook-1280x720',
            title: 'Nodo inicial sem badge no editor do Mestre',
            detail: 'Badge "Inicial" nao apareceu ao filtrar o escopo do personagem.',
            screenshot: await shot(masterPage, 'notebook-1280x720', 'arvore-mestre-sem-inicial'),
          });
        }
      }
      // Limpeza do nodo/aresta de QA criados nesta validacao
      if (edgeId) {
        await apiJson(masterContext.request, 'DELETE', `/api/master/skill-tree/edges/${edgeId}`);
      }
      await apiJson(masterContext.request, 'DELETE', `/api/master/skill-tree/nodes/${child.id}`);
    }
  });
});
