/**
 * Vocabulário canônico de CAMPO (issue #54) — depois da migração dos botões para a primitiva
 * `<Button>` (ADR-0018), este módulo guarda o `className` de campo (input/textarea crus; `<select>` é o
 * `NativeSelect`, cujo `uiSize="field"` tem a mesma métrica) e o do convite "Seguir". Os antigos exports `btnPrimary`/`btnSecondary` (e suas
 * variantes `Sm`) foram removidos por já não terem leitores.
 *
 * String de `className` para compor (fonte única, sem wrapper). Os tokens (border-border,
 * bg-surface, text-fg, placeholder:text-muted) já têm contraste AA verificado na #54.
 */
export const fieldClassName =
  'rounded-md border border-border bg-surface px-3 py-2 text-fg shadow-sm placeholder:text-muted'

/** Pílula do convite "Seguir" (botão logado e link do anônimo). "Seguindo" NÃO usa: é estado feito, discreto. */
export const followInviteClassName = 'rounded-full border-brand/50 text-brand-ink hover:border-brand hover:bg-brand/10'
