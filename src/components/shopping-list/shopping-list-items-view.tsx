'use client'
/**
 * Vista de UMA Lista de compras — check-off PERSISTENTE (issue #529, ADR-0032 dec.6) + EDIÇÃO À MÃO
 * (issue #528, dec.5: item avulso + editar quantidade + remover linha). Espelha a disciplina de
 * `SavedRecipesView` (guard de sessão no client, falhas visíveis com nova tentativa). Consome
 * `GET/DELETE /api/me/shopping-lists/[listId]/items` (ver itens + limpar lista), `POST .../items`
 * `{nome,quantidade?,unidade?}` (item avulso), `DELETE .../items/checked` (remover marcados) e
 * `PATCH .../items/[itemId]` (marca/desmarca via `{checked}` OU edita quantidade via `{quantidade}`)
 * + `DELETE .../items/[itemId]` (remover linha). O servidor é a verdade; a UI é afordância —
 * `checked_at` PERSISTE (nada expira sozinho, dec.6).
 *
 * Reusa `formatIngredientLine` (mesma prosa do detalhe da Receita) pra exibir quantidade+unidade —
 * não reimplementa a composição de medida (ADR-0012 Adendo 2: fonte única, nunca converte unidade;
 * Direção B: nunca re-embute a medida no nome, nunca flexiona o nome por código). O item avulso
 * agrega por nome com os demais no servidor (mesma chave da A2 — `computeMatchKey`).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from '@/components/locale-link'
import { Pencil, Trash2 } from 'lucide-react'
import { usePathname } from 'next/navigation'
import { useLocale } from '@/i18n/provider'
import { useAccountView } from '@/lib/use-account-view'
import { LoadError } from '@/components/ui/load-error'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { UNIDADES } from '@/domain/vocabulary'
import { formatIngredientLine } from '@/domain/ingredient-line'
import { formatQuantityInput, parseQuantityInput } from '@/domain/quantity-format'
import type { Messages } from '@/i18n/messages'
import { NativeSelect } from '@/components/ui/native-select'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { useConfirmAction } from '@/components/ui/use-confirm-action'
import { LoadingSkeleton } from '@/components/ui/skeleton'

type ItemView = {
  id: string
  nome: string
  quantidade: string | null
  unidade: string | null
  checkedAt: string | null
}
type ItemsResponse = { list: { id: string; name: string }; items: ItemView[] }
type Status = 'loading' | 'idle' | 'error' | 'notFound'
type Removal = { kind: 'item'; item: ItemView } | { kind: 'checked' } | { kind: 'all' }
type M = Messages['listaDeCompras']

// Abaixo de `sm` os botões da barra de ações podem quebrar o rótulo em duas linhas (célula estreita).
const BULK_BUTTON = 'max-sm:h-auto max-sm:min-h-9 max-sm:whitespace-normal max-sm:px-2'
// Abaixo de `sm` a ação da linha é só ícone, num quadrado de 36px (alvo de toque).
const ROW_ACTION = 'max-sm:size-9 max-sm:px-0'

/** Mapeia o código de erro do servidor pra mensagem localizada; default = genérico. */
function itemErrorMessage(code: string | undefined, m: M): string {
  switch (code) {
    case 'nome_invalido':
      return m.erroItemNomeInvalido
    case 'quantidade_invalida':
      return m.erroQuantidadeInvalida
    case 'unidade_invalida':
      return m.erroUnidadeInvalida
    default:
      return m.erro
  }
}

export function ShoppingListItemsView({ listId }: { listId: string }) {
  const { locale, messages } = useLocale()
  const m = messages.listaDeCompras
  const account = useAccountView()
  const authed = account.view === 'in'
  const pathname = usePathname()
  const returnTo = pathname ?? `/me/shopping-lists/${listId}`

  const [listName, setListName] = useState<string | null>(null)
  const [items, setItems] = useState<ItemView[]>([])
  const [status, setStatus] = useState<Status>('loading')
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set())
  const [bulkPending, setBulkPending] = useState(false)
  // Uma recarga que falha com a lista já na tela (sem rede no mercado) NÃO a troca pela tela de erro.
  const [stale, setStale] = useState(false)
  const [toggleErrors, setToggleErrors] = useState<Set<string>>(new Set())
  // Uma recarga que saiu ANTES de um marcar/desmarcar não pode desfazê-lo ao chegar depois.
  const toggleSeq = useRef(0)
  const toggledAt = useRef(new Map<string, number>())
  // Só a recarga mais recente vale: uma resposta velha traria de volta o que já foi apagado.
  const loadSeq = useRef(0)
  const removal = useConfirmAction<Removal>()
  const headingRef = useRef<HTMLHeadingElement>(null)
  // Para onde o foco vai quando a remoção leva embora o botão que a pediu (o item vizinho).
  const focusAfterRemoval = useRef<string | null>(null)
  const [pantryNotice, setPantryNotice] = useState<{ text: string; error: boolean } | null>(null)

  // Edição de quantidade por linha (só UMA aberta por vez): id + valor + erro.
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editValue, setEditValue] = useState('')
  const [editError, setEditError] = useState<string | null>(null)
  const [editSaving, setEditSaving] = useState(false)

  const load = useCallback(async () => {
    const seq = ++loadSeq.current
    const fail = () => {
      if (seq !== loadSeq.current) return
      setStale(true)
      setStatus((prev) => (prev === 'loading' ? 'error' : prev))
    }
    const started = toggleSeq.current
    try {
      const res = await fetch(`/api/me/shopping-lists/${listId}/items`)
      if (seq !== loadSeq.current) return
      if (res.status === 404) {
        setStatus('notFound')
        return
      }
      if (!res.ok) return fail()
      const body = (await res.json()) as ItemsResponse
      if (seq !== loadSeq.current) return
      setListName(body.list.name)
      setItems((prev) =>
        body.items.map((item) => {
          if ((toggledAt.current.get(item.id) ?? 0) <= started) return item
          const local = prev.find((p) => p.id === item.id)
          return local ? { ...item, checkedAt: local.checkedAt } : item
        }),
      )
      setStale(false)
      setStatus('idle')
    } catch {
      fail()
    }
  }, [listId])

  function retry() {
    setStatus((prev) => (prev === 'error' ? 'loading' : prev))
    void load()
  }

  useEffect(() => {
    if (!authed) return
    // Deferido (espelha SavedRecipesView): setState não pode rodar síncrono no corpo do effect.
    const t = setTimeout(() => {
      void load()
    }, 0)
    return () => clearTimeout(t)
  }, [authed, load])

  async function handleToggle(itemId: string, checked: boolean) {
    const before = items.find((i) => i.id === itemId)?.checkedAt ?? null
    const setChecked = (checkedAt: string | null) =>
      setItems((prev) => prev.map((i) => (i.id === itemId ? { ...i, checkedAt } : i)))
    const touch = () => toggledAt.current.set(itemId, ++toggleSeq.current)
    const fail = () => {
      toggledAt.current.delete(itemId) // o que vale volta a ser o servidor.
      setChecked(before)
      setToggleErrors((prev) => new Set(prev).add(itemId))
    }
    setToggleErrors((prev) => {
      const next = new Set(prev)
      next.delete(itemId)
      return next
    })
    touch()
    setPendingIds((prev) => new Set(prev).add(itemId))
    // Otimista: reflete na hora, reconcilia com o servidor (a verdade) ao final.
    setChecked(checked ? new Date().toISOString() : null)
    try {
      const res = await fetch(`/api/me/shopping-lists/${listId}/items/${itemId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ checked }),
      })
      if (!res.ok) {
        fail()
        await load() // reconcilia com o estado real do servidor (ex.: o item sumiu em outra aba).
        return
      }
      const body = (await res.json()) as { checkedAt: string | null }
      touch()
      setChecked(body.checkedAt)
    } catch {
      fail() // sem rede: volta o que estava, sem recarregar.
    } finally {
      setPendingIds((prev) => {
        const next = new Set(prev)
        next.delete(itemId)
        return next
      })
    }
  }

  function askRemoveItem(item: ItemView) {
    const index = items.findIndex((i) => i.id === item.id)
    focusAfterRemoval.current = (items[index + 1] ?? items[index - 1])?.id ?? null
    removal.ask({ kind: 'item', item })
  }

  function askBulk(kind: 'checked' | 'all') {
    if (bulkPending) return
    setPantryNotice(null)
    focusAfterRemoval.current = null
    removal.ask({ kind })
  }

  async function remove(target: Removal): Promise<boolean> {
    const path = target.kind === 'item' ? `/${target.item.id}` : target.kind === 'checked' ? '/checked' : ''
    const res = await fetch(`/api/me/shopping-lists/${listId}/items${path}`, { method: 'DELETE' })
    // 404: já não existe (outra aba). Vale como feito, mas só a recarga sabe o que sobrou.
    if (res.status === 404) {
      await load()
      return true
    }
    if (!res.ok) return false
    setItems((prev) =>
      prev.filter((i) =>
        target.kind === 'item' ? i.id !== target.item.id : target.kind === 'checked' ? i.checkedAt == null : false,
      ),
    )
    // Já saiu da tela: a reconciliação não segura o diálogo numa rede lenta.
    void load()
    return true
  }

  // ADR-0038 dec.6: copia os NOMES dos marcados para a Despensa; a Lista fica como está.
  async function handleCheckedToPantry() {
    if (bulkPending) return
    setBulkPending(true)
    setPantryNotice(null)
    try {
      const res = await fetch(`/api/me/shopping-lists/${listId}/items/checked/to-pantry`, { method: 'POST' })
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string }
        const text =
          body.error === 'despensa_cheia'
            ? m.erroDespensaCheia
            : body.error === 'nada_marcado'
              ? m.nadaMarcadoParaDespensa
              : m.erro
        setPantryNotice({ text, error: true })
        return
      }
      const body = (await res.json()) as { added: number }
      setPantryNotice({
        text:
          body.added === 0
            ? m.guardadosJaNaDespensa
            : body.added === 1
              ? m.guardadoNaDespensaSingular
              : m.guardadosNaDespensa.replace('{n}', String(body.added)),
        error: false,
      })
    } catch {
      setPantryNotice({ text: m.erro, error: true })
    } finally {
      setBulkPending(false)
    }
  }

  // ── Edição à mão (fatia C, #528) ───────────────────────────────────────────────
  function startEdit(item: ItemView) {
    setEditingId(item.id)
    setEditValue(formatQuantityInput(item.quantidade, locale))
    setEditError(null)
  }

  async function handleSaveEdit(itemId: string) {
    if (editSaving) return
    setEditSaving(true)
    setEditError(null)
    const trimmed = editValue.trim()
    const quantidade = trimmed === '' ? null : parseQuantityInput(trimmed, locale)
    try {
      const res = await fetch(`/api/me/shopping-lists/${listId}/items/${itemId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ quantidade }),
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string }
        setEditError(itemErrorMessage(body.error, m))
        return
      }
      setEditingId(null)
      await load()
    } catch {
      setEditError(m.erro)
    } finally {
      setEditSaving(false)
    }
  }

  // O `<h1>` da página é o NOME da lista, que só o cliente conhece; por isso ele mora aqui.
  const heading = (title: React.ReactNode) => (
    <h1
      ref={headingRef}
      tabIndex={-1}
      className="-mt-4 break-words font-display text-3xl font-semibold tracking-tight text-fg sm:text-4xl"
    >
      {title}
    </h1>
  )
  const loading = (
    <div className="flex flex-col gap-6">
      {heading(
        <>
          <span className="sr-only">{m.titulo}</span>
          <span aria-hidden className="block h-9 w-48 animate-pulse rounded-lg bg-surface sm:h-10" />
        </>,
      )}
      <LoadingSkeleton label={messages.system.loading} />
    </div>
  )

  // ── Guards de sessão ─────────────────────────────────────────────────────────
  // Sessão pendente → loading. Sem autenticação → convite de entrar ANTES de olhar `status`: o guest
  // nunca dispara o fetch de itens (ver o useEffect acima), então `status` ficaria em 'loading' pra sempre.
  if (account.view === 'pending') return loading
  if (account.view === 'unknown') {
    return (
      <div className="flex flex-col items-start gap-3">
        {heading(m.titulo)}
        <LoadError message={messages.system.error} onRetry={account.retry} />
      </div>
    )
  }
  if (!authed) {
    return (
      <div className="flex flex-col items-start gap-4">
        {heading(m.titulo)}
        <p className="text-muted">{m.precisaEntrar}</p>
        <Button asChild>
          <Link href={`/sign-in?returnTo=${encodeURIComponent(returnTo)}`}>{messages.nav.signIn}</Link>
        </Button>
      </div>
    )
  }
  if (status === 'loading') return loading
  if (status === 'notFound') {
    return (
      <div className="flex flex-col items-start gap-4">
        {heading(m.titulo)}
        <p className="text-muted">{m.naoEncontrada}</p>
        <Button asChild variant="secondary">
          <Link href="/me/shopping-lists">{m.verListas}</Link>
        </Button>
      </div>
    )
  }
  if (status === 'error') {
    return (
      <div className="flex flex-col items-start gap-3">
        {heading(m.titulo)}
        <LoadError message={m.erroCarregarLista} onRetry={retry} />
      </div>
    )
  }

  const hasChecked = items.some((i) => i.checkedAt != null)
  const confirmCopy =
    removal.target?.kind === 'item'
      ? { title: m.confirmarRemover, description: removal.target.item.nome, label: m.remover }
      : removal.target?.kind === 'checked'
        ? { title: m.confirmarRemoverMarcados, description: m.naoDaParaDesfazer, label: m.removerMarcados }
        : { title: m.confirmarLimparLista, description: m.limparListaConsequencia, label: m.limparLista }

  return (
    <div className="flex flex-col gap-6">
      {heading(listName ?? m.titulo)}

      {stale && <LoadError message={m.erroAtualizar} onRetry={retry} />}

      {/* Tela estreita: grade de 2 colunas ("Guardar…", o rótulo mais longo, ocupa a linha toda)
          em vez de três botões quebrando torto; rótulo pode quebrar em vez de vazar. ≥ sm: linha.
          "Guardar…" vem PRIMEIRO no DOM (não via `order-*`): ordem visual = ordem do Tab. */}
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Button
          variant="secondary"
          onClick={() => void handleCheckedToPantry()}
          disabled={!hasChecked || bulkPending}
          className={`col-span-2 ${BULK_BUTTON}`}
        >
          {m.guardarNaDespensa}
        </Button>
        <Button
          variant="secondary"
          onClick={() => askBulk('checked')}
          disabled={!hasChecked || bulkPending}
          className={BULK_BUTTON}
        >
          {m.removerMarcados}
        </Button>
        {/* Apagar tudo é o gesto raro: sem preenchimento, o menos chamativo da barra. */}
        <Button
          variant="ghost"
          onClick={() => askBulk('all')}
          disabled={items.length === 0 || bulkPending}
          className={BULK_BUTTON}
        >
          {m.limparLista}
        </Button>
      </div>

      {pantryNotice != null && (
        <p role={pantryNotice.error ? 'alert' : 'status'} className="text-sm text-muted">
          {pantryNotice.text}{' '}
          {!pantryNotice.error && (
            <Link href="/me/pantry" className="font-medium text-brand-ink underline-offset-4 hover:underline">
              {m.abrirDespensa}
            </Link>
          )}
        </p>
      )}

      {items.length === 0 ? (
        <p className="text-muted">{m.vazia}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((item) => {
            const checked = item.checkedAt != null
            const linha = formatIngredientLine(
              { ordem: 0, quantidade: item.quantidade, unidade: item.unidade, rawText: item.nome },
              messages,
              locale,
            )
            const editing = editingId === item.id
            return (
              <li
                key={item.id}
                className="flex flex-col gap-2 rounded-lg border border-border bg-surface px-3 py-2 sm:px-4 sm:py-3"
              >
                {/* Ações NUNCA quebram para baixo da linha (era o que dobrava a altura de cada item
                    no celular e vazava "Remover" da borda): o texto encolhe e quebra (`min-w-0`), e
                    abaixo de `sm` as ações viram ícones de 36px com o mesmo aria-label. */}
                <div className="flex items-center gap-2 sm:gap-3">
                  <Checkbox
                    id={`item-${item.id}`}
                    checked={checked}
                    disabled={pendingIds.has(item.id)}
                    aria-label={(checked ? m.itemDesmarcarAria : m.itemMarcarAria).replace('{nome}', () => item.nome)}
                    onCheckedChange={(next) => void handleToggle(item.id, next === true)}
                  />
                  {/* O texto é o alvo de toque do checkbox: no celular a caixa de 16px sozinha é
                      pequena demais pra marcar no mercado com uma mão. */}
                  <Label
                    htmlFor={`item-${item.id}`}
                    className={`block min-w-0 flex-1 cursor-pointer break-words py-1 pl-1 text-base font-normal leading-normal sm:pl-0 ${checked ? 'text-muted line-through' : 'text-fg'}`}
                  >
                    {linha}
                  </Label>
                  {!editing && (
                    <div className="-mr-1.5 flex shrink-0 items-center sm:mr-0 sm:gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => startEdit(item)}
                        aria-label={`${m.editarQuantidade}: ${item.nome}`}
                        className={ROW_ACTION}
                      >
                        <Pencil aria-hidden className="sm:hidden" />
                        <span className="hidden sm:inline">{m.editarQuantidade}</span>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => askRemoveItem(item)}
                        disabled={pendingIds.has(item.id)}
                        aria-label={`${m.remover}: ${item.nome}`}
                        className={ROW_ACTION}
                      >
                        <Trash2 aria-hidden className="sm:hidden" />
                        <span className="hidden sm:inline">{m.remover}</span>
                      </Button>
                    </div>
                  )}
                </div>

                {toggleErrors.has(item.id) && (
                  <p role="alert" className="pl-7 text-sm font-medium text-fg">
                    {m.erroSalvarItem}
                  </p>
                )}

                {editing && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      void handleSaveEdit(item.id)
                    }}
                    className="flex flex-wrap items-center gap-2 pl-7"
                  >
                    <label htmlFor={`qtd-${item.id}`} className="sr-only">
                      {m.quantidade}
                    </label>
                    <Input
                      id={`qtd-${item.id}`}
                      type="text"
                      inputMode="decimal"
                      value={editValue}
                      onChange={(e) => {
                        setEditValue(e.target.value)
                        setEditError(null)
                      }}
                      placeholder={m.quantidadePlaceholder}
                      autoFocus
                      className="w-28"
                    />
                    <Button type="submit" variant="secondary" size="sm" disabled={editSaving}>
                      {m.salvar}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setEditingId(null)
                        setEditError(null)
                      }}
                    >
                      {m.cancelar}
                    </Button>
                    {editError != null && (
                      <p role="alert" className="w-full text-sm font-medium text-fg">
                        {editError}
                      </p>
                    )}
                  </form>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {/* Item avulso (fatia C, #528, dec.5): nome obrigatório, quantidade/unidade opcionais. */}
      <AdhocItemForm listId={listId} locale={locale} m={m} onAdded={load} />

      <ConfirmDialog
        open={removal.open}
        onOpenChange={removal.onOpenChange}
        title={confirmCopy.title}
        description={confirmCopy.description}
        confirmLabel={removal.failed ? messages.system.retry : confirmCopy.label}
        cancelLabel={m.cancelar}
        onConfirm={() => void removal.run(remove)}
        destructive
        pending={removal.pending}
        pendingLabel={m.removendo}
        error={removal.failed ? m.erroRemover : null}
        fallbackFocus={() => {
          const neighbor = focusAfterRemoval.current
          return (neighbor && document.getElementById(`item-${neighbor}`)) || headingRef.current
        }}
      />
    </div>
  )
}

/** Formulário de item AVULSO — POST /items `{nome, quantidade?, unidade?}` (agrega por nome no
 * servidor, mesma chave da A2). Espelha o layout de campos de `create-structured-experience`. */
function AdhocItemForm({
  listId,
  locale,
  m,
  onAdded,
}: {
  listId: string
  locale: string
  m: M
  onAdded: () => Promise<void>
}) {
  const { messages } = useLocale()
  const [nome, setNome] = useState('')
  const [quantidade, setQuantidade] = useState('')
  const [unidade, setUnidade] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (adding) return
    setAdding(true)
    setError(null)
    const trimmedQtd = quantidade.trim()
    try {
      const res = await fetch(`/api/me/shopping-lists/${listId}/items`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          nome,
          quantidade: trimmedQtd === '' ? null : parseQuantityInput(trimmedQtd, locale),
          unidade: unidade === '' ? null : unidade,
        }),
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string }
        setError(itemErrorMessage(body.error, m))
        return
      }
      setNome('')
      setQuantidade('')
      setUnidade('')
      await onAdded()
    } catch {
      setError(m.erro)
    } finally {
      setAdding(false)
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-surface p-3 sm:flex sm:flex-row sm:flex-wrap sm:items-end"
    >
      {/* Tela estreita: nome na linha toda, quantidade e unidade lado a lado, botão na largura toda. */}
      <label className="col-span-2 flex min-w-0 flex-col gap-1.5 text-sm font-medium text-fg sm:flex-1">
        {m.nomeItem}
        <Input
          type="text"
          value={nome}
          onChange={(e) => {
            setNome(e.target.value)
            setError(null)
          }}
          placeholder={m.nomeItemPlaceholder}
          maxLength={200}
        />
      </label>
      <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium text-fg sm:w-28">
        {m.quantidade}
        <Input
          type="text"
          inputMode="decimal"
          value={quantidade}
          onChange={(e) => {
            setQuantidade(e.target.value)
            setError(null)
          }}
          placeholder={m.quantidadePlaceholder}
        />
      </label>
      <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium text-fg sm:w-40">
        {m.unidade}
        {/* Mesma altura do `<Input>` ao lado (no celular os dois dividem a linha). */}
        <NativeSelect
          value={unidade}
          onChange={(e) => setUnidade(e.target.value)}
        >
          <option value="">{m.unidadeNenhuma}</option>
          {UNIDADES.map((u) => (
            <option key={u} value={u}>
              {messages.unidadeLabel[u]}
            </option>
          ))}
        </NativeSelect>
      </label>
      <Button type="submit" variant="secondary" disabled={adding || nome.trim() === ''} className="col-span-2">
        {adding ? m.adicionando : m.adicionarBotao}
      </Button>
      {error != null && (
        <p role="alert" className="col-span-2 w-full text-sm font-medium text-fg">
          {error}
        </p>
      )}
    </form>
  )
}
