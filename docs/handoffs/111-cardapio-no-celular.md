# Handoff 111 — Cardápio no celular (review geral, parte 7)

**Data:** 2026-12-28.
**Base:** main depois do #669.
**Migração:** nenhuma. **ADR:** adendo ao ADR-0035. **Política:** sem mudança (nenhum dado novo).

## 1. Escopo (ids do review)

- E5: tirar uma refeição tem "Desfazer", no lugar da linha.
- A4: o foco vai para a refeição vizinha do mesmo dia; sem vizinha, para o "Desfazer".
- C4: no celular, porções, mover e "Cozinhei" abrem no botão de opções. Com 12 refeições em 360 px, a página passou
  de 3.513 para 2.606 px.

Tudo em `src/components/meal-plan/meal-plan-week-view.tsx`; o servidor não mudou.

## 2. Para repetir o review

- Testes: `test/ui/meal-plan-week-view.test.tsx` (bloco "tirar com Desfazer e foco") e
  `e2e/specs/cardapio-celular.spec.ts` (o que só o CSS decide).

## 3. Landmines

- O "Desfazer" espera o DELETE (`deletions`): soltar o POST antes apaga a refeição restaurada.
- Controle novo na linha da refeição: no celular ele precisa de `hiddenOnPhone`, senão a linha volta a crescer.
- O foco pós-mudança só é resgatado se caiu no `<body>`; não o roube de outro controle.
