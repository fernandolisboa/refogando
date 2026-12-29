'use client'
/**
 * Slot de estado de autenticação no header (issue #55). Ponto de verdade do estado de
 * sessão na chrome: lê `useSession` do cliente Better Auth (@/lib/auth-client), que fala
 * com o route handler `/api/auth/[...all]` via fetch (ADR-0010). Isolamento preservado
 * (#4.AC4): o slot só fala com /api/auth — NUNCA com endpoint de Receita nem o seam
 * logado.
 *
 * O slot em si gateia por PRESENÇA de sessão (menu vs "Entrar"); o ÚNICO uso de papel é a
 * afordância do item "Painel" dentro do menu (#125, fail-closed — LANDMINE #51), que o /admin
 * sempre revalida server-side. Não há decisão de ACESSO aqui, só de exibição.
 *
 * Estados tratados:
 * - carregando (isPending): espaçador puramente visual com dimensão concreta (sem CLS).
 *   É `aria-hidden` (sai da árvore de a11y) — não anuncia "carregando"; é só reserva de
 *   espaço pra a barra não pular. Sem `aria-busy` aqui: num nó aria-hidden ele seria morto;
 * - falha de leitura (rede, 5xx, 429, sem sessão em mãos): não se sabe se a pessoa entrou, então nem menu
 *   nem "Entrar": um botão de nova tentativa. A leitura pública segue livre (o gate de escrita é do servidor);
 * - anônimo (o servidor disse que não há sessão): Link "Entrar" → /sign-in;
 * - autenticado (#267): avatar + nome viram o GATILHO de um menu dropdown (Radix) com os atalhos
 *   da conta — Ver meu perfil público (`/u/<handle>`), Editar perfil (`/me/profile`), Painel
 *   (`/admin`, só curador+), tema e idioma, e Sair (signOut + refetch). "Painel" e "Sair" deixaram a nav/cluster
 *   e passaram a morar AQUI; por isso o gating de papel (#125/#51, fail-closed) também vive aqui.
 */
import { useEffect, useRef } from 'react'
import Link from '@/components/locale-link'
import { usePathname } from 'next/navigation'
import { ChevronDownIcon } from 'lucide-react'
import { useLocale } from '@/i18n/provider'
import { localePrefixedPath } from '@/i18n/locale-path'
import { useSession, signOut } from '@/lib/auth-client'
import { useAccountView } from '@/lib/use-account-view'
import { useOnTabReturn } from '@/components/use-tab-return'
import { forgetTabs } from '@/components/nav/last-tab-store'
import { PreferencesMenuItems } from '@/components/preferences-menu-items'
import { Button } from '@/components/ui/button'
import { LoadError } from '@/components/ui/load-error'
import { RetryButton } from '@/components/ui/retry-button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Avatar } from '@/components/profile/avatar'
import { isRole } from '@/domain/user'
import { decideRole } from '@/domain/access'
import { announceSignOut } from '@/components/session-loss-guard'
import { forceReload } from '@/lib/forced-reload'
import { leaveThen } from '@/lib/leave-guard'

export function AuthSlot({
  preferences = true,
}: {
  /** Idioma e tema no menu da conta (review geral N8). `false` no menu do celular, que já os mostra fora dele. */
  preferences?: boolean
}) {
  const { locale, messages } = useLocale()
  const { data: session, isPending, refetch } = useSession()
  const account = useAccountView()
  const pathname = usePathname()
  // `firstNavRef` e os dois efeitos ficam ACIMA de todos os early returns (regra dos hooks:
  // ordem incondicional). São PURAMENTE aditivos — não mudam nada do comportamento abaixo.
  const firstNavRef = useRef(true)

  // Atualização graceful (B), ADR-0028 dec 5: o servidor lê o papel VIVO do DB a cada request
  // (`cookieCache:false`), então promover alguém reflete no próximo request — só falta o cliente
  // refazer o get-session. O `useSession` do AuthSlot cacheia e não refaz sozinho quando um admin
  // muda o papel de OUTRA pessoa. Efeito A: refetch na volta à aba — `focus` e `visibilitychange`
  // coalescidos em UM get-session (useOnTabReturn). O AuthSlot é DONO desse refetch: o do próprio
  // Better Auth está desligado (`refetchOnWindowFocus:false` em auth-client.ts). Sem listeners
  // enquanto pendente. Anônimo também instala — get-session anônimo inofensivo; o benefício do
  // visitante ao update vem do AppUpdateGuard, não deste refetch.
  useOnTabReturn(() => void refetch(), !isPending)

  // Efeito B: refetch ao NAVEGAR (soft nav). O AuthSlot mora no SiteHeader persistente, então o
  // `useSession` nunca refaz sozinho numa navegação client-side; isto fecha a metade "ao navegar"
  // do ADR-0028 dec 5(B) — a promoção de papel reflete conforme a pessoa clica, sem reload.
  useEffect(() => {
    if (firstNavRef.current) {
      // Pula a 1ª execução pra não duplicar o fetch de mount do próprio useSession.
      firstNavRef.current = false
      return
    }
    refetch()
  }, [refetch, pathname])

  // Carregando: reserva o espaço (altura ~igual ao btnPrimarySm, largura mínima cobrindo
  // "Entrar"/"Sair"/nome curto) pra a barra não pular quando a sessão resolver.
  if (isPending) {
    return <span aria-hidden="true" className="inline-flex h-8 min-w-[5rem] items-center" />
  }

  if (account.view === 'unknown') {
    const motivo = messages.system.contaNaoVerificada
    // No menu do celular o motivo vai escrito: no toque, o `title` não aparece.
    if (!preferences) return <LoadError message={motivo} onRetry={account.retry} />
    return (
      <RetryButton
        variant="secondary"
        size="sm"
        title={motivo}
        onClick={account.retry}
      >
        {messages.system.retry}
      </RetryButton>
    )
  }

  // Anônimo (sem sessão): afordância de "Entrar".
  // variant="secondary" (não primária): no header a única ação destacada é o pill "Criar"
  // (protótipo). "Entrar" é silenciosa.
  if (!session) {
    const returnTo = pathname ?? '/'
    return (
      <Button asChild variant="secondary" size="sm">
        <Link href={`/sign-in?returnTo=${encodeURIComponent(returnTo)}`}>{messages.nav.signIn}</Link>
      </Button>
    )
  }

  const nameOrEmail = session.user.name || session.user.email
  // Papel cru → Role|null (mesma normalização fail-closed do header/#51): papel null/desconhecido
  // NUNCA mostra "Painel". `decideRole` é a fonte única da afordância; o /admin revalida server-side.
  const rawRole = (session.user as { role?: string | null }).role
  const role = typeof rawRole === 'string' && isRole(rawRole) ? rawRole : null
  const showPainel = decideRole(role, 'curador') === 'allow'
  // `handle` vem da sessão por leitura de runtime NÃO-tipada (mesmo padrão do `role`): é um
  // additionalField do Better Auth (input:false) e coluna notNull — o servidor sempre o serializa,
  // mesmo o tipo do cliente não o conhecendo. Guard defensivo: o item "Ver meu perfil público" só
  // aparece com handle não-vazio (degradação graciosa — o link nunca aponta pra `/u/undefined`).
  const handle = (session.user as { handle?: string | null }).handle

  // signOut + refetch: numa falha de transporte do signOut (offline) o finally NÃO deixa promise
  // rejeitada não-tratada e ainda re-busca a sessão pra a chrome refletir o estado real do servidor.
  // Quando a sessão some, o `SessionLossGuard` (raiz) recarrega a página: tela protegida não fica aberta.
  const doSignOut = async () => {
    // ADR-0043: a última aba de "Minhas receitas"/"Planejar" é deste aparelho, não da conta. Apaga antes
    // e de novo depois: uma navegação entre abas DURANTE o signOut (sessão ainda logada) regravaria a chave.
    forgetTabs()
    try {
      const res = await signOut()
      forgetTabs()
      if (res && !res.error) {
        announceSignOut()
        forceReload()
      }
    } finally {
      await refetch()
    }
  }

  return (
    // modal={false}: menu pequeno, não precisa scroll-lock; e evita empilhar pointer-lock quando
    // o gatilho mora dentro do drawer mobile (Radix Dialog). Esc/clique-fora/foco-de-volta seguem
    // do DismissableLayer. O conteúdo portaleia pro body de qualquer jeito (DropdownMenuContent).
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        className="flex min-w-0 items-center gap-2 rounded-md text-sm text-muted transition-colors hover:text-fg"
        title={nameOrEmail}
      >
        {/* O avatar é users.image (Vercel Blob ou Google OAuth); NULL cai nas iniciais. Aqui é
            DECORATIVO (alt=""): o nome visível ao lado já dá o rótulo acessível do gatilho — sem
            alt, o nome do botão não duplica ("Ana" e não "Foto de Ana Ana"). Sem `outline-none`:
            o anel de foco vem do `:focus-visible` global (foco volta pro gatilho ao fechar o menu). */}
        <Avatar src={session.user.image} name={nameOrEmail} alt="" size="sm" />
        {/* Entre `sm` e `lg` o nome sai da tela (o topo cabe em UMA linha em 768 px) e segue no nome acessível. */}
        <span className="max-w-[10rem] min-w-0 truncate sm:max-lg:sr-only">{nameOrEmail}</span>
        <ChevronDownIcon aria-hidden="true" className="size-4 shrink-0 text-muted" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {/* "Ver meu perfil público" → /u/<handle> (o `Link` do app prefixa o locale, ADR-0061). Só
            renderiza com handle presente. asChild deixa o <a> herdar role=menuitem. */}
        {handle && (
          <DropdownMenuItem asChild>
            <Link href={`/u/${handle}`}>{messages.nav.verPerfilPublico}</Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem asChild>
          <Link href="/me/profile">{messages.nav.editarPerfil}</Link>
        </DropdownMenuItem>
        {/* As Listas de compras saíram daqui (ADR-0043): são uma aba de "Planejar", no header. */}
        {/* ADR-0039: "Como usar" (/guia) — o guia de uso e o botão de refazer o tour guiado. */}
        <DropdownMenuItem asChild>
          <Link href={localePrefixedPath(locale, '/guia')}>{messages.nav.comoUsar}</Link>
        </DropdownMenuItem>
        {/* "Painel" (#125) só a curador+ — afordância; o /admin revalida o papel server-side. */}
        {showPainel && (
          <DropdownMenuItem asChild>
            <Link href="/admin">{messages.nav.painel}</Link>
          </DropdownMenuItem>
        )}
        {preferences && <PreferencesMenuItems />}
        <DropdownMenuSeparator />
        {/* "Sair": item de AÇÃO (não link). `void` no onSelect — Radix fecha o menu e o signOut
            roda async depois; não retornar a promise pro onSelect. */}
        {/* Com texto não salvo na tela, "Sair" pergunta antes (ADR-0067). */}
        <DropdownMenuItem onSelect={() => leaveThen(() => void doSignOut())}>{messages.nav.signOut}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
