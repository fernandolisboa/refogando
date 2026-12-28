import { describe, it, expect } from 'vitest'
import { stepsBackInApp } from '@/lib/in-app-history'

const u = (path: string) => `https://refogando.example${path}`
const steps = (...paths: string[]) => stepsBackInApp(paths.map(u), paths.length - 1)

describe('stepsBackInApp (o "Voltar" das telas de detalhe)', () => {
  it('volta à tela anterior do app', () => {
    expect(steps('/pt-BR/me/pantry', '/pt-BR/recipes/bolo')).toBe(1)
    expect(steps('/pt-BR?q=ovo', '/pt-BR/recipes/bolo')).toBe(1)
    expect(steps('/pt-BR', '/pt-BR/recipes/torta', '/pt-BR/recipes/bolo')).toBe(1)
  })

  it('sem entrada anterior (chegou de fora, aba nova) ⇒ null: segue o link para a home', () => {
    expect(steps('/pt-BR/recipes/bolo')).toBeNull()
  })

  it('pula as entradas da própria receita (âncora de passo, ?original=1)', () => {
    expect(steps('/pt-BR', '/pt-BR/recipes/bolo', '/pt-BR/recipes/bolo#passo-2')).toBe(2)
    expect(steps('/pt-BR/recipes/bolo?original=1', '/pt-BR/recipes/bolo')).toBeNull()
  })

  it('pula as telas de entrar na conta', () => {
    expect(
      steps('/pt-BR/cooks', '/pt-BR/recipes/bolo', '/pt-BR/sign-in?returnTo=x', '/pt-BR/recipes/bolo'),
    ).toBe(3)
    expect(steps('/en-US/recipes/cake', '/en-US/sign-up', '/en-US/recipes/cake')).toBeNull()
  })

  it('entrada sem URL ⇒ null', () => {
    expect(stepsBackInApp([null, u('/pt-BR/recipes/bolo')], 1)).toBeNull()
    expect(stepsBackInApp([], 0)).toBeNull()
  })
})
