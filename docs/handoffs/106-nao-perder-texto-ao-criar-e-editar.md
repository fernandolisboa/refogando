# Handoff 106 — Não perder texto ao criar e editar (revisão geral, parte 3)

**Data:** 2026-12-28.
**Base:** `bdd55d6`.
**Migração:** nenhuma.
**ADR:** ADR-0066 (novo).
**Política:** sem mudança (nenhum dado novo).

## 1. Escopo

Achados B1, N5 (criar), A3, T1, T2 e T4 da revisão geral de 2026-12-28.

- B1: confirmação antes de descartar texto na gaveta "Nova receita", no modal "Editar" e no modal da fila de
  catálogo.
- N5: o Visitante vê o convite ("Criar conta" e "Entrar") já no picker; o formulário estruturado, que não tinha
  guarda de sessão, agora tem.
- A3: na `/create` o título da gaveta é o `<h1>`; fechada, a página tem título e botão para reabrir.
- T1: o campo do nome na edição se chama "Título".
- T2: "Handle", "Prompt aberto" e "destilar" saíram dos textos da interface (pt-BR e en-US, guia incluso).
- T4: sem a introdução repetida no picker e no caminho "Descrever o prato".

## 2. O que ler primeiro

1. ADR-0066.
2. `src/components/discard-guard.tsx` e `src/components/ui/confirm-dialog.tsx`.
3. `test/ui/discard-guard.test.tsx`.

## 3. Para a parte 4 (Listas e Salvos)

Trocar os `window.confirm` pelo `ConfirmDialog`: guarde o alvo em estado (`open={alvo !== null}`), passe
`destructive`, e em `onConfirm` zere o alvo e rode a ação (ou mantenha aberto com `pending` até a resposta).

## 4. Landmines

- `onConfirm` não fecha o diálogo: quem chama fecha.
- O wizard guarda o `onExit` de um render antigo; por isso `useDiscardGuard` lê o estado por ref. Não troque por
  closure.
- Caminho novo de criação dentro da gaveta precisa reportar `onDirtyChange`, senão o texto dele se perde calado.
