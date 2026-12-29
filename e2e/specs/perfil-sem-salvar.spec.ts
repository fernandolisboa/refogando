import { SEED_ADMIN } from '../fixtures/seed-data'
import { dismissTour, expect, t, test, waitForHydration } from '../fixtures/test'

/**
 * Texto do perfil não se perde (review geral, parte 9). Duas coisas que só o navegador real prova: a queda de
 * rede na volta à aba não desmonta o formulário (o `data` da sessão fica no Better Auth), e o `onNavigate` do
 * Next segura o link enquanto há mudança por salvar. Só lê o perfil do admin do seed: nada é salvo.
 */
test('perfil: a rede cair não apaga o texto, e sair por um link pergunta antes', async ({ page, baseURL }) => {
  const res = await page.request.post('/api/auth/sign-in/email', {
    headers: { origin: baseURL! },
    data: { email: SEED_ADMIN.email, password: SEED_ADMIN.password },
  })
  expect(res.status(), await res.text()).toBe(200)
  const body = (await res.json()) as { user: { id: string } }
  await dismissTour(page, body.user.id)

  await page.goto('/pt-BR/me/profile')
  await waitForHydration(page)
  const bio = page.getByLabel(t.perfil.bio)
  await bio.fill('cozinho aos domingos')

  await page.context().setOffline(true)
  const revalidacao = page.waitForEvent('requestfailed', (r) => r.url().includes('/api/auth/get-session'))
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await revalidacao
  await expect(bio).toHaveValue('cozinho aos domingos')
  await expect(page.getByRole('banner').getByRole('link', { name: t.nav.signIn })).toHaveCount(0)
  await page.context().setOffline(false)

  // O logo está no topo nos dois perfis (no celular, as seções ficam dentro do menu).
  const inicio = page.getByRole('banner').getByRole('link', { name: 'Refogando' })
  const pergunta = page.getByRole('alertdialog', { name: t.descarte.titulo })
  await inicio.click()
  await pergunta.getByRole('button', { name: t.descarte.continuar }).click()
  await expect(bio).toHaveValue('cozinho aos domingos')
  await expect(page).toHaveURL(/\/pt-BR\/me\/profile$/)

  await inicio.click()
  await pergunta.getByRole('button', { name: t.descarte.descartar }).click()
  await expect(page).toHaveURL(/\/pt-BR\/?$/)
})
