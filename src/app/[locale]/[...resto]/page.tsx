/**
 * Qualquer caminho sob o idioma que não casa com rota nenhuma (#660). Sem esta rota o Next respondia a 404
 * padrão dele, em inglês e sem o header; aqui cai no `not-found.tsx` do idioma, com status 404.
 *
 * Fica FORA do grupo `(com-carregamento)`: com um `loading.tsx` acima a resposta começaria antes do
 * `notFound()` e sairia 200.
 */
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { MESSAGES } from '@/i18n/messages'
import { resolvePageLocale } from '@/server/http/page-locale'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale: pathLocale } = await params
  const locale = resolvePageLocale({ urlLocale: pathLocale })
  return { title: MESSAGES[locale].system.paginaNaoEncontrada }
}

export default function CaminhoDesconhecido() {
  notFound()
}
