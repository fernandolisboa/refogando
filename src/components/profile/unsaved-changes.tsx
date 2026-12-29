'use client'
/**
 * Texto não salvo no perfil (ADR-0067, adendo): a página tem mais de um formulário com "Salvar" próprio e uma
 * guarda só. Cada um conta se tem mudança (`useUnsavedChanges`); havendo alguma, sair pergunta antes.
 */
import { createContext, useCallback, useContext, useId, useState } from 'react'
import { usePageDiscardGuard } from '@/components/discard-guard'
import { useReportFlag } from '@/hooks/use-report-flag'

const ReportContext = createContext<((id: string, dirty: boolean) => void) | null>(null)

export function UnsavedChangesGuard({ children }: { children: React.ReactNode }) {
  const [dirtyIds, setDirtyIds] = useState<ReadonlySet<string>>(new Set())
  const report = useCallback((id: string, dirty: boolean) => {
    setDirtyIds((prev) => {
      if (prev.has(id) === dirty) return prev
      const next = new Set(prev)
      if (dirty) next.add(id)
      else next.delete(id)
      return next
    })
  }, [])
  const dialog = usePageDiscardGuard(dirtyIds.size > 0)

  return (
    <ReportContext.Provider value={report}>
      {children}
      {dialog}
    </ReportContext.Provider>
  )
}

/** Fora de uma `UnsavedChangesGuard` (testes de um formulário só) não faz nada. */
export function useUnsavedChanges(dirty: boolean): void {
  const report = useContext(ReportContext)
  const id = useId()
  const reportOwn = useCallback((value: boolean) => report?.(id, value), [report, id])
  useReportFlag(dirty, reportOwn)
}
