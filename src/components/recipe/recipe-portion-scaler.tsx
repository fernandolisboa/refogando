'use client'

import { useId } from 'react'
import { Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { IngredientView } from '@/domain/recipe-read'
import type { Messages } from '@/i18n/messages'
import { formatIngredientLine, scaleIngredient, type IngredientLineMessages } from '@/domain/ingredient-line'
import { usePortionScale } from './recipe-portion-scale-context'

/** Só `detalhe` + rótulos de unidade (o servidor passa este recorte, não o catálogo inteiro, no payload RSC). */
type PortionScalerMessages = Pick<Messages, 'detalhe'> & IngredientLineMessages

const MIN_PORCOES = 1
const MAX_PORCOES = 99

/**
 * Escalador de porções (#452) — controle "porções − N +" que re-renderiza a LISTA de ingredientes
 * multiplicando `quantidade` pelo fator `porcoes-corrente / porcoes-original` (CONTEXT.md:192:
 * "`quantidade` × `ratio` permite escalar por porções sem IA"). Puro client-side, zero schema, zero
 * IA, zero custo: `scaleIngredient` faz a aritmética; `formatIngredientLine` (PR#370, ADR-0012
 * Adendo 2) segue sendo a ÚNICA fonte de prosa — não reimplementamos flexão de unidade/número aqui.
 *
 * Item SEM quantidade estruturada fica como está (`scaleIngredient` é no-op nesse caso) — o texto
 * nunca é a fonte da medida, então não há o que escalar.
 *
 * Renderiza a MESMA estrutura (heading "Ingredientes" + `<ul role="list">`) que `RecipeDetailView`
 * usava antes — troca de lugar, não de forma, então os testes/A11y de heading/lista continuam
 * válidos. Só existe quando `originalPorcoes` é conhecido (a página só monta este componente
 * quando `view.porcoes != null`); sem porções originais não há razão pra escalar.
 *
 * #453: o estado de porções/fator mora no `PortionScaleProvider` (contexto ancestral, montado em
 * `DetailChrome`) — NÃO em `useState` local — pra o `RecipeShareButton` (irmão fora desta árvore)
 * ler o MESMO fator corrente e compartilhar as quantidades JÁ ESCALADAS, não as originais.
 */
export function RecipePortionScaler({
  ingredients,
  m,
  locale,
}: {
  ingredients: readonly IngredientView[]
  m: PortionScalerMessages
  locale: string
}) {
  const { porcoes, factor, setPorcoes } = usePortionScale()
  const labelId = useId()

  const lines = [...ingredients]
    .sort((a, b) => a.ordem - b.ordem)
    .map((item) => ({
      ordem: item.ordem,
      text: formatIngredientLine(scaleIngredient(item, factor), m, locale),
    }))
    .filter((line) => line.text !== '')

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl font-semibold text-fg">{m.detalhe.ingredientes}</h2>
        <div role="group" aria-labelledby={labelId} className="flex items-center gap-2 text-sm text-fg">
          {/* Rótulo visível: só o número entre os botões não dizia o que se ajustava. `aria-hidden` porque
              ele já nomeia o grupo e o valor anunciado abaixo repete a palavra. */}
          <span id={labelId} aria-hidden="true" className="font-medium text-muted">
            {m.detalhe.porcoes}
          </span>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={m.detalhe.porcoesDiminuir}
            disabled={porcoes <= MIN_PORCOES}
            onClick={() => setPorcoes((p) => Math.max(MIN_PORCOES, p - 1))}
          >
            <Minus aria-hidden="true" />
          </Button>
          {/* `aria-live="polite"` anuncia a MUDANÇA sem reler a lista inteira de ingredientes a
              cada clique. `sr-only` prefixa "Porções" no texto lido (leitor de tela senão só
              ecoa o número cru, ex. "8", sem contexto) — o rótulo visível fica antes dos botões. */}
          <span aria-live="polite" className="min-w-[3ch] text-center font-medium tabular-nums">
            <span className="sr-only">{m.detalhe.porcoes}: </span>
            {porcoes}
          </span>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={m.detalhe.porcoesAumentar}
            disabled={porcoes >= MAX_PORCOES}
            onClick={() => setPorcoes((p) => Math.min(MAX_PORCOES, p + 1))}
          >
            <Plus aria-hidden="true" />
          </Button>
        </div>
      </div>
      <ul role="list" className="flex max-w-[68ch] flex-col gap-1.5 text-fg">
        {lines.map((line) => (
          <li key={line.ordem}>{line.text}</li>
        ))}
      </ul>
    </section>
  )
}
