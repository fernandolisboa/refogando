# Handoff 118 — Cardápio sem semana vazia falsa (revisão geral, parte 13)

**Data:** 2026-12-29.
**Base:** `dbb65f9`.
**Migração:** nenhuma.
**ADR:** adendo ao 0035.
**Política:** sem mudança (nenhum dado novo).

## 1. Escopo

Achado R19: o Cardápio dizia "Nada planejado" nos sete dias enquanto a semana carregava, na abertura e a cada
troca de semana. Também dizia isso quando a carga falhava.

- `meal-plan-week-view.tsx` guarda de que semana são as refeições em memória (`loadedWeek`). "Nada planejado", o
  resumo e "Sua semana está livre" só aparecem quando ela é a da URL e a última carga deu certo (`known`).
- Enquanto carrega, cada dia mantém nome, data e "Adicionar", com um esqueleto da altura da linha "Nada
  planejado". A região viva da tela anuncia "Carregando…". "Tentar de novo" faz o
  mesmo nos dias sem refeições; as refeições que já estavam na tela ficam.
- Se a carga falha, aparece o erro e nada é dito dos dias sem refeições. Refeições que já estavam na tela ficam.
- Salto de layout: o resumo tem lugar reservado na linha dos botões, e "Sua semana está livre" desceu para depois
  da grade.

## 2. Landmines

- Não troque `loadedWeek` por `status`: ao trocar de semana, a tela pinta uma vez antes de o effect limpar a
  semana anterior, com `status` ainda `idle`.
- Recarregar depois de uma ação não passa pelo esqueleto (`load()` não zera `loadedWeek`). Mantenha assim.
- "Adicionar" fica ativo durante a carga: planejar recarrega a semana e aborta a carga anterior.
- A semana também muda sem `goToWeek` (aba "Cardápio", voltar): o que precisa ser limpo na troca vai no effect.
