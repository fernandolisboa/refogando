'use client'

/**
 * "Voltar" das telas de detalhe (receita, perfil). No HTML é um link para a home; no clique, quando há uma
 * tela anterior do app nesta aba, volta no HISTÓRICO (`history.go`) em vez de abrir a home. Voltar pelo
 * histórico devolve a tela de origem como ela estava (rolagem e o que ela tiver guardado para restaurar).
 * Ctrl/Cmd/Shift-clique e botão do meio seguem o link normal. Ver `@/lib/in-app-history`.
 */
import Link from '@/components/locale-link'
import { currentStepsBack } from '@/lib/in-app-history'
import { cn } from '@/lib/utils'

export function BackLink({ label, className }: { label: string; className?: string }) {
  return (
    <Link
      href="/"
      className={cn(
        'inline-flex min-h-6 items-center text-sm text-muted transition-colors hover:text-fg',
        className,
      )}
      onClick={(e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        const steps = currentStepsBack()
        if (steps == null) return
        e.preventDefault()
        window.history.go(-steps)
      }}
    >
      ← {label}
    </Link>
  )
}
