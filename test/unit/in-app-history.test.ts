import { describe, it, expect } from 'vitest'
import { stepsBackInApp } from '@/lib/in-app-history'
import { recipeLocalePaths, samePagePathnames } from '@/i18n/page-paths'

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

describe('stepsBackInApp com âncoras', () => {
  const at = (path: string) => `https://app.example/pt-BR${path}`

  it('não para numa entrada criada por âncora: recua até a que o router criou', () => {
    const urls = [at('/u/ana'), at('/u/ana#perfil-receitas'), at('/u/ana#conteudo'), at('/recipes/x')]
    expect(stepsBackInApp(urls, 3)).toBe(3)
  })

  it('uma entrada com âncora vinda de outra página é o próprio destino', () => {
    expect(stepsBackInApp([at('/'), at('/guia#passo'), at('/recipes/x')], 2)).toBe(1)
  })
})

describe('stepsBackInApp depois de trocar o idioma', () => {
  const at = (path: string) => `https://app.example${path}`
  const samePage = samePagePathnames(recipeLocalePaths('abc', { 'pt-BR': 'tiramisu', 'en-US': 'tiramisu-1' }))

  it('pula a mesma tela com o slug do outro idioma', () => {
    const urls = [at('/pt-BR'), at('/pt-BR/recipes/tiramisu'), at('/en-US/recipes/tiramisu-1')]
    expect(stepsBackInApp(urls, 2, samePage)).toBe(2)
  })

  it('não pula outra receita que tem neste idioma o slug que esta tem no outro', () => {
    const urls = [at('/pt-BR'), at('/pt-BR/recipes/tiramisu-1'), at('/pt-BR/recipes/tiramisu')]
    expect(stepsBackInApp(urls, 2, samePage)).toBe(1)
  })
})
