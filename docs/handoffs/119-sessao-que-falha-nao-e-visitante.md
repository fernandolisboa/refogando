# Handoff 119 — Sessão que falha não vira Visitante (revisão geral, parte 14)

**Data:** 2026-12-29.
**Base:** `dbb65f9`.
**Migração:** nenhuma.
**ADR:** adendo ao 0067.
**Política:** sem mudança (nenhum dado novo).

## 1. Escopo

- R18: se o primeiro `get-session` falha, Criar (gaveta, estruturado, prompt aberto, conversa), a Receita e o topo
  não convidam mais a entrar. Mostram um aviso com "Tentar de novo", que recupera a tela sem recarregar.
- Retomar conversa (`?resume=`) espera a sessão.

## 2. O que ler primeiro

1. Segundo adendo de 2026-12-29 do ADR-0067.
2. `src/lib/use-account-view.ts`, `src/components/account-check-notice.tsx`.
3. `test/ui/session-check-failed.test.tsx`, `e2e/specs/sessao-falha.spec.ts`.

## 3. Landmines

- `!session.isPending && !session.data` não quer dizer Visitante. Convite para entrar só com `view === 'out'`.
- Sem sessão em mãos, toda nova leitura passa por `pending`: a tela alterna aviso e "Carregando…".
- Ação nova da conta na página da Receita: some em `pending` e `unknown`, sem aviso próprio.
- `use-account-view` guarda no módulo que o servidor já disse "sem sessão". Teste que passa de Visitante para falha
  no mesmo arquivo chama `forgetConfirmedVisitor()` antes.
- Busca, perfil público, Cozinheiros e faixa da home ainda tratam a falha como Visitante (não eram parte do R18).
