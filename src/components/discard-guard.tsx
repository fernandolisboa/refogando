'use client'
/**
 * Proteção do texto ainda não salvo (ADR-0067): quem tem um painel com campos (gaveta "Nova receita",
 * modal "Editar") pergunta antes de jogar fora o que a pessoa escreveu.
 *
 *  - `request(acao)` é a porta de todo caminho que descartaria o texto (Escape, X, clique fora, Cancelar,
 *    voltar ao picker, link): sem texto, `acao` roda na hora; com texto, abre o diálogo e só roda se a
 *    pessoa confirmar. Com `busy` (geração, salvar ou apagar em voo;
 *    ADR-0021 dec. 5), nada roda.
 *  - Recarregar ou fechar a aba: o aviso nativo do navegador (`beforeunload`). A recarga por perda de sessão
 *    (`forceReload`) não é segurada.
 *  - Voltar/avançar do navegador (e o gesto de voltar do Android): a Navigation API cancela a travessia e
 *    o diálogo pergunta. É progressivo: onde ela não existe, ou o navegador não deixa cancelar (um
 *    segundo "voltar" seguido), a navegação segue.
 *
 * Painel cobre os links por conta própria (a gaveta mora fora da página). Um formulário que É a página usa o
 * `usePageDiscardGuard`, que também segura os links e a troca de idioma.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useLocale } from '@/i18n/provider'
import { isReloadForced } from '@/lib/forced-reload'
import { holdLeaving, isSameScreen } from '@/lib/leave-guard'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'

/** O pedaço da Navigation API que usamos (ela ainda não está em todo `lib.dom`). */
type TraverseEvent = Event & { navigationType: string; destination: { key: string; url?: string } }
type NavigationLike = EventTarget & {
  traverseTo: (key: string) => { committed?: Promise<unknown>; finished?: Promise<unknown> }
}

export function useDiscardGuard({
  dirty,
  busy = false,
  onDiscard,
  keepsSameScreen = false,
}: {
  /** O texto é da própria página: um "voltar" que só muda o `#` não o perde e não pergunta. */
  keepsSameScreen?: boolean
  /** Há texto que se perderia agora. */
  dirty: boolean
  /** Há um pedido em voo (geração, salvar, apagar): não se fecha nem se pergunta. */
  busy?: boolean
  /** Fecha o painel, descartando o que há nele. */
  onDiscard: () => void
}) {
  const { messages } = useLocale()
  const m = messages.descarte
  const [pending, setPending] = useState<(() => void) | null>(null)
  // A pergunta que perdeu o motivo (o painel salvou e fechou, ou uma ação entrou em voo) some junto.
  if (pending && (!dirty || busy)) setPending(null)

  // Lidos na hora da pergunta: há quem guarde o `request` de um render antigo (o "voltar" do wizard).
  const latest = useRef({ dirty, busy, onDiscard })
  useLayoutEffect(() => {
    latest.current = { dirty, busy, onDiscard }
  })

  const request = useCallback((action: () => void) => {
    if (latest.current.busy) return
    if (!latest.current.dirty) {
      action()
      return
    }
    setPending(() => action)
  }, [])

  const atRisk = dirty || busy
  useEffect(() => {
    if (!atRisk) return
    // A travessia que a própria pessoa confirmou passa direto.
    let confirmed = false
    const navigation = (window as unknown as { navigation?: NavigationLike }).navigation

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isReloadForced()) return
      e.preventDefault()
      e.returnValue = ''
    }
    const onNavigate = (event: Event) => {
      const e = event as TraverseEvent
      if (confirmed || e.navigationType !== 'traverse' || !e.cancelable) return
      if (keepsSameScreen && e.destination.url && isSameScreen(e.destination.url)) return
      e.preventDefault()
      const { key } = e.destination
      request(() => {
        confirmed = true
        latest.current.onDiscard()
        const result = navigation?.traverseTo(key)
        result?.committed?.catch(() => {})
        result?.finished?.catch(() => {})
      })
    }

    window.addEventListener('beforeunload', onBeforeUnload)
    navigation?.addEventListener('navigate', onNavigate)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      navigation?.removeEventListener('navigate', onNavigate)
    }
  }, [atRisk, request, keepsSameScreen])

  const dialog = (
    <ConfirmDialog
      open={pending !== null && dirty && !busy}
      onOpenChange={(open) => {
        if (!open) setPending(null)
      }}
      title={m.titulo}
      description={m.aviso}
      confirmLabel={m.descartar}
      cancelLabel={m.continuar}
      destructive
      onConfirm={() => {
        setPending(null)
        pending?.()
      }}
    />
  )

  return { request, dialog }
}

const nothingToClose = () => {}

/**
 * A proteção de um formulário que é a própria página (perfil): além do "voltar" e do recarregar, segura os
 * links do app e a troca de idioma. Devolve o diálogo, para renderizar em qualquer lugar da página.
 */
export function usePageDiscardGuard(dirty: boolean) {
  const router = useRouter()
  const { request, dialog } = useDiscardGuard({ dirty, onDiscard: nothingToClose, keepsSameScreen: true })

  // `useLayoutEffect`: o aviso vale no mesmo commit da digitação.
  useLayoutEffect(() => {
    if (!dirty) return
    return holdLeaving({
      ask: request,
      go: (href, replace) => (replace ? router.replace(href) : router.push(href)),
    })
  }, [dirty, request, router])

  return dialog
}
