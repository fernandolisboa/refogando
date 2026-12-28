/**
 * Classes compartilhadas entre um `<Button>` e um link com a mesma cara. Os botões são a primitiva `<Button>`
 * (ADR-0018) e os campos são `<Input>`, `<Textarea>` e `<NativeSelect>`; aqui fica só o que não é deles.
 */

/** Pílula do convite "Seguir" (botão logado e link do anônimo). "Seguindo" NÃO usa: é estado feito, discreto. */
export const followInviteClassName = 'rounded-full border-brand/50 text-brand-ink hover:border-brand hover:bg-brand/10'
