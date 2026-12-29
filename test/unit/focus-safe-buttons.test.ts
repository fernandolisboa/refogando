/**
 * `<button disabled>` cru derruba o foco do teclado quando trava durante um envio (R20). O que trava usa
 * `ui/focus-safe-button` ou o `Button` (ADR-0018).
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = join(process.cwd(), 'src')

/** Trechos `<button ...>` (a tag de abertura), com `{...}` e textos entre aspas pulados. */
function buttonTags(source: string): string[] {
  const tags: string[] = []
  for (const match of source.matchAll(/<button(?=\s)/g)) {
    let depth = 0
    let quote = ''
    let i = match.index
    for (; i < source.length; i++) {
      const c = source[i]
      if (quote) {
        if (c === quote) quote = ''
      } else if (depth > 0 && (c === '"' || c === "'" || c === '`')) quote = c
      else if (c === '{') depth++
      else if (c === '}') depth--
      else if (c === '>' && depth === 0) break
    }
    tags.push(source.slice(match.index, i))
  }
  return tags
}

describe('botões que travam', () => {
  it('nenhum <button> cru com disabled', () => {
    const offenders = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.tsx') && !file.endsWith('focus-safe-button.tsx'))
      .filter((file) => buttonTags(readFileSync(join(SRC, file), 'utf8')).some((tag) => /\sdisabled[=\s]/.test(tag)))
    expect(offenders).toEqual([])
  })
})
