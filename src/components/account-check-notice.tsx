'use client'
/**
 * Aviso de que a leitura da sessão falhou (rede, 5xx, 429), com nova tentativa. Para telas com conteúdo
 * público, onde só as ações da conta dependem da sessão: um aviso por tela, nunca "Entre na sua conta", que
 * seria falso para quem está logado. Tela que é toda da conta usa o `LoadError` no lugar do conteúdo.
 *
 * Durante a nova tentativa o aviso vira "Carregando…" em vez de sumir: o conteúdo abaixo não pula, e uma
 * segunda falha é anunciada de novo.
 */
import { useState } from 'react'
import { useLocale } from '@/i18n/provider'
import { useAccountView } from '@/lib/use-account-view'
import { LoadError } from '@/components/ui/load-error'

export function AccountCheckNotice() {
  const { messages } = useLocale()
  const { view, retry } = useAccountView()
  const [failed, setFailed] = useState(false)
  // Estado ajustado no render (sem efeito): o `pending` não diz sozinho se já houve uma falha antes.
  if (view === 'unknown' ? !failed : view !== 'pending' && failed) setFailed(!failed)

  if (view === 'unknown') return <LoadError message={messages.system.contaNaoVerificada} onRetry={retry} />
  if (view === 'pending' && failed) {
    return (
      <p role="status" className="flex min-h-8 items-center text-sm text-muted">
        {messages.system.loading}
      </p>
    )
  }
  return null
}
