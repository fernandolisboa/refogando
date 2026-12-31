'use client'
import { useLayoutEffect } from 'react'

/** A Receita gerada que está na tela, com o caminho da página dela. */
export type ReportedRecipe = { href: string; name: string }

/** O que a geração deixou na tela. `recipe` é `null` na escolha entre variações e quando o corpo não carregou. */
export type ReportedResult = { recipe: ReportedRecipe | null }

/**
 * Conta para a gaveta o resultado que está na tela (`null` = nenhum), como o `useReportFlag` faz com um
 * sim/não. `report` precisa ser estável.
 */
export function useReportResult(
  shown: boolean,
  recipe: ReportedRecipe | null,
  report?: (result: ReportedResult | null) => void,
): void {
  const href = recipe?.href
  const name = recipe?.name
  useLayoutEffect(() => {
    report?.(shown ? { recipe: href != null && name != null ? { href, name } : null } : null)
  }, [shown, href, name, report])
  useLayoutEffect(() => () => report?.(null), [report])
}
