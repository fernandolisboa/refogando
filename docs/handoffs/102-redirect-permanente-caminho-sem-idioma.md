# Handoff 102 — Caminho antigo sem idioma redireciona com 308

**Data:** 2026-12-03.
**Base:** main depois do #664 (ADR-0061 dec. 4).
**Migração:** nenhuma.
**ADR:** ADR-0062 (novo); emenda a decisão 1 do ADR-0020; nota na dec. 4 do ADR-0061.
**Política:** sem mudança (nenhum dado pessoal, log ou fornecedor novo).

## 1. Escopo

Terceiro PR da thread do Search Console. A validação de "o Google escolheu outra canônica" falhou: para
`/pt-BR/u/fernandolisboa` o Google escolheu `/u/fernandolisboa`, origem do 302 de link antigo.

- `src/i18n/locale-path.ts`: `LOCALE_LEGACY_PATH_REDIRECT_STATUS = 308`; `decideLocaleRedirect` devolve 302 só
  para a raiz `/` e 308 para outro caminho sem idioma.
- `src/proxy.ts`: o 308 leva `Vary: Accept-Language` e `Cache-Control: private, no-store`.
- Testes: `test/ui/proxy.test.ts`, `test/ui/locale-path.test.ts`. Comentários que citavam "o 302 do proxy"
  viraram "o redirect do proxy".

## 2. O que ler primeiro

1. ADR-0062.
2. `decideLocaleRedirect` e o `proxy`.

## 3. Depois do merge

- Conferir no ar: `curl -sI https://www.refogando.com/u/fernandolisboa` → 308, `location: /pt-BR/u/fernandolisboa`,
  `cache-control: private, no-store`; `curl -sI https://www.refogando.com/` → 302.
- Search Console: "Iniciar nova validação" em "Cópia, o Google escolheu uma canônica diferente". A home `/pt-BR`
  pode continuar no relatório (aceito, ADR-0061 dec. 4); o perfil deve sair quando o Google rastrear de novo
  `/u/<handle>`.

## 4. Princípios inegociáveis

- A raiz continua 302 (é a `x-default`).
- Redirect permanente com destino que depende de idioma só com `no-store`.

## 5. Landmines

- Se algum dia o redirect de locale for servido por cache de CDN, o `Vary`/`no-store` precisa ser revisto junto.
- `redirect('/sign-in')` nu nos gates do admin agora passa por um 308 (antes 302). Para GET não muda nada; um
  POST para caminho nu de página preservaria o método, mas nenhum fluxo faz isso (Server Actions postam na URL
  com idioma, e `/api` fica fora do proxy).
