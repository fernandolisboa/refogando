import type { Page } from '@playwright/test'
import { SEED_RECIPE } from '../fixtures/seed-data'
import { expect, recipePath, t, test, waitForHydration } from '../fixtures/test'

/**
 * Voltar de uma Receita devolve a lista como estava e os filtros sobrevivem à recarga (ADR-0066). Só o
 * navegador mostra a ordem real do Next entre `pushState`, render e rolagem.
 */

const RECIPE_PATH = recipePath(SEED_RECIPE.titulo)

const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY))

/** Janela baixa: com o seed pequeno, é o que garante página para rolar. */
test.use({ viewport: { width: 1280, height: 320 } })

/** Clica sem o Playwright rolar a página até o link (a rolagem é o que está em teste). */
async function openSeedRecipe(page: Page) {
  await page
    .getByRole('link', { name: SEED_RECIPE.titulo })
    .first()
    .evaluate((el: HTMLElement) => el.click())
  await expect(page).toHaveURL(RECIPE_PATH)
  await expect(page.getByRole('heading', { level: 1, name: SEED_RECIPE.titulo })).toBeVisible()
}

async function scrollTo(page: Page, y: number) {
  await page.evaluate((top) => window.scrollTo(0, top), y)
  await expect.poll(() => scrollY(page)).toBe(y)
}

test('voltar do detalhe devolve a busca e a rolagem, sem buscar de novo', async ({ page }) => {
  const searches: string[] = []
  page.on('request', (r) => {
    if (new URL(r.url()).pathname === '/api/search') searches.push(r.url())
  })
  await page.goto('/pt-BR')
  await waitForHydration(page)
  await page.getByRole('searchbox', { name: t.busca.buscarLabel }).fill('cenoura')
  const catalogo = page.getByRole('region', { name: t.busca.secaoCatalogo })
  await expect(catalogo).toBeVisible()
  await scrollTo(page, 120)
  const before = searches.length

  await openSeedRecipe(page)
  await page.goBack()

  await expect(page).toHaveURL(/[?&]q=cenoura/)
  await expect(page.getByRole('searchbox', { name: t.busca.buscarLabel })).toHaveValue('cenoura')
  await expect(catalogo).toBeVisible()
  await expect.poll(() => scrollY(page)).toBe(120)
  // Passa o debounce da busca: nada é pedido de novo.
  await page.waitForTimeout(600)
  expect(searches).toHaveLength(before)

  // Ir e voltar uma segunda vez: a marca da entrada continua valendo.
  await openSeedRecipe(page)
  await page.goBack()
  await expect(catalogo).toBeVisible()
  await expect.poll(() => scrollY(page)).toBe(120)
})

test('voltar do detalhe devolve a rolagem do feed; o logo começa do topo', async ({ page }) => {
  await page.goto('/pt-BR')
  await waitForHydration(page)
  await expect(page.getByRole('link', { name: SEED_RECIPE.titulo }).first()).toBeVisible()
  await scrollTo(page, 180)

  await openSeedRecipe(page)
  await page.goBack()
  await expect(page).toHaveURL(/\/pt-BR$/)
  await expect.poll(() => scrollY(page)).toBe(180)

  await openSeedRecipe(page)
  await page.getByRole('banner').getByRole('link', { name: t.app.name }).first().click()
  await expect(page).toHaveURL(/\/pt-BR$/)
  await expect(page.getByRole('link', { name: SEED_RECIPE.titulo }).first()).toBeVisible()
  await expect.poll(() => scrollY(page)).toBe(0)
})

test('filtros da URL sobrevivem à recarga', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/pt-BR?categoria=sobremesa&restricao=vegano')
  await waitForHydration(page)
  await expect(page.getByRole('checkbox', { name: t.categoriaLabel.sobremesa })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: t.restricaoLabel.vegano })).toBeChecked()
  await expect(page).toHaveURL(/categoria=sobremesa/)
  await expect(page).toHaveURL(/restricao=vegano/)
})
