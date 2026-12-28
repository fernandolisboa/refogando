# Handoff 108 — next 16.5.3 e better-auth 1.7.32 (review geral, parte 1)

**Data:** 2026-12-28.
**Base:** main depois do #668 (ADR-0065).
**Migração:** 0090 `sessao_impersonated_by` (`session.impersonated_by uuid`, nullable); próxima livre 0091.
**ADR:** adendo ao ADR-0011 (endpoints do plugin admin fechados por HTTP).
**Política:** sem mudança (a coluna fica sempre NULL; nenhum dado ou log novo).

## 1. Escopo

- `next` / `eslint-config-next` 16.5.3: avisos de segurança de novembro e dezembro de 2026.
- `better-auth` 1.7.32: fecha os avisos da 1.6.16 (achado L-1 do SAST) sem cair no GHSA-44jh das 1.6.17–1.7.6.
- Transitivas com aviso, só no lockfile (`vite`, `cross-spawn`, `source-map-js`, `semver`, `esbuild`, entre outras).
- `src/lib/auth.ts`: `/api/auth/admin/*` responde 404 (L-13); `withTrustedOrigin` aceita link relativo.

## 2. Landmines

- **O better-auth 1.7 confere o schema em runtime.** Coluna que um plugin declara e o `src/db/schema.ts` não tem faz
  **todo** request de auth lançar `Drizzle schema mismatch`. Atualização ou plugin novo: rode a suíte de integração.
- **Sem `BETTER_AUTH_URL`, a chamada de servidor gera link relativo** (`/reset-password/<token>`, sem `/api/auth`).
  `withTrustedOrigin` cobre. Produção e Preview têm a env.
- **Request sem IP agora cai num balde único por caminho** (antes não era limitado). Na Vercel o `x-real-ip` sempre
  vem; no E2E a fixture põe um por teste. `npm run dev` compartilha o teto de login (5/60 s).
- **Endpoint novo do plugin admin** nasce fechado por HTTP. Se o app precisar de um, chame por `getAuth().api.*`
  numa rota própria, com as guardas dela.

## 3. O que sobrou no `npm audit`

`esbuild` antigo dentro do `drizzle-kit` (só servidor de desenvolvimento), `postcss` dentro do
`@tailwindcss/postcss` 4.3.1 (só build; subir para 4.3.5 muda o CSS gerado, então fica para um PR de visual) e
`minimatch`/`glob` em ferramentas de dev.

## 4. Depois do merge

Conferir em produção: entrar, sair e pedir o e-mail de troca de senha.
