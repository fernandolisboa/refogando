import { cva, type VariantProps } from 'class-variance-authority'
import type * as React from 'react'

import { cn } from '@/lib/utils'

/**
 * NativeSelect — o ÚNICO estilo de `<select>` nativo do app (moldura, fundo e sombra iguais aos do `Input`).
 * É nativo de propósito (teclado, leitor de tela e roleta do celular de graça; testável por `selectOptions`).
 * Não usar `<select>` cru fora daqui (test/unit/form-controls.test.ts). `className` é só para LAYOUT
 * (largura, `shrink`); o tamanho sai de `uiSize`, para casar com o campo do lado:
 *  - `default`: 36px, ao lado de `Input` e botões;
 *  - `field`: a métrica do `fieldClassName` (formulários longos, texto do tamanho do formulário);
 *  - `sm`: 32px, linhas densas e rodapé.
 */
const nativeSelectVariants = cva(
  'rounded-md border border-input bg-card text-foreground shadow-sm transition-colors duration-150 ease-out disabled:cursor-not-allowed disabled:opacity-50',
  {
    variants: {
      uiSize: {
        default: 'h-9 px-2 text-sm',
        field: 'px-3 py-2',
        sm: 'h-8 px-1.5 text-xs',
      },
    },
    defaultVariants: { uiSize: 'default' },
  },
)

function NativeSelect({
  className,
  uiSize,
  ...props
}: React.ComponentProps<'select'> & VariantProps<typeof nativeSelectVariants>) {
  return <select data-slot="native-select" className={cn(nativeSelectVariants({ uiSize }), className)} {...props} />
}

export { NativeSelect }
