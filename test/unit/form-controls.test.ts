import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'

/**
 * Guardas de componentes e contraste (review geral, parte 6): um estilo só para `<select>`, caixa de marcar e
 * botão de opção, e os pares de cor que o axe reprovou. Lê os arquivos; não precisa de banco nem de DOM.
 */
const root = join(__dirname, '..', '..')
const css = readFileSync(join(root, 'src/app/globals.css'), 'utf8')

const sources = (readdirSync(join(root, 'src'), { recursive: true }) as string[])
  .filter((f) => f.endsWith('.tsx'))
  // Sem os blocos de comentário, que citam `<input type="checkbox">` em prosa.
  .map((f) => ({ file: f, code: readFileSync(join(root, 'src', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '') }))

/** Luminância relativa (WCAG) de `oklch(L C H)`. */
function luminance([L, C, H]: number[]): number {
  const a = C * Math.cos((H * Math.PI) / 180)
  const b = C * Math.sin((H * Math.PI) / 180)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  const clamp = (v: number) => Math.min(1, Math.max(0, v))
  return (
    0.2126 * clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) +
    0.7152 * clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) +
    0.0722 * clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
  )
}

function tokens(block: string): Record<string, number[]> {
  const out: Record<string, number[]> = {}
  for (const [, name, l, c, h] of block.matchAll(/--color-([\w-]+): oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)/g)) {
    out[name] = [Number(l), Number(c), Number(h)]
  }
  return out
}

const light = tokens(css.slice(css.indexOf('@theme {'), css.indexOf('\n@theme inline')))
const dark = { ...light, ...tokens(css.slice(css.indexOf('\n.dark {'), css.indexOf('@layer base'))) }

function contrast(theme: Record<string, number[]>, fg: string, bg: string): number {
  const [hi, lo] = [luminance(theme[fg]), luminance(theme[bg])].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** `--color-destructive-foreground: var(--color-bg);` → `bg`. */
const alias = (name: string) => new RegExp(`--color-${name}: var\\(--color-([\\w-]+)\\)`).exec(css)![1]

describe.each([
  ['claro', light],
  ['escuro', dark],
])('contraste no tema %s', (_, theme) => {
  it('texto do botão destructive sobre o âmbar passa AA', () => {
    expect(contrast(theme, alias('destructive-foreground'), alias('destructive'))).toBeGreaterThanOrEqual(4.5)
  })

  it('moldura da caixa de marcar passa 3:1 sobre o canvas e o card', () => {
    expect(contrast(theme, 'muted', 'bg')).toBeGreaterThanOrEqual(3)
    expect(contrast(theme, 'muted', 'surface')).toBeGreaterThanOrEqual(3)
  })
})

describe('um estilo só para os campos de escolha', () => {
  it('nenhum <select> cru fora do NativeSelect', () => {
    const offenders = sources
      .filter((s) => s.file !== join('components', 'ui', 'native-select.tsx'))
      .filter((s) => /<select\s*\n|<select [a-zA-Z]/.test(s.code))
      .map((s) => s.file)
    expect(offenders).toEqual([])
  })

  it('caixa e botão de opção não levam tamanho, margem ou cor próprios', () => {
    // Um utilitário vence `@layer base` e desfaz o desenho e o alvo de 24px do globals.css.
    const offenders: string[] = []
    for (const { file, code } of sources) {
      // Do `<input` (ou `<Checkbox`) ao `/>` que o fecha.
      for (const [tag] of code.matchAll(/<(input|Checkbox)\b[\s\S]*?\/>/g)) {
        const choice = tag.startsWith('<Checkbox') || /type="(checkbox|radio)"/.test(tag)
        if (!choice || /className="sr-only"/.test(tag)) continue
        if (/className=[^\n]*\b(size-|h-\d|w-\d|m[trblxy]?-|accent-|border-|bg-|rounded)/.test(tag)) offenders.push(`${file}: ${tag}`)
      }
    }
    expect(offenders).toEqual([])
  })
})
