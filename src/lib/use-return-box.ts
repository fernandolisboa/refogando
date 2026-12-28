'use client'
/**
 * Voltar para uma lista como ela estava (ADR-0066): abrir uma receita (ou um perfil) e voltar devolve os itens
 * já carregados e a posição da rolagem.
 *
 * O App Router desmonta a página ao sair dela; ao voltar, o componente nasce de novo com a 1ª página e o
 * navegador tenta rolar para uma altura que ainda não existe. Aqui, cada lista guarda o que precisa numa
 * CAIXA em memória, presa à ENTRADA do histórico (uma marca em `history.state`). Só a travessia do
 * histórico (voltar/avançar, ou o `history.go` de um link "Voltar") traz de volta a mesma entrada: um clique
 * no logo ou numa aba cria entrada nova e a lista começa do zero.
 *
 * A memória morre com o documento (recarregar, sair da conta): numa carga de página o mapa está vazio, então
 * o 1º render é igual ao do servidor e não há erro de hidratação.
 *
 * `scope` precisa vir do `usePathname()`, não do `window.location`: num push, o Next só grava a entrada nova
 * no commit, então o 1º render ainda enxerga o `history.state` da entrada anterior.
 */
import { useCallback, useLayoutEffect, useState } from 'react'

export const RETURN_MARK = '__refogandoReturn'
/** Teto de caixas guardadas (cada uma é uma entrada do histórico com uma lista). */
const MAX_SLOTS = 30

type Slot = { box: unknown; scrollY: number }
const slots = new Map<string, Slot>()

/**
 * Esquece listas guardadas cujo `scope` começa com `prefix` (sem argumento: todas). Chame depois de uma
 * mudança da própria pessoa que a lista devolvida desmentiria (restrições, seguir, apagar, publicar): a
 * volta então busca de novo (ADR-0066).
 */
export function forgetReturnBoxes(prefix = ''): void {
  for (const key of slots.keys()) {
    if (key.slice(key.indexOf('|') + 1).startsWith(prefix)) slots.delete(key)
  }
}

function currentMark(): string | undefined {
  const state = window.history.state as Record<string, unknown> | null
  const mark = state?.[RETURN_MARK]
  return typeof mark === 'string' ? mark : undefined
}

export function useReturnBox<T extends object>(
  scope: string,
): {
  /** O que estava guardado quando este mount é uma volta; vazio caso contrário. Não muda depois. */
  saved: Partial<T>
  /** Guarda (por chave) o que esta lista quer reencontrar. */
  keep: (part: Partial<T>) => void
  /** Estado para passar a um `history.replaceState` da própria página sem perder a marca. */
  historyState: () => Record<string, string>
} {
  const [own] = useState(() => {
    const mark = typeof window === 'undefined' ? undefined : currentMark()
    const slot = mark === undefined ? undefined : slots.get(`${mark}|${scope}`)
    if (slot !== undefined && mark !== undefined) {
      const box = slot.box as Partial<T>
      return { id: mark, box, saved: { ...box }, scrollY: slot.scrollY, restored: true }
    }
    // Não precisa ser secreto, só não repetir marcas de um documento anterior (recarga mantém o state).
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
    return { id, box: {} as Partial<T>, saved: {} as Partial<T>, scrollY: 0, restored: false }
  })

  useLayoutEffect(() => {
    const { id, box, restored } = own
    const path = window.location.pathname
    const key = `${id}|${scope}`
    const slot = slots.get(key) ?? { box, scrollY: restored ? own.scrollY : window.scrollY }
    slots.delete(key)
    slots.set(key, slot)
    while (slots.size > MAX_SLOTS) slots.delete(slots.keys().next().value!)

    // Marca a entrada atual, sem passar por cima de uma marca que ainda tem lista guardada.
    const ensureMark = (): boolean => {
      // Saindo da página, o histórico já aponta para o destino antes de este componente desmontar: o que
      // acontecer com a rolagem nesse intervalo não é desta lista.
      if (window.location.pathname !== path) return false
      const mark = currentMark()
      if (mark === id) return true
      // Marca órfã (lista esquecida, ou de antes de uma recarga) é substituída.
      if (mark !== undefined && slots.has(`${mark}|${scope}`)) return false
      // Entrada criada por um `href="#…"` (o "Pular para conteúdo"): `state` nulo, que o Next ignora no
      // voltar. Um objeto sem as chaves do Next faria ele recarregar a página. Deixe como está.
      if (window.history.state === null && window.location.hash !== '') return false
      const state = (window.history.state ?? {}) as Record<string, unknown>
      window.history.replaceState({ ...state, [RETURN_MARK]: id }, '')
      return true
    }
    const save = () => {
      if (ensureMark()) slot.scrollY = window.scrollY
    }

    ensureMark()
    let frame = 0
    if (restored) {
      const top = own.scrollY
      window.scrollTo({ top, behavior: 'instant' })
      // Segunda passada: a restauração nativa do navegador (ou o foco) pode ter mexido no meio.
      frame = requestAnimationFrame(() => window.scrollTo({ top, behavior: 'instant' }))
    }

    window.addEventListener('scroll', save, { passive: true })
    // O clique num link é o último momento antes de sair: cobre uma marca perdida num `router.refresh()`.
    document.addEventListener('click', save, true)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', save)
      document.removeEventListener('click', save, true)
    }
  }, [own, scope])

  const keep = useCallback(
    (part: Partial<T>) => {
      Object.assign(own.box, part)
    },
    [own],
  )
  const historyState = useCallback(() => ({ [RETURN_MARK]: own.id }), [own])

  return { saved: own.saved, keep, historyState }
}
