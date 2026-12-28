import { describe, it, expect, vi, beforeEach } from 'vitest'

/**
 * Entrar e criar conta com sessão aberta (review geral N9): vai ao destino, no idioma da tela.
 */
const redirect = vi.fn((url: string) => {
  throw new Error(`REDIRECT ${url}`)
})
vi.mock('next/navigation', () => ({ redirect: (url: string) => redirect(url) }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
const getSession = vi.fn()
vi.mock('@/lib/auth', () => ({ getAuth: () => ({ api: { getSession } }) }))

import { redirectIfSignedIn } from '@/server/auth/redirect-if-signed-in'

beforeEach(() => {
  redirect.mockClear()
  getSession.mockReset()
})

describe('redirectIfSignedIn', () => {
  it('com sessão: redireciona ao destino prefixado com o idioma', async () => {
    getSession.mockResolvedValue({ user: { id: 'u1' } })
    await expect(redirectIfSignedIn('en-US', '/me/saved')).rejects.toThrow('REDIRECT /en-US/me/saved')
    await expect(redirectIfSignedIn('pt-BR', '/')).rejects.toThrow('REDIRECT /pt-BR')
  })

  it('sem sessão: não redireciona', async () => {
    getSession.mockResolvedValue(null)
    await redirectIfSignedIn('pt-BR', '/me/saved')
    expect(redirect).not.toHaveBeenCalled()
  })

  it('falha ao ler a sessão: mostra o formulário', async () => {
    getSession.mockRejectedValue(new Error('banco fora'))
    await redirectIfSignedIn('pt-BR', '/me/saved')
    expect(redirect).not.toHaveBeenCalled()
  })

  it('sinal do Next (digest) segue adiante', async () => {
    getSession.mockRejectedValue(Object.assign(new Error('dinâmico'), { digest: 'DYNAMIC_SERVER_USAGE' }))
    await expect(redirectIfSignedIn('pt-BR', '/')).rejects.toThrow('dinâmico')
  })
})
