/**
 * Recarga que NÃO pode ser recusada: a sessão sumiu ou trocou, e a tela não pode ficar com o dado da conta
 * anterior (ADR-0028). O aviso de "texto não salvo" do `beforeunload` (ADR-0067) consulta esta marca e não
 * segura uma recarga dessas.
 */
let forced = false

export function forceReload(): void {
  allowUnload()
  window.location.reload()
}

/** A tela vai embora de qualquer jeito (a conta foi excluída): o `beforeunload` não pergunta. */
export function allowUnload(): void {
  forced = true
}

export const isReloadForced = (): boolean => forced

/** Só para testes: o módulo vive entre testes no jsdom. */
export function resetForcedReloadForTests(): void {
  forced = false
}
