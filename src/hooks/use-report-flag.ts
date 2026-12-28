'use client'
import { useEffect } from 'react'

/**
 * Conta para quem montou o componente um sim/não dele (há texto digitado? há Receita na tela?). Ao
 * desmontar, volta a `false`. `report` precisa ser estável (um `setState`).
 */
export function useReportFlag(value: boolean, report?: (value: boolean) => void): void {
  useEffect(() => {
    report?.(value)
  }, [value, report])
  useEffect(() => () => report?.(false), [report])
}
