import { NAV_SECTIONS } from '../../src/domain/nav-sections'
import { sectionLabel, tabLabel } from '../../src/components/nav/nav-labels'
import { TOUR_STORAGE_PREFIX, tourStorageKey, type TourState } from '../../src/domain/onboarding-tour'
import {
  expect,
  markPage,
  newAccountData,
  openAccountMenu,
  openMobileMenu,
  t,
  test,
  waitForHydration,
  waitForReload,
} from '../fixtures/test'

/**
 * Conta e navegação: cadastro PELA UI (o tour de boas-vindas abre sozinho para conta nova), sair e
 * entrar de novo; logado, cada aba de cada seção (ADR-0043) marca `aria-current` e "Planejar" volta
 * à última aba visitada. Sair recarrega as páginas abertas (esta aba e as outras do mesmo navegador): tela
 * pessoal não fica aberta com o dado de quem saiu (ADR-0028, Adendo 2026-10-23).
 */

const pathFor = (href: string) => (href === '/' ? '/pt-BR' : `/pt-BR${href}`)

type TourRead = { key: string; value: string | null }
type TourReadsWindow = Window & { __e2eTourReads?: TourRead[] }

test('cadastro pela UI abre o tour; dispensa, sai e entra de novo', async ({ page, isMobile }, testInfo) => {
  const conta = newAccountData(testInfo.workerIndex)

  await page.goto('/pt-BR/sign-up')
  await waitForHydration(page)
  const form = page.getByRole('main')
  await form.getByRole('textbox', { name: t.auth.nome }).fill(conta.name)
  await form.getByRole('textbox', { name: t.auth.email }).fill(conta.email)
  await form.getByRole('textbox', { name: t.auth.senha }).fill(conta.password)
  await form.getByRole('button', { name: t.auth.criarConta }).click()

  // Sem e-mail de conta (modo fake), o cadastro já loga e cai na home — onde o tour abre sozinho.
  await expect(page).toHaveURL(/\/pt-BR$/)
  await expect(page.getByTestId('tour-overlay')).toBeVisible()
  const tour = page.getByRole('dialog', { name: t.tour.boasVindasTitulo })
  await tour.getByRole('button', { name: t.tour.agoraNao }).click()
  await expect(page.getByTestId('tour-overlay')).toHaveCount(0)
  // Logado, a faixa da home para visitantes (#472) some.
  await expect(page.locator('#faixa-home-titulo')).toHaveCount(0)

  await markPage(page)
  const menu = await openAccountMenu(page, isMobile, conta.name)
  await menu.getByRole('menuitem', { name: t.nav.signOut }).click()
  // Sair recarrega a página (ADR-0028, Adendo 2026-10-23): espera a recarga antes do próximo goto.
  await waitForReload(page)
  await expect(page.locator('[data-tour="conta"] a[href^="/pt-BR/sign-in"]')).toBeAttached()
  // Deslogado de novo, na home: a faixa volta (vem no HTML e fica).
  await expect(page.locator('#faixa-home-titulo')).toBeVisible()

  // Sinal determinístico da abertura automática: registra cada leitura da chave do tour. Na home, a
  // casca só lê o storage quando o timer de AUTO_START_DELAY_MS dispara e decide abrir ou não; o login
  // navega pelo cliente, então o script precisa entrar antes da página de login.
  await page.addInitScript((prefix) => {
    const reads: { key: string; value: string | null }[] = []
    ;(window as Window & { __e2eTourReads?: typeof reads }).__e2eTourReads = reads
    const getItem = Storage.prototype.getItem
    Storage.prototype.getItem = function (this: Storage, key: string) {
      const value = getItem.call(this, key)
      if (key.startsWith(prefix)) reads.push({ key, value })
      return value
    }
  }, TOUR_STORAGE_PREFIX)

  await page.goto('/pt-BR/sign-in')
  await waitForHydration(page)
  const login = page.getByRole('main')
  await login.getByRole('textbox', { name: t.auth.email }).fill(conta.email)
  await login.getByRole('textbox', { name: t.auth.senha }).fill(conta.password)
  await login.getByRole('button', { name: t.nav.signIn }).click()

  await expect(page).not.toHaveURL(/sign-in/)
  await expect(page.locator('[data-tour="conta"]').getByRole('button', { name: conta.name, includeHidden: true })).toBeAttached()
  // Dispensado neste aparelho: o tour não volta no login seguinte. Espera a checagem automática da home
  // ler o storage (prova que o timer já disparou) e confere que ela leu 'dismissed' (com null, abriria).
  await expect(page).toHaveURL(/\/pt-BR$/)
  const session = await page.request.get('/api/auth/get-session')
  const userId = ((await session.json()) as { user: { id: string } }).user.id
  const key = tourStorageKey(userId)
  const dismissed: TourState = 'dismissed'
  const readsOf = () =>
    page.evaluate((k) => ((window as TourReadsWindow).__e2eTourReads ?? []).filter((r) => r.key === k), key)
  await expect.poll(async () => (await readsOf()).length, { message: 'a home checou o tour' }).toBeGreaterThan(0)
  expect((await readsOf())[0].value, 'o que a checagem automática leu').toBe(dismissed)
  expect(await page.evaluate((k) => window.localStorage.getItem(k), key)).toBe(dismissed)
  await expect(page.getByTestId('tour-overlay')).toHaveCount(0)
})

test('logado percorre todas as abas das seções; Planejar lembra a última aba', async ({
  page,
  isMobile,
  account,
}) => {
  // Só pede a fixture (conta nova e logada); o valor não é usado.
  void account
  await page.goto('/pt-BR')
  await waitForHydration(page)

  for (const section of NAV_SECTIONS) {
    for (const tab of section.tabs) {
      if (isMobile) {
        const menu = await openMobileMenu(page)
        await menu
          .getByRole('group', { name: sectionLabel(t, section.id) })
          .getByRole('link', { name: tabLabel(t, tab.id), exact: true })
          .click()
        await expect(menu).toBeHidden()
      } else {
        await page
          .getByRole('navigation', { name: t.nav.secoesAria })
          .getByRole('link', { name: sectionLabel(t, section.id), exact: true })
          .click()
        await page
          .getByRole('navigation', { name: sectionLabel(t, section.id) })
          .getByRole('link', { name: tabLabel(t, tab.id), exact: true })
          .click()
      }
      await expect(page).toHaveURL(new RegExp(`${pathFor(tab.href)}$`))
      // A tira de abas da seção (visível nos dois perfis) marca a página atual.
      await expect(
        page
          .getByRole('navigation', { name: sectionLabel(t, section.id) })
          .getByRole('link', { name: tabLabel(t, tab.id), exact: true }),
      ).toHaveAttribute('aria-current', 'page')
      if (!isMobile) {
        await expect(
          page
            .getByRole('navigation', { name: t.nav.secoesAria })
            .getByRole('link', { name: sectionLabel(t, section.id), exact: true }),
        ).toHaveAttribute('aria-current', 'true')
      }
    }
  }

  // A última aba de Planejar foi a Despensa: o link da seção passa a levar pra ela.
  const planejar = NAV_SECTIONS.find((s) => s.id === 'planejar')!
  const ultima = planejar.tabs[planejar.tabs.length - 1]
  await page.goto('/pt-BR')
  await waitForHydration(page)
  // No celular o link da seção mora no header oculto (o menu lista as abas direto): confere o destino.
  const planejarLink = page.locator('header nav a[data-tour="nav-planejar"]')
  // ADR-0061: o Link do app prefixa o locale da página no href.
  await expect(planejarLink).toHaveAttribute('href', `/pt-BR${ultima.href}`)
  if (!isMobile) {
    await planejarLink.click()
    await expect(page).toHaveURL(new RegExp(`${pathFor(ultima.href)}$`))
  }
})

test('sair recarrega esta aba e as outras abertas (nada fica na tela de quem saiu)', async ({
  page,
  isMobile,
  account,
}) => {
  // Outra aba do mesmo navegador numa tela pessoal (Despensa), já carregada.
  const outra = await page.context().newPage()
  await outra.goto('/pt-BR/me/pantry')
  await waitForHydration(outra)
  await expect(
    outra.locator('[data-tour="conta"]').getByRole('button', { name: account.name, includeHidden: true }),
  ).toBeAttached()

  await page.goto('/pt-BR/me/meal-plan')
  await waitForHydration(page)
  for (const p of [page, outra]) await markPage(p)

  const menu = await openAccountMenu(page, isMobile, account.name)
  await menu.getByRole('menuitem', { name: t.nav.signOut }).click()

  for (const p of [page, outra]) {
    await waitForReload(p)
    await expect(p.locator('[data-tour="conta"] a[href^="/pt-BR/sign-in"]').first()).toBeAttached()
  }
  await outra.close()
})

test('com a sessão aberta, entrar e criar conta vão ao destino; "entrar de novo" mostra o formulário', async ({
  page,
  account,
}) => {
  void account
  await page.goto('/pt-BR/sign-in?returnTo=%2Fme%2Fsaved')
  await expect(page).toHaveURL(/\/pt-BR\/me\/saved$/)
  await expect(page).toHaveTitle(`${t.colecoes.titulo} — ${t.app.name}`)

  await page.goto('/en-US/sign-up')
  await expect(page).toHaveURL(/\/en-US$/)

  await page.goto('/pt-BR/sign-in?reauth=1&returnTo=%2Fme%2Fprofile')
  await expect(page.getByRole('main').getByRole('textbox', { name: t.auth.senha })).toBeVisible()

  // Senha recém-trocada: a confirmação aparece mesmo com a sessão antiga neste navegador.
  await page.goto('/pt-BR/sign-in?reset=1')
  await expect(page.getByRole('main').getByRole('textbox', { name: t.auth.senha })).toBeVisible()

  // Um `..` que, normalizado, viraria `//outro-host` não sai do app.
  await page.goto('/pt-BR/sign-in?returnTo=%2F..%2F%2Fexample.com%2Fx')
  await expect(page).toHaveURL(/\/pt-BR$/)
})

test('a 768 px o header logado cabe em uma linha', async ({ page, isMobile, account }) => {
  test.skip(isMobile, 'viewport próprio: basta rodar uma vez')
  void account
  await page.setViewportSize({ width: 768, height: 900 })
  await page.goto('/pt-BR/me/saved')
  await waitForHydration(page)
  await expect(page.locator('[data-tour="conta"]').getByRole('button')).toBeVisible()
  const header = await page.getByRole('banner').boundingBox()
  expect(header!.height).toBeLessThan(80)
})

test('menu do celular: o painel de notificações cabe dentro dele', async ({ page, isMobile, account }) => {
  test.skip(!isMobile, 'só o celular tem o menu')
  void account
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/pt-BR/me/saved')
  await waitForHydration(page)
  const drawer = await openMobileMenu(page)
  const sheet = (await drawer.boundingBox())!
  await drawer.getByRole('button', { name: new RegExp(t.notifications.ariaLabel) }).click()
  const panel = page.getByRole('menu')
  await expect(panel).toBeVisible()
  // `poll`: a animação de entrada muda a caixa nos primeiros quadros.
  await expect
    .poll(async () => {
      const box = (await panel.boundingBox())!
      return box.x >= sheet.x && box.x + box.width <= sheet.x + sheet.width
    })
    .toBe(true)
})
