import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import type { ReactNode } from 'react'

// Navegação: espiões pra provar replace('/') + refresh() pós-sucesso (anti-stale).
const replace = vi.fn()
const refresh = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, refresh }),
}))

vi.mock('next/link', () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={typeof href === 'string' ? href : '#'} {...rest}>
      {children}
    </a>
  ),
}))

// signIn/signUp são proxies de caminho: .email / .social. Mock ANINHADO (não spy plano).
const signInEmail = vi.fn()
const signInSocial = vi.fn()
const signUpEmail = vi.fn()
const sendVerificationEmail = vi.fn()
vi.mock('@/lib/auth-client', () => ({
  useSession: () => ({ data: null, error: null, isPending: false, isRefetching: false, refetch: vi.fn() }),
  signIn: { email: (...a: unknown[]) => signInEmail(...a), social: (...a: unknown[]) => signInSocial(...a) },
  signUp: { email: (...a: unknown[]) => signUpEmail(...a) },
  signOut: vi.fn(),
  sendVerificationEmail: (...a: unknown[]) => sendVerificationEmail(...a),
}))

import { LocaleProvider } from '@/i18n/provider'
import { AuthForm } from '@/components/auth/auth-form'
import { VerifyEmailRetry } from '@/components/auth/verify-email-retry'
import type { Locale } from '@/i18n/locale'
import { MESSAGES } from '@/i18n/messages'

type Mode = 'sign-in' | 'sign-up'
type Handlers = {
  onSuccess?: (ctx: { data: unknown }) => void
  onError?: (ctx: { error: { code?: string } }) => void
}

function renderForm(mode: Mode, googleEnabled = false, locale: Locale = 'pt-BR') {
  return render(
    <LocaleProvider initialLocale={locale}>
      <AuthForm mode={mode} googleEnabled={googleEnabled} />
    </LocaleProvider>,
  )
}

/** Faz o mock invocar onSuccess (sucesso simulado), com o corpo `data` da resposta. */
const succeed = (fn: ReturnType<typeof vi.fn>, data: unknown = {}) =>
  fn.mockImplementation(async (_body: unknown, handlers?: Handlers) => {
    handlers?.onSuccess?.({ data })
    return { data, error: null }
  })

/** Faz o mock invocar onError com um code (erro simulado). */
const failWith = (fn: ReturnType<typeof vi.fn>, code: string) =>
  fn.mockImplementation(async (_body: unknown, handlers?: Handlers) => {
    handlers?.onError?.({ error: { code } })
    return { data: null, error: { code } }
  })

describe('AuthForm — entrar/criar consumindo /api/auth (#55)', () => {
  beforeEach(() => {
    replace.mockClear()
    refresh.mockClear()
    signInEmail.mockReset()
    signInSocial.mockReset()
    signUpEmail.mockReset()
    sendVerificationEmail.mockReset()
    sendVerificationEmail.mockResolvedValue({ data: { status: true }, error: null })
  })

  it('entrar: labels associados aos inputs (a11y)', () => {
    renderForm('sign-in')
    expect(screen.getByLabelText('Email')).toHaveAttribute('type', 'email')
    expect(screen.getByLabelText('Senha')).toHaveAttribute('type', 'password')
    // sign-in não tem campo Nome.
    expect(screen.queryByLabelText('Nome')).not.toBeInTheDocument()
  })

  it('entrar vazio: diz o que falta, foca o 1º campo e não chama o servidor (review geral E7)', async () => {
    const user = userEvent.setup()
    renderForm('sign-in')
    // A região viva já existe, vazia, antes do erro: é o que faz o leitor de tela anunciar o texto que entra.
    expect(document.getElementById('auth-email-error')).toHaveAttribute('aria-live', 'polite')
    expect(document.getElementById('auth-email-error')).toBeEmptyDOMElement()
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription(MESSAGES['pt-BR'].auth.faltaEmail)
    expect(screen.getByLabelText('Senha')).toHaveAccessibleDescription(MESSAGES['pt-BR'].auth.faltaSenha)
    expect(screen.getByLabelText('Email')).toHaveFocus()
    expect(signInEmail).not.toHaveBeenCalled()

    // Digitar no campo apaga o erro dele; o outro fica.
    await user.type(screen.getByLabelText('Email'), 'ana@y.z')
    expect(screen.queryByText(MESSAGES['pt-BR'].auth.faltaEmail)).not.toBeInTheDocument()
    expect(screen.getByText(MESSAGES['pt-BR'].auth.faltaSenha)).toBeInTheDocument()
  })

  it('criar conta: nome, email mal escrito e senha vazia, cada um no seu campo (review geral E7)', async () => {
    const user = userEvent.setup()
    renderForm('sign-up')
    await user.type(screen.getByLabelText('Email'), 'ana@')
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    const m = MESSAGES['pt-BR'].auth
    expect(screen.getByLabelText('Nome')).toHaveAccessibleDescription(m.faltaNome)
    expect(screen.getByLabelText('Nome')).toHaveFocus()
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription(m.emailInvalido)
    expect(screen.getByLabelText('Senha')).toHaveAccessibleDescription(m.faltaSenha)
    expect(signUpEmail).not.toHaveBeenCalled()
  })

  it('entrar: submissão chama signIn.email com as credenciais', async () => {
    const user = userEvent.setup()
    succeed(signInEmail)
    renderForm('sign-in')

    await user.type(screen.getByLabelText('Email'), 'ana@ex.com')
    await user.type(screen.getByLabelText('Senha'), 'segredo123')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(signInEmail).toHaveBeenCalledTimes(1)
    expect(signInEmail.mock.calls[0][0]).toMatchObject({ email: 'ana@ex.com', password: 'segredo123' })
  })

  it('entrar: sucesso navega pra / e revalida', async () => {
    const user = userEvent.setup()
    succeed(signInEmail)
    renderForm('sign-in')

    await user.type(screen.getByLabelText('Email'), 'ana@ex.com')
    await user.type(screen.getByLabelText('Senha'), 'segredo123')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(replace).toHaveBeenCalledWith('/pt-BR')
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('entrar: credencial inválida mostra erro claro (neutro, não-aviso)', async () => {
    const user = userEvent.setup()
    failWith(signInEmail, 'INVALID_EMAIL_OR_PASSWORD')
    renderForm('sign-in')

    await user.type(screen.getByLabelText('Email'), 'ana@ex.com')
    await user.type(screen.getByLabelText('Senha'), 'errada')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Email ou senha incorretos.')
    // Cor neutra (Alert variant="info" → text-foreground) — NÃO o token aviso
    // (reservado pro Aviso de restrição, ADR-0015).
    expect(alert.className).toMatch(/text-foreground/)
    expect(alert.className).not.toMatch(/aviso/)
    expect(replace).not.toHaveBeenCalled()
  })

  it('criar conta: campo Nome + signUp.email recebe name/email/password', async () => {
    const user = userEvent.setup()
    succeed(signUpEmail)
    renderForm('sign-up')

    expect(screen.getByLabelText('Nome')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Nome'), 'Ana Maria')
    await user.type(screen.getByLabelText('Email'), 'ana@ex.com')
    await user.type(screen.getByLabelText('Senha'), 'segredo123')
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    expect(signUpEmail).toHaveBeenCalledTimes(1)
    expect(signUpEmail.mock.calls[0][0]).toMatchObject({
      name: 'Ana Maria',
      email: 'ana@ex.com',
      password: 'segredo123',
    })
  })

  it('criar conta: code de email em uso ainda mapeia (rede de segurança; desde #470 o servidor não o devolve)', async () => {
    const user = userEvent.setup()
    failWith(signUpEmail, 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL')
    renderForm('sign-up')

    await user.type(screen.getByLabelText('Nome'), 'Ana')
    await user.type(screen.getByLabelText('Email'), 'ana@ex.com')
    await user.type(screen.getByLabelText('Senha'), 'segredo123')
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Este email já está cadastrado.')
  })

  it('criar conta: senha curta mostra erro claro (casa por code, não status)', async () => {
    const user = userEvent.setup()
    failWith(signUpEmail, 'PASSWORD_TOO_SHORT')
    renderForm('sign-up')

    await user.type(screen.getByLabelText('Nome'), 'Ana')
    await user.type(screen.getByLabelText('Email'), 'ana@ex.com')
    await user.type(screen.getByLabelText('Senha'), 'curta')
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A senha precisa ter pelo menos 8 caracteres.',
    )
  })

  it('botão enviando desabilita durante a submissão', async () => {
    const user = userEvent.setup()
    // signIn.email pendura (promise não resolve) pra capturar o estado submitting.
    let release: (() => void) | undefined
    signInEmail.mockImplementation(
      () => new Promise<{ data: unknown; error: null }>((res) => { release = () => res({ data: {}, error: null }) }),
    )
    renderForm('sign-in')

    await user.type(screen.getByLabelText('Email'), 'ana@ex.com')
    await user.type(screen.getByLabelText('Senha'), 'segredo123')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    const btn = screen.getByRole('button', { name: 'Enviando…' })
    expect(btn).toHaveAttribute('aria-disabled', 'true')
    expect(btn).toHaveAttribute('aria-busy', 'true')
    release?.()
  })

  it('Google: aparece só quando googleEnabled e clicar chama signIn.social', async () => {
    const user = userEvent.setup()
    const { unmount } = renderForm('sign-in', false)
    expect(screen.queryByRole('button', { name: 'Continuar com o Google' })).not.toBeInTheDocument()
    unmount()

    renderForm('sign-in', true)
    const googleBtn = screen.getByRole('button', { name: 'Continuar com o Google' })
    await user.click(googleBtn)
    expect(signInSocial).toHaveBeenCalledTimes(1)
    expect(signInSocial.mock.calls[0][0]).toMatchObject({ provider: 'google' })
  })

  it('#602: returnTo com #fragmento vai ao Google sem o fragmento (o originCheck do Better Auth recusa #)', async () => {
    const user = userEvent.setup()
    render(
      <LocaleProvider initialLocale="pt-BR">
        <AuthForm mode="sign-in" googleEnabled returnTo="/me/profile#seus-dados" />
      </LocaleProvider>,
    )
    await user.click(screen.getByRole('button', { name: 'Continuar com o Google' }))
    expect(signInSocial.mock.calls[0][0]).toMatchObject({ provider: 'google', callbackURL: '/pt-BR/me/profile' })
  })

  it('en-US: títulos e rótulos em inglês', () => {
    renderForm('sign-up', false, 'en-US')
    // h1 e botão de submit usam "Create account".
    expect(screen.getByRole('heading', { name: 'Create account' })).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toBeInTheDocument()
    expect(screen.getByLabelText('Password')).toBeInTheDocument()
  })
  it('entrar: link "Esqueceu a senha?" pra /forgot-password; criar conta não tem (#469)', () => {
    const { unmount } = renderForm('sign-in')
    expect(screen.getByRole('link', { name: 'Esqueceu a senha?' })).toHaveAttribute('href', '/pt-BR/forgot-password')
    unmount()
    renderForm('sign-up')
    expect(screen.queryByRole('link', { name: 'Esqueceu a senha?' })).not.toBeInTheDocument()
  })

  it('entrar com passwordReset: mostra a confirmação de senha alterada (#469)', () => {
    render(
      <LocaleProvider initialLocale="pt-BR">
        <AuthForm mode="sign-in" googleEnabled={false} passwordReset />
      </LocaleProvider>,
    )
    expect(screen.getByRole('status')).toHaveTextContent('Senha alterada')
  })
  it('entrar: 429 (rate limit, sem code) mostra "muitas tentativas", não erro de rede (#469)', async () => {
    signInEmail.mockImplementation(async (_b: unknown, h?: { onError?: (c: { error: { status: number } }) => void }) => {
      h?.onError?.({ error: { status: 429 } })
      return { data: null, error: { status: 429 } }
    })
    renderForm('sign-in')
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.c')
    await userEvent.type(screen.getByLabelText('Senha'), 'qualquer-senha')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Muitas tentativas')
  })
})

describe('AuthForm — aviso de idade, Termos e Política (ADR-0051; #595)', () => {
  const frase = (locale: Locale) => {
    const m = MESSAGES[locale]
    return m.auth.privacidadeCadastro.replace('{termos}', m.termos.nome).replace('{privacidade}', m.privacidade.titulo)
  }

  it('a mensagem tem {termos} e {privacidade} uma vez cada, e não tem mais {link}', () => {
    for (const locale of ['pt-BR', 'en-US'] as const) {
      const msg = MESSAGES[locale].auth.privacidadeCadastro
      expect(msg.split('{termos}')).toHaveLength(2)
      expect(msg.split('{privacidade}')).toHaveLength(2)
      expect(msg).not.toContain('{link}')
    }
  })

  // #472: por que criar conta, logo abaixo do título; só no cadastro.
  for (const locale of ['pt-BR', 'en-US'] as const) {
    it(`criar conta (${locale}): três bullets de vantagens logo abaixo do título`, () => {
      renderForm('sign-up', false, locale)
      const vantagens = MESSAGES[locale].auth.vantagens
      expect(vantagens).toHaveLength(3)
      const lista = screen.getByRole('heading', { level: 1 }).nextElementSibling as HTMLElement
      expect(lista).toHaveAttribute('role', 'list')
      expect(within(lista).getAllByRole('listitem').map((li) => li.textContent)).toEqual([...vantagens])
    })
  }

  it('entrar: sem os bullets de vantagens', () => {
    renderForm('sign-in')
    for (const vantagem of MESSAGES['pt-BR'].auth.vantagens) expect(screen.queryByText(vantagem)).not.toBeInTheDocument()
  })

  for (const googleEnabled of [false, true]) {
    it(`criar conta (Google ${googleEnabled ? 'ligado' : 'desligado'}): linha com os dois links prefixados, logo acima do "Criar conta", sem caixa de marcar`, () => {
      renderForm('sign-up', googleEnabled)
      const termos = screen.getByRole('link', { name: 'Termos de Uso' })
      const politica = screen.getByRole('link', { name: 'Política de Privacidade' })
      expect(termos).toHaveAttribute('href', '/pt-BR/termos')
      expect(politica).toHaveAttribute('href', '/pt-BR/privacidade')
      const linha = termos.closest('p')!
      expect(politica.closest('p')).toBe(linha)
      expect(linha).toHaveTextContent(frase('pt-BR'))
      expect(linha).toHaveClass('text-sm')
      // Logo acima do botão que cria a conta: o próximo elemento é o "Criar conta".
      const criar = screen.getByRole('button', { name: 'Criar conta' })
      expect(linha.nextElementSibling).toBe(criar)
      expect(criar).toHaveAttribute('aria-describedby', 'auth-privacidade')
      expect(linha).toHaveAttribute('id', 'auth-privacidade')
      if (googleEnabled) {
        expect(screen.getByRole('button', { name: 'Continuar com o Google' })).toHaveAttribute(
          'aria-describedby',
          'auth-privacidade',
        )
      }
      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    })
  }

  it('entrar sem Google: sem a linha, e o "Entrar" não aponta para ela', () => {
    renderForm('sign-in', false)
    expect(screen.queryByRole('link', { name: 'Termos de Uso' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Política de Privacidade' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Entrar' })).not.toHaveAttribute('aria-describedby')
  })

  it('entrar com Google: com a linha depois do botão do Google (o Google cria a conta no primeiro acesso)', () => {
    renderForm('sign-in', true)
    const termos = screen.getByRole('link', { name: 'Termos de Uso' })
    const politica = screen.getByRole('link', { name: 'Política de Privacidade' })
    expect(termos).toHaveAttribute('href', '/pt-BR/termos')
    expect(politica).toHaveAttribute('href', '/pt-BR/privacidade')
    const google = screen.getByRole('button', { name: 'Continuar com o Google' })
    expect(google.compareDocumentPosition(termos) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(google).toHaveAttribute('aria-describedby', 'auth-privacidade')
    // O "Entrar" com e-mail não cria conta: não aponta para a linha.
    expect(screen.getByRole('button', { name: 'Entrar' })).not.toHaveAttribute('aria-describedby')
  })

  it('en-US: "Terms of Use" e "Privacy Policy" no idioma da página', () => {
    renderForm('sign-up', false, 'en-US')
    const termos = screen.getByRole('link', { name: 'Terms of Use' })
    const politica = screen.getByRole('link', { name: 'Privacy Policy' })
    expect(termos).toHaveAttribute('href', '/en-US/termos')
    expect(politica).toHaveAttribute('href', '/en-US/privacidade')
    expect(termos.closest('p')).toHaveTextContent(frase('en-US'))
  })
})

describe('AuthForm — confirmação de email (#470)', () => {
  beforeEach(() => {
    replace.mockClear()
    refresh.mockClear()
    signInEmail.mockReset()
    signUpEmail.mockReset()
    sendVerificationEmail.mockReset()
    sendVerificationEmail.mockResolvedValue({ data: { status: true }, error: null })
  })

  /** Resposta do cadastro com a confirmação LIGADA no servidor: sem sessão (`token: null`). */
  async function signUpAs(email: string) {
    const user = userEvent.setup()
    succeed(signUpEmail, { token: null, user: { email } })
    renderForm('sign-up')
    await user.type(screen.getByLabelText('Nome'), 'Ana')
    await user.type(screen.getByLabelText('Email'), email)
    await user.type(screen.getByLabelText('Senha'), 'segredo123')
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))
    return user
  }

  it('criar conta NÃO loga: mostra "Confira seu email" com o email, sem navegar', async () => {
    await signUpAs('ana@ex.com')
    expect(signUpEmail.mock.calls[0][0]).toMatchObject({ callbackURL: '/pt-BR' })
    expect(screen.getByRole('heading', { name: 'Confira seu email' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Enviamos um link de confirmação para ana@ex.com')
    // Mesma tela exista ou não conta com o email: o lembrete de "já tem conta" sempre aparece.
    expect(screen.getByText(/Se este email já tiver uma conta, você pode entrar ou redefinir a senha/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Esqueceu a senha?' })).toHaveAttribute('href', '/pt-BR/forgot-password')
    expect(replace).not.toHaveBeenCalled()
    expect(refresh).not.toHaveBeenCalled()
  })

  it('"Reenviar email" chama sendVerificationEmail e confirma de forma neutra', async () => {
    const user = await signUpAs('ana@ex.com')
    await user.click(screen.getByRole('button', { name: 'Reenviar email' }))
    expect(sendVerificationEmail).toHaveBeenCalledWith({ email: 'ana@ex.com', callbackURL: '/pt-BR' })
    expect(await screen.findByText(/Se houver uma conta não confirmada com este email/)).toBeInTheDocument()
  })

  it('reenvio com sessão: 400 EMAIL_ALREADY_VERIFIED e EMAIL_MISMATCH têm copy própria (não "enviamos")', async () => {
    sendVerificationEmail.mockResolvedValue({ data: null, error: { status: 400, code: 'EMAIL_ALREADY_VERIFIED' } })
    const user = await signUpAs('ana@ex.com')
    await user.click(screen.getByRole('button', { name: 'Reenviar email' }))
    expect(await screen.findByText('Este email já está confirmado.')).toBeInTheDocument()
    expect(screen.queryByText(/enviamos um link para concluir/)).not.toBeInTheDocument()

    sendVerificationEmail.mockResolvedValue({ data: null, error: { status: 400, code: 'EMAIL_MISMATCH' } })
    await user.click(screen.getByRole('button', { name: 'Reenviar email' }))
    expect(await screen.findByText(/conectado com outra conta/)).toBeInTheDocument()
  })

  it('reenvio com 429 mostra "muitas tentativas"', async () => {
    sendVerificationEmail.mockResolvedValue({ data: null, error: { status: 429 } })
    const user = await signUpAs('ana@ex.com')
    await user.click(screen.getByRole('button', { name: 'Reenviar email' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Muitas tentativas')
  })

  async function signInRefused(emailVerification: boolean) {
    const user = userEvent.setup()
    signInEmail.mockImplementation(async (_b: unknown, h?: Handlers) => {
      h?.onError?.({ error: { code: 'INVALID_EMAIL_OR_PASSWORD' } })
      return { data: null, error: { code: 'INVALID_EMAIL_OR_PASSWORD' } }
    })
    render(
      <LocaleProvider initialLocale="pt-BR">
        <AuthForm mode="sign-in" googleEnabled={false} returnTo="/u/ana" emailVerification={emailVerification} />
      </LocaleProvider>,
    )
    await user.type(screen.getByLabelText('Email'), 'bia@ex.com')
    await user.type(screen.getByLabelText('Senha'), 'segredo123')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    return user
  }

  it('login recusado com a confirmação LIGADA: erro de sempre + dica neutra + reenvio pro email digitado (F1)', async () => {
    const user = await signInRefused(true)
    // O servidor responde o MESMO 401 para senha errada e conta não confirmada: a UI não distingue.
    expect(screen.getByRole('alert')).toHaveTextContent('Email ou senha incorretos.')
    expect(screen.getByText(/Acabou de criar a conta\? Confirme seu email/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reenviar email' }))
    expect(sendVerificationEmail).toHaveBeenCalledWith({ email: 'bia@ex.com', callbackURL: '/pt-BR/u/ana' })
    expect(replace).not.toHaveBeenCalled()
  })

  it('login recusado com a confirmação DESLIGADA: só o erro, sem dica nem reenvio', async () => {
    await signInRefused(false)
    expect(screen.getByRole('alert')).toHaveTextContent('Email ou senha incorretos.')
    expect(screen.queryByText(/Acabou de criar a conta/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reenviar email' })).not.toBeInTheDocument()
  })

  it('entrar com emailVerified: mostra "Email confirmado"', () => {
    render(
      <LocaleProvider initialLocale="pt-BR">
        <AuthForm mode="sign-in" googleEnabled={false} emailVerified />
      </LocaleProvider>,
    )
    expect(screen.getByRole('status')).toHaveTextContent('Email confirmado')
  })

  it('confirmação DESLIGADA no servidor (sem e-mail de conta): cadastro com token entra direto, como antes', async () => {
    const user = userEvent.setup()
    succeed(signUpEmail, { token: 'sessao-123', user: { email: 'ana@ex.com' } })
    renderForm('sign-up')
    await user.type(screen.getByLabelText('Nome'), 'Ana')
    await user.type(screen.getByLabelText('Email'), 'ana@ex.com')
    await user.type(screen.getByLabelText('Senha'), 'segredo123')
    await user.click(screen.getByRole('button', { name: 'Criar conta' }))

    expect(replace).toHaveBeenCalledWith('/pt-BR')
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('heading', { name: 'Confira seu email' })).not.toBeInTheDocument()
  })

  it('en-US: tela "Check your email"', async () => {
    const user = userEvent.setup()
    succeed(signUpEmail, { token: null })
    renderForm('sign-up', false, 'en-US')
    await user.type(screen.getByLabelText('Name'), 'Bo')
    await user.type(screen.getByLabelText('Email'), 'bo@ex.com')
    await user.type(screen.getByLabelText('Password'), 'secret123')
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(screen.getByRole('heading', { name: 'Check your email' })).toBeInTheDocument()
  })

  it('link inválido: pede o email e reenvia com o destino', async () => {
    const user = userEvent.setup()
    render(
      <LocaleProvider initialLocale="pt-BR">
        <VerifyEmailRetry returnTo="/u/ana" />
      </LocaleProvider>,
    )
    expect(screen.getByRole('heading', { name: 'Link de confirmação inválido' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reenviar email' })).toBeDisabled()
    await user.type(screen.getByLabelText('Email'), 'ana@ex.com')
    await user.click(screen.getByRole('button', { name: 'Reenviar email' }))
    expect(sendVerificationEmail).toHaveBeenCalledWith({ email: 'ana@ex.com', callbackURL: '/u/ana' })
  })
})
