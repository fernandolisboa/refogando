import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import type { ReactNode } from 'react'

/**
 * Sair do perfil com texto não salvo pergunta antes (ADR-0067, adendo): pelos links do app e pela troca de
 * idioma, nos dois formulários. O `next/link` é dublado com o contrato do original: o clique chama `onNavigate`
 * e só navega se ninguém cancelou.
 */
const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }
vi.mock('next/navigation', () => ({
  usePathname: () => '/pt-BR/me/profile',
  useRouter: () => router,
}))

const navigated: string[] = []
vi.mock('next/link', () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({
    href,
    children,
    onNavigate,
    ...rest
  }: {
    href: string
    children: ReactNode
    onNavigate?: (e: { preventDefault: () => void }) => void
  }) => (
    <a
      href={href}
      {...rest}
      onClick={(e) => {
        e.preventDefault()
        let prevented = false
        onNavigate?.({ preventDefault: () => (prevented = true) })
        if (!prevented) navigated.push(href)
      }}
    >
      {children}
    </a>
  ),
}))

vi.mock('@/lib/auth-client', () => ({
  useSession: () => ({ data: { user: { id: 'u-1' } }, error: null, isPending: false, refetch: vi.fn() }),
}))

import Link from '@/components/locale-link'
import { LocaleProvider } from '@/i18n/provider'
import { LocaleSwitcher } from '@/i18n/locale-switcher'
import { ptBR } from '@/i18n/messages/pt-BR'
import { ProfileForm } from '@/components/profile/profile-form'
import { RestricoesPerfilForm } from '@/components/profile/restricoes-perfil-form'
import { UnsavedChangesGuard } from '@/components/profile/unsaved-changes'

const P = ptBR.perfil
const X = ptBR.descarte

const me = { id: 'u-1', name: 'Ana', email: 'ana@ex.com', bio: null, handle: 'ana', links: [], nivelPadrao: null }

beforeEach(() => {
  navigated.length = 0
  router.push.mockClear()
  window.history.replaceState(null, '', '/pt-BR/me/profile')
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const sent = init?.body ? JSON.parse(init.body as string) : null
      const body = String(url).includes('restricoes')
        ? { restricoes: sent?.restricoes ?? [], consentimentoVersao: null }
        : { ...me, ...sent }
      return { ok: true, status: 200, json: async () => body } as Response
    }),
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function renderPage() {
  render(
    <LocaleProvider initialLocale="pt-BR">
      <Link href="/cooks">sair</Link>
      <Link href="/me/profile#seus-dados">âncora</Link>
      <LocaleSwitcher />
      <UnsavedChangesGuard>
        <ProfileForm />
        <RestricoesPerfilForm />
      </UnsavedChangesGuard>
    </LocaleProvider>,
  )
  await screen.findByLabelText(P.nome)
  await screen.findByRole('button', { name: ptBR.restricoesPerfil.salvar })
}

const leave = () => userEvent.click(screen.getByRole('link', { name: 'sair' }))
const question = () => screen.queryByRole('alertdialog')

describe('perfil com texto não salvo', () => {
  it('sem mudança, o link segue direto', async () => {
    await renderPage()
    await leave()
    expect(navigated).toEqual(['/pt-BR/cooks'])
    expect(question()).toBeNull()
  })

  it('com texto: pergunta; continuar mantém o texto, descartar navega', async () => {
    await renderPage()
    await userEvent.type(screen.getByLabelText(P.bio), 'cozinho aos domingos')

    await leave()
    expect(navigated).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: X.continuar }))
    expect(screen.getByLabelText(P.bio)).toHaveValue('cozinho aos domingos')
    expect(router.push).not.toHaveBeenCalled()

    await leave()
    await userEvent.click(screen.getByRole('button', { name: X.descartar }))
    expect(router.push).toHaveBeenCalledWith('/pt-BR/cooks')
  })

  it('só uma restrição marcada também conta', async () => {
    await renderPage()
    await userEvent.click(screen.getByRole('checkbox', { name: ptBR.restricaoLabel.vegano }))
    await leave()
    expect(question()).not.toBeNull()
  })

  it('depois de salvar, o link volta a seguir direto', async () => {
    await renderPage()
    await userEvent.type(screen.getByLabelText(P.bio), 'oi')
    await userEvent.click(screen.getByRole('button', { name: P.salvar }))
    await screen.findByText(P.salvo)
    await leave()
    expect(navigated).toEqual(['/pt-BR/cooks'])
  })

  it('o link que só muda o # da mesma tela não pergunta', async () => {
    await renderPage()
    await userEvent.type(screen.getByLabelText(P.bio), 'oi')
    await userEvent.click(screen.getByRole('link', { name: 'âncora' }))
    expect(question()).toBeNull()
    expect(navigated).toEqual(['/pt-BR/me/profile#seus-dados'])
  })

  it('trocar de idioma também pergunta, e desistir não muda nada', async () => {
    await renderPage()
    await userEvent.type(screen.getByLabelText(P.bio), 'oi')
    const select = screen.getByRole('combobox', { name: ptBR.locale.label })
    await userEvent.selectOptions(select, 'en-US')
    expect(router.push).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: X.continuar }))
    expect(select).toHaveValue('pt-BR')
    expect(screen.getByLabelText(P.bio)).toHaveValue('oi')

    await userEvent.selectOptions(select, 'en-US')
    await userEvent.click(screen.getByRole('button', { name: X.descartar }))
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/en-US/me/profile'))
  })
})

describe('perfil que não carregou', () => {
  it('não mostra um formulário vazio (salvar apagaria a bio); oferece tentar de novo', async () => {
    let fail = true
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        const ok = !fail
        return { ok, status: ok ? 200 : 500, json: async () => me } as Response
      }),
    )
    render(
      <LocaleProvider initialLocale="pt-BR">
        <ProfileForm />
      </LocaleProvider>,
    )
    const retry = await screen.findByRole('button', { name: ptBR.system.retry })
    expect(screen.queryByLabelText(P.nome)).toBeNull()

    fail = false
    await userEvent.click(retry)
    expect(await screen.findByLabelText(P.nome)).toHaveValue('Ana')
  })
})

describe('perfil enquanto salva', () => {
  it('os campos ficam travados até a resposta: nada do que se mexe no meio se perde calado', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        if (init?.method === 'PATCH') return new Promise<Response>(() => {})
        return { ok: true, status: 200, json: async () => me } as Response
      }),
    )
    render(
      <LocaleProvider initialLocale="pt-BR">
        <ProfileForm />
      </LocaleProvider>,
    )
    await userEvent.click(await screen.findByRole('button', { name: P.salvar }))
    expect(screen.getByLabelText(P.bio)).toHaveAttribute('readonly')
    expect(screen.getByLabelText(P.nivelPadrao)).toBeDisabled()
    expect(screen.getByRole('button', { name: P.linkAdicionar })).toBeDisabled()
  })
})
