import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it, expect } from 'vitest'

/**
 * Cada página baixa os textos de UM idioma (`src/i18n/locale-texts.tsx`). Um catálogo alcançado por import a
 * partir de um módulo de cliente, ou um provider de idioma importado sem `import()`, volta a mandar os dois
 * para todo mundo.
 */
const PROVIDERS = ['src/i18n/locale-provider-en-us.tsx', 'src/i18n/locale-provider-pt-br.tsx']

const ler = (arquivo: string) => readFileSync(arquivo, 'utf8')

/** `import`/`export ... from` com valor (o `import type` some no build) e, se pedido, `import()`. */
function importados(arquivo: string, comDinamicos = true): string[] {
  const texto = ler(arquivo)
  const estaticos = [...texto.matchAll(/^(?:import|export)\s+(?!type\s)(?:[^'"]*?\sfrom\s+)?['"]([^'"]+)['"]/gm)]
  const dinamicos = comDinamicos ? [...texto.matchAll(/(?<!typeof )\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)] : []
  return [...estaticos, ...dinamicos].flatMap((m) => {
    const alvo = m[1]!
    const base = alvo.startsWith('@/') ? join('src', alvo.slice(2)) : alvo.startsWith('.') ? join(dirname(arquivo), alvo) : null
    if (!base) return []
    const achado = [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')].find(
      (c) => existsSync(c) && statSync(c).isFile(),
    )
    return achado ? [achado] : []
  })
}

const fontes = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.tsx?$/.test(f))
  .map((f) => join('src', f))

describe('textos por idioma no bundle do navegador', () => {
  it('a partir dos módulos de cliente, só o provider de cada idioma alcança um catálogo', () => {
    const fila = fontes.filter((f) => /^['"]use client['"]/m.test(ler(f)))
    const vistos = new Set(fila)
    const vazamentos: string[] = []
    for (let arquivo = fila.pop(); arquivo; arquivo = fila.pop()) {
      for (const alvo of importados(arquivo)) {
        if (alvo.startsWith('src/i18n/messages/')) {
          if (!PROVIDERS.includes(arquivo)) vazamentos.push(`${arquivo} -> ${alvo}`)
        } else if (!vistos.has(alvo)) {
          vistos.add(alvo)
          fila.push(alvo)
        }
      }
    }

    expect(vistos.size).toBeGreaterThan(100)
    expect(vazamentos).toEqual([])
  })

  it('ninguém importa um provider de idioma sem import()', () => {
    const culpados = fontes.filter((f) => importados(f, false).some((alvo) => PROVIDERS.includes(alvo)))

    expect(culpados).toEqual([])
  })
})
