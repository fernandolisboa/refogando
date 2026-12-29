import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import { buttonVariants } from '@/components/ui/button'

/**
 * Toque (review geral, parte 12): 16px nos campos (sem zoom no iPhone) e 44px na ação principal, só com
 * `pointer: coarse`. O jsdom não tem ponteiro, então o que se confere são as classes e a regra.
 */
const root = join(__dirname, '..', '..', 'src')
const read = (f: string) => readFileSync(join(root, f), 'utf8')

describe('alvos de toque', () => {
  it.each(['default', 'destructive'] as const)('a ação %s tem 44px no toque em qualquer tamanho', (variant) => {
    for (const size of ['sm', 'default', 'lg', 'icon'] as const)
      expect(buttonVariants({ variant, size })).toContain('pointer-coarse:min-h-11')
  })

  it('o sm secundário e o ícone secundário seguem compactos', () => {
    expect(buttonVariants({ variant: 'secondary', size: 'sm' })).not.toContain('pointer-coarse:')
    expect(buttonVariants({ variant: 'ghost', size: 'icon' })).not.toContain('pointer-coarse:')
  })

  it('Input e NativeSelect têm 44px no toque', () => {
    expect(read('components/ui/input.tsx')).toContain('pointer-coarse:min-h-11')
    expect(read('components/ui/native-select.tsx').match(/pointer-coarse:min-h-11/g)).toHaveLength(2)
  })

  it('os campos têm 16px no toque, fora de @layer', () => {
    const css = read('app/globals.css')
    expect(css).toMatch(
      /^@media \(pointer: coarse\) \{\n {2}input:not\(\[type='checkbox'\], \[type='radio'\]\),\n {2}textarea,\n {2}select \{\n {4}font-size: max\(16px, 1rem\);/m,
    )
  })
})
