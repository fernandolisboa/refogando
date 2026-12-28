/**
 * Tela CRIAR CONTA (issue #55) — Server Component. Idêntica em forma à sign-in, mode
 * "sign-up": provê o ÚNICO `<main>` via <Container as="main"> e lê `isGoogleConfigured()`
 * (server-only) → prop `googleEnabled`. O `<h1>` localizado vive no AuthForm (client).
 *
 * Cartão estreito via WRAPPER filho (`max-w-sm`), não empilhando max-width no nó do
 * Container — ver nota em sign-in/page.tsx.
 */
import { Container } from '@/components/container'
import { AuthForm } from '@/components/auth/auth-form'
import { isGoogleConfigured } from '@/server/auth/google'
import { postAuthPath } from '@/domain/safe-redirect'
import { redirectIfSignedIn } from '@/server/auth/redirect-if-signed-in'
import { publicPageMetadata } from '@/server/http/page-metadata'

// #462: título fino ("Criar conta") — casa o <h1> do AuthForm. Página pública (sem noindex).
export function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return publicPageMetadata(params, (m) => m.auth.criarConta, 'sign-up')
}

// `?returnTo=` (#308): propagado pelo link entrar↔criar-conta; sanitizado na borda (anti open-redirect).
export default async function SignUpPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ returnTo?: string | string[] }>
}) {
  const [{ locale }, { returnTo }] = await Promise.all([params, searchParams])
  const dest = postAuthPath(returnTo)
  // Quem já entrou não vê o cadastro de novo (review geral N9).
  await redirectIfSignedIn(locale, dest)
  return (
    <Container as="main" className="py-16">
      <div className="mx-auto w-full max-w-sm">
        <AuthForm mode="sign-up" googleEnabled={isGoogleConfigured()} returnTo={dest} />
      </div>
    </Container>
  )
}
