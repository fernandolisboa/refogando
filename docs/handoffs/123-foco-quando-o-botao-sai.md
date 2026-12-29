# Handoff 123 — Foco do teclado quando o botão sai da tela (revisão geral, parte 18)

**Data:** 2026-12-29.
**Base:** `f8dc2a2`.
**Migração:** nenhuma.
**ADR:** nenhum.
**Política:** sem mudança (nenhum dado novo).

## 1. Escopo

- Resto do R20: o foco caía no `body` quando o botão usado saía da tela.
- `src/lib/use-focus-rescue.ts`: o handler do clique pede `rescue(...ids)` antes de mudar o estado; o hook espera o
  botão sair (mesmo depois de `router.refresh()`) e foca o primeiro destino que existe.
- Onde entrou: atalhos da Despensa e "voltar ao padrão" dos básicos; filas de moderação, revisão de imagens e
  cozinhas (inclui os "Cancelar" dos painéis); imagens do Catálogo e do dono; fechar o modal de imagem (o Sheet não
  tem `Trigger`, o foco ia ao `body` até com Esc).

## 2. O que ler primeiro

1. `src/lib/use-focus-rescue.ts` e `test/ui/use-focus-rescue.test.tsx`.

## 3. Regras

- Botão que fica na tela e só trava: `disabled` no `Button`/`FocusSafeButton` (handoff 122). Botão que sai: este hook.
- Destino é o cartão ou um controle inofensivo: um segundo Enter não pode julgar, apagar nem gastar uma geração.
  Exceção: nos atalhos da Despensa o destino é o atalho vizinho (adicionar a mais se desfaz no chip).
- Sem foco no botão no momento do clique (Safari com mouse), o hook não faz nada.

## 4. O que ficou de fora

- Catálogo e Cardápio já tinham a própria solução (`focusRequest`); não foram migrados.
- Numa fila, se o servidor recusar a ação, o cartão volta e o foco fica no vizinho (igual ao Catálogo).
- R8 e R3, por decisão do Fernando.
