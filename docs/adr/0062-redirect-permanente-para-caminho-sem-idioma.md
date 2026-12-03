# ADR-0062 — Caminho antigo sem idioma redireciona com 308 (a raiz continua 302)

Status: aceito (2026-12-03)

Relaciona: ADR-0020 decisão 1 (302 de detecção, emendada aqui), ADR-0061 (links internos com locale; dec. 4
"o Google escolheu outra canônica").

## Contexto

A validação do Search Console para "Cópia, o Google escolheu uma canônica diferente da do usuário" falhou em
2026-12-01. A Inspeção de URL de `https://www.refogando.com/pt-BR/u/fernandolisboa` (rastreada em 2026-11-30)
mostrou:

- canônica declarada: `/pt-BR/u/fernandolisboa` (certa, 200, hreflang recíproco);
- **canônica escolhida pelo Google: `/u/fernandolisboa`**; página de referência: `/u/fernandolisboa`.

Até o #663 (2026-11-13) todo link de perfil saía nu (`/u/<handle>`). O proxy responde a esse caminho com **302**
para `/{locale}/u/<handle>`. Num redirect temporário o Google trata a origem como a URL que fica e o destino como
conteúdo dela, então escolheu a URL sem idioma. O #663 parou de gerar esses links, mas o Google já conhece os
endereços antigos e continua rastreando-os.

## Decisão

1. **Caminho não-prefixado que não é a raiz → 308** para o mesmo caminho com o locale detectado (cookie →
   Accept-Language → `pt-BR`), preservando a query. `LOCALE_LEGACY_PATH_REDIRECT_STATUS` em
   `src/i18n/locale-path.ts`, decidido em `decideLocaleRedirect`.
2. **A resposta 308 leva `Cache-Control: private, no-store`** e `Vary: Accept-Language`. O destino varia por
   idioma; sem `no-store` o navegador guardaria o redirect permanente e prenderia a pessoa no primeiro idioma
   (o motivo original da decisão 1 do ADR-0020). Para o Google o sinal é "permanente", e o Googlebot não manda
   cookie nem Accept-Language, então sempre vê o mesmo destino (`/pt-BR/...`).
3. **A raiz `/` continua 302.** Ela é a `x-default` do hreflang (página que escolhe o idioma) e precisa
   continuar existindo como URL. O efeito colateral (o Google lista a home como `refogando.com/`) é aceito
   (ADR-0061 dec. 4).
4. A normalização de case (`/pt-br/...` → 301) não muda.

## Alternativas rejeitadas

- **Esperar o Google reprocessar os links novos.** A origem do 302 continua vencendo enquanto ele rastrear os
  endereços antigos, e a validação falha de novo.
- **308 sempre para `pt-BR`** (sem detecção). Quem chega por link antigo com navegador em inglês perderia o
  idioma; a detecção com `no-store` dá o mesmo sinal ao Google sem esse custo.
- **Servir a página no caminho nu com canonical para a versão com idioma.** Abre uma terceira URL com o mesmo
  conteúdo e exige rota nova fora de `[locale]`.

## Consequências

- O relatório "Página com redirecionamento" continua listando os caminhos antigos: é o esperado para uma URL
  que redireciona. "O Google escolheu outra canônica" de `/pt-BR/u/<handle>` deve sumir quando o Google
  rastrear de novo o endereço sem idioma.
- Links internos continuam obrigatoriamente com locale (ADR-0061): o 308 é rede de segurança para links
  antigos e externos, não caminho normal.
