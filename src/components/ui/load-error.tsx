'use client'
/** Falha de carregamento de um trecho da tela: a mensagem (anunciada) e a nova tentativa. */
import { Button } from '@/components/ui/button'
import { useLocale } from '@/i18n/provider'

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { messages } = useLocale()
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3">
      <p className="text-sm font-medium text-fg">{message}</p>
      <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
        {messages.system.retry}
      </Button>
    </div>
  )
}
