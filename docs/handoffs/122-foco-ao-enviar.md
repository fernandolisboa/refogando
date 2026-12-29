# Handoff 122 — Foco do teclado depois de enviar (revisão geral, parte 17)

**Data:** 2026-12-29.
**Base:** `ab5a89d`.
**Migração:** nenhuma.
**ADR:** nenhum (a regra mora na primitiva).
**Política:** sem mudança (nenhum dado novo).

## 1. Escopo

- R20: o contorno do foco sumia depois de Salvar, Seguir etc., porque o botão virava `disabled` durante o envio.
- A correção é uma só: `ui/focus-safe-button.tsx`, usado pelo `Button`, pelo `Checkbox` e pelos `<button>` crus
  que travam. Enquanto o botão tem o foco, `disabled` vira `aria-disabled` + `data-focus-locked`, com o clique
  barrado. Sem foco, é o `disabled` de antes. As telas seguem passando `disabled`.
- No Catálogo, Aprovar, Rejeitar, Cancelar e Restaurar tiram o botão da tela: o foco vai ao vizinho ou ao campo.
- Modo Conversa: o `fieldset` não trava mais com `disabled`; a caixa fica `readOnly` durante a resposta.

## 2. O que ler primeiro

1. `src/components/ui/focus-safe-button.tsx` e `test/ui/focus-safe-button.test.tsx`.
2. `src/app/globals.css`: a variante `disabled:` do Tailwind vale também para `[data-focus-locked]`.

## 3. Landmines

- Botão com foco travado não é `:disabled` no DOM: em teste, `toHaveAttribute('aria-disabled', 'true')`, não
  `toBeDisabled()`. CSS escrito à mão precisa de `:is(:disabled, [data-focus-locked])`.
- `<fieldset disabled>` ainda derruba o foco do que está dentro. Botão de enviar fica fora do fieldset que trava.
- A trava contra envio duplo cobre o que passa por `click` (mouse, Enter, Espaço, Enter num campo).
  `form.requestSubmit()` sem botão passa, como já passava com `disabled`: o guard no `onSubmit` continua valendo.
- Gatilho do Radix que abre por `pointerdown`/`keydown` (menu) não é barrado pelo `click`. Hoje nenhum fica com o
  foco no momento em que trava.

## 4. O que ficou de fora

- Botão que sai da tela fora do Catálogo (sugestões da Despensa, filas de moderação, imagens e cozinhas).
- Foco em campo de texto de outros formulários travado durante o envio (ex.: painel "Sugerir com IA").
- R8 e R3, por decisão do Fernando.
