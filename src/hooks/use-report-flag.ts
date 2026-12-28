'use client'
import { useLayoutEffect } from 'react'

/**
 * Conta para quem montou o componente um sim/não dele (há texto digitado? há Receita na tela?). Ao
 * desmontar, volta a `false`. `report` precisa ser estável (um `setState`).
 *
 * `useLayoutEffect` para o aviso chegar no mesmo commit da digitação: com `useEffect`, um Escape logo em
 * seguida ainda encontrava o "não" e fechava sem perguntar.
 */
export function useReportFlag(value: boolean, report?: (value: boolean) => void): void {
  useLayoutEffect(() => {
    report?.(value)
  }, [value, report])
  useLayoutEffect(() => () => report?.(false), [report])
}
