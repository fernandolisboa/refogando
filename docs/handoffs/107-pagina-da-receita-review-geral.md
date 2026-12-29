# Handoff 107 — Página da receita (review geral, parte 5)

**Data:** 2026-12-28.
**Base:** main depois do #668.
**Migração:** nenhuma.
**ADR:** adendos ao ADR-0053 e ao ADR-0016.
**Política:** sem mudança (nenhum dado novo).

## 1. Escopo

Achados V1, N2, N7, V8, V10, C1, P1, P2 e P3 do review geral.

- Linha de tempo/porções/dificuldade sob o título; cozinha e categoria seguem no fim.
- `src/components/back-link.tsx` + `src/lib/in-app-history.ts`: "Voltar" da receita e do perfil.
- `src/components/recipe/recipe-ownership.tsx`: a posse virou contexto; "Editar" do dono no topo, área de gestão no
  fim. A view do dono é buscada de novo quando a página relê a receita (antes o "Editar" reabria com o texto velho).
- Porções com rótulo; botões do modo cozinha cabem em 320 px.
- `<Activity>` no lugar do `<Suspense>`; prévia da capa; semelhantes pedem o thumb.

## 2. Landmines

- Não voltar a pôr `<Suspense>` em volta do conteúdo do detalhe nem do perfil.
- Nova parte da página que precise saber se quem vê é o dono: `useRecipeOwnership`, dentro do provider (com `key`
  de id e idioma).
- `IMAGE_SLOTS.resultGrid.sizes` é um teto de propósito, não a largura do card.
- `listCard` (Salvos, Minhas criações) continua com a foto de 1280 px: com o thumb ficaria borrado em tela densa.

## 3. Como foi conferido

Build de produção local (harness do E2E) com imagens de exemplo: LCP no celular simulado 0,8 a 1,0 s (a foto
nítida termina perto de 4 s), CLS até 0,006, sem rolagem lateral em 320/412/1440 px, voltar, editar e reabrir. Os
números de produção só saem depois do deploy.

## Adendo: foco depois de salvar

- Salvar no "Editar" não navega mais para a forma UUID: relê o mesmo endereço, então o foco volta ao botão. A
  navegação remontava a página (UUID → 308 → slug).
- **Landmine:** a receita que deixa de ser pública continua navegando pela forma UUID. Um `router.refresh()` que
  passa a mesma página do caminho público para o do dono duplica o conteúdo na tela (build de produção, Next
  16.5.3; com e sem o `Activity`). Se outra ação tirar do ar a receita que está na tela, navegue, não só releia.

## Adendo: textos por idioma

- O navegador baixa só o catálogo do idioma da página: `src/i18n/locale-texts.tsx` (`next/dynamic`, sem `loading`,
  então sem limite de Suspense) escolhe `locale-provider-pt-br.tsx` ou `locale-provider-en-us.tsx`, que registram o
  catálogo em `src/i18n/catalog.ts`.
- **Landmine:** módulo de cliente não importa `@/i18n/messages`, nem por tabela (`import type` pode). Um import só
  traz os dois idiomas de volta; `test/unit/i18n-bundle.test.ts` percorre o grafo e reprova.
- Dois componentes de cliente importados direto pelo layout descem os dois: a separação depende do `import()`.
- Na troca de idioma a tela só muda quando a página nova chega. `useLocale().chosenLocale` é o idioma pedido;
  `locale` é o que está na tela.
- O `global-error` leva uma cópia dos seus dois textos (o teste confere contra o catálogo).
- Teste que monta `LocaleProvider` direto continua valendo: `test/ui/setup.ts` registra os dois catálogos. Depois de
  `vi.resetModules()`, use o provider do idioma.
