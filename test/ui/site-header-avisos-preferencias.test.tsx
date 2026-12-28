import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom/vitest'
import type { ReactNode } from 'react'

/**
 * Header (review geral, parte 8): ponto no botão do menu quando há notificação nova (N3) e idioma e tema no
 * menu do celular e no menu da conta (N8).
 */
vi.mock('next/link', () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={typeof href === 'string' ? href : '#'} {...rest}>
      {children}
    </a>
  ),
}))

const nav = vi.hoisted(() => ({ push: vi.fn(), path: '/pt-BR/me/saved' }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: nav.push, refresh: vi.fn() }),
  usePathname: () => nav.path,
}))

const authMock = vi.hoisted(() => {
  const anon = { data: null, error: null, isPending: false, isRefetching: false, refetch: () => {} }
  return { anon, current: anon as unknown }
})
vi.mock('@/lib/auth-client', () => ({ useSession: () => authMock.current, signOut: vi.fn() }))

import { LocaleProvider } from '@/i18n/provider'
import { ptBR } from '@/i18n/messages/pt-BR'
import { SiteHeader } from '@/components/site-header'

const logged = {
  data: { user: { id: 'u1', name: 'Ana', email: 'ana@y.z', role: 'usuario', handle: 'ana' } },
  error: null,
  isPending: false,
  isRefetching: false,
  refetch: () => {},
}

function mockNotifications(unreadCount: number) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ notifications: [], unreadCount, nextCursor: null }),
    })),
  )
}

const renderHeader = () =>
  render(
    <LocaleProvider initialLocale="pt-BR">
      <SiteHeader />
    </LocaleProvider>,
  )

beforeEach(() => {
  nav.path = '/pt-BR/me/saved'
  nav.push.mockClear()
  document.documentElement.className = 'light'
})
afterEach(() => {
  authMock.current = authMock.anon
  vi.unstubAllGlobals()
  document.cookie = 'theme=; max-age=0; path=/'
})

describe('ponto no botão do menu (N3)', () => {
  it('com notificação nova: o botão mostra o ponto e diz isso no nome', async () => {
    authMock.current = logged
    mockNotifications(2)
    renderHeader()
    expect(await screen.findByRole('button', { name: ptBR.nav.abrirMenuComAviso })).toBeInTheDocument()
    expect(screen.getByTestId('menu-mobile-aviso')).toBeInTheDocument()
  })

  it('sem notificação nova: sem ponto', async () => {
    authMock.current = logged
    mockNotifications(0)
    renderHeader()
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    expect(screen.getByRole('button', { name: ptBR.nav.abrirMenu })).toBeInTheDocument()
    expect(screen.queryByTestId('menu-mobile-aviso')).not.toBeInTheDocument()
  })
})

describe('menu do celular ao navegar (C5)', () => {
  // Os links do sino e do menu da conta não passam por `SheetClose`: quem fecha o menu é a troca de rota.
  it('fecha quando a rota muda', async () => {
    const user = userEvent.setup()
    const view = renderHeader()
    await user.click(screen.getByRole('button', { name: ptBR.nav.abrirMenu }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    nav.path = '/pt-BR/me/profile'
    view.rerender(
      <LocaleProvider initialLocale="pt-BR">
        <SiteHeader />
      </LocaleProvider>,
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})

describe('idioma e tema (N8)', () => {
  it('o menu do celular mostra os dois também para o Visitante', async () => {
    const user = userEvent.setup()
    renderHeader()
    await user.click(screen.getByRole('button', { name: ptBR.nav.abrirMenu }))
    const drawer = within(await screen.findByRole('dialog'))
    expect(drawer.getByRole('combobox', { name: ptBR.locale.label })).toBeInTheDocument()
    await user.click(drawer.getByRole('button', { name: ptBR.theme.dark }))
    expect(document.documentElement).toHaveClass('dark')
  })

  it('o menu da conta troca o tema e o idioma', async () => {
    const user = userEvent.setup()
    authMock.current = logged
    mockNotifications(0)
    renderHeader()
    await user.click(screen.getByRole('button', { name: 'Ana' }))
    await user.click(await screen.findByRole('menuitem', { name: ptBR.theme.dark }))
    expect(document.documentElement).toHaveClass('dark')

    await user.click(screen.getByRole('button', { name: 'Ana' }))
    expect(await screen.findByRole('menuitemradio', { name: 'Português' })).toBeChecked()
    await user.click(screen.getByRole('menuitemradio', { name: 'English' }))
    expect(nav.push).toHaveBeenCalledWith('/en-US/me/saved')
  })

  it('no menu do celular a conta não repete o tema e o idioma', async () => {
    const user = userEvent.setup()
    authMock.current = logged
    mockNotifications(0)
    renderHeader()
    await user.click(screen.getByRole('button', { name: ptBR.nav.abrirMenu }))
    const drawer = within(await screen.findByRole('dialog'))
    await user.click(drawer.getByRole('button', { name: 'Ana' }))
    expect(await screen.findByRole('menuitem', { name: ptBR.nav.editarPerfil })).toBeInTheDocument()
    expect(screen.queryByRole('menuitemradio')).not.toBeInTheDocument()
  })
})
