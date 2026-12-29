'use client'

/**
 * Checkbox (shadcn/ui — ADR-0018): estrutura + a11y do Radix, pele 100% Refogando.
 * A aparência (tamanho, moldura, marcado, desabilitado) mora no globals.css, na MESMA regra do
 * `<input type="checkbox">` nativo, via `data-slot="checkbox"`. O check é o ícone Lucide, traço encorpado.
 */
import { Checkbox as CheckboxPrimitive } from 'radix-ui'
import { Check } from 'lucide-react'

import { FocusSafeButton } from '@/components/ui/focus-safe-button'
import { cn } from '@/lib/utils'

function Checkbox({ className, ...props }: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        'peer transition-colors duration-150 ease-out',
        className,
      )}
      {...props}
      asChild
    >
      {/* Marcar um item costuma travar a caixa até a resposta: sem isto o foco cairia no `body`. */}
      <FocusSafeButton>
        <CheckboxPrimitive.Indicator className="flex items-center justify-center text-current">
          <Check className="size-3.5" strokeWidth={2.5} aria-hidden />
        </CheckboxPrimitive.Indicator>
      </FocusSafeButton>
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }
