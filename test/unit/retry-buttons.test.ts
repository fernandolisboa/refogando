import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'

/**
 * Guarda (review geral, parte 12): botão de "tentar de novo" é o `RetryButton`, que não deixa o foco cair no
 * `body` quando o bloco de erro sai da tela. Lê os arquivos; não precisa de banco nem de DOM.
 * Fora: `global-error-screen` (a tentativa troca o documento inteiro, não sobra para onde ir).
 */
const root = join(__dirname, '..', '..', 'src')
const RETRY = /\{(sys\.retry|messages\.system\.retry|retryLabel|m\.usuariosTentarDeNovo|m\.vocabTentarNovamente|m\.tentarNovamente|m\.tentarCarregarNovamente|messages\.\w+\.tentarCarregarNovamente|m\.redestilar|m\.retomar)\}/

const offenders = (readdirSync(root, { recursive: true }) as string[])
  .filter((f) => f.endsWith('.tsx') && !f.includes('global-error'))
  .filter((f) =>
    (readFileSync(join(root, f), 'utf8').match(/<Button\b(?:(?!<Button\b)[\s\S])*?<\/Button>/g) ?? []).some((b) =>
      RETRY.test(b),
    ),
  )

describe('tentar de novo', () => {
  it('nenhum usa o Button cru', () => {
    expect(offenders).toEqual([])
  })
})
