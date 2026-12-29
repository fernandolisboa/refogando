'use client'
/**
 * O que uma tela pessoal deve mostrar a partir da sessão, sem confundir falha de rede com "saiu": o Better
 * Auth mantém o `data` quando o refetch falha (sem rede no mercado) e só o zera no 401 (e o `useSession` do
 * app já esconde esse erro enquanto há `data`). Mesma regra do `SessionLossGuard`.
 *
 * - `in`: há sessão (mesmo que a última revalidação tenha falhado); a tela fica.
 * - `unknown`: não deu para saber (rede, 5xx, 429); oferecer nova tentativa, nunca "entre na sua conta".
 * - `out`: o servidor disse que não há sessão.
 */
import { useSession } from '@/lib/auth-client'

export type AccountView = 'pending' | 'in' | 'unknown' | 'out'

export function useAccountView(): { view: AccountView; retry: () => void } {
  const session = useSession()
  const failed = session.error != null && (session.error as { status?: unknown }).status !== 401
  const view: AccountView = session.isPending ? 'pending' : session.data ? 'in' : failed ? 'unknown' : 'out'
  return { view, retry: () => void session.refetch() }
}
