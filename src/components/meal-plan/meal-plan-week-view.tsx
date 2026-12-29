'use client'
/**
 * Cardápio da semana — a vista do Plano de refeições (ADR-0035). Segunda → domingo, uma coluna por
 * dia (empilhada no celular, grade no desktop), as Refeições planejadas agrupadas por refeição do dia.
 *
 * Consome `GET /api/me/meal-plan?from&to` (a semana), `POST .../entries` (via `MealPlanRecipePicker`),
 * `PATCH/DELETE .../entries/[id]` (porções, mover, tirar) e `POST .../shopping-list` (via
 * `MealPlanShoppingListPanel`) e as rotas de sugestão (via `MealPlanSuggestPanel`, ADR-0036). O servidor é a verdade: toda mutação recarrega a semana depois
 * (otimista só no número de porções, que é o toque mais frequente).
 *
 * ADR-0037: uma entrada pode ser uma Anotação livre ("jantar fora") — mostrada com o texto, sem
 * porções — e "Copiar semana anterior" (`POST .../copy-previous-week`) repete a semana de antes nas
 * refeições vazias (na semana corrente, de hoje em diante).
 *
 * Tirar tem "Desfazer" (ADR-0035, adendo): o DELETE sai na hora e a linha vira um aviso no mesmo lugar até a
 * semana mudar; desfazer PLANEJA DE NOVO o que saiu (`POST .../entries`), esperando o DELETE terminar. O foco
 * do teclado segue para a refeição vizinha do mesmo dia (ou o "Desfazer", se era a única). No celular (< md) a
 * linha é compacta: porções (−/+), mover e "Cozinhei" abrem no botão de opções de cada refeição; do md pra cima
 * ficam sempre à mostra (só CSS, um DOM só).
 *
 * ADR-0042: uma Refeição com Receita tem "Cozinhei" (`POST .../entries/[id]/cooked`), que tira da Despensa o
 * que a Receita usa (o servidor decide o quê; nunca os básicos) e mostra o que saiu com "Desfazer"
 * (`POST /api/me/pantry/restore` com exatamente esses nomes). Não muda a semana: nada recarrega.
 *
 * "Hoje" e "esta semana" são do FUSO DO NAVEGADOR (`localTodayIso`, ADR-0035 dec.2) — o servidor
 * nunca deriva o dia. A semana visível vive na URL (`?semana=YYYY-MM-DD`, segunda-feira) pra
 * recarregar/voltar cair na mesma semana.
 *
 * "Nada planejado" só aparece com a semana na mão: enquanto ela carrega, cada dia mostra um esqueleto; se a
 * última carga falhou (inclusive depois de uma ação), nada é dito do dia sem refeições.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from '@/components/locale-link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import {
  ChevronLeft,
  ChevronRight,
  CookingPot,
  CopyPlus,
  Ellipsis,
  Minus,
  NotebookPen,
  Plus,
  ShoppingCart,
  Sparkles,
  X,
} from 'lucide-react'
import { useLocale } from '@/i18n/provider'
import { useAccountView } from '@/lib/use-account-view'
import { FocusSafeButton } from '@/components/ui/focus-safe-button'
import { LoadError } from '@/components/ui/load-error'
import { LoadingSkeleton } from '@/components/ui/skeleton'
import { Button } from '@/components/ui/button'
import { RetryButton } from '@/components/ui/retry-button'
import { cn } from '@/lib/utils'
import {
  MEAL_PLAN_MAX_DATE,
  MEAL_PLAN_MIN_DATE,
  MEAL_PLAN_PORCOES_MAX,
  MEAL_PLAN_PORCOES_MIN,
  MEAL_SLOTS,
  addDays,
  compareMealPlanEntries,
  isPlanDate,
  weekDays,
  weekStartOf,
  type MealSlot,
} from '@/domain/meal-plan'
import { recipeDetailPath } from '@/domain/recipe-detail-route'
import type { Messages } from '@/i18n/messages'
import {
  capitalizeFirst,
  formatDayMonth,
  formatWeekday,
  formatWeekdayShort,
  localTodayIso,
  mealPlanErrorMessage,
  mealSlotLabel,
} from './meal-plan-format'
import { MealPlanRecipePicker } from './meal-plan-recipe-picker'
import { MealPlanThumb } from './meal-plan-thumb'
import { MealPlanShoppingListPanel } from './meal-plan-shopping-list-panel'
import { MealPlanSuggestPanel } from './meal-plan-suggest-panel'
import type { MealPlanEntryView } from '@/server/meal-plan/meal-plan'
import { RecipeLink } from '@/components/recipe/recipe-link'
import { NativeSelect } from '@/components/ui/native-select'

/** O shape que `GET /api/me/meal-plan` devolve (fonte única: o tipo do servidor). */
export type MealPlanEntry = MealPlanEntryView

type Status = 'loading' | 'idle' | 'error'
/** Uma refeição tirada nesta visita à semana: a linha mostra o aviso com "Desfazer" no lugar dela. */
type Removed = { entry: MealPlanEntry; restoring: boolean; error?: string }
/**
 * A ordem da tela com as tiradas de volta no lugar: a do servidor (`loadMealPlan`), inclusive no empate de
 * criação (um "copiar semana" insere tudo no mesmo instante): Receitas antes das Anotações, depois pelo id.
 */
function compareOnScreen(a: MealPlanEntry, b: MealPlanEntry): number {
  return (
    compareMealPlanEntries(a, b) ||
    Number(a.note != null) - Number(b.note != null) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  )
}
/** A mesma refeição de novo no plano (mesmo dia, refeição e Receita ou Anotação): o "Desfazer" antigo caducou. */
function sameMeal(a: MealPlanEntry, b: MealPlanEntry): boolean {
  if (a.day !== b.day || a.slot !== b.slot) return false
  return a.note != null ? a.note === b.note : a.recipe != null && a.recipe.id === b.recipe?.id
}
/** Anotação e Receita disponível dá pra planejar de novo; a indisponível não passa no gate do servidor. */
const canRestore = (e: MealPlanEntry) => e.note != null || e.recipe != null
const entryName = (e: MealPlanEntry, m: M) => e.note ?? e.recipe?.name ?? m.receitaIndisponivel
const rowId = (entryId: string) => `refeicao-${entryId}`
const moveId = (entryId: string) => `mover-${entryId}`
const undoId = (entryId: string) => `desfazer-${entryId}`
const addId = (day: string) => `adicionar-${day}`
type M = Messages['cardapio']

export function MealPlanWeekView() {
  const { locale, messages } = useLocale()
  const m = messages.cardapio
  const account = useAccountView()
  const authed = account.view === 'in'
  const pathname = usePathname()
  const router = useRouter()
  const searchParams = useSearchParams()

  // Hoje é fixado no 1º render do cliente (o componente só pinta a semana depois da sessão, então
  // não há descasamento de hidratação); a semana visível vem da URL ou cai na semana de hoje.
  const [today] = useState(() => localTodayIso())
  const currentWeek = weekStartOf(today)
  const semanaParam = searchParams?.get('semana') ?? null
  const weekStart = isPlanDate(semanaParam) ? weekStartOf(semanaParam) : currentWeek
  const days = useMemo(() => weekDays(weekStart), [weekStart])
  // As 28 opções de "mover" são as mesmas em toda linha: montadas uma vez por semana e idioma.
  const moveOptions = useMemo(
    () =>
      days.map((d) => (
        <optgroup key={d} label={`${capitalizeFirst(formatWeekday(d, locale))} ${formatDayMonth(d, locale)}`}>
          {MEAL_SLOTS.map((s) => (
            <option key={s} value={`${d}|${s}`}>
              {capitalizeFirst(formatWeekdayShort(d, locale))} · {mealSlotLabel(s, m)}
            </option>
          ))}
        </optgroup>
      )),
    [days, locale, m],
  )
  const weekEnd = days[6]

  const [entries, setEntries] = useState<MealPlanEntry[]>([])
  // De que semana são as `entries` (`null`: de nenhuma ainda). Comparada com a da URL na renderização, porque
  // trocar de semana pinta uma vez antes de o effect limpar a anterior.
  const [loadedWeek, setLoadedWeek] = useState<string | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const [actionError, setActionError] = useState<string | null>(null)
  const [pickerDay, setPickerDay] = useState<string | null>(null)
  const [showListPanel, setShowListPanel] = useState(false)
  const [showSuggestPanel, setShowSuggestPanel] = useState(false)
  const [copying, setCopying] = useState(false)
  const [copyMessage, setCopyMessage] = useState<string | null>(null)
  const [removed, setRemoved] = useState<Removed[]>([])
  const [announcement, setAnnouncement] = useState('')
  // Uma refeição com as opções abertas por vez (só faz diferença no celular).
  const [openId, setOpenId] = useState<string | null>(null)
  // Para onde o foco vai depois que a linha que o tinha some da tela (tirar, desfazer, mover).
  const [focusRequest, setFocusRequest] = useState<{ id: string } | null>(null)
  // O DELETE de cada refeição tirada: o "Desfazer" espera por ele (planejar antes devolveria a MESMA entrada,
  // que o DELETE apagaria em seguida).
  const deletions = useRef(new Map<string, Promise<boolean>>())
  const restoringIds = useRef(new Set<string>())
  const abortRef = useRef<AbortController | null>(null)
  // Semana visível MAIS RECENTE: uma resposta que chega depois de o usuário trocar de semana é
  // descartada (senão a semana anterior sobrescreveria a da tela).
  const weekRef = useRef(weekStart)
  // Porções já mostradas na tela mas ainda não confirmadas pelo servidor: sobrepostas a qualquer
  // recarga que chegue antes do PATCH (senão o número "voltaria" até a próxima recarga).
  const porcoesOptimistic = useRef(new Map<string, number>())
  const porcoesPending = useRef(new Map<string, number>())
  const porcoesInFlight = useRef(new Set<string>())
  // Há uma recarga em voo? (uma nova aborta a anterior, então no máximo uma.) Um PATCH de porções
  // que volta ANTES dela recarrega de novo: a GET em voo pode ter lido o valor anterior ao PATCH.
  const loadInFlight = useRef(false)

  // Devolve o que o servidor mandou, ou `null` (falhou, foi abortada ou a semana mudou).
  const load = useCallback(async (): Promise<MealPlanEntry[] | null> => {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    loadInFlight.current = true
    const url = new URL('/api/me/meal-plan', window.location.origin)
    url.searchParams.set('from', weekStart)
    url.searchParams.set('to', weekEnd)
    url.searchParams.set('locale', locale)
    try {
      const res = await fetch(url, { signal: controller.signal })
      if (weekStart !== weekRef.current) return null
      if (!res.ok) {
        setStatus('error')
        return null
      }
      const body = (await res.json()) as { entries: MealPlanEntry[] }
      if (weekStart !== weekRef.current) return null
      const optimistic = porcoesOptimistic.current
      setEntries(
        body.entries.map((e) => (optimistic.has(e.id) ? { ...e, porcoes: optimistic.get(e.id) ?? null } : e)),
      )
      // A refeição voltou por outro caminho (seletor, cópia, sugestão): o aviso dela caducou de vez, senão o
      // "Desfazer" antigo sobrescreveria as porções novas. O id poupa o aviso de um DELETE ainda em voo.
      setRemoved((prev) => prev.filter((r) => !body.entries.some((e) => e.id !== r.entry.id && sameMeal(r.entry, e))))
      // Os dias são remontados quando a semana chega: quem estava num "Adicionar" volta para ele.
      const focused = document.activeElement?.id
      if (focused?.startsWith(addId(''))) setFocusRequest({ id: focused })
      setLoadedWeek(weekStart)
      setStatus('idle')
      return body.entries
    } catch (e) {
      if ((e as { name?: string }).name !== 'AbortError') setStatus('error')
      return null
    } finally {
      if (abortRef.current === controller) loadInFlight.current = false
    }
  }, [weekStart, weekEnd, locale])

  // Os handlers de mutação chamam SEMPRE a `load` da semana ATUAL (nunca a da semana em que o
  // clique aconteceu, capturada no closure daquele render).
  const loadRef = useRef(load)
  useEffect(() => {
    loadRef.current = load
    weekRef.current = weekStart
  }, [load, weekStart])

  useEffect(() => {
    if (!authed) return
    // Deferido (espelha SavedRecipesView): setState não roda síncrono no corpo do effect. Troca de
    // semana limpa a anterior (o resumo e o "gerar lista" não contam a semana errada enquanto carrega).
    const t = setTimeout(() => {
      setEntries([])
      setLoadedWeek(null)
      setRemoved([])
      // A semana também muda sem `goToWeek` (aba "Cardápio", voltar): senão o aviso antigo seria lido de novo.
      setAnnouncement('')
      setStatus('loading')
      void load()
    }, 0)
    return () => clearTimeout(t)
  }, [authed, load])

  useEffect(() => {
    if (focusRequest == null) return
    // Só resgata o foco que caiu no <body> com o que sumiu: quem já foi para outro controle fica onde está.
    const active = document.activeElement
    if (active == null || active === document.body) document.getElementById(focusRequest.id)?.focus()
  }, [focusRequest])

  function goToWeek(start: string) {
    setActionError(null)
    setRemoved([])
    setAnnouncement('')
    setOpenId(null)
    setFocusRequest(null)
    setCopyMessage(null)
    setShowListPanel(false)
    setShowSuggestPanel(false)
    const params = new URLSearchParams(searchParams?.toString() ?? '')
    if (start === currentWeek) params.delete('semana')
    else params.set('semana', start)
    const qs = params.toString()
    router.replace(`${pathname ?? '/me/meal-plan'}${qs ? `?${qs}` : ''}`, { scroll: false })
  }

  async function patchEntry(
    id: string,
    body: Record<string, unknown>,
    opts: { quietNotFound?: boolean } = {},
  ): Promise<boolean> {
    setActionError(null)
    setCopyMessage(null)
    try {
      const res = await fetch(`/api/me/meal-plan/entries/${id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
      // A entrada sumiu (tirada enquanto o PATCH voava): não é erro de quem clicou.
      if (res.status === 404 && opts.quietNotFound) return false
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string }
        setActionError(mealPlanErrorMessage(err.error, m))
        return false
      }
      return true
    } catch {
      setActionError(m.erroSalvar)
      return false
    }
  }

  // Porções: cliques rápidos (+ + +) não podem virar PATCHes concorrentes — chegariam fora de ordem e
  // o servidor ficaria com um valor intermediário. Por entrada, UM PATCH em voo; cliques no meio só
  // atualizam o valor pendente, enviado (o último) quando o anterior volta.
  async function handlePorcoes(entry: MealPlanEntry, next: number) {
    setEntries((prev) => prev.map((e) => (e.id === entry.id ? { ...e, porcoes: next } : e)))
    porcoesOptimistic.current.set(entry.id, next)
    porcoesPending.current.set(entry.id, next)
    if (porcoesInFlight.current.has(entry.id)) return
    porcoesInFlight.current.add(entry.id)
    let ok = true
    try {
      while (ok && porcoesPending.current.has(entry.id)) {
        const value = porcoesPending.current.get(entry.id) as number
        porcoesPending.current.delete(entry.id)
        ok = await patchEntry(entry.id, { porcoes: value }, { quietNotFound: true })
      }
    } finally {
      porcoesPending.current.delete(entry.id)
      porcoesOptimistic.current.delete(entry.id)
      porcoesInFlight.current.delete(entry.id)
    }
    // Falha: recarrega pra desfazer. Sucesso com recarga em voo: ela pode ter lido o valor antigo.
    if (!ok || loadInFlight.current) await loadRef.current()
  }

  async function handleMove(entry: MealPlanEntry, day: string, slot: MealSlot) {
    if (day === entry.day && slot === entry.slot) return
    const ok = await patchEntry(entry.id, { day, slot })
    if (ok) {
      // A linha muda de lugar (remonta) e leva o foco junto. Muda já, sem depender da recarga (outra pode
      // abortá-la), e o foco volta ao seletor dela.
      setEntries((prev) => prev.map((e) => (e.id === entry.id ? { ...e, day, slot } : e)))
      setFocusRequest({ id: moveId(entry.id) })
    }
    // Sucesso recarrega pra reordenar; falha recarrega pra desfazer o select.
    await loadRef.current()
  }

  // Copia a semana anterior pras refeições vazias desta (na semana corrente, de hoje em diante — os
  // dias que passaram não são preenchidos). O servidor decide o que entra; a semana recarrega.
  async function handleCopyPreviousWeek() {
    if (copying) return
    // A semana do clique: se o usuário trocar de semana com a cópia em voo, o resultado não aparece
    // debaixo da semana errada.
    const clickedWeek = weekStart
    setCopying(true)
    setActionError(null)
    setCopyMessage(null)
    try {
      const res = await fetch('/api/me/meal-plan/copy-previous-week', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(weekStart === currentWeek ? { week: weekStart, fromDay: today } : { week: weekStart }),
      })
      const body = (await res.json().catch(() => ({}))) as {
        error?: string
        addedCount?: number
        skippedCount?: number
      }
      if (clickedWeek !== weekRef.current) return
      if (!res.ok) {
        setActionError(body.error === 'semana_anterior_vazia' ? m.erroCopiaVazia : m.erroCopiar)
        return
      }
      setCopyMessage(copyResultMessage(body.addedCount ?? 0, body.skippedCount ?? 0, m))
      await loadRef.current()
    } catch {
      if (clickedWeek === weekRef.current) setActionError(m.erroCopiar)
    } finally {
      setCopying(false)
    }
  }

  function handleRemove(entry: MealPlanEntry) {
    setActionError(null)
    setCopyMessage(null)
    const sameDay = entries
      .filter((e) => e.day === entry.day && (e.id === entry.id || !removed.some((r) => r.entry.id === e.id)))
      .sort(compareOnScreen)
    const index = sameDay.findIndex((e) => e.id === entry.id)
    const neighbor = sameDay[index + 1] ?? sameDay[index - 1]
    setFocusRequest({
      id: neighbor ? rowId(neighbor.id) : canRestore(entry) ? undoId(entry.id) : addId(entry.day),
    })
    setRemoved((prev) => [...prev, { entry, restoring: false }])
    setAnnouncement(announce(m.removidaAnuncio, entry))
    deletions.current.set(entry.id, deleteEntry(entry.id))
  }

  async function deleteEntry(id: string): Promise<boolean> {
    const week = weekRef.current
    try {
      const res = await fetch(`/api/me/meal-plan/entries/${id}`, { method: 'DELETE' })
      if (res.ok || res.status === 404) {
        setEntries((prev) => prev.filter((e) => e.id !== id))
        return true
      }
    } catch {
      // cai na conferência abaixo
    }
    // A resposta pode ter se perdido DEPOIS de o servidor apagar: se a semana recarregada não traz mais a
    // refeição, ela saiu, e o "Desfazer" fica.
    const fresh = await loadRef.current()
    // Só vale na mesma semana: a de outra não traz a refeição de qualquer jeito.
    if (fresh != null && week === weekRef.current && !fresh.some((e) => e.id === id)) return true
    setRemoved((prev) => prev.filter((r) => r.entry.id !== id))
    setAnnouncement('')
    setActionError(m.erroSalvar)
    // O foco pode ter ido para o "Desfazer", que some: volta para a refeição.
    setFocusRequest({ id: rowId(id) })
    return false
  }

  function announce(template: string, entry: MealPlanEntry): string {
    // Dia e refeição na frase: a mesma Receita tirada de dois dias precisa ser anunciada duas vezes.
    return template
      .replace('{nome}', () => entryName(entry, m))
      .replace('{dia}', () => formatWeekday(entry.day, locale))
      .replace('{refeicao}', () => mealSlotLabel(entry.slot, m))
  }

  // "Desfazer": planeja de novo o que saiu, no mesmo dia e refeição e com as mesmas porções.
  async function handleUndoRemove(entry: MealPlanEntry) {
    if (restoringIds.current.has(entry.id)) return
    restoringIds.current.add(entry.id)
    const update = (patch: Partial<Removed>) =>
      setRemoved((prev) => prev.map((r) => (r.entry.id === entry.id ? { ...r, ...patch } : r)))
    update({ restoring: true, error: undefined })
    setActionError(null)
    setCopyMessage(null)
    const clickedWeek = weekStart
    try {
      if ((await deletions.current.get(entry.id)) === false) return
      const res = await fetch('/api/me/meal-plan/entries', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(
          entry.note != null
            ? { note: entry.note, day: entry.day, slot: entry.slot }
            : { recipeId: entry.recipe?.id, day: entry.day, slot: entry.slot, porcoes: entry.porcoes },
        ),
      })
      const body = (await res.json().catch(() => ({}))) as { error?: string; entryId?: string }
      // Trocou de semana com o "Desfazer" em voo: o aviso já sumiu e nada disso é da semana na tela.
      if (clickedWeek !== weekRef.current) return
      if (!res.ok || body.entryId == null) {
        update({ restoring: false, error: mealPlanErrorMessage(body.error, m) })
        return
      }
      // A refeição volta já, na mesma renderização em que o aviso sai; a recarga só acerta a ordem.
      const restored = { ...entry, id: body.entryId }
      setEntries((prev) => [...prev.filter((e) => e.id !== restored.id), restored].sort(compareOnScreen))
      setRemoved((prev) => prev.filter((r) => r.entry.id !== entry.id))
      setAnnouncement(announce(m.restaurada, entry))
      setFocusRequest({ id: rowId(restored.id) })
      await loadRef.current()
    } catch {
      if (clickedWeek === weekRef.current) update({ restoring: false, error: m.erroSalvar })
    } finally {
      restoringIds.current.delete(entry.id)
    }
  }

  // ── Guards de sessão ─────────────────────────────────────────────────────────
  if (account.view === 'pending') return <LoadingSkeleton label={messages.system.loading} />
  if (account.view === 'unknown') return <LoadError message={messages.system.error} onRetry={account.retry} />
  if (!authed) {
    const returnTo = pathname ?? '/me/meal-plan'
    return (
      <div className="flex flex-col items-start gap-4">
        <p className="text-muted">{m.precisaEntrar}</p>
        <Button asChild>
          <Link href={`/sign-in?returnTo=${encodeURIComponent(returnTo)}`}>{messages.nav.signIn}</Link>
        </Button>
      </div>
    )
  }

  const isCurrentWeek = weekStart === currentWeek
  const rangeLabel = `${formatDayMonth(weekStart, locale)} – ${formatDayMonth(weekEnd, locale)}`
  // Uma recarga que leu antes do DELETE terminar não traz a refeição tirada de volta pra tela.
  const removedIds = new Set(removed.map((r) => r.entry.id))
  const loaded = loadedWeek === weekStart
  const visible = loaded ? entries.filter((e) => !removedIds.has(e.id)) : []
  // `loading`: a semana ainda vem (inclusive no "Tentar de novo"). `known`: a tela pode afirmar o que ela tem ou não.
  const loading = status === 'loading' || (!loaded && status !== 'error')
  const known = loaded && status === 'idle'
  const planned = visible.length
  // Anotações não têm ingredientes: sem nenhuma Receita na semana, não há lista a gerar.
  const plannedRecipes = visible.filter((e) => e.note == null).length

  return (
    <div className="flex flex-col gap-6">
      {/* Navegação da semana + resumo + ações. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={m.semanaAnterior}
            disabled={addDays(weekStart, -7) < MEAL_PLAN_MIN_DATE}
            onClick={() => goToWeek(addDays(weekStart, -7))}
          >
            <ChevronLeft aria-hidden />
          </Button>
          <h2 className="min-w-[10rem] text-center font-display text-lg font-semibold text-fg" aria-live="polite">
            {rangeLabel}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={m.proximaSemana}
            disabled={addDays(weekStart, 13) > MEAL_PLAN_MAX_DATE}
            onClick={() => goToWeek(addDays(weekStart, 7))}
          >
            <ChevronRight aria-hidden />
          </Button>
          {!isCurrentWeek && (
            <Button type="button" variant="outline" size="sm" onClick={() => goToWeek(currentWeek)}>
              {m.estaSemana}
            </Button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Sempre no lugar, com tamanho reservado: aparecer depois da carga empurraria os botões e os dias. */}
          <span className="min-h-5 min-w-[9.75rem] text-sm text-muted">
            {known && (planned === 1 ? m.resumoSemanaSingular : m.resumoSemana.replace('{n}', String(planned)))}
          </span>
          <Button
            type="button"
            variant="outline"
            title={isCurrentWeek ? m.copiarSemanaDicaHoje : m.copiarSemanaDica}
            disabled={copying || !known || addDays(weekStart, -7) < MEAL_PLAN_MIN_DATE}
            onClick={() => void handleCopyPreviousWeek()}
          >
            <CopyPlus aria-hidden />
            {copying ? m.copiando : m.copiarSemana}
          </Button>
          <Button
            type="button"
            variant={showSuggestPanel ? 'secondary' : 'outline'}
            aria-expanded={showSuggestPanel}
            aria-controls="cardapio-sugerir"
            onClick={() => {
              setShowSuggestPanel((v) => !v)
              setShowListPanel(false)
            }}
          >
            <Sparkles aria-hidden />
            {m.sugerir}
          </Button>
          <Button
            type="button"
            variant={showListPanel ? 'secondary' : 'default'}
            aria-expanded={showListPanel}
            aria-controls="cardapio-gerar-lista"
            disabled={plannedRecipes === 0}
            onClick={() => {
              setShowListPanel((v) => !v)
              setShowSuggestPanel(false)
            }}
          >
            <ShoppingCart aria-hidden />
            {m.gerarLista}
          </Button>
        </div>
      </div>

      {showSuggestPanel && (
        <div id="cardapio-sugerir">
          <MealPlanSuggestPanel
            key={weekStart}
            days={days}
            today={today}
            onApplied={() => void loadRef.current()}
          />
        </div>
      )}

      {showListPanel && plannedRecipes > 0 && (
        <div id="cardapio-gerar-lista">
          <MealPlanShoppingListPanel key={weekStart} weekStart={weekStart} weekEnd={weekEnd} today={today} />
        </div>
      )}

      {copyMessage != null && (
        <p role="status" className="text-sm text-fg">
          {copyMessage}
        </p>
      )}

      {actionError != null && (
        <p role="alert" className="text-sm font-medium text-fg">
          {actionError}
        </p>
      )}

      {/* Sempre no DOM: inserida junto com o texto, o leitor de tela a ignoraria. */}
      <p role="status" className="sr-only">
        {loading ? messages.system.loading : announcement}
      </p>

      {status === 'error' && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm font-medium text-fg">
          <p>{m.erroCarregar}</p>
          <RetryButton type="button" variant="outline" size="sm" onClick={() => {
              // Senão o aviso antigo (refeição tirada) seria lido de novo depois do "Carregando…".
              setAnnouncement('')
              setStatus('loading')
              void load()
            }}>
            {messages.system.retry}
          </RetryButton>
        </div>
      )}

      <ol
        aria-busy={loading}
        data-carregando={loading && !loaded ? '' : undefined}
        className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
      >
        {days.map((day) => (
          <DayCard
            // Chave nova quando a semana chega: os dias entram no lugar do esboço em vez de o esticar.
            key={`${day}:${loaded ? 'semana' : 'esboco'}`}
            day={day}
            isToday={day === today}
            known={known}
            // Só enquanto a semana não veio: numa recarga da mesma semana os dias ficam como estão.
            loading={loading && !loaded}
            entries={[...visible, ...removed.map((r) => r.entry)]
              .filter((e) => e.day === day)
              .sort(compareOnScreen)}
            removed={removed}
            openId={openId}
            onOpenChange={setOpenId}
            onUndoRemove={handleUndoRemove}
            moveOptions={moveOptions}
            m={m}
            locale={locale}
            onAdd={() => setPickerDay(day)}
            onPorcoes={handlePorcoes}
            onMove={handleMove}
            onRemove={handleRemove}
          />
        ))}
      </ol>

      {/* Depois da grade: em cima, empurraria os dias quando a semana chega vazia. */}
      {known && planned === 0 && <p className="text-muted">{m.vazioSemana}</p>}

      <div className="flex flex-wrap gap-4 text-sm">
        <Link href="/me/shopping-lists" className="inline-flex min-h-6 items-center text-brand-ink underline-offset-4 hover:underline">
          {messages.listaDeCompras.indiceTitulo}
        </Link>
      </div>

      <MealPlanRecipePicker
        open={pickerDay != null}
        onOpenChange={(open) => {
          if (!open) setPickerDay(null)
        }}
        initialDay={pickerDay ?? today}
        days={days}
        onPlanned={() => {
          setPickerDay(null)
          setCopyMessage(null)
          void loadRef.current()
        }}
      />
    </div>
  )
}

/** Resultado do "Copiar semana anterior" numa frase: quantas entraram e, se houver, quantas ficaram de fora. */
export function copyResultMessage(added: number, skipped: number, m: M): string {
  if (added === 0) return m.copiaNada
  const addedText = added === 1 ? m.copiadasSingular : m.copiadas.replace('{n}', String(added))
  if (skipped === 0) return addedText
  const skippedText = skipped === 1 ? m.copiaPuladasSingular : m.copiaPuladas.replace('{n}', String(skipped))
  return `${addedText} ${skippedText}`
}

function DayCard({
  day,
  isToday,
  known,
  loading,
  entries,
  removed,
  openId,
  onOpenChange,
  onUndoRemove,
  moveOptions,
  m,
  locale,
  onAdd,
  onPorcoes,
  onMove,
  onRemove,
}: {
  day: string
  isToday: boolean
  /** A semana na tela é a do servidor: só então um dia sem refeições está mesmo vazio. */
  known: boolean
  loading: boolean
  /** As do dia, na ordem da tela, incluindo as tiradas que ainda mostram o aviso. */
  entries: MealPlanEntry[]
  removed: Removed[]
  openId: string | null
  onOpenChange: React.Dispatch<React.SetStateAction<string | null>>
  onUndoRemove: (entry: MealPlanEntry) => void
  moveOptions: React.ReactNode
  m: M
  locale: string
  onAdd: () => void
  onPorcoes: (entry: MealPlanEntry, next: number) => void
  onMove: (entry: MealPlanEntry, day: string, slot: MealSlot) => void
  onRemove: (entry: MealPlanEntry) => void
}) {
  const weekday = capitalizeFirst(formatWeekday(day, locale))
  const headingId = `cardapio-dia-${day}`
  const bySlot = MEAL_SLOTS.map((slot) => ({ slot, items: entries.filter((e) => e.slot === slot) })).filter(
    (g) => g.items.length > 0,
  )

  return (
    <li
      aria-labelledby={headingId}
      className={cn(
        'flex flex-col gap-2 rounded-xl border bg-surface p-3 shadow-sm md:gap-3 md:p-4',
        isToday ? 'border-brand/60 ring-1 ring-brand/30' : 'border-border',
      )}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 id={headingId} className="font-display text-base font-semibold text-fg">
          {weekday}
          <span className="ml-2 text-sm font-normal text-muted">{formatDayMonth(day, locale)}</span>
        </h3>
        {isToday && (
          <span className="rounded-full bg-brand/10 px-2 py-0.5 text-xs font-medium text-brand-ink">
            {m.hoje}
          </span>
        )}
      </div>

      {bySlot.length === 0 ? (
        loading ? (
          // O esboço de um dia com almoço e jantar: a semana planejada chega sem empurrar os dias de baixo.
          <div aria-hidden className="flex animate-pulse flex-col gap-2 md:gap-3">
            <div className="h-20 rounded-lg bg-border/60 md:h-36" />
            <div className="h-20 rounded-lg bg-border/60 md:h-36" />
          </div>
        ) : (
          <p className="min-h-5 text-sm text-muted">{known && m.vazioDia}</p>
        )
      ) : (
        <div className="flex flex-col gap-2 md:gap-3">
          {bySlot.map((g) => (
            <section key={g.slot} className="flex flex-col gap-1.5">
              <h4 className="text-xs font-semibold tracking-wide text-muted uppercase">
                {mealSlotLabel(g.slot, m)}
              </h4>
              <ul className="flex flex-col gap-2">
                {g.items.map((entry) => {
                  const gone = removed.find((r) => r.entry.id === entry.id)
                  return gone != null ? (
                    <RemovedRow
                      key={entry.id}
                      removed={gone}
                      m={m}
                      onUndo={onUndoRemove}
                    />
                  ) : (
                    <EntryRow
                      key={entry.id}
                      entry={entry}
                      open={openId === entry.id}
                      onOpenChange={onOpenChange}
                      moveOptions={moveOptions}
                      m={m}
                      locale={locale}
                      onPorcoes={onPorcoes}
                      onMove={onMove}
                      onRemove={onRemove}
                    />
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      <Button
        id={addId(day)}
        type="button"
        variant="ghost"
        size="sm"
        className="self-start"
        aria-label={m.adicionarAoDia.replace('{dia}', () => weekday)}
        onClick={onAdd}
      >
        <Plus aria-hidden />
        {m.adicionar}
      </Button>
    </li>
  )
}

function RemovedRow({ removed, m, onUndo }: { removed: Removed; m: M; onUndo: (entry: MealPlanEntry) => void }) {
  const { entry, restoring, error } = removed
  const name = entryName(entry, m)
  return (
    <li className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-border py-1 pr-1 pl-3">
      <span className="min-w-0 text-xs break-words text-muted">
        {m.removida.replace('{nome}', () => name)}
        {error != null && (
          <span role="alert" className="block font-medium text-fg">
            {error}
          </span>
        )}
      </span>
      {canRestore(entry) && (
        // `aria-disabled` (e não `disabled`): desabilitar de verdade jogaria o foco fora do botão.
        <Button
          id={undoId(entry.id)}
          type="button"
          variant="ghost"
          size="sm"
          className="shrink-0 aria-disabled:opacity-50"
          aria-label={m.desfazerRemocao.replace('{nome}', () => name)}
          aria-disabled={restoring}
          onClick={() => onUndo(entry)}
        >
          {restoring ? m.desfazendo : m.desfazer}
        </Button>
      )}
    </li>
  )
}

function EntryRow({
  entry,
  open,
  onOpenChange,
  moveOptions,
  m,
  locale,
  onPorcoes,
  onMove,
  onRemove,
}: {
  entry: MealPlanEntry
  /** Opções (porções, mover, "Cozinhei") abertas no celular. */
  open: boolean
  onOpenChange: React.Dispatch<React.SetStateAction<string | null>>
  moveOptions: React.ReactNode
  m: M
  locale: string
  onPorcoes: (entry: MealPlanEntry, next: number) => void
  onMove: (entry: MealPlanEntry, day: string, slot: MealSlot) => void
  onRemove: (entry: MealPlanEntry) => void
}) {
  const aiLabel = useLocale().messages.busca.imagemSeloIa
  const r = entry.recipe
  const note = entry.note
  const name = entryName(entry, m)
  const nameId = `nome-${entry.id}`
  const optionsId = `opcoes-${entry.id}`
  const hiddenOnPhone = open ? '' : 'max-md:hidden'
  // Porções exibidas: as da entrada, senão as da Receita. Sem nenhuma das duas não há o que escalar
  // (a Receita não declara porções) — o seletor some, como o escalador do detalhe.
  const porcoes = entry.porcoes ?? r?.porcoes ?? null
  const moveValue = `${entry.day}|${entry.slot}`
  // "Cozinhei" desta linha (ADR-0042): o resultado vive só na tela, nada é gravado na entrada.
  const cookRef = useRef<HTMLButtonElement>(null)
  // Depois do "Desfazer" o foco volta ao "Cozinhei", que no celular precisa estar à mostra pra recebê-lo —
  // mas quem já foi para outra refeição enquanto o "Desfazer" voava fica onde está.
  const cooking = useCookedMeal(entry.id, locale, m, cookRef, () => {
    const active = document.activeElement
    if (active === document.body || document.getElementById(rowId(entry.id))?.contains(active)) {
      onOpenChange(entry.id)
    }
  })
  const cooked = cooking.cooked

  return (
    // Grade, e não `order`: a ordem do DOM é a da tela (nome, botões, e então as opções que o botão abre). No
    // celular com as opções abertas, elas ocupam a largura toda.
    <li
      id={rowId(entry.id)}
      tabIndex={-1}
      aria-labelledby={nameId}
      className="grid grid-cols-[auto_minmax(0,1fr)_auto] grid-rows-[auto_1fr] items-start gap-x-3 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      {note != null ? (
        <span
          aria-hidden
          className={cn(
            'row-span-2 flex size-12 shrink-0 items-center justify-center rounded-lg border border-dashed border-border text-muted',
            open && 'max-md:row-span-1',
          )}
        >
          <NotebookPen className="size-5" />
        </span>
      ) : (
        <MealPlanThumb
          imageUrl={r?.imageUrl}
          imageSrcSet={r?.imageSrcSet}
          aiGenerated={r?.imageAiGenerated}
          aiLabel={aiLabel}
          className={cn('row-span-2 size-12', open && 'max-md:row-span-1')}
        />
      )}
      <div className="col-start-2 row-start-1 min-w-0">
        {note != null ? (
          <span id={nameId} className="line-clamp-2 text-sm font-medium italic leading-snug text-fg">
            {note}
          </span>
        ) : r != null ? (
          <RecipeLink
            id={nameId}
            href={recipeDetailPath(locale, r.slug ?? r.id)}
            className="line-clamp-2 min-h-6 text-sm font-medium leading-snug text-fg hover:text-brand-ink"
          >
            {name}
          </RecipeLink>
        ) : (
          <span id={nameId} className="flex flex-col text-sm font-medium text-muted">
            {name}
            <span className="text-xs font-normal">{m.receitaIndisponivelDica}</span>
          </span>
        )}
      </div>
      <div
        className={cn(
          'col-start-3 row-span-2 row-start-1 flex shrink-0 items-center gap-1 self-start',
          open && 'max-md:row-span-1',
        )}
      >
        <button
          type="button"
          aria-label={m.opcoesRefeicao.replace('{nome}', () => name)}
          aria-expanded={open}
          aria-controls={optionsId}
          onClick={() => onOpenChange(open ? null : entry.id)}
          className={cn(ICON_BUTTON, 'md:hidden', open && 'bg-brand/10 text-fg')}
        >
          <Ellipsis className="size-4" aria-hidden />
        </button>
        <button
          type="button"
          aria-label={m.remover.replace('{nome}', () => name)}
          onClick={() => onRemove(entry)}
          className={ICON_BUTTON}
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <div
        className={cn(
          'col-start-2 row-start-2 flex min-w-0 flex-col gap-1 pt-1',
          open && 'max-md:col-[1/-1] max-md:pt-2',
        )}
      >
        <div id={optionsId} className="flex flex-wrap items-center gap-2">
          {r != null && porcoes != null && (
            <div className="flex items-center gap-1 text-xs text-muted">
              <FocusSafeButton
                type="button"
                aria-label={m.porcoesDiminuir.replace('{nome}', () => name)}
                disabled={porcoes <= MEAL_PLAN_PORCOES_MIN}
                onClick={() => onPorcoes(entry, porcoes - 1)}
                className={cn(STEP_BUTTON, hiddenOnPhone)}
              >
                <Minus className="size-3" aria-hidden />
              </FocusSafeButton>
              <span aria-live="polite" className={cn('text-center tabular-nums md:min-w-[5.5rem]', open && 'min-w-[5.5rem]')}>
                {porcoes === 1 ? m.porcaoValor : m.porcoesValor.replace('{n}', String(porcoes))}
              </span>
              <FocusSafeButton
                type="button"
                aria-label={m.porcoesAumentar.replace('{nome}', () => name)}
                disabled={porcoes >= MEAL_PLAN_PORCOES_MAX}
                onClick={() => onPorcoes(entry, porcoes + 1)}
                className={cn(STEP_BUTTON, hiddenOnPhone)}
              >
                <Plus className="size-3" aria-hidden />
              </FocusSafeButton>
            </div>
          )}
          {/* O rótulo some junto do seletor: sozinho, o leitor de tela leria um "Mover…" sem controle. */}
          <label className={cn('sr-only', hiddenOnPhone)} htmlFor={moveId(entry.id)}>
            {m.moverPara.replace('{nome}', () => name)}
          </label>
          <NativeSelect
            id={moveId(entry.id)}
            value={moveValue}
            onChange={(e) => {
              const [day, slot] = e.target.value.split('|') as [string, MealSlot]
              onMove(entry, day, slot)
            }}
            uiSize="sm"
            className={cn('max-w-[12rem]', hiddenOnPhone)}
          >
            {moveOptions}
          </NativeSelect>
          {r != null && (
            <CookedButton name={name} m={m} cooking={cooking} buttonRef={cookRef} className={hiddenOnPhone} />
          )}
        </div>
        {/* Região viva SEMPRE no DOM (o texto entra nela; inserida junto, o leitor de tela a ignoraria). */}
        <p role="status" aria-live="polite" className="text-xs text-fg empty:sr-only">
          {cooked != null && cookedMessage(cooked, m)}
        </p>
        {cooked != null && <CookedOutcome m={m} cooking={cooking} />}
      </div>
    </li>
  )
}

const STEP_BUTTON =
  'inline-flex size-9 items-center justify-center rounded border border-border hover:border-brand-ink disabled:opacity-40 md:size-6'
const ICON_BUTTON =
  'inline-flex size-9 items-center justify-center rounded-md text-muted hover:bg-brand/10 hover:text-fg md:size-7'

// ── "Cozinhei" (ADR-0042) ────────────────────────────────────────────────────────

/**
 * O que o último "Cozinhei" de uma linha fez. `removed` são os nomes que SAÍRAM (o que o "Desfazer"
 * devolve); `keptBasics`, os que bateram mas ficaram por serem básicos. `undone` depois do "Desfazer";
 * `error` quando o toque (ou o desfazer) falhou.
 */
type Cooked = {
  removed: string[]
  keptBasics: string[]
  undone?: boolean
  error?: string
}

/** A frase da região viva para um resultado do "Cozinhei". */
function cookedMessage(c: Cooked, m: M): string {
  // Erro do toque: só o alerta. Erro do desfazer: a frase do que saiu continua (o botão também).
  if (c.error != null && c.removed.length === 0) return ''
  if (c.undone) return m.cozinheiDesfeito.replace('{lista}', () => c.removed.join(', '))
  const kept = c.keptBasics.join(', ')
  if (c.removed.length === 0) {
    return c.keptBasics.length > 0 ? m.cozinheiSoBasicos.replace('{lista}', () => kept) : m.cozinheiNada
  }
  const removed = m.cozinheiRemovidos.replace('{lista}', () => c.removed.join(', '))
  return c.keptBasics.length > 0 ? `${removed} ${m.cozinheiBasicosFicaram.replace('{lista}', () => kept)}` : removed
}

/**
 * Estado do "Cozinhei" de UMA linha: o último resultado e o que está em voo. Uma ação por vez — e "Cozinhei"
 * fica travado enquanto há um "Desfazer" pendente: um segundo toque não acharia mais os itens, e a resposta
 * vazia apagaria da tela o "Desfazer" que ainda pode devolvê-los (ou, com o desfazer em voo, a tela diria
 * "voltou" para itens tirados de novo). Depois do "Desfazer", o foco volta ao "Cozinhei" (o botão de desfazer
 * some da tela).
 */
function useCookedMeal(
  entryId: string,
  locale: string,
  m: M,
  cookRef: React.RefObject<HTMLButtonElement | null>,
  onUndone: () => void,
) {
  const [cooked, setCooked] = useState<Cooked | null>(null)
  const [busy, setBusy] = useState<'cook' | 'undo' | null>(null)
  const focusCookAfterUndo = useRef(false)
  const undoPending = cooked != null && cooked.removed.length > 0 && !cooked.undone

  useEffect(() => {
    if (!focusCookAfterUndo.current || busy != null || undoPending) return
    focusCookAfterUndo.current = false
    // Só resgata o foco que caiu no <body> com o "Desfazer" que sumiu: se a pessoa já foi para outro
    // controle enquanto a restauração voava, o foco fica onde ela está.
    const active = document.activeElement
    if (active == null || active === document.body) cookRef.current?.focus()
  }, [busy, undoPending, cookRef])

  async function cook() {
    if (busy != null || undoPending) return
    setBusy('cook')
    try {
      const res = await fetch(`/api/me/meal-plan/entries/${entryId}/cooked?locale=${encodeURIComponent(locale)}`, {
        method: 'POST',
      })
      if (!res.ok) {
        setCooked({ removed: [], keptBasics: [], error: m.erroCozinhei })
        return
      }
      const body = (await res.json()) as { removed: { nome: string }[]; keptBasics: string[] }
      setCooked({ removed: body.removed.map((r) => r.nome), keptBasics: body.keptBasics })
    } catch {
      setCooked({ removed: [], keptBasics: [], error: m.erroCozinhei })
    } finally {
      setBusy(null)
    }
  }

  async function undo() {
    if (busy != null || cooked == null || !undoPending) return
    const outcome = cooked
    setBusy('undo')
    try {
      const res = await fetch('/api/me/pantry/restore', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ names: outcome.removed }),
      })
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string }
        setCooked({ ...outcome, error: err.error === 'despensa_cheia' ? m.erroDesfazerCheia : m.erroDesfazer })
        return
      }
      focusCookAfterUndo.current = true
      onUndone()
      setCooked({ removed: outcome.removed, keptBasics: [], undone: true })
    } catch {
      setCooked({ ...outcome, error: m.erroDesfazer })
    } finally {
      setBusy(null)
    }
  }

  return { cooked, busy, undoPending, cook, undo }
}

type CookedMeal = ReturnType<typeof useCookedMeal>

function CookedButton({
  name,
  m,
  cooking,
  buttonRef,
  className,
}: {
  name: string
  m: M
  cooking: CookedMeal
  buttonRef: React.RefObject<HTMLButtonElement | null>
  className?: string
}) {
  return (
    <Button
      ref={buttonRef}
      type="button"
      variant="outline"
      size="sm"
      className={cn('h-7 px-2 text-xs max-md:h-9', className)}
      title={m.cozinheiDica}
      aria-label={m.cozinheiAria.replace('{nome}', () => name)}
      disabled={cooking.busy != null || cooking.undoPending}
      onClick={() => void cooking.cook()}
    >
      <CookingPot aria-hidden />
      {cooking.busy === 'cook' ? m.cozinhando : m.cozinhei}
    </Button>
  )
}

/** O erro do "Cozinhei" e o "Desfazer" (que devolve EXATAMENTE os nomes que saíram) + o link da Despensa. */
function CookedOutcome({ m, cooking }: { m: M; cooking: CookedMeal }) {
  const outcome = cooking.cooked
  if (outcome == null) return null
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      {outcome.error != null && (
        <span role="alert" className="font-medium text-fg">
          {outcome.error}
        </span>
      )}
      {/* Só enquanto há o que devolver (um erro no desfazer mantém o botão pra tentar de novo). */}
      {cooking.undoPending && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs"
          disabled={cooking.busy != null}
          onClick={() => void cooking.undo()}
        >
          {cooking.busy === 'undo' ? m.desfazendo : m.desfazer}
        </Button>
      )}
      {outcome.error == null && (
        <Link href="/me/pantry" className="font-medium text-brand-ink underline-offset-4 hover:underline">
          {m.verDespensa}
        </Link>
      )}
    </div>
  )
}
