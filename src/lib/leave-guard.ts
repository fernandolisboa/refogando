/**
 * A porta de saída de uma PÁGINA com texto ainda não salvo (ADR-0067, adendo). O App Router troca de tela sem
 * descarregar o documento, então o `beforeunload` não vê um clique num link. Quem tem o texto registra aqui uma
 * guarda (`usePageDiscardGuard`); o `Link` do app e a troca de idioma perguntam antes de sair. Uma por vez.
 */
export type LeaveGuard = {
  /** Pergunta antes de rodar `proceed`. */
  ask: (proceed: () => void) => void
  /** Navega para onde o link levava (o roteador é de quem registrou: o `Link` não depende dele). */
  go: (href: string, replace: boolean) => void
}

let current: LeaveGuard | null = null

/** Registra a guarda; devolve a função que a retira. */
export function holdLeaving(guard: LeaveGuard): () => void {
  current = guard
  return () => {
    if (current === guard) current = null
  }
}

/** Sair por outro caminho que não um link (troca de idioma): sem guarda, `proceed` roda na hora. */
export function leaveThen(proceed: () => void): void {
  if (current) current.ask(proceed)
  else proceed()
}

/** O destino é esta mesma tela (só muda o `#`): nada se perde, ninguém precisa ser perguntado. */
export function isSameScreen(href: string): boolean {
  const to = new URL(href, window.location.href)
  return to.pathname === window.location.pathname && to.search === window.location.search
}

/** Um clique num link interno: `true` quando a guarda segurou (quem chama cancela a navegação). */
export function holdLink(href: string, replace: boolean): boolean {
  const guard = current
  if (!guard || isSameScreen(href)) return false
  guard.ask(() => guard.go(href, replace))
  return true
}
