# ADR-0066 — Voltar para a lista como estava

Status: aceito (2026-12-28)

Relaciona: ADR-0041 (restrições do perfil), ADR-0028 (recarga na perda da sessão), ADR-0053 (cache do roteador no
detalhe).

## Contexto

Abrir uma Receita e voltar devolvia a lista na 1ª página. Medido: 101 itens na rolagem 9509 viravam 41 itens na
2669. O App Router desmonta a página ao sair dela, e as páginas carregadas por rolagem são estado do cliente, então
o cache do roteador (RSC) não as traz de volta.

## Decisões

1. **Cada lista guarda o seu estado numa caixa em memória presa à entrada do histórico** (`useReturnBox`,
   `src/lib/use-return-box.ts`): um `Map` no módulo, com uma marca aleatória em `history.state`. Só a travessia do
   histórico (voltar, avançar ou `history.go`) reencontra a caixa. Logo, aba ou link criam entrada nova e a lista
   começa do zero.
2. **Usam a caixa:** a home (busca e feed), Seguindo e Cozinheiros. Lista nova com rolagem infinita usa também, com
   `scope` montado a partir do `usePathname()`.
3. **A memória morre com o documento.** Recarregar ou trocar de conta (ADR-0028) começa do zero. Nada vai para o
   armazenamento do navegador, então não há dado novo a declarar na política de privacidade.
4. **Invalidação.** Voltar não refaz o pedido. Uma mudança da própria pessoa que a lista devolvida desmentiria chama
   `forgetReturnBoxes(prefixo)`:
   - salvar as restrições do perfil: `home:`;
   - seguir ou deixar de seguir: `seguindo:`;
   - editar, publicar, apagar ou criar uma cópia pelo formulário de edição (dono ou curador): todas.
   - salvar o perfil (nome e @ aparecem nos cards), trocar, escolher ou tirar a capa (dono ou curador), retirada
     pela moderação (denúncia ou fila de fotos) e eliminação de uma conta pelo admin: todas.

   Mutação nova que mude o conteúdo dessas listas chama a mesma função.
5. **A volta respeita a ADR-0041.** Uma seleção de restrições que a pessoa não tocou é relida na volta, então um
   "Mostrar tudo" escolhido depois continua valendo. A busca devolvida só é reaproveitada para a mesma conta e o
   mesmo pedido.
6. **A web não é gasta de novo.** Os links já na tela voltam. Se a busca automática foi cortada pela saída, a volta
   mostra o gatilho manual.
7. **Teto de 30 caixas** por documento, descartando a mais antiga.

## Alternativas descartadas

- **`sessionStorage`:** sobreviveria à recarga e mostraria dados velhos sem prazo, gravaria conteúdo no navegador e
  causaria diferença de hidratação no 1º render.
- **`cacheComponents` do Next 16** (preserva as rotas com `<Activity>`): é o caminho nativo, mas muda o modelo de
  render e cache do app inteiro. Se o app migrar para ele, este hook deve sair.

## Consequências

- A lista devolvida pode estar velha no que muda fora dos casos da decisão 4 (foto trocada, moderação, Receitas
  novas de outras pessoas) até recarregar ou entrar de novo pela navegação.
- Entrada criada por `href="#…"` tem `state` nulo e fica sem marca: gravar nela faria o Next recarregar a página no
  voltar.
