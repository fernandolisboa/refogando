import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import type { ReactNode } from 'react'

// next/link → <a> simples (sem AppRouterContext no jsdom). Espelha recipes-feed.test.tsx.
// ADR-0053: o `RecipeLink` dos cards usa `useRouter` (pré-carregamento quando o mouse para no card).
vi.mock('next/navigation', () => ({ useRouter: () => ({ prefetch: vi.fn(), refresh: vi.fn() }) }))
vi.mock('next/link', () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={typeof href === 'string' ? href : '#'} {...rest}>
      {children}
    </a>
  ),
}))

import { RecipeResultItem, type BadgeLabels } from '@/components/recipe/recipe-result-item'

const badgeLabels: BadgeLabels = { catalogo: 'Catálogo', comunidade: 'Comunidade' }

function renderItem(over: Partial<React.ComponentProps<typeof RecipeResultItem>> = {}) {
  const { locale = 'pt-BR', ...rest } = over
  return render(
    <RecipeResultItem
      recipeId="r-1"
      locale={locale}
      displayedTitle="Bolo de cenoura"
      origin="catalog"
      autoTranslationSignal={false}
      badgeLabels={badgeLabels}
      autoTranslationLabel="Tradução automática"
      {...rest}
    />,
  )
}

describe('RecipeResultItem — thumbnail (#130)', () => {
  it('com imageUrl: renderiza a thumbnail com lazy-loading e alt vazio (o título já está ao lado)', () => {
    const url = 'https://abc.public.blob.vercel-storage.com/recipes/x.webp'
    renderItem({ imageUrl: url })
    const img = document.querySelector('img') as HTMLImageElement
    expect(img.src).toBe(url)
    expect(img).toHaveAttribute('alt', '')
    // #462: thumb de feed infinito baixa só ao aproximar da viewport.
    expect(img).toHaveAttribute('loading', 'lazy')
  })

  it('sem imageUrl: estado limpo (nenhuma <img>)', () => {
    renderItem()
    expect(document.querySelector('img')).toBeNull()
  })

  it('na lista o selo da miniatura é o curto, com o rótulo inteiro para o leitor de tela', () => {
    renderItem({ imageUrl: 'https://x/y.webp', imageAiGenerated: true, aiLabel: '✨ gerada por IA', aiShortLabel: '✨ IA' })
    expect(screen.getByText('✨ IA')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByText('✨ gerada por IA')).toHaveClass('sr-only')
  })

  it('na grade (foto grande) o selo é o inteiro, à vista', () => {
    renderItem({ imageUrl: 'https://x/y.webp', imageAiGenerated: true, aiLabel: '✨ gerada por IA', aiShortLabel: '✨ IA', layout: 'grid' })
    expect(screen.getByText('✨ gerada por IA')).not.toHaveClass('sr-only')
    expect(screen.queryByText('✨ IA')).not.toBeInTheDocument()
  })

  it('#132 imageAiGenerated + aiLabel ⇒ mostra o selo "gerada por IA"', () => {
    render(
      <RecipeResultItem
        recipeId="r-2"
        locale="pt-BR"
        displayedTitle="Bolo IA"
        origin="catalog"
        autoTranslationSignal={false}
        badgeLabels={badgeLabels}
        autoTranslationLabel="Tradução automática"
        imageUrl="https://abc.public.blob.vercel-storage.com/recipes/ia.webp"
        imageAiGenerated
        aiLabel="✨ gerada por IA"
      />,
    )
    expect(screen.getByText('✨ gerada por IA')).toBeInTheDocument()
  })

  it('#132 sem imageAiGenerated ⇒ sem selo', () => {
    renderItem({ imageUrl: 'https://abc.public.blob.vercel-storage.com/recipes/foto.webp' })
    expect(screen.queryByText('✨ gerada por IA')).not.toBeInTheDocument()
  })
})

describe('RecipeResultItem — link canônico por slug (#231, ADR-0020)', () => {
  /** O título é o link primário pro detalhe — o <a> que envolve o <h3>. */
  function detailHref() {
    const heading = screen.getByRole('heading', { name: 'Bolo de cenoura' })
    return heading.closest('a')?.getAttribute('href')
  }

  it('com slug ⇒ canônico /{locale}/recipes/<slug> no locale corrente', () => {
    renderItem({ slug: 'bolo-de-cenoura', locale: 'pt-BR' })
    expect(detailHref()).toBe('/pt-BR/recipes/bolo-de-cenoura')
  })

  it('locale en-US ⇒ slug daquele locale no segmento [locale]', () => {
    renderItem({ slug: 'carrot-cake', locale: 'en-US' })
    expect(detailHref()).toBe('/en-US/recipes/carrot-cake')
  })

  it('SEM slug ⇒ fallback canônico por UUID /{locale}/recipes/<uuid> (308a), NUNCA link nu', () => {
    renderItem({ locale: 'pt-BR' }) // recipeId="r-1", sem slug
    const href = detailHref()
    expect(href).toBe('/pt-BR/recipes/r-1')
    // Regressão #231: nunca o link nu sem prefixo de locale.
    expect(href).not.toBe('/recipes/r-1')
  })
})

describe('RecipeResultItem — selo "texto gerado por IA" no kicker (#618)', () => {
  const props = {
    recipeId: 'r-3',
    locale: 'pt-BR',
    displayedTitle: 'Moqueca da IA',
    origin: 'ai_structured' as const,
    badgeLabels,
    autoTranslationLabel: 'tradução automática',
    textAiLabel: '✨ texto gerado por IA',
  }

  it('textAiGenerated ⇒ sufixo no kicker NO LUGAR da tradução automática, mesmo com foto do dono', () => {
    render(
      <RecipeResultItem
        {...props}
        autoTranslationSignal
        textAiGenerated
        imageUrl="https://abc.public.blob.vercel-storage.com/recipes/foto.webp"
        aiLabel="✨ gerada por IA"
      />,
    )
    expect(screen.getByText('Comunidade · ✨ texto gerado por IA')).toBeInTheDocument()
    expect(screen.queryByText(/tradução automática/)).not.toBeInTheDocument()
    // O selo da imagem é outro e só aparece com imagem da IA.
    expect(screen.queryByText('✨ gerada por IA')).not.toBeInTheDocument()
  })

  it('"Sua receita" também leva o sufixo', () => {
    render(<RecipeResultItem {...props} autoTranslationSignal={false} textAiGenerated isOwn ownLabel="Sua receita" />)
    expect(screen.getByText('Sua receita · ✨ texto gerado por IA')).toBeInTheDocument()
  })

  it('sem textAiGenerated ⇒ kicker de antes (com a tradução automática quando há), sem o sufixo da IA', () => {
    render(<RecipeResultItem {...props} autoTranslationSignal />)
    expect(screen.getByText('Comunidade · tradução automática')).toBeInTheDocument()
    expect(screen.queryByText(/texto gerado por IA/)).not.toBeInTheDocument()
  })
})
