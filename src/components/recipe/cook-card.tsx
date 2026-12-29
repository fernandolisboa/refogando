'use client'
/**
 * Cartão de Cozinheiro (#308) — extraído do `CreatorCard` do trilho (#278) pra ser REUSADO pelo trilho
 * "Cozinheiros em alta" E pela Descoberta de Cozinheiros dedicada (`/cooks`). Cabeçalho (avatar + nome +
 * `@handle [· N receitas]` + Seguir) e um preview OPCIONAL de receitas.
 *
 * Dois modos de dados: RECOMENDAÇÃO traz `recipeCount` + `recipes` (preview rico); BUSCA traz só
 * `{name,handle,image}` (degrada: sem contagem, sem preview). Ambos casam `CookCardCook` (campos extra
 * opcionais).
 *
 * `authed`: logado → `CookFollowButton` inline (otimista, #278); anônimo → "Seguir" vira um LINK pro
 * sign-in com `?returnTo=` (preserva a intenção — volta à página após login, guarda anti open-redirect).
 * `authed={null}`: não deu para ler a sessão ⇒ sem controle (nem convite, nem toggle); quem monta a lista
 * mostra o aviso. O trilho é só-logado (Modelo B), então usa o default `authed=true`.
 */
import type { ReactNode } from 'react'
import Link from '@/components/locale-link'
import { Sparkles } from 'lucide-react'
import { Avatar } from '@/components/profile/avatar'
import { followInviteClassName } from '@/components/button'
import { CookFollowButton } from './cook-follow-button'
import type { RecommendedCookRecipe } from '@/domain/recommended-cooks-read'
import { imageSrcSetProps } from '@/domain/image-variants'

export type CookCardCook = {
  name: string
  handle: string
  image: string | null
  /** Só na RECOMENDAÇÃO (preview rico); ausente na BUSCA. */
  recipeCount?: number
  recipes?: RecommendedCookRecipe[]
  /** Só no diretório `/cooks` logado: o viewer já segue ⇒ o botão nasce "Seguindo". Na BUSCA, chega depois
   * da página (`POST /api/me/following/status`, #588) e o botão remonta pela `key`. */
  following?: boolean
  /** Só na BUSCA logada (#588): o cartão é do PRÓPRIO viewer ⇒ sem botão de Seguir (auto-seguir é 422). */
  isSelf?: boolean
}

export type CookCardLabels = {
  receitaContagem: string
  receitasContagem: string
  seguir: string
  seguindo: string
  erroSeguir: string
}

export function CookCard({
  cook,
  labels,
  aiLabel,
  textAiLabel,
  authed = true,
  returnTo = '/cooks',
}: {
  cook: CookCardCook
  labels: CookCardLabels
  /** Rótulo sr-only do selo de IA das receitas embutidas. */
  aiLabel: string
  /** Rótulo "texto gerado por IA" (#618), mostrado sob o título das receitas embutidas com texto da IA. */
  textAiLabel?: string
  authed?: boolean | null
  /** Caminho interno pra onde voltar após o sign-in (anon). */
  returnTo?: string
}) {
  const countLabel =
    cook.recipeCount === undefined
      ? null
      : (cook.recipeCount === 1 ? labels.receitaContagem : labels.receitasContagem).replace(
          '{n}',
          String(cook.recipeCount),
        )
  const recipes = cook.recipes ?? []
  // Controle de seguir: anônimo ⇒ link pro sign-in; logado ⇒ toggle inline, exceto no PRÓPRIO cartão (nada).
  let followControl: ReactNode = null
  if (authed === false) {
    // "Seguir" leva ao sign-in preservando a intenção (volta pra returnTo após login).
    followControl = (
      <Link
        href={`/sign-in?returnTo=${encodeURIComponent(returnTo)}`}
        className={`inline-flex shrink-0 items-center justify-center border px-3.5 py-1.5 text-sm font-medium ${followInviteClassName}`}
      >
        {labels.seguir}
      </Link>
    )
  } else if (authed && !cook.isSelf) {
    // `key` pelo estado inicial: sem remontar, o `useState` do toggle ficaria preso no estado de quando o
    // cartão nasceu. Dois casos com o MESMO handle: o seed global (sem `following`) trocado pela página
    // personalizada, e (#588) o cartão da busca que nasce "Seguir" e só recebe o status
    // (`POST /api/me/following/status`) depois que a página chegou.
    followControl = (
      <CookFollowButton
        key={cook.following ? 'seguindo' : 'seguir'}
        handle={cook.handle}
        initialFollowing={cook.following ?? false}
        labels={{ seguir: labels.seguir, seguindo: labels.seguindo, erroSeguir: labels.erroSeguir }}
      />
    )
  }
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-center gap-3">
        <Link
          href={`/u/${cook.handle}`}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-fg hover:underline"
        >
          {/* alt="" decorativo: o nome adjacente já nomeia o cozinheiro (evita leitura dupla na AT). */}
          <Avatar src={cook.image} name={cook.name} alt="" size="md" />
          <span className="flex min-w-0 flex-col">
            <span className="line-clamp-1 font-display text-sm font-semibold">{cook.name}</span>
            {/* A contagem nunca é cortada: sem espaço ao lado do @handle, desce para a linha de baixo. */}
            <span className="flex flex-wrap gap-x-2 text-xs text-muted">
              <span className="max-w-full truncate">@{cook.handle}</span>
              {countLabel !== null && <span className="whitespace-nowrap">{countLabel}</span>}
            </span>
          </span>
        </Link>
        {followControl}
      </div>
      {recipes.length > 0 && (
        <ul className="flex flex-col">
          {recipes.map((recipe) => (
            <CookRecipeRow
              key={recipe.recipeId}
              recipe={recipe}
              aiLabel={aiLabel}
              textAiLabel={textAiLabel}
            />
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * Uma receita no preview do cartão (estática): thumbnail 40px (foto/moldura) + selo de IA da imagem + título
 * serif, com o "texto gerado por IA" (#618) numa linha miúda embaixo quando o texto é da IA.
 */
function CookRecipeRow({
  recipe,
  aiLabel,
  textAiLabel,
}: {
  recipe: RecommendedCookRecipe
  aiLabel: string
  textAiLabel?: string
}) {
  return (
    <li className="flex items-center gap-2.5 border-t border-border py-2 first:border-t-0">
      <div className="relative size-10 shrink-0 overflow-hidden rounded-md border border-border bg-brand/[0.07]">
        {recipe.imageUrl != null ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            {...imageSrcSetProps(recipe.imageSrcSet, 'smallThumb')}
            src={recipe.imageUrl}
            alt=""
            referrerPolicy="no-referrer"
            loading="lazy"
            className="size-full object-cover"
          />
        ) : null}
        {recipe.imageAiGenerated && (
          <span className="absolute bottom-0.5 right-0.5 flex size-3.5 items-center justify-center rounded-full bg-bg text-brand shadow-sm">
            <Sparkles className="size-2.5" strokeWidth={2} aria-hidden />
            <span className="sr-only">{aiLabel}</span>
          </span>
        )}
      </div>
      <div className="min-w-0">
        <span className="line-clamp-2 font-display text-sm font-semibold leading-snug text-fg">
          {recipe.displayedTitle}
        </span>
        {recipe.textAiGenerated && textAiLabel && (
          <span className="block text-[0.65rem] text-muted">{textAiLabel}</span>
        )}
      </div>
    </li>
  )
}
