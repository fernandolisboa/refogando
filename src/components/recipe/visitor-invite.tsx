'use client'
/**
 * O convite ao Visitante nos caminhos de criar (gaveta "Nova receita"): diz que é preciso ter conta antes
 * de a pessoa preencher qualquer coisa, com "Criar conta" e "Entrar". O gate de escrita é do servidor.
 */
import Link from '@/components/locale-link'
import { useLocale } from '@/i18n/provider'
import { Button } from '@/components/ui/button'

export function VisitorInvite({ message, returnTo }: { message: string; returnTo: string }) {
  const { messages } = useLocale()
  const query = `?returnTo=${encodeURIComponent(returnTo)}`
  return (
    <div className="flex flex-col gap-3">
      <p className="text-muted">{message}</p>
      <div className="flex flex-wrap gap-3">
        <Button asChild>
          <Link href={`/sign-up${query}`}>{messages.auth.criarConta}</Link>
        </Button>
        <Button asChild variant="secondary">
          <Link href={`/sign-in${query}`}>{messages.nav.signIn}</Link>
        </Button>
      </div>
    </div>
  )
}
