import { and, eq, inArray } from 'drizzle-orm'
import type { Database } from '@/db/client'
import { recipeTranslation } from '@/db/schema'
import { recipeDetailPath } from '@/domain/recipe-detail-route'
import { SUPPORTED_LOCALES, type Locale } from '@/i18n/locale'
import { loadRecipeDetailView } from '@/server/recipe/detail-view'
import { resolveSlugForLocale } from '@/server/recipe/load'

/**
 * O endereço, em `locale`, da receita que tem este slug em OUTRO idioma (o slug é por idioma, ADR-0020): quem
 * troca o prefixo à mão, ou segue um link montado assim, chega à receita em vez de um 404. `null` quando não há
 * receita ou quem pede não pode lê-la: o gate é o do próprio detalhe (`loadRecipeDetailView`), então o
 * redirect não revela o título nem a existência de receita privada. Sem slug no idioma pedido, vai pelo uuid.
 */
export async function siblingRecipePath(
  db: Database,
  input: { slug: string; locale: Locale; headers: Headers },
): Promise<string | null> {
  const { slug, locale, headers } = input
  // `locale IN (...)` em vez de `<>`: usa o índice único (locale, slug).
  const [match] = await db
    .select({ recipeId: recipeTranslation.recipeId })
    .from(recipeTranslation)
    .where(
      and(
        inArray(recipeTranslation.locale, SUPPORTED_LOCALES.filter((l) => l !== locale)),
        eq(recipeTranslation.slug, slug),
      ),
    )
    .limit(1)
  if (!match) return null
  const view = await loadRecipeDetailView(db, { id: match.recipeId, requestLocale: locale, headers })
  if (view == null) return null
  const target = await resolveSlugForLocale(db, match.recipeId, locale)
  return recipeDetailPath(locale, target ?? match.recipeId)
}
