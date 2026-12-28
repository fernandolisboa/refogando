import { dismissTour, expect, fmt, t, test, waitForHydration } from '../fixtures/test'

/**
 * Cardápio no celular (review geral, parte 7): a linha da refeição é compacta (mover e porções abrem no botão
 * de opções; do tablet pra cima ficam à mostra) e tirar tem "Desfazer". Só o CSS decide o que aparece, por
 * isso o caso é de navegador.
 */
test('refeição compacta no celular, e tirar com "Desfazer"', async ({ page, account, isMobile }) => {
  await dismissTour(page, account.id)
  const hoje = await page.evaluate(() => new Intl.DateTimeFormat('en-CA').format(new Date()))
  const res = await page.request.post('/api/me/meal-plan/entries', {
    data: { note: 'Comer fora', day: hoje, slot: 'jantar' },
  })
  expect(res.status(), await res.text()).toBe(200)

  await page.goto('/pt-BR/me/meal-plan')
  await waitForHydration(page)
  const nome = { nome: 'Comer fora' }
  const mover = page.getByRole('combobox', { name: fmt(t.cardapio.moverPara, nome) })
  const opcoes = page.getByRole('button', { name: fmt(t.cardapio.opcoesRefeicao, nome) })
  if (isMobile) {
    await expect(opcoes).toBeVisible()
    await expect(mover).toBeHidden()
    await opcoes.click()
  } else {
    await expect(opcoes).toBeHidden()
  }
  await expect(mover).toBeVisible()

  await page.getByRole('button', { name: fmt(t.cardapio.remover, nome) }).click()
  const desfazer = page.getByRole('button', { name: fmt(t.cardapio.desfazerRemocao, nome) })
  await expect(desfazer).toBeFocused()
  await desfazer.click()
  await expect(desfazer).toHaveCount(0)
  await expect(page.getByRole('listitem', { name: nome.nome })).toBeFocused()
  await page.reload()
  await expect(page.getByRole('button', { name: fmt(t.cardapio.remover, nome) })).toBeVisible()
})
