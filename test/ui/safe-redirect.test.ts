import { describe, it, expect } from 'vitest'
import { safeInternalPath, postAuthPath } from '@/domain/safe-redirect'

describe('safeInternalPath — guarda anti open-redirect (#308)', () => {
  it('passa caminhos internos relativos', () => {
    expect(safeInternalPath('/cooks')).toBe('/cooks')
    expect(safeInternalPath('/pt-BR/cooks')).toBe('/pt-BR/cooks')
    expect(safeInternalPath('/u/ana?x=1#y')).toBe('/u/ana?x=1#y')
  })

  it.each([
    ['vazio/nullish', undefined],
    ['protocol-relative', '//evil.com'],
    ['absoluto http', 'http://evil.com'],
    ['esquema javascript', 'javascript:alert(1)'],
    ['não começa com /', 'cooks'],
    ['backslash', '/\\evil.com'],
    ['control char', `/co${String.fromCharCode(10)}oks`],
    ['gigante', '/' + 'a'.repeat(600)],
    ['dot segment que vira protocol-relative', '/..//evil.com/x'],
    ['o mesmo com locale', '/pt-BR/..//evil.com/x'],
    ['dot segment codificado', '/a/%2e%2E//evil.com'],
    ['ponto simples', '/.//evil.com'],
    ['dot segment no fim', '/a/..'],
    ['barra dupla no meio', '/pt-BR//evil.com'],
    ['parâmetro repetido', ['/cooks', '/outra']],
  ])('rejeita %s → "/"', (_label, raw) => {
    expect(safeInternalPath(raw)).toBe('/')
  })

  it.each(['/?q=a//b', '/create?q=..', '/u/ana#../x', '/recipes/feijao-v1.5', '/a/...'])(
    'ponto e barra dupla fora de segmento (ou na query/hash) passam: %s',
    (raw) => {
      expect(safeInternalPath(raw)).toBe(raw)
    },
  )
})

describe('postAuthPath — destino depois de entrar (review geral N9)', () => {
  it('mantém o destino do app, com query e hash', () => {
    expect(postAuthPath('/pt-BR/me/saved')).toBe('/pt-BR/me/saved')
    expect(postAuthPath('/me/profile#seus-dados')).toBe('/me/profile#seus-dados')
    expect(postAuthPath('/create?q=feijao')).toBe('/create?q=feijao')
  })

  it.each([
    '/sign-in',
    '/pt-BR/sign-up',
    '/en-US/sign-in?returnTo=%2Fx',
    '/pt-BR/forgot-password',
    '/reset-password?token=abc',
    '/pt-BR/verify-email',
  ])('tela de conta não é destino: %s → "/"', (raw) => {
    expect(postAuthPath(raw)).toBe('/')
  })

  it('segue a guarda anti open-redirect', () => {
    expect(postAuthPath('//evil.com')).toBe('/')
    expect(postAuthPath(undefined)).toBe('/')
  })
})
