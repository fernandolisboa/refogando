import { randomUUID } from 'node:crypto'
import { E2E_CANARY_TITLE } from '../../src/server/e2e/canary'
import { expect, openCreate, recipePath, t, test, waitForHydration } from '../fixtures/test'

/**
 * Criar pela gaveta (ADR-0021): "Criar" ⇒ Descrever o prato ⇒ Gerar ⇒ "Ver receita". O "Claude" do modo
 * fake devolve a Receita canário com o nonce do pedido no título (slug único por teste, ver fakes.ts).
 * Regressão #581: ao navegar para a Receita, nenhuma gaveta/diálogo pode ficar aberto por cima.
 */

test('gera pela gaveta (prompt aberto) e abre a Receita criada, sem diálogo sobrando', async ({
  page,
  isMobile,
  account,
}) => {
  // Só pede a fixture (conta nova e logada); o valor não é usado.
  void account
  const nonce = randomUUID().replace(/-/g, '').slice(0, 8)
  const titulo = `${E2E_CANARY_TITLE} ${nonce}`

  await page.goto('/pt-BR')
  await waitForHydration(page)
  const picker = await openCreate(page, isMobile)
  await picker.getByRole('button', { name: t.criarDrawer.metodoPromptTitulo }).click()

  const drawer = page.getByRole('dialog', { name: t.criarDrawer.tituloPrompt })
  await drawer.getByRole('textbox', { name: t.criar.textareaLabel }).fill(`arroz de forno ${nonce}`)
  await drawer.getByRole('button', { name: t.criar.gerar }).click()

  await expect(drawer.getByRole('heading', { level: 1, name: titulo })).toBeVisible()
  await drawer.getByRole('link', { name: t.criar.verReceita }).click()

  await expect(page).toHaveURL(new RegExp(`${recipePath(titulo)}$`))
  // A gaveta primeiro: ela fecha com animação, e a prévia dela também tem um h1 com o título. Se a página da
  // Receita chega antes de a gaveta sair do DOM, procurar o h1 direto acha dois.
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible()
})

/**
 * ADR-0067. Só o navegador de verdade cobre isto: o Radix avalia o clique fora DEPOIS que o diálogo de
 * confirmação já fechou (no jsdom a ordem é outra).
 */
test('texto digitado não se perde sem pergunta', async ({ page, isMobile, account }) => {
  void account
  await page.goto('/pt-BR')
  await waitForHydration(page)
  const picker = await openCreate(page, isMobile)
  await picker.getByRole('button', { name: t.criarDrawer.metodoPromptTitulo }).click()

  const drawer = page.getByRole('dialog', { name: t.criarDrawer.tituloPrompt })
  const campo = drawer.getByRole('textbox', { name: t.criar.textareaLabel })
  await campo.fill('arroz de forno')
  const pergunta = page.getByRole('alertdialog')

  await page.keyboard.press('Escape')
  await pergunta.getByRole('button', { name: t.descarte.continuar }).click()
  await expect(pergunta).toHaveCount(0)
  await expect(campo).toHaveValue('arroz de forno')

  await drawer.getByRole('button', { name: t.criarDrawer.fechar }).click()
  await pergunta.getByRole('button', { name: t.descarte.descartar }).click()
  await expect(pergunta).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

/**
 * ADR-0067, adendo 2026-12-31: pede a receita, sai, volta e clica em qualquer lugar da tela. A Receita não pode
 * sumir; e, fechada no X, a gaveta reaberta leva de volta a ela.
 */
test('Receita pronta: clicar fora não fecha, e reabrir a gaveta leva até ela', async ({ page, isMobile, account }) => {
  void account
  const nonce = randomUUID().replace(/-/g, '').slice(0, 8)
  const titulo = `${E2E_CANARY_TITLE} ${nonce}`

  await page.goto('/pt-BR')
  await waitForHydration(page)
  const picker = await openCreate(page, isMobile)
  await picker.getByRole('button', { name: t.criarDrawer.metodoPromptTitulo }).click()
  const drawer = page.getByRole('dialog', { name: t.criarDrawer.tituloPrompt })
  // Tela baixa: o botão só aparece rolando, e o resultado tem de abrir do começo.
  const tela = page.viewportSize()!
  await page.setViewportSize({ width: tela.width, height: 300 })
  await drawer.getByRole('textbox', { name: t.criar.textareaLabel }).fill(`arroz de forno ${nonce}`)
  await drawer.getByRole('button', { name: t.criar.gerar }).click()
  await expect(drawer.getByRole('heading', { level: 1, name: titulo })).toBeVisible()
  await expect(drawer.getByText(t.criar.resultadoSucesso)).toBeInViewport()
  await page.setViewportSize(tela)

  // A faixa à esquerda do painel, na altura do meio da tela.
  const meio = page.viewportSize()!.height / 2
  await page.mouse.click(8, meio)
  if (isMobile) await page.touchscreen.tap(8, meio)
  await expect(drawer).toHaveAttribute('data-state', 'open')

  // Mesmo com a Receita rolada até o fim, o X continua à vista.
  await drawer.getByRole('button', { name: t.criar.criarOutra }).scrollIntoViewIfNeeded()
  const fechar = drawer.getByRole('button', { name: t.criarDrawer.fechar })
  await expect(fechar).toBeInViewport()
  await fechar.click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  const reaberta = await openCreate(page, isMobile)
  await reaberta.getByRole('link', { name: titulo }).click()
  await expect(page).toHaveURL(new RegExp(`${recipePath(titulo)}$`))
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
