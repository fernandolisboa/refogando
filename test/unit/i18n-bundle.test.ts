import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'

/**
 * Cada página baixa os textos de UM idioma (`src/i18n/locale-texts.tsx`). Um módulo de cliente que importe o
 * catálogo, ou um provider de idioma importado sem `import()`, volta a mandar os dois para todo mundo.
 */
const fontes = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.tsx?$/.test(f))
  .map((f) => ({ arquivo: join('src', f), texto: readFileSync(join('src', f), 'utf8') }))

// `import`/`export ... from` com valor (o `import type` some no build).
const importaValor = (texto: string, modulo: RegExp) =>
  [...texto.matchAll(/^(?:import|export)\s+(?!type\s)[^'"]*?from\s+['"]([^'"]+)['"]/gm)].some((m) => modulo.test(m[1]!))

describe('textos por idioma no bundle do navegador', () => {
  it('só o provider de cada idioma importa um catálogo entre os módulos de cliente', () => {
    const culpados = fontes
      .filter(({ texto }) => /^['"]use client['"]/m.test(texto))
      .filter(({ texto }) => importaValor(texto, /i18n\/messages/))
      .map(({ arquivo }) => arquivo)
      .sort()

    expect(culpados).toEqual(['src/i18n/locale-provider-en-us.tsx', 'src/i18n/locale-provider-pt-br.tsx'])
  })

  it('ninguém importa um provider de idioma sem import()', () => {
    const culpados = fontes
      .filter(({ texto }) => importaValor(texto, /locale-provider-/))
      .map(({ arquivo }) => arquivo)

    expect(culpados).toEqual([])
  })
})
