# ADR-0066 — Confirmar antes de descartar texto digitado

Status: aceito (2026-12-28)

Atualiza: ADR-0021 (gaveta "Nova receita" e modal "Editar"). Relaciona: ADR-0043 (a gaveta mora no header).

## Contexto

A revisão geral de 2026-12-28 achou o único problema grave do app: a gaveta "Criar" e o modal "Editar" fechavam
no Escape, no X, no clique fora e na navegação e jogavam fora o que a pessoa tinha escrito, sem aviso (B1). Não
havia componente de confirmação: as confirmações eram `window.confirm` ou diálogos feitos à mão.

## Decisões

1. **Um diálogo só:** `ConfirmDialog` (`src/components/ui/confirm-dialog.tsx`), sobre o Radix AlertDialog, para
   qualquer "tem certeza?". Controlado; confirmar não fecha sozinho; `pending` trava enquanto a ação corre; o foco
   começa em "cancelar" e volta para onde estava.
2. **Uma proteção só:** `useDiscardGuard` (`src/components/discard-guard.tsx`). Quem tem um painel com campos passa
   por `request` todo caminho que descartaria texto, e a proteção só existe enquanto há texto.
3. **Só o que a pessoa escreveu conta.** Na gaveta: campos de texto e linhas de ingrediente do caminho ativo (chips
   e seletores não). Na edição: qualquer diferença em relação ao que o form abriu. Depois que o pedido vira
   Receita, a gaveta não pergunta: já está salvo.
4. **Geração em voo segue bloqueando** (ADR-0021 dec. 5): não fecha nem pergunta.
5. **Troca de rota com texto** não fecha mais a gaveta do header sozinha (handoff 74): ela fica aberta sobre a
   página nova e pergunta.
6. **Voltar do navegador** usa a Navigation API (cancela a travessia e pergunta), como melhoria progressiva.
   Recarregar e fechar a aba usam `beforeunload`.

## Consequências e limites

- O navegador só deixa cancelar um "voltar" por interação: um segundo seguido passa. É a regra dele.
- Em navegador sem a Navigation API, voltar na `/create` ou com o modal "Editar" aberto ainda descarta o texto
  (a gaveta do header não: ela mora fora da página).
- Não se usa o truque de empurrar uma entrada extra no histórico: o App Router restaura estado a partir dele, e
  uma entrada sobrando deixaria um "voltar" que não faz nada.
- Guardar rascunho (para o texto sobreviver a qualquer saída) fica fora: não era necessário para o achado.
