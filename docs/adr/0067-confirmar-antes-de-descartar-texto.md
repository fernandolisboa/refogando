# ADR-0067 — Confirmar antes de descartar texto digitado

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
4. **Pedido em voo bloqueia** (geração, ADR-0021 dec. 5; salvar e apagar na edição): não fecha nem pergunta,
   porque descartar ali não desfaria o que já foi enviado.
5. **Troca de rota com texto** não fecha mais a gaveta do header sozinha (handoff 74): ela fica aberta sobre a
   página nova e pergunta.
6. **Voltar do navegador** usa a Navigation API (cancela a travessia e pergunta), como melhoria progressiva.
   Recarregar e fechar a aba usam `beforeunload`, menos na recarga por perda de sessão (`forceReload`,
   ADR-0028): ali o texto se perde de propósito, porque a tela não pode ficar com o dado da conta que saiu.
7. **Na `/create` o título da gaveta é o `<h1>`** enquanto não há Receita na tela (que traz o seu). Os caminhos
   dentro da gaveta não repetem título nem descrição: o foco, depois de gerar, vai para um `<h2>` invisível.

## Consequências e limites

- O navegador só deixa cancelar um "voltar" por interação: um segundo seguido passa. É a regra dele.
- Em navegador sem a Navigation API, voltar na `/create` ou com o modal "Editar" aberto ainda descarta o texto
  (a gaveta do header não: ela mora fora da página).
- Não se usa o truque de empurrar uma entrada extra no histórico: o App Router restaura estado a partir dele, e
  uma entrada sobrando deixaria um "voltar" que não faz nada.
- Guardar rascunho (para o texto sobreviver a qualquer saída) fica fora: não era necessário para o achado.

## Adendo 2026-12-29 — formulários que são a própria página (perfil)

As decisões acima cobrem painéis. O perfil é uma página: o App Router troca de tela sem descarregar o documento,
então o `beforeunload` não vê um clique num link, e o texto sumia calado.

1. **Guarda de página** (`usePageDiscardGuard`): além do "voltar" e do recarregar, segura os links e a troca de
   idioma. O `Link` do app e o `RecipeLink` consultam `src/lib/leave-guard.ts` no `onNavigate` do Next, que só
   dispara na navegação interna (nova aba e link externo seguem livres). Descartado: interceptar cliques no
   `document` (tem de adivinhar modificadores, `target` e downloads) e cancelar o `pushState` pela Navigation API
   (o roteador do Next já mudou de estado e ficaria fora de sincronia).
2. **Uma guarda por página**: os formulários do perfil contam que têm mudança (`UnsavedChangesGuard` /
   `useUnsavedChanges`) e há um diálogo só.
3. **Mudança é diferença em relação ao que o servidor tem** (lido ou salvo por último), inclusive seletor e
   restrições marcadas: nada disso vai sozinho para o servidor. Linha de link vazia não conta.
4. **Salvar em voo não bloqueia** a saída (diferente da decisão 4): uma rede pendurada prenderia a pessoa na tela.
5. **Quem navega por código** a partir de uma tela com texto passa por `leaveThen`, e o "Sair" também. Saídas que
   não podem ser recusadas (sessão perdida, conta excluída) usam `forceReload`/`allowUnload`.

Limites: um `router.push` novo que não passe por `leaveThen` não pergunta. Com texto no perfil **e** na gaveta
"Criar", um link clicado dentro da gaveta faz as duas perguntas em sequência, e a gaveta já fechou quando vem a
segunda.

Junto, a queda de rede deixou de desmontar o formulário: o `useSession` do app esconde o erro de revalidação
enquanto há sessão em mãos (só o 401 desloga). Por isso a saída confirmada pelo servidor recarrega a aba na hora
e avisa as outras (`announceSignOut`), sem esperar o `get-session` seguinte, que pode falhar.

## Adendo 2026-12-29 (2) — a primeira leitura da sessão falhou: não se sabe, não é Visitante

Com sessão em mãos, a falha some no `useSession` (adendo acima). Sem sessão em mãos (a primeira leitura falhou por
rede, 5xx ou 429), Criar, a Receita e o topo tratavam quem está logado como Visitante e convidavam a entrar (R18).

1. **Três respostas, não duas:** quem decide entre conta e convite usa `useAccountView`. Só `out` (o servidor disse
   que não há sessão) convida a entrar; `unknown` mostra erro com "Tentar de novo". Quem já foi confirmado como
   Visitante continua `out` se uma leitura seguinte falhar, até entrar na conta (`forgetConfirmedVisitor`).
2. **Um aviso por tela.** Tela que é toda da conta troca o conteúdo por `LoadError`. Tela com conteúdo público (a
   Receita, a escolha do caminho em Criar) mantém o conteúdo, esconde as ações da conta e usa `AccountCheckNotice`.
3. **O topo** troca "Entrar" por "Tentar de novo". Antes, a falha valia como Visitante para não travar a página; ela
   continua sem travar, e a leitura pública segue livre.
4. **Retomar conversa espera a sessão:** a busca parte quando há sessão, senão a mesma queda de rede a deixaria
   como "não encontrada" mesmo depois de a sessão voltar.

Fora daqui, por enquanto: a faixa da home ainda trata a falha como Visitante (#631), e o topo esconde as seções
pessoais e o sino até a sessão responder. A parte 16 (handoff 121) levou a regra ao perfil público, a Cozinheiros
e à Busca; onde há convite na própria lista (Cozinheiros), a nova tentativa em voo também conta como falha
(`useAccountUnresolved`).

Limite: quem estava como Visitante, entrou por **outra aba** e tem a leitura seguinte desta aba falhando ainda vê o
convite, até a próxima leitura que der certo.

## Adendo 2026-12-31 — a Receita pronta não some com um clique fora

A decisão 3 deixou a gaveta livre para fechar assim que o pedido vira Receita, porque ela já está salva. Só que para
quem está usando ela se perde: a pessoa pede a receita, vai fazer outra coisa e, ao voltar, clica em qualquer lugar da
tela. Durante a geração esse clique não fechava; no instante em que a Receita ficava pronta, passava a fechar, e a
gaveta reabria do zero.

1. **Com resultado na tela, o clique fora não fecha** (Receita, escolha entre as duas variações, ou "criada, mas não
   carregou"), igual ao que já valia durante a geração. X, Escape e links seguem fechando sem perguntar: são gestos de
   quem quer sair, e a Receita está salva. Havendo também texto digitado (a próxima mensagem da Conversa), eles
   perguntam, como na decisão 2. O Escape do Modo cozinha fecha só o Modo cozinha.
2. **O cabeçalho da gaveta não rola:** sem o clique fora, o X precisa estar sempre à vista (não há Escape no celular).
3. **Reabrir leva de volta:** o picker mostra "Sua última receita", com o link da página dela, até a pessoa segui-lo
   ou usar o "Ver receita". Vive só na memória da página; recarregar apaga, e a Receita segue em "Minhas criações".

Descartado: perguntar "tem certeza?" (nada se perderia, e a pergunta viria a cada volta à janela); reabrir a gaveta
com o resultado antigo na tela (quem clica em "Criar" quase sempre quer outra receita); permitir fechar durante a
geração (pediria uma superfície de "receita em preparo" que não existe, ADR-0021 dec. 5).

Limites:
- Fechar no X na escolha entre as duas variações, ou quando a Receita não carregou, não deixa atalho: ela está em
  "Minhas criações".
- O atalho é de cada gaveta: o "Criar" do topo não conhece a Receita gerada na gaveta da `/create`. E a `/create` com
  deep link (`?q`, `?resume`, `?mode=conversa`) reabre no caminho semeado; o atalho aparece ao voltar ao picker.
- Se a Receita do atalho for apagada antes de ser aberta, o link dá "não encontrada".
