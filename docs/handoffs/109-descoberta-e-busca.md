# Handoff 107 — Descoberta e busca (review geral, parte 2)

**Data:** 2026-12-28.
**Migração:** nenhuma.
**ADR:** ADR-0066 (novo).
**Política:** sem nova versão (o estado guardado fica só na memória da aba; `history.state` leva um id aleatório).

## 1. Escopo

Achados B2, B3, B4, N1, N5 (#661) e C3 do review geral:

- B2: o scroll infinito para no erro e oferece "Tentar de novo" (home, Seguindo, Cozinheiros). Em Seguindo ele
  também passou a começar sem o primeiro clique em "Carregar mais".
- B3: cozinha, categoria, restrição e ordem são relidas da URL. As restrições do perfil seguem fora dela.
- B4: a busca manual na web que falha mostra o erro e deixa tentar de novo.
- N1: voltar devolve itens, critérios e rolagem (ADR-0066).
- N5: a busca vazia do Visitante oferece "Criar conta", com `returnTo`.
- C3: no celular, os filtros de Cozinheiros ficam recolhidos.

## 2. O que ler primeiro

1. ADR-0066.
2. `src/lib/use-return-box.ts`.
3. `test/ui/voltar-lista.test.tsx`, `test/ui/lista-erros.test.tsx`, `e2e/specs/voltar-lista.spec.ts`.

## 3. Landmines

- Mutação nova que mude o conteúdo da home, de Seguindo ou de Cozinheiros chama `forgetReturnBoxes`.
- `history.replaceState` numa dessas páginas passa `historyState()`, senão a marca se perde.
- O `scope` vem do `usePathname()`: no 1º render de um push, o `history.state` ainda é o da entrada anterior.
- O link "Voltar" da página da Receita (parte 5) usa a travessia do histórico, que reencontra a caixa sem código extra.
