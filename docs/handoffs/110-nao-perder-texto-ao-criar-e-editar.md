# Handoff 110 — Não perder texto ao criar e editar (revisão geral, parte 3)

**Data:** 2026-12-28.
**Base:** `bdd55d6`.
**Migração:** nenhuma.
**ADR:** ADR-0067 (novo).
**Política:** sem mudança (nenhum dado novo).

## 1. Escopo

Achados B1, N5 (criar), A3, T1, T2 e T4 da revisão geral de 2026-12-28.

- B1: confirmação antes de descartar texto na gaveta "Nova receita", no modal "Editar" e no modal da fila de
  catálogo.
- N5: o Visitante vê o convite ("Criar conta" e "Entrar") já no picker; o formulário estruturado, que não tinha
  guarda de sessão, agora tem.
- A3: na `/create` o título da gaveta é o `<h1>`; fechada, a página tem título e botão para reabrir.
- T1: o campo do nome na edição se chama "Título".
- T2: "Handle", "Prompt aberto" e "destilar" saíram dos textos da interface (pt-BR e en-US, guia incluso). A
  política de privacidade ainda diz "(handle)": mexer nela pede versão nova.
- T4: sem a introdução repetida no picker e no caminho "Descrever o prato".

## 2. O que ler primeiro

1. ADR-0067.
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
- O Radix Dialog avalia o "clique fora" só no `click`, depois que um diálogo por cima já fechou. Sem a exceção do
  `SheetContent` para `data-slot="confirm-dialog"`, "Continuar aqui" reabre a pergunta. O jsdom não reproduz: quem
  cobre é `e2e/specs/criar-receita.spec.ts`.
- `useReportFlag` usa `useLayoutEffect`: com `useEffect`, um Escape colado na digitação fechava sem perguntar.

## 5. Limites conhecidos

- Voltar do navegador: onde não há Navigation API, ou num segundo "voltar" seguido sem outro toque na tela, a
  navegação acontece; na gaveta do header a pergunta aparece em seguida (a troca de rota não a fecha com texto),
  no modal "Editar" o texto se perde. Entre páginas carregadas por inteiro vale o aviso nativo.
- `ConfirmDialog`: se a ação confirmada remove o botão que abriu o diálogo, o foco cai no `body`.

