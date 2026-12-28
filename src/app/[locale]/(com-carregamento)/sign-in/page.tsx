/**
 * Tela ENTRAR (issue #55) — Server Component. Provê o ÚNICO `<main>` do documento via
 * <Container as="main"> e lê `isGoogleConfigured()` (server-only, FONTE ÚNICA da verdade
 * "Google ligado?"), passando-o como prop pro AuthForm (client). URL em inglês (CONTEXT.md).
 * O `<h1>` localizado vive dentro do AuthForm (client) — um único <main>, um único <h1>.
 *
 * O cartão estreito vem de um WRAPPER filho (`max-w-sm` em elemento interno), não de
 * empilhar `max-w-sm` sobre `max-w-page` no mesmo nó do Container — duas utilities de
 * max-width no mesmo elemento dependeriam da ordem de emissão no CSS (frágil no Tailwind v4).
 */
import { Container } from '@/components/container'
import { AuthForm } from '@/components/auth/auth-form'
import { isGoogleConfigured } from '@/server/auth/google'
import { emailVerificationRequired } from '@/lib/auth'
import { postAuthPath } from '@/domain/safe-redirect'
import { redirectIfSignedIn } from '@/server/auth/redirect-if-signed-in'
import { publicPageMetadata } from '@/server/http/page-metadata'

// #462: título fino ("Entrar") — casa o <h1> do AuthForm. Página pública (sem noindex).
export function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return publicPageMetadata(params, (m) => m.nav.signIn, 'sign-in')
}

// `?returnTo=` (#308): pra onde voltar após o login (ex.: o anônimo que clicou "Seguir" na Descoberta de
// Cozinheiros). Sanitizado pela guarda anti open-redirect ANTES de chegar ao client (defesa na borda).
export default async function SignInPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ returnTo?: string | string[]; reset?: string; verified?: string; reauth?: string }>
}) {
  const [{ locale }, { returnTo, reset, verified, reauth }] = await Promise.all([params, searchParams])
  const dest = postAuthPath(returnTo)
  // Quem já entrou segue direto ao destino (review geral N9). `reauth=1` é o "entrar de novo" (#602, #606),
  // que precisa do formulário com a sessão aberta. `reset=1` também: a pessoa acabou de trocar a senha e a
  // confirmação "entre com a nova" precisa aparecer, mesmo com uma sessão antiga neste navegador.
  if (reauth !== '1' && reset !== '1') await redirectIfSignedIn(locale, dest)
  return (
    <Container as="main" className="py-16">
      <div className="mx-auto w-full max-w-sm">
        <AuthForm
          mode="sign-in"
          googleEnabled={isGoogleConfigured()}
          returnTo={dest}
          passwordReset={reset === '1'}
          emailVerified={verified === '1'}
          emailVerification={emailVerificationRequired()}
        />
      </div>
    </Container>
  )
}
