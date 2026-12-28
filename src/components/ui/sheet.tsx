'use client'

import * as React from 'react'
import { Dialog as SheetPrimitive } from 'radix-ui'
import { XIcon } from 'lucide-react'

import { cn } from '@/lib/utils'

/**
 * Sheet — primitiva shadcn/ui de drawer (#163) sobre o Radix Dialog (monopacote `radix-ui`),
 * pintada com os tokens quentes da casa (ADR-0018). O Dialog dá de graça o que a issue exige
 * em a11y: `role=dialog`, trap de foco (foco move pro painel ao abrir e volta ao gatilho ao
 * fechar), overlay, Escape fecha e clique no overlay fecha; o gatilho ganha
 * `aria-expanded`/`aria-controls` ligados ao conteúdo. O nome acessível vem do `SheetTitle`
 * (aria-labelledby). Sem `dark:` — os tokens viram sozinhos via globals.css. Sem ring custom: o
 * :focus-visible global pinta o anel de páprica.
 *
 * Usado pelo menu mobile do header; por padrão entra pela esquerda (`side="left"`). Um único
 * `<SheetClose>` em cada link de nav fecha o painel ao navegar (a issue: "fecha ao navegar").
 */

function Sheet({ ...props }: React.ComponentProps<typeof SheetPrimitive.Root>) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />
}

function SheetTrigger({ ...props }: React.ComponentProps<typeof SheetPrimitive.Trigger>) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />
}

function SheetClose({ ...props }: React.ComponentProps<typeof SheetPrimitive.Close>) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />
}

function SheetPortal({ ...props }: React.ComponentProps<typeof SheetPrimitive.Portal>) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />
}

function SheetOverlay({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Overlay>) {
  return (
    <SheetPrimitive.Overlay
      data-slot="sheet-overlay"
      className={cn(
        'fixed inset-0 z-50 bg-fg/40 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
        className,
      )}
      {...props}
    />
  )
}

function SheetContent({
  className,
  children,
  side = 'left',
  showClose = true,
  closeLabel = 'Fechar',
  onPointerDownOutside,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Content> & {
  side?: 'top' | 'right' | 'bottom' | 'left' | 'center'
  showClose?: boolean
  closeLabel?: string
}) {
  return (
    <SheetPortal>
      <SheetOverlay />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        className={cn(
          'fixed z-50 flex flex-col gap-4 border-border bg-bg p-6 shadow-md transition ease-out data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:duration-200 data-[state=open]:duration-300',
          side === 'left' &&
            'inset-y-0 left-0 h-full w-3/4 max-w-sm border-r data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left',
          side === 'right' &&
            'inset-y-0 right-0 h-full w-3/4 max-w-sm border-l data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right',
          side === 'top' &&
            'inset-x-0 top-0 h-auto border-b data-[state=closed]:slide-out-to-top data-[state=open]:slide-in-from-top',
          side === 'bottom' &&
            'inset-x-0 bottom-0 h-auto border-t data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom',
          // Variante CENTRADA (#192/ADR-0021): modal de tarefa focada (editar a própria receita),
          // não drawer. Centro da viewport, largura confortável e altura limitada com rolagem
          // interna (formulários longos). Mantém os mesmos tokens/animação de fade do overlay.
          side === 'center' &&
            'inset-0 m-auto h-fit max-h-[90vh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-lg border data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
          className,
        )}
        {...props}
        // Clique num diálogo de confirmação aberto por cima não é "clique fora": o Radix só avalia o clique
        // depois que o diálogo já fechou, e a gaveta se achava a camada de cima (fechava, ou perguntava de
        // novo, ADR-0067).
        onPointerDownOutside={(e) => {
          const target = e.detail.originalEvent.target
          if (target instanceof Element && target.closest('[data-slot="confirm-dialog"]')) e.preventDefault()
          onPointerDownOutside?.(e)
        }}
      >
        {children}
        {showClose && (
          <SheetPrimitive.Close
            data-slot="sheet-close-x"
            aria-label={closeLabel}
            className="absolute top-2.5 right-2.5 inline-flex size-8 items-center justify-center rounded-md text-muted opacity-80 transition-opacity hover:opacity-100 hover:text-fg"
          >
            <XIcon className="size-5" />
          </SheetPrimitive.Close>
        )}
      </SheetPrimitive.Content>
    </SheetPortal>
  )
}

function SheetHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="sheet-header"
      className={cn('flex flex-col gap-1.5', className)}
      {...props}
    />
  )
}

function SheetTitle({ className, ...props }: React.ComponentProps<typeof SheetPrimitive.Title>) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn('font-display text-lg font-semibold text-brand-ink', className)}
      {...props}
    />
  )
}

function SheetDescription({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Description>) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn('text-sm text-muted', className)}
      {...props}
    />
  )
}

export {
  Sheet,
  SheetTrigger,
  SheetClose,
  SheetPortal,
  SheetOverlay,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
}
