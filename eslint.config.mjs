import coreWebVitals from 'eslint-config-next/core-web-vitals'
import typescript from 'eslint-config-next/typescript'

// Next 16 + ESLint 9: flat config NATIVO do eslint-config-next (sem FlatCompat).
const eslintConfig = [
  ...coreWebVitals,
  ...typescript,
  {
    ignores: [
      'node_modules/**',
      '.next/**',
      'out/**',
      'build/**',
      'next-env.d.ts',
      'drizzle/**',
      // Saídas do Playwright (#589).
      'playwright-report/**',
      'test-results/**',
      'blob-report/**',
    ],
  },
  {
    // Testes de UI (jsdom) usam `<a href="/...">` como FIXTURE de `asChild` (Badge/Button) —
    // não é navegação real do app. Com o app embrulhado em `[locale]` (ADR-0020, #228), o
    // segmento dinâmico na RAIZ faz o `no-html-link-for-pages` casar qualquer path de 1
    // segmento como "página" e dispara um falso-positivo nesses fixtures. Desligar a regra SÓ
    // no seam de teste (onde não há roteador Next) mantém ela valendo no código do app.
    files: ['test/**'],
    rules: {
      '@next/next/no-html-link-for-pages': 'off',
    },
  },
  {
    // E2E (#589): as fixtures do Playwright recebem um parâmetro chamado `use` (API do `test.extend`), que o
    // `rules-of-hooks` confunde com o hook `use` do React. Não há componente React em `e2e/`.
    files: ['e2e/**'],
    rules: {
      'react-hooks/rules-of-hooks': 'off',
    },
  },
  {
    // Handoff 71: o `useSession` cru do Better Auth quebra a hidratação (snapshot de servidor = valor
    // atual do atom). Use o `useSession` de `@/lib/auth-client`, que embrulha o da lib.
    rules: {
      // ADR-0067: "tem certeza?" é o `ConfirmDialog`, nunca a janela do navegador.
      'no-alert': 'error',
      'no-restricted-properties': [
        'error',
        {
          object: 'authClient',
          property: 'useSession',
          message: 'Use o useSession de @/lib/auth-client (corrige a hidratação; handoff 71).',
        },
      ],
    },
  },
  {
    // ADR-0061: link interno sem locale passa pelo 302 do proxy, que escolhe o idioma pelo cookie e não pela
    // página (o Google via "Página com redirecionamento" e o /en-US caía no /pt-BR). O `Link` de
    // `@/components/locale-link` prefixa o href com o locale da página.
    files: ['src/**'],
    ignores: ['src/components/locale-link.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'next/link',
              importNames: ['default'],
              message: 'Use o Link de @/components/locale-link (prefixa o locale; ADR-0061).',
            },
          ],
        },
      ],
    },
  },
]

export default eslintConfig
