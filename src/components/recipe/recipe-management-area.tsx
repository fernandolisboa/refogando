'use client'

/**
 * Área de GESTÃO + afordâncias do detalhe, ao fim da página. Quem decide a posse é o
 * `RecipeOwnershipProvider` (ver `recipe-ownership.tsx`), que também alimenta o "Editar" do topo; por isso
 * aqui o "Editar" não se repete.
 *
 *  - Dono (no caminho dinâmico, direto; no público, depois da busca): status → imagem → ações.
 *  - Caminho público + ANÔNIMO: `RecipeDetailActions` mostra o convite. Se a leitura da sessão falhou, nada (o
 *    aviso é o `AccountCheckNotice`, no topo da página).
 *  - PENDENTE (sessão resolvendo, ou logado e busca não voltou) ou INDETERMINADO (erro): nada, para não
 *    piscar "Criar minha versão" para o próprio dono (derivaria em vez de editar).
 *
 * `RecipeStatusChip` (puro) + `RecipeImageManager` (client) entram ANTES das ações (status → imagem → ações).
 */

import { useLocale } from '@/i18n/provider'
import type { RecipeView } from '@/domain/recipe-read'
import { RecipeStatusChip } from './recipe-status-chip'
import { RecipeImageManager } from './recipe-image-manager'
import { RecipeDetailActions } from './recipe-detail-actions'
import { DerivedCreditAuthorControl } from './derived-credit-author-control'
import { useRecipeOwnership } from './recipe-ownership'

export function RecipeManagementArea({
  view,
  locale,
  reviewImage,
}: {
  view: RecipeView
  locale: string
  /** #131: sugerir revisar a foto após edição — só faz sentido no caminho do dono/dinâmico (PATH 2). */
  reviewImage: boolean
}) {
  const { messages } = useLocale()
  const {
    ownerView,
    resolution,
    sessionSettled,
    loggedIn,
    serverManaged,
    creditoDoAutor,
    setCreditoDoAutor,
  } = useRecipeOwnership()

  // Gestão do DONO (o "Editar" fica no topo da página).
  if (ownerView) {
    return (
      <>
        {ownerView.visibility && (
          <RecipeStatusChip visibility={ownerView.visibility} m={messages} />
        )}
        <RecipeImageManager
          recipeId={ownerView.id}
          hasImage={ownerView.imageUrl != null}
          gallery={ownerView.gallery ?? []}
          // PATH 1 (público) não tem o hint `reviewImage` ⇒ false.
          reviewSuggested={serverManaged && reviewImage}
          aiGenEnabled={ownerView.imageGenEnabled ?? true}
          imageGenBlocked={ownerView.imageGenBlocked ?? false}
        />
        <RecipeDetailActions view={ownerView} locale={locale} />
      </>
    )
  }

  if (!sessionSettled) return null // sessão resolvendo — espera (sem flash).
  // Anônimo ou leitura da sessão que falhou: `RecipeDetailActions` decide pela própria sessão (sem fetch).
  if (!loggedIn) return <RecipeDetailActions view={view} locale={locale} />
  // Não-dono DEFINITIVO (pública de outro / 404): "Criar minha versão" / derivar.
  if (resolution === 'not-owner') {
    return (
      <>
        {creditoDoAutor && (
          <DerivedCreditAuthorControl
            recipeId={view.id}
            exibir={creditoDoAutor.exibir}
            onChange={(exibir) => setCreditoDoAutor({ exibir })}
          />
        )}
        <RecipeDetailActions view={view} locale={locale} />
      </>
    )
  }
  return null
}
