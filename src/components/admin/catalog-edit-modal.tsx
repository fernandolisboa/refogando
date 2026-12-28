'use client'
/**
 * Modal de edição de um rascunho de CATÁLOGO na fila de curadoria (#238, ADR-0026 emenda dec.9).
 * Reusa o EDITOR RICO (`RecipeEditForm` com `mode='catalog'`) — ingredientes estruturados, facetas,
 * tempos, validação, a11y — em vez de um form inline novo. Controlado pela fila (open/onOpenChange);
 * o Salvar bate na rota de CURADOR e, no sucesso, `onSaved` recarrega o item na fila. Espelha o
 * `RecipeEditModal` do detalhe (Sheet center), mas controlado e sem o gatilho próprio.
 */
import { useState } from 'react'
import { useLocale } from '@/i18n/provider'
import { useDiscardGuard } from '@/components/discard-guard'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet'
import type { RecipeView } from '@/domain/recipe-read'
import { RecipeEditForm } from '@/components/recipe/recipe-edit-form'

export function CatalogEditModal({
  view,
  open,
  onOpenChange,
  onSaved,
}: {
  view: RecipeView
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}) {
  const { messages } = useLocale()
  const m = messages.curadoria
  // ADR-0067: com edição não salva, fechar pergunta antes.
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const guard = useDiscardGuard({ dirty: open && dirty, busy: open && busy, onDiscard: () => onOpenChange(false) })
  const fechar = () => guard.request(() => onOpenChange(false))

  return (
    <>
      <Sheet open={open} onOpenChange={(next) => (next ? onOpenChange(true) : fechar())}>
        <SheetContent side="center" closeLabel={messages.edicaoPropria.modalFechar}>
          <SheetHeader>
            <SheetTitle>{m.filaEditarTitulo}</SheetTitle>
            <SheetDescription>{m.filaEditarDescricao}</SheetDescription>
          </SheetHeader>
          <RecipeEditForm
            view={view}
            mode="catalog"
            onSaved={onSaved}
            onCancel={fechar}
            onDirtyChange={setDirty}
            onBusyChange={setBusy}
          />
        </SheetContent>
      </Sheet>
      {guard.dialog}
    </>
  )
}
