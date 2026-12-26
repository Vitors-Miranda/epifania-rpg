import { test, expect, type Page } from '@playwright/test';
import {
  BASE_URL,
  TARGET,
  VIEWPORTS,
  PageAudit,
  auditOpacity,
  record,
  shot,
  slug,
} from './lib/audit';

const PUBLIC_ROUTES: Array<{ path: string; label: string }> = [
  { path: '/', label: 'inicio' },
  { path: '/personagens', label: 'personagens' },
  { path: '/personagem', label: 'personagem' },
  { path: '/mestre', label: 'mestre' },
  { path: '/habilidades', label: 'habilidades' },
  { path: '/mapa', label: 'mapa-raiz' },
  { path: '/evidencias', label: 'evidencias-raiz' },
];

async function gotoStable(page: Page, path: string): Promise<void> {
  await page.goto(`${BASE_URL}${path}`, {
    waitUntil: 'domcontentloaded',
    timeout: 35_000,
  });
}

async function openOnboarding(page: Page): Promise<void> {
  await gotoStable(page, '/personagens');
  const createButton = page
    .getByRole('button', { name: /Criar Novo Investigador/i })
    .first();
  await expect(createButton).toBeVisible({ timeout: 15_000 });
  await createButton.click();
  await expect(page.getByText('Identificação').first()).toBeVisible({
    timeout: 10_000,
  });
}

async function fillOnboardingUntilStep4(page: Page): Promise<void> {
  await page.getByPlaceholder('Ex.: Arthur').fill('[QA] Piloto');
  await page.getByPlaceholder('Ex.: Pendelton').fill('Teste');
  await page.getByRole('button', { name: 'Próxima etapa' }).click();

  await expect(page.getByText('14 PTS').first()).toBeVisible({ timeout: 8000 });
  for (const name of ['Força', 'Agilidade', 'Intelecto']) {
    const btn = page.getByRole('button', { name: `Aumentar ${name}` });
    await btn.click();
    await btn.click();
  }
  await page.getByRole('button', { name: 'Próxima etapa' }).click();
  await page.getByRole('button', { name: 'Próxima etapa' }).click();
  await expect(
    page.getByRole('button', { name: /Adicionar dom personalizado/i })
  ).toBeVisible({ timeout: 8000 });
  await expect(page.locator('[data-qa="ability-tab-disponiveis"]')).toBeVisible();
  await expect(page.locator('[data-qa="ability-tab-selecionadas"]')).toBeVisible();
}

/** Verifica cards saudáveis e scroll funcional em 04 Dons / 05 Equip. */
async function checkCards(
  page: Page,
  route: string,
  viewport: string,
  screenshot?: string
): Promise<void> {
  const info = await page.evaluate(() => {
    const containers = Array.from(
      document.querySelectorAll<HTMLElement>('.epi-stagger')
    );
    const container = containers.find((c) => c.querySelectorAll(':scope > *').length >= 3) ??
      containers[0];
    if (!container) return null;
    const cards = Array.from(container.children) as HTMLElement[];
    const heights = cards
      .map((c) => c.getBoundingClientRect().height)
      .filter((h) => h > 0);
    let scroller: HTMLElement | null = container.parentElement;
    while (scroller) {
      const cs = getComputedStyle(scroller);
      if (
        (cs.overflowY === 'auto' || cs.overflowY === 'scroll') &&
        scroller.scrollHeight > scroller.clientHeight + 2
      ) {
        break;
      }
      scroller = scroller.parentElement;
    }
    return {
      count: cards.length,
      minHeight: heights.length ? Math.min(...heights) : 0,
      maxHeight: heights.length ? Math.max(...heights) : 0,
      scroller: scroller
        ? {
            overflowY: getComputedStyle(scroller).overflowY,
            scrollHeight: scroller.scrollHeight,
            clientHeight: scroller.clientHeight,
          }
        : null,
    };
  });

  if (!info) {
    record({
      severity: 'Alto',
      target: TARGET,
      route,
      viewport,
      title: 'Cards de Dons/Equipamento não encontrados',
      detail: 'Nenhum contêiner .epi-stagger com cards visível.',
      screenshot,
    });
    return;
  }
  if (info.minHeight < 56) {
    record({
      severity: 'Visual',
      target: TARGET,
      route,
      viewport,
      title: 'Card comprimido',
      detail: `Altura mínima ${Math.round(info.minHeight)}px entre ${info.count} cards.`,
      screenshot,
    });
  }
  if (!info.scroller) {
    record({
      severity: 'Medio',
      target: TARGET,
      route,
      viewport,
      title: 'Lista de cards sem scroll interno funcional',
      detail: `${info.count} cards (${Math.round(info.minHeight)}–${Math.round(info.maxHeight)}px) sem contêiner com overflow-y auto/scroll.`,
      screenshot,
    });
  } else {
    // Rola até o fim e garante que o último card fica alcançável.
    const reached = await page.evaluate(() => {
      const containers = Array.from(
        document.querySelectorAll<HTMLElement>('.epi-stagger')
      );
      const container = containers.find((c) => c.querySelectorAll(':scope > *').length >= 3) ??
        containers[0];
      if (!container) return false;
      let scroller: HTMLElement | null = container.parentElement;
      while (scroller) {
        const cs = getComputedStyle(scroller);
        if (
          (cs.overflowY === 'auto' || cs.overflowY === 'scroll') &&
          scroller.scrollHeight > scroller.clientHeight + 2
        ) {
          break;
        }
        scroller = scroller.parentElement;
      }
      const last = container.lastElementChild as HTMLElement | null;
      if (!scroller || !last) return false;
      scroller.scrollTop = scroller.scrollHeight;
      const lastRect = last.getBoundingClientRect();
      const scRect = scroller.getBoundingClientRect();
      return lastRect.top < scRect.bottom + 2 && lastRect.bottom > scRect.top - 2;
    });
    if (!reached) {
      record({
        severity: 'Medio',
        target: TARGET,
        route,
        viewport,
        title: 'Último card inalcançável com scroll',
        detail: 'Após rolar até o fim, o último card não ficou dentro da área visível.',
        screenshot,
      });
    }
    // Volta ao topo para não afetar os próximos passos.
    await page.evaluate(() => {
      document
        .querySelectorAll<HTMLElement>('.epifania-scroll')
        .forEach((el) => {
          el.scrollTop = 0;
        });
    });
  }
}

for (const vp of VIEWPORTS) {
  test.describe(`Público ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test(`matriz de rotas públicas (${vp.name})`, async ({ page }) => {
      const audit = new PageAudit().attach(page);
      for (const route of PUBLIC_ROUTES) {
        audit.reset();
        await gotoStable(page, route.path);
        await audit.audit(page, {
          route: route.path,
          viewport: vp.name,
          shotName: `${slug(route.label)}`,
        });

        if (route.path === '/mapa' || route.path === '/evidencias') {
          const text = await page.evaluate(() => document.body.innerText);
          if (/Campanhas|Arquivo Confidencial/i.test(text)) {
            record({
              severity: 'Info',
              target: TARGET,
              route: route.path,
              viewport: vp.name,
              title: 'Rota raiz sem rota dedicada (fallback para Início)',
              detail:
                'A rota direta /mapa ou /evidencias não tem correspondência no roteador e renderiza a tela inicial. As rotas reais são /campanha/:id/mapa, /campanha/:id/evidencias e /mestre/campanha/:id/mapa.',
              screenshot: `qa-report/screens/${TARGET}/${vp.name}/${slug(route.label)}.png`,
            });
          }
        }
      }
      audit.detach();
    });

    test(`onboarding 01-06 (${vp.name})`, async ({ page }) => {
      const audit = new PageAudit().attach(page);
      await openOnboarding(page);

      // 01 Identificação
      audit.reset();
      await audit.audit(page, {
        route: '/onboarding/01-identificacao',
        viewport: vp.name,
        shotName: 'onboarding-01-identificacao',
        settleMs: 500,
      });
      await page.getByPlaceholder('Ex.: Arthur').fill('[QA] Piloto');
      await page.getByPlaceholder('Ex.: Pendelton').fill('Teste');

      // 02 Atributos
      await page.getByRole('button', { name: 'Próxima etapa' }).click();
      await expect(page.getByText('14 PTS').first()).toBeVisible({ timeout: 8000 });
      for (const name of ['Força', 'Agilidade', 'Intelecto']) {
        const btn = page.getByRole('button', { name: `Aumentar ${name}` });
        await btn.click();
        await btn.click();
      }
      audit.reset();
      await audit.audit(page, {
        route: '/onboarding/02-atributos',
        viewport: vp.name,
        shotName: 'onboarding-02-atributos',
        settleMs: 500,
      });

      // 03 Perícias
      await page.getByRole('button', { name: 'Próxima etapa' }).click();
      audit.reset();
      await audit.audit(page, {
        route: '/onboarding/03-pericias',
        viewport: vp.name,
        shotName: 'onboarding-03-pericias',
        settleMs: 500,
      });

      // 04 Dons
      await page.getByRole('button', { name: 'Próxima etapa' }).click();
      const addDom = page.getByRole('button', {
        name: /Adicionar dom personalizado/i,
      });
      await expect(addDom).toBeVisible({ timeout: 8000 });
      audit.reset();
      const step04 = await audit.audit(page, {
        route: '/onboarding/04-dons',
        viewport: vp.name,
        shotName: 'onboarding-04-dons',
        settleMs: 400,
      });
      await checkCards(page, '/onboarding/04-dons', vp.name, step04.screenshot);

      // Adicionar dom personalizado (sem gravar no servidor)
      await addDom.click();
      await expect(page.locator('#custom-talent-name')).toBeVisible();
      await page.locator('#custom-talent-name').fill('[QA] Dom Público');
      await page.locator('#custom-talent-type').selectOption('dom');
      await page.locator('#custom-talent-desc').fill('Dom de teste somente leitura.');
      await page.getByRole('button', { name: 'Salvar dom' }).click();
      await expect(page.getByText('[QA] Dom Público').first()).toBeVisible();
      await expect(page.getByText('Personalizado').first()).toBeVisible();
      const removeDom = page.getByRole('button', {
        name: 'Remover [QA] Dom Público',
        exact: true,
      });
      await expect(removeDom).toBeVisible();
      await removeDom.click();
      await expect(page.getByText('[QA] Dom Público')).toHaveCount(0);
      await addDom.click();
      await page.locator('#custom-talent-name').fill('[QA] Dom Público');
      await page.locator('#custom-talent-type').selectOption('dom');
      await page.locator('#custom-talent-desc').fill('Dom de teste somente leitura.');
      await page.getByRole('button', { name: 'Salvar dom' }).click();
      await expect(page.getByText('[QA] Dom Público').first()).toBeVisible();
      audit.reset();
      await audit.audit(page, {
        route: '/onboarding/04-dons (custom selecionado)',
        viewport: vp.name,
        shotName: 'onboarding-04-dons-custom',
        settleMs: 400,
      });

      // 05 Equipamento
      await page.getByRole('button', { name: 'Próxima etapa' }).click();
      const addItem = page.getByRole('button', {
        name: /Adicionar Novo Item/i,
      });
      await expect(addItem).toBeVisible({ timeout: 8000 });
      audit.reset();
      const step05 = await audit.audit(page, {
        route: '/onboarding/05-equipamento',
        viewport: vp.name,
        shotName: 'onboarding-05-equipamento',
        settleMs: 400,
      });
      await checkCards(page, '/onboarding/05-equipamento', vp.name, step05.screenshot);

      await addItem.click();
      await expect(page.locator('#custom-item-name')).toBeVisible();
      await page.locator('#custom-item-name').fill('[QA] Item Público');
      await page.locator('#custom-item-price').fill('0');
      await page.locator('#custom-item-weight').fill('0.5');
      await page.locator('#custom-item-qty').fill('1');
      await page.locator('#custom-item-desc').fill('Item de teste somente leitura.');
      await page.getByRole('button', { name: 'Salvar item' }).click();
      await expect(page.getByText('[QA] Item Público').first()).toBeVisible();
      await expect(page.getByText('Personalizado').first()).toBeVisible();
      await page.locator('[data-qa="equip-tab-inventario"]').click();
      await expect(page.locator('[data-qa="inventory-list"]')).toBeVisible();
      const removeItem = page.getByRole('button', {
        name: 'Remover [QA] Item Público do inventário',
      });
      await expect(removeItem).toBeVisible();
      await removeItem.click();
      await expect(removeItem).toHaveCount(0);
      await page.locator('[data-qa="equip-tab-loja"]').click();
      await addItem.click();
      await page.locator('#custom-item-name').fill('[QA] Item Público');
      await page.locator('#custom-item-price').fill('0');
      await page.locator('#custom-item-weight').fill('0.5');
      await page.locator('#custom-item-qty').fill('1');
      await page.locator('#custom-item-desc').fill('Item de teste somente leitura.');
      await page.getByRole('button', { name: 'Salvar item' }).click();
      await expect(page.getByText('[QA] Item Público').first()).toBeVisible();
      await page.locator('[data-qa="equip-tab-inventario"]').click();
      await expect(page.locator('[data-qa="inventory-list"]')).toBeVisible();
      await page.locator('[data-qa="equip-tab-loja"]').click();
      audit.reset();
      await audit.audit(page, {
        route: '/onboarding/05-equipamento (custom selecionado)',
        viewport: vp.name,
        shotName: 'onboarding-05-equipamento-custom',
        settleMs: 400,
      });

      // 06 Revisão (sem clicar em concluir)
      await page.getByRole('button', { name: 'Próxima etapa' }).click();
      await expect(page.getByText('Revisão do dossiê').first()).toBeVisible({
        timeout: 8000,
      });
      audit.reset();
      await audit.audit(page, {
        route: '/onboarding/06-revisao',
        viewport: vp.name,
        shotName: 'onboarding-06-revisao',
        settleMs: 400,
      });
      await expect(page.getByRole('button', { name: 'Concluir agente' })).toBeVisible();
      audit.detach();
    });
  });
}

/* -------------------------------------------------------------------------- */
/*  CONDIÇÕES ADVERSAS                                                        */
/* -------------------------------------------------------------------------- */

test.describe('Túnel/backend offline', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  const offlinePattern =
    TARGET === 'prod' ? /trycloudflare\.com/ : /\/api\/health/;

  async function openPaused(page: Page, audit: PageAudit): Promise<void> {
    await page.goto(`${BASE_URL}/mestre`, {
      waitUntil: 'domcontentloaded',
      timeout: 35_000,
    });
    await expect(page.locator('#table-paused-title')).toBeVisible({
      timeout: 15_000,
    });
    await page.waitForTimeout(400);
    expect(await page.locator('#table-paused-title').innerText()).toContain(
      'Sessão em pausa'
    );
    void audit;
  }

  test('modal offline fecha por X, Fechar, Escape e clique fora, sem loop', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.route(offlinePattern, (route) => route.abort('connectionrefused'));
    const audit = new PageAudit().attach(page);
    audit.expectNetworkFailures = true;

    // Contagem de pings de health (deve ser baixa, sem loop agressivo)
    let healthCalls = 0;
    page.on('request', (req) => {
      if (/\/api\/health/.test(req.url())) healthCalls += 1;
    });

    // 1) X
    audit.reset();
    await openPaused(page, audit);
    await shot(page, 'notebook-1280x720', 'offline-mestre-modal');
    await page.getByRole('button', { name: 'Fechar aviso da mesa offline' }).click();
    await expect(page.locator('#table-paused-title')).toHaveCount(0);
    await page.waitForTimeout(600);
    audit.flushNetwork('/mestre (offline, fechado por X)', 'notebook-1280x720');

    // 2) Botão Fechar
    audit.reset();
    await openPaused(page, audit);
    await page.getByRole('button', { name: 'Fechar', exact: true }).click();
    await expect(page.locator('#table-paused-title')).toHaveCount(0);
    await page.waitForTimeout(600);
    audit.flushNetwork('/mestre (offline, fechado por Fechar)', 'notebook-1280x720');

    // 3) Escape
    audit.reset();
    await openPaused(page, audit);
    await page.keyboard.press('Escape');
    await expect(page.locator('#table-paused-title')).toHaveCount(0);
    await page.waitForTimeout(600);
    audit.flushNetwork('/mestre (offline, fechado por Escape)', 'notebook-1280x720');

    // 4) Clique fora
    audit.reset();
    await openPaused(page, audit);
    await page.mouse.click(8, 8);
    await expect(page.locator('#table-paused-title')).toHaveCount(0);
    await page.waitForTimeout(600);
    audit.flushNetwork('/mestre (offline, fechado por clique fora)', 'notebook-1280x720');

    // 24/7 continua funcionando com o túnel/backend offline
    audit.reset();
    await page.goto(`${BASE_URL}/personagens`, {
      waitUntil: 'domcontentloaded',
    });
    await expect(
      page.getByRole('button', { name: /Criar Novo Investigador/i }).first()
    ).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(1500);
    await audit.audit(page, {
      route: '/personagens (offline)',
      viewport: 'notebook-1280x720',
      shotName: 'offline-personagens-247',
    });

    audit.reset();
    await page.goto(`${BASE_URL}/habilidades`, {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForTimeout(2500);
    const habilidadesText = await page.evaluate(() => document.body.innerText);
    expect(habilidadesText.length).toBeGreaterThan(20);
    await audit.audit(page, {
      route: '/habilidades (offline)',
      viewport: 'notebook-1280x720',
      shotName: 'offline-habilidades-247',
    });

    if (healthCalls > 6) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/mestre (offline)',
        viewport: 'notebook-1280x720',
        title: 'Pings de health em excesso durante offline',
        detail: `${healthCalls} chamadas a /api/health em ~1 minuto.`,
      });
    }
    audit.detach();
  });
});

test.describe('Rede lenta (Slow 3G)', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('skeletons aparecem e a tela não trava', async ({ page, context }) => {
    test.setTimeout(150_000);
    const client = await context.newCDPSession(page);
    await client.send('Network.enable');
    await client.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 450,
      downloadThroughput: 50 * 1024,
      uploadThroughput: 20 * 1024,
    });

    const audit = new PageAudit().attach(page);
    audit.reset();
    const nav = page
      .goto(`${BASE_URL}/personagens`, {
        waitUntil: 'commit',
        timeout: 60_000,
      })
      .catch(() => undefined);

    const skeleton = page.locator('[role="status"][aria-busy="true"]').first();
    let skeletonSeen = false;
    try {
      await skeleton.waitFor({ state: 'visible', timeout: 12_000 });
      skeletonSeen = true;
      await shot(page, 'notebook-1280x720', 'slow3g-skeleton-personagens');
    } catch {
      skeletonSeen = false;
    }
    if (!skeletonSeen) {
      record({
        severity: 'Medio',
        target: TARGET,
        route: '/personagens (Slow 3G)',
        viewport: 'notebook-1280x720',
        title: 'Skeleton não apareceu em Slow 3G',
        detail: 'Nenhum [role=status][aria-busy=true] visível nos primeiros 12s.',
      });
    }
    await nav;

    const content = page
      .getByRole('button', { name: /Criar Novo Investigador/i })
      .first();
    let loaded = true;
    try {
      await content.waitFor({ state: 'visible', timeout: 45_000 });
    } catch {
      loaded = false;
    }
    if (!loaded) {
      record({
        severity: 'Alto',
        target: TARGET,
        route: '/personagens (Slow 3G)',
        viewport: 'notebook-1280x720',
        title: 'Tela não carregou em Slow 3G (possível skeleton infinito)',
        detail: 'Botão de criar investigador não apareceu em 45s.',
        screenshot: await shot(page, 'notebook-1280x720', 'slow3g-timeout-personagens'),
      });
    }
    const busyRemaining = await page
      .locator('[role="status"][aria-busy="true"]')
      .count();
    if (loaded && busyRemaining > 0) {
      record({
        severity: 'Medio',
        target: TARGET,
        route: '/personagens (Slow 3G)',
        viewport: 'notebook-1280x720',
        title: 'Skeleton permanece na tela após o conteúdo carregar',
        detail: `${busyRemaining} contêiner(es) aria-busy=true ainda montados.`,
      });
    }
    audit.flushNetwork('/personagens (Slow 3G)', 'notebook-1280x720');
    audit.detach();
    await client.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
  });
});

test.describe('Preferência de movimento (reduced motion)', () => {
  for (const mode of ['reduce', 'no-preference'] as const) {
    test(`sem conteúdo preso em opacity 0 (${mode})`, async ({ page }) => {
      test.setTimeout(150_000);
      await page.emulateMedia({
        reducedMotion: mode === 'reduce' ? 'reduce' : 'no-preference',
      });
      const audit = new PageAudit().attach(page);
      const viewportName = 'notebook-1280x720';
      await page.setViewportSize({ width: 1280, height: 720 });

      for (const path of ['/', '/personagens']) {
        await gotoStable(page, path);
        await page.waitForTimeout(1800);
        const pathShot = await shot(
          page,
          viewportName,
          `motion-${mode}-${slug(path)}`
        );
        await auditOpacity(
          page,
          `${path} (${mode})`,
          viewportName,
          pathShot
        );
        audit.flushNetwork(`${path} (${mode})`, viewportName);
        audit.reset();
      }

      // Onboarding: etapa 1 e etapa 4
      await openOnboarding(page);
      await page.waitForTimeout(1200);
      const shot1 = await shot(page, viewportName, `motion-${mode}-onboarding-01`);
      await auditOpacity(
        page,
        `/onboarding/01 (${mode})`,
        viewportName,
        shot1
      );
      await fillOnboardingUntilStep4(page);
      await page.waitForTimeout(1200);
      const shot4 = await shot(page, viewportName, `motion-${mode}-onboarding-04`);
      await auditOpacity(
        page,
        `/onboarding/04 (${mode})`,
        viewportName,
        shot4
      );
      audit.flushNetwork(`/onboarding (${mode})`, viewportName);
      audit.detach();
    });
  }
});
