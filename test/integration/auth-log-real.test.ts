import { afterEach, describe, expect, it, vi } from 'vitest'
import { POST as authPost } from '@/app/api/auth/[...all]/route'
import { resetAuthForTests } from '@/lib/auth'
import { setMailer } from '@/server/deps'
import { FakeMailer } from '@/server/mail/mailer'
import { seedUser } from '../helpers/users'

/**
 * #469/#276 — o e-mail digitado não vai para o log. `auth-log.test.ts` fixa o filtro pelos TEXTOS das linhas da
 * lib; aqui os fluxos reais rodam contra a versão instalada, para uma atualização que mude o texto (ou acrescente
 * o e-mail a outra linha) reprovar.
 */

function post(path: string, body: unknown): Promise<Response> {
  return authPost(
    new Request(`http://localhost/api/auth${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  )
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Better Auth não loga o e-mail digitado', () => {
  it('login que falha, reset sem conta, cadastro repetido e conta sem senha', async () => {
    setMailer(new FakeMailer())
    resetAuthForTests()
    await seedUser({ email: 'sem-senha@log-real.test' })
    const lines: string[] = []
    for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
      vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
        lines.push(args.map((a) => (a instanceof Error ? `${a.message}\n${a.stack}` : JSON.stringify(a))).join(' '))
      })
    }

    const password = 'senha-super-secreta-123'
    await post('/sign-in/email', { email: 'ninguem@log-real.test', password })
    await post('/sign-in/email', { email: 'sem-senha@log-real.test', password })
    await post('/request-password-reset', { email: 'fantasma@log-real.test', redirectTo: '/pt-BR/reset-password' })
    await post('/sign-up/email', { email: 'sem-senha@log-real.test', password, name: 'Ana' })

    expect(lines.filter((l) => l.includes('@log-real.test'))).toEqual([])
  })
})
