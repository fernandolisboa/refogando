import { SEED_RECIPE } from '../fixtures/seed-data'
import { expect, recipePath, t, test, waitForHydration } from '../fixtures/test'

/**
 * A leitura da sessão falha na abertura (review geral R18): quem está logado não pode ser tratado como
 * Visitante em Criar nem na Receita, e "Tentar de novo" recupera a tela sem recarregar.
 */
test('sessão que não carrega: aviso com nova tentativa, sem convite para entrar', async ({ page, account }) => {
  void account
  const semSessao = '**/api/auth/get-session*'
  const convites = page.locator('a[href*="/sign-in"], a[href*="/sign-up"]')
  const aviso = page.getByRole('alert').filter({ hasText: t.system.contaNaoVerificada })

  await page.route(semSessao, (r) => r.abort())
  await page.goto(recipePath(SEED_RECIPE.titulo))
  await waitForHydration(page)
  await expect(aviso).toHaveCount(1)
  await expect(convites).toHaveCount(0)
  await page.unroute(semSessao)
  await aviso.getByRole('button', { name: t.system.retry }).click()
  await expect(page.getByRole('button', { name: t.comunidade.salvar })).toBeVisible()
  await expect(aviso).toHaveCount(0)

  await page.route(semSessao, (r) => r.abort())
  await page.goto('/pt-BR/create')
  const gaveta = page.getByRole('dialog')
  await expect(gaveta.getByText(t.system.contaNaoVerificada)).toBeVisible()
  await expect(convites).toHaveCount(0)
  await gaveta.getByRole('button', { name: new RegExp(t.criarDrawer.metodoPromptTitulo) }).click()
  await expect(gaveta.getByText(t.system.contaNaoVerificada)).toBeVisible()
  await expect(gaveta.getByRole('textbox')).toHaveCount(0)
  await page.unroute(semSessao)
  await gaveta.getByRole('button', { name: t.system.retry }).click()
  await expect(gaveta.getByRole('textbox').first()).toBeVisible()
  await expect(convites).toHaveCount(0)
})
