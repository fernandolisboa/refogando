import { canonicalLocale } from '@/i18n/locale'

const DOT_SEGMENT = /(^|\/)(\.|%2e){1,2}(\/|$)/i

/**
 * Guarda anti open-redirect (#308): devolve `raw` SÓ se for um caminho INTERNO seguro (mesma origem,
 * relativo) — começa com UMA `/`, não `//` (protocol-relative → outra origem), sem `\` (alguns browsers
 * normalizam pra `/`), sem control chars, e dentro de um teto de tamanho. No caminho (antes de `?` e `#`) também
 * não passam `//` nem segmento `.`/`..` (cru ou `%2e`): `/..//evil.com` começa com uma barra só, mas normalizado
 * vira `//evil.com`, e o redirect sai da origem. Parâmetro repetido (`?returnTo=a&returnTo=b` chega como lista)
 * também cai. Qualquer outra coisa → `/`.
 *
 * Usado pelo `?returnTo=` do sign-in: um atacante não pode fazer o login redirecionar pra um host
 * externo (phishing) nem pra um esquema (`javascript:`); só caminhos da própria app passam.
 */
export function safeInternalPath(raw: string | string[] | null | undefined): string {
  if (typeof raw !== 'string' || !raw || raw.length > 512) return '/'
  if (!raw.startsWith('/') || raw.startsWith('//')) return '/'
  if (raw.includes('\\')) return '/'
  if ([...raw].some((ch) => ch.charCodeAt(0) < 0x20)) return '/'
  const path = raw.split(/[?#]/, 1)[0]
  if (path.includes('//') || DOT_SEGMENT.test(path)) return '/'
  return raw
}

/** Telas de conta que não servem de destino pós-login: voltar a elas devolveria a pessoa a um formulário. */
const AUTH_SCREENS = new Set(['sign-in', 'sign-up', 'forgot-password', 'reset-password', 'verify-email'])

/**
 * Destino depois de entrar (review geral N9): o mesmo que `safeInternalPath`, trocando as telas de conta por `/`
 * (o "Entrar" do header na tela de cadastro manda `returnTo=/pt-BR/sign-up`).
 */
export function postAuthPath(raw: string | string[] | null | undefined): string {
  const path = safeInternalPath(raw)
  const [first, second] = path.split(/[?#]/, 1)[0].split('/').slice(1)
  const screen = first && canonicalLocale(first) ? second : first
  return screen && AUTH_SCREENS.has(screen) ? '/' : path
}
