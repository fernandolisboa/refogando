'use client'
/**
 * Diálogo de confirmação da casa (ADR-0067), sobre o Radix AlertDialog: `role="alertdialog"`, trap de foco,
 * foco inicial em "cancelar" (a saída segura), Escape cancela, clique fora NÃO fecha. Empilha por cima de um
 * `Sheet`: o Escape para na camada de cima (pilha do Radix) e o clique é ignorado pelo `SheetContent`, que
 * reconhece o `data-slot="confirm-dialog"`. É o único
 * diálogo de "tem certeza?" da casa (descartar texto, apagar, publicar mudança); o ESLint (`no-alert`)
 * proíbe o `window.confirm`.
 *
 * Controlado, e o confirmar NÃO fecha sozinho: quem chama fecha (na hora, em `onConfirm`, ou depois da
 * resposta do servidor, com `pending` enquanto espera). Os textos chegam já localizados.
 *
 * O foco volta para onde estava quando o diálogo abriu (não há `Trigger`: o Radix sozinho o jogaria no
 * `body`). Se a ação confirmada tirou esse botão da tela (ou o desabilitou), vai para `fallbackFocus`; quem
 * cancela nunca é mandado para lá.
 */
import * as React from 'react'
import { AlertDialog } from 'radix-ui'
import { Button } from '@/components/ui/button'

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
  destructive = false,
  pending = false,
  pendingLabel,
  error,
  fallbackFocus,
}: {
  open: boolean
  /** `false` quando a pessoa desiste (botão de cancelar ou Escape). */
  onOpenChange: (open: boolean) => void
  title: React.ReactNode
  /** Sem ela, o título precisa bastar como pergunta. */
  description?: React.ReactNode
  confirmLabel: string
  cancelLabel: string
  onConfirm: () => void
  /** Ação que apaga ou descarta algo. */
  destructive?: boolean
  /** A ação está em curso: os dois botões e o Escape ficam travados. */
  pending?: boolean
  /** Rótulo do botão de confirmar enquanto `pending`. */
  pendingLabel?: string
  /** A última tentativa falhou: a mensagem fica no diálogo, com o confirmar como nova tentativa. */
  error?: string | null
  /** Para onde o foco vai quando o botão de origem sumiu ou ficou desabilitado. */
  fallbackFocus?: () => HTMLElement | null
}) {
  const returnFocusRef = React.useRef<HTMLElement | null>(null)
  const confirmedRef = React.useRef(false)
  const confirmRef = React.useRef<HTMLButtonElement>(null)

  // O botão fica desabilitado durante a ação e perde o foco: na falha, ele volta como "tentar de novo".
  React.useEffect(() => {
    if (error && !pending) confirmRef.current?.focus()
  }, [error, pending])

  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) confirmedRef.current = false // desistiu (cancelar ou Escape)
        onOpenChange(next)
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Overlay data-slot="confirm-dialog" className="fixed inset-0 z-50 bg-fg/40 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <AlertDialog.Content
          data-slot="confirm-dialog"
          {...(description ? {} : { 'aria-describedby': undefined })}
          className="fixed inset-0 z-50 m-auto flex h-fit max-h-[90vh] w-[calc(100%-2rem)] max-w-md flex-col gap-4 overflow-y-auto rounded-lg border border-border bg-bg p-6 shadow-md data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
          onOpenAutoFocus={() => {
            confirmedRef.current = false
            returnFocusRef.current =
              document.activeElement instanceof HTMLElement ? document.activeElement : null
          }}
          onCloseAutoFocus={(e) => {
            const target = returnFocusRef.current
            returnFocusRef.current = null
            // `body` = o clique não focou o botão (Safari): conta como sem origem.
            const usable = target && target !== document.body && target.isConnected && !target.matches(':disabled')
            const next = usable ? target : confirmedRef.current ? fallbackFocus?.() : null
            if (!next) return
            e.preventDefault()
            next.focus()
          }}
          onEscapeKeyDown={(e) => {
            if (pending) e.preventDefault()
          }}
        >
          <AlertDialog.Title className="font-display text-lg font-semibold text-fg">
            {title}
          </AlertDialog.Title>
          {description && (
            <AlertDialog.Description className="text-sm text-muted">
              {description}
            </AlertDialog.Description>
          )}
          {error && (
            <p role="alert" className="text-sm font-medium text-fg">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-3">
            <AlertDialog.Cancel asChild>
              <Button type="button" variant="secondary" disabled={pending}>
                {cancelLabel}
              </Button>
            </AlertDialog.Cancel>
            <Button
              ref={confirmRef}
              type="button"
              variant={destructive ? 'destructive' : 'default'}
              onClick={() => {
                confirmedRef.current = true
                onConfirm()
              }}
              disabled={pending}
              aria-busy={pending || undefined}
            >
              {pending && pendingLabel ? pendingLabel : confirmLabel}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
