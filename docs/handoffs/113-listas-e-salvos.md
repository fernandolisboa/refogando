# Handoff 113 — Listas, Salvos e Despensa: falhas visíveis e confirmação da casa (revisão geral, parte 4)

**Data:** 2026-12-28.
**Base:** `a33eb01`.
**Migração:** nenhuma.
**ADR:** nenhum novo (aplica o ADR-0067).
**Política:** sem mudança (nenhum dado novo).

## 1. Escopo

Achados E1, E2, E3, E4, E6, V2, V7, C6 e A5 da revisão geral de 2026-12-28.

- E1/E2: carregar, marcar, remover, limpar e apagar mostram erro e têm nova tentativa, inclusive sem rede.
- E3: lista que não existe diz que não existe e leva ao índice.
- E4: os 6 `window.confirm` viraram `ConfirmDialog`; o ESLint (`no-alert`) barra a volta.
- E6: esqueleto em listas, salvos e despensa (`ui/skeleton.tsx`).
- V2: "Limpar lista" sem preenchimento. V7: o `<h1>` da lista é o nome dela. C6: criar lista numa linha só.
- A5: `alt=""` nas fotos de Salvos e de Minhas receitas (o nome já está no texto do mesmo link).

## 2. O que ler primeiro

1. `src/components/ui/use-confirm-action.ts` e `src/components/ui/confirm-dialog.tsx`.
2. `shopping-list-items-view.tsx` (`load`, `handleToggle`, `remove`).

## 3. Decisões

- A ação confirmada roda com o diálogo aberto; a falha aparece nele e o confirmar vira "Tentar de novo".
  Não há botão de repetir solto na página: um apagar refeito depois poderia pegar conteúdo novo.
- Recarga que falha com a lista já na tela mantém os itens e mostra um aviso: sem rede no mercado, a lista não
  some. Marcar sem rede volta a caixa e avisa na própria linha.
- 404 num apagar vale como feito (já foi apagado em outra aba).
- Nestas quatro telas, `useAccountView` separa "sem rede" de "saiu": revalidação que falha mantém a tela, e
  primeira busca que falha oferece nova tentativa em vez de "entre na sua conta".

## 4. Landmines

- Ação que remove o próprio botão precisa de `fallbackFocus` no `ConfirmDialog`, senão o foco cai no `body`.
- A página `/me/shopping-lists/[listId]` não tem mais `<h1>` no servidor: ele é do `ShoppingListItemsView`, em
  todos os estados.

## 5. Limites conhecidos

- Não há fila offline: marcar sem rede não é reenviado sozinho.
- As outras telas pessoais (Cardápio, Minhas receitas, perfil, sino) ainda usam `!session.error` e podem mostrar
  "entre na sua conta" depois de uma revalidação que falha.
- Os botões "Tentar de novo" de carregamento somem ao serem usados e o foco cai no `body`.
- `recipe-result-item.tsx` ainda repete o título no `alt` da miniatura (mesma causa do A5, fora desta parte).
- Um pedido que fica pendurado (sem erro) mantém o diálogo travado até o navegador desistir.
