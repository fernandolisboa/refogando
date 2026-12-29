'use client'
/**
 * Edição IN-PLACE + Apagar a PRÓPRIA Receita (#21 UI / #61). Prefilled a partir da `RecipeView`
 * (que a rota já resolveu no locale pedido). No modo own edita a MESMA linha via
 * `PATCH /api/recipes/[id]` (NUNCA forka); Apagar é `DELETE /api/recipes/[id]` atrás de um diálogo
 * de irreversibilidade. #196/ADR-0021: o MESMO form, com `mode="derive"`, deriva uma Receita
 * NÃO-própria (POST /api/recipes/[id]/derive — a base nunca é mutada — e navega pra nova).
 *
 * ADR-0010: consome os ROUTE HANDLERS via `fetch`; o servidor é a verdade (reimpõe ownership/
 * allowlist). Confirmação de editar PÚBLICA (história #277): quando a Receita é pública, o Salvar
 * abre o diálogo de confirmação ANTES do PATCH (a mudança fica visível a quem salvou).
 *
 * Diálogo (apagar E confirmar-pública): o `ConfirmDialog` da casa (ADR-0067). Edição não salva é contada
 * para quem monta o painel (`onDirtyChange`), que pergunta antes de descartá-la.
 *
 * Sem `<h1>` (o detalhe já o emite): o bloco abre num `<h2>`.
 */
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useLocale } from '@/i18n/provider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { useReportFlag } from '@/hooks/use-report-flag'
import {
  CATEGORIAS,
  RESTRICOES,
  UNIDADES,
  PORCOES,
  DIFICULDADE,
  TEMPO_MIN,
} from '@/domain/vocabulary'
import { useCozinhaVocab } from '@/components/i18n/cozinha-vocab-provider'
import { recipeDetailPath } from '@/domain/recipe-detail-route'
import { focusOwnerEditOnNextMount } from './owner-edit-focus'
import { readDeriveLimit } from '@/lib/countdown'
import { formatQuantityInput, parseQuantityInput } from '@/domain/quantity-format'
import type { RecipeView } from '@/domain/recipe-read'
import { forgetReturnBoxes } from '@/lib/use-return-box'
import { NativeSelect } from '@/components/ui/native-select'

/** Rascunho de UM ingrediente no formulário (espelha o create estruturado, sem força). */
type ItemDraft = { rawText: string; quantidade: string; unidade: string }

type Dialog = 'none' | 'confirmPublic' | 'confirmDelete'

// "Outra" (#319): valor-sentinela da opção cozinha-livre no <select> — `-` nas bordas garante que
// slugify dobraria p/ vazio, então jamais colide com um slug de cozinha real.
const OUTRA_SENTINEL = '__outra__'

/** Prefill dos itens a partir da view. A `quantidade` volta como `numeric(10,3)` cru ("3.000");
 *  `formatQuantityInput` a torna editável e localizada ("3", "2,5") — mata o bug do "3.000" no campo. */
function itemsFromView(view: RecipeView, locale: string): ItemDraft[] {
  const items = [...view.ingredients]
    .sort((a, b) => a.ordem - b.ordem)
    .map((it) => ({
      rawText: it.rawText ?? '',
      quantidade: formatQuantityInput(it.quantidade, locale),
      unidade: it.unidade ?? '',
    }))
  return items.length > 0 ? items : [{ rawText: '', quantidade: '', unidade: '' }]
}

/**
 * #192/ADR-0021: o form vive DENTRO do modal centrado (`RecipeEditModal`). `onSaved` fecha o
 * modal após o PATCH dar certo; `onCancel` é o botão Cancelar do rodapé do modal. Sem essas
 * props o form se auto-renderiza (compat) com o próprio `<h2>`. Apagar navega pra fora (não
 * precisa de `onSaved`).
 */
export function RecipeEditForm({
  view,
  mode = 'own',
  locale: deriveLocale,
  onSaved,
  onCancel,
  onDirtyChange,
  onBusyChange,
}: {
  view: RecipeView
  /**
   * #196/ADR-0021: `'own'` (default) = editar IN-PLACE (PATCH a mesma Receita); `'derive'` =
   * derivar uma Receita NÃO-própria (POST /derive — a base NUNCA é mutada — e navega pra nova).
   * No modo derive, o toggle de Visibilidade e o Apagar ficam ESCONDIDOS (a derivada ainda não
   * existe pra publicar e a base não é sua).
   */
  mode?: 'own' | 'derive' | 'catalog'
  /** Locale do POST /derive (`?locale`); ignorado no modo own (usa o locale atual do provider). */
  locale?: string
  onSaved?: () => void
  onCancel?: () => void
  /** ADR-0067: há edição não salva (quem monta o painel pergunta antes de fechá-lo). */
  onDirtyChange?: (dirty: boolean) => void
  /** Há um salvar ou apagar em voo (o painel não fecha: descartar ali não desfaria o pedido). */
  onBusyChange?: (busy: boolean) => void
}) {
  // O locale do PATCH é o ATUAL (o usuário pode trocar o idioma no rodapé no meio da edição —
  // a prop estática do servidor ficaria obsoleta e o PATCH atingiria a tradução errada). Espelha
  // como o create estruturado usa `useLocale().locale` no fetch.
  const { locale: currentLocale, messages } = useLocale()
  const m = messages.edicaoPropria
  const mc = messages.criar // reusa rótulos de campo do create
  const cozinhaVocab = useCozinhaVocab() // #317: opções de cozinha do leitor data-driven
  const router = useRouter()
  const isDerive = mode === 'derive'
  // #238 (ADR-0026 emenda dec.9): edição de rascunho de CATÁLOGO pelo curador. Reusa o editor rico,
  // mas o Salvar bate na rota de CURADOR (`PATCH /api/curate/recipes/[id]`), sem publish/unpublish nem
  // confirm-pública (a publicação é a fila de curadoria, não o toggle do dono), e o pós-save recarrega
  // a FILA (não navega pro detalhe público). Visibilidade/Apagar/"Outra cozinha" ficam escondidos.
  const isCatalog = mode === 'catalog'

  // Visibilidade ATUAL no servidor (prefill do toggle rascunho). `view.visibility` é owner-gated:
  // sempre presente no detalhe do dono; default defensivo 'private' se faltar.
  const initialPublic = view.visibility === 'public'
  // #196: no modo derive, a base pode ser pública (de outro), mas isso NÃO aciona o confirm #277
  // (derivar não muta a base) — o confirm é exclusivo do modo own.
  const isPublic = !isDerive && initialPublic

  // #195/ADR-0021 (decisão 4): o toggle de Visibilidade é RASCUNHO LOCAL — clicar NÃO chama o
  // servidor. O Salvar comita: PATCH do conteúdo primeiro; SÓ se isto difere do estado inicial,
  // POST publish/unpublish por request separado (a fronteira de `owner-edit.ts` nunca toca
  // visibility). web_imported (#168/ADR-0019) e playful (ADR-0013) NUNCA publicam → toggle ESCONDIDO
  // (o gate de servidor segue valendo; um 422 que escape é tratado in-modal). #196: no modo derive
  // a derivada ainda NÃO existe (sem id pra publish/unpublish) → toggle SEMPRE escondido; ela nasce
  // privada e o Usuário publica depois, no detalhe dela.
  const isWebImported = view.origin === 'web_imported'
  const isPlayful = view.resultKind === 'playful'
  // #238: catálogo NÃO tem toggle de visibilidade (a publicação é a curadoria). `showVisibilityToggle`
  // defaultava TRUE p/ catálogo (isDerive/isWebImported/isPlayful todos false) → gateado por !isCatalog.
  const showVisibilityToggle = !isDerive && !isCatalog && !isWebImported && !isPlayful
  const [draftPublic, setDraftPublic] = useState(initialPublic)

  // ── Estado do formulário, prefilled da view ─────────────────────────────────
  const [titulo, setTitulo] = useState(view.name)
  const [descricao, setDescricao] = useState(view.body.descricao ?? '')
  const [passos, setPassos] = useState((view.body.passos ?? []).join('\n'))
  const [notas, setNotas] = useState(view.body.notas ?? '')
  // "Outra" (#319, ADR-0025 Decisão 5): se a cozinha gravada NÃO está no vocabulário ATIVO (chips do
  // hook), é um termo `suggested` ⇒ abre o form no modo Outra, com o campo PRÉ-PREENCHIDO com o SLUG
  // (melhor texto disponível — os rótulos são NULL até a aprovação do Curador #320; o dono vê ~o que
  // propôs, NÃO o texto verbatim). Esta é a ÚNICA superfície de leitura que mostra o texto sugerido.
  // #238: no modo catálogo NÃO ativamos o modo "Outra" pra slug fora do vocabulário — o curador edita
  // só cozinhas ATIVAS, e a rota de curador ignora `cozinhaOutra`. Sem este guard, o prefill abriria
  // `outraAtiva=true` e o buildPatch mandaria `cozinha:null` → ZERARIA a cozinha no Salvar (achado do
  // plan-review). Forçado false ⇒ o select pré-preenche o slug cru (ou vazio se não-ativo).
  const cozinhaSuggested =
    !isCatalog &&
    view.facets.cozinha != null &&
    !cozinhaVocab.some((o) => o.value === view.facets.cozinha)
  const [cozinha, setCozinha] = useState(cozinhaSuggested ? '' : (view.facets.cozinha ?? ''))
  const [outraAtiva, setOutraAtiva] = useState(cozinhaSuggested)
  const [outra, setOutra] = useState(cozinhaSuggested ? (view.facets.cozinha ?? '') : '')
  const [categoria, setCategoria] = useState(view.facets.categoria ?? '')
  const [restricoes, setRestricoes] = useState<string[]>([...(view.facets.restricoes ?? [])])
  const [porcoes, setPorcoes] = useState(view.porcoes != null ? String(view.porcoes) : '')
  const [dificuldade, setDificuldade] = useState(
    view.dificuldade != null ? String(view.dificuldade) : '',
  )
  // Tempo de preparo (#261, ADR-0023): ativo + total (min). String no state (input numérico); ''→null
  // no buildPatch. SEMPRE enviados (espelha porcoes) — o clamp ativo>total roda no servidor.
  const [tempoAtivoMin, setTempoAtivoMin] = useState(
    view.tempoAtivoMin != null ? String(view.tempoAtivoMin) : '',
  )
  const [tempoTotalMin, setTempoTotalMin] = useState(
    view.tempoTotalMin != null ? String(view.tempoTotalMin) : '',
  )
  const [itens, setItens] = useState<ItemDraft[]>(itemsFromView(view, currentLocale))

  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  // `visibility` = falha PARCIAL no Salvar (PATCH ok, publish/unpublish falhou): o conteúdo gravou,
  // só a visibilidade não mudou — a edição NÃO se perde.
  const [errorKey, setErrorKey] = useState<'save' | 'delete' | 'visibility' | 'limite' | null>(null)
  // #588: countdown (já formatado) do 429 `limite_derivar` no modo derive; só lido com errorKey 'limite'.
  const [limiteTempo, setLimiteTempo] = useState('')
  const [dialog, setDialog] = useState<Dialog>('none')

  // ADR-0067: há edição não salva? Compara o que está nos campos com o que o form abriu (linha de
  // ingrediente em branco não conta).
  const rascunho = (visibilidade: boolean) =>
    JSON.stringify([
      titulo,
      descricao,
      passos,
      notas,
      outraAtiva ? outra : cozinha,
      categoria,
      [...restricoes].sort(),
      porcoes,
      dificuldade,
      tempoAtivoMin,
      tempoTotalMin,
      itens.filter((it) => it.rawText !== '' || it.quantidade !== '' || it.unidade !== ''),
      visibilidade,
    ])
  const atual = rascunho(draftPublic)
  const [salvo, setSalvo] = useState(atual)
  // Apagada, não há mais o que perder nem o que esperar: a saída para "Minhas criações" não é segurada.
  const [apagada, setApagada] = useState(false)
  useReportFlag(!apagada && atual !== salvo, onDirtyChange)
  useReportFlag(!apagada && (saving || deleting), onBusyChange)

  function patchItem(index: number, patch: Partial<ItemDraft>) {
    setItens((prev) => prev.map((it, i) => (i === index ? { ...it, ...patch } : it)))
  }
  function addItem() {
    setItens((prev) => [...prev, { rawText: '', quantidade: '', unidade: '' }])
  }
  function removeItem(index: number) {
    setItens((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)))
  }
  function toggleRestricao(value: string) {
    setRestricoes((prev) =>
      prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value],
    )
  }

  /** Monta o body do PATCH a partir do estado atual (forma do contrato da rota). */
  function buildPatch() {
    const passosArr = passos
      .split('\n')
      .map((p) => p.trim())
      .filter((p) => p.length > 0)
    const ingredientes = itens
      .filter((it) => it.rawText.trim() !== '' || it.quantidade.trim() !== '' || it.unidade !== '')
      .map((it) => ({
        rawText: it.rawText.trim() === '' ? null : it.rawText.trim(),
        // O usuário digita localizado ("2,5"); `parseQuantityInput` (locale-aware) devolve a string-ponto
        // canônica ("2.5") ou null. A zod da rota é o guard final (rejeita texto inválido / milhar).
        quantidade: parseQuantityInput(it.quantidade, currentLocale),
        unidade: it.unidade === '' ? null : it.unidade,
      }))
    return {
      locale: currentLocale,
      titulo: titulo.trim(),
      descricao: descricao.trim() === '' ? null : descricao,
      passos: passosArr.length > 0 ? passosArr : null,
      notas: notas.trim() === '' ? null : notas,
      // "Outra" (#319): no modo Outra com texto, manda `cozinhaOutra` (o servidor materializa o termo
      // `suggested` e ele tem PRECEDÊNCIA sobre `cozinha`). Senão, o slug ativo (ou null pra limpar).
      cozinha: outraAtiva ? null : cozinha === '' ? null : cozinha,
      ...(outraAtiva && outra.trim() !== '' ? { cozinhaOutra: outra.trim() } : {}),
      categoria: categoria === '' ? null : categoria,
      restricoes,
      porcoes: porcoes === '' ? null : Number(porcoes),
      dificuldade: dificuldade === '' ? null : Number(dificuldade),
      tempoAtivoMin: tempoAtivoMin === '' ? null : Number(tempoAtivoMin),
      tempoTotalMin: tempoTotalMin === '' ? null : Number(tempoTotalMin),
      ingredientes,
    }
  }

  /**
   * #196/ADR-0021: monta o body do POST /derive (forma do contrato da rota de derivar). O subset
   * é o que a rota aceita em `edits` (titulo/descricao/passos/notas/restricoes/ingredientes) — a
   * rota copia o resto da base e congela o diff. Reusa o mesmo parsing de itens do PATCH.
   */
  function buildDeriveEdits() {
    const p = buildPatch()
    return {
      titulo: p.titulo,
      descricao: p.descricao,
      passos: p.passos,
      notas: p.notas,
      restricoes: p.restricoes,
      ingredientes: p.ingredientes,
    }
  }

  /**
   * Depois de salvar: relê a page server no MESMO endereço (o detalhe reflete a edição e recomputa
   * Aviso/diff). Não navega para a forma UUID: numa pública ela passa pelo 308 até o slug, o que remonta a
   * página e joga o foco no `body`. O slug é congelado (ADR-0020), então o endereço atual continua certo.
   * #131: só a query muda, `?reviewImage=1` quando a mudança foi VISUAL numa Receita com foto que fica
   * privada (a leitura pública não usa o aviso); senão sai o de uma edição anterior.
   *
   * Exceção: a que DEIXOU de ser pública navega pela forma UUID. Reler o mesmo endereço, agora no caminho do
   * dono, deixa o conteúdo duplicado na tela (visto no build de produção, Next 16.5).
   */
  function rereadDetail(reviewSuggested: boolean, ficaPublica: boolean) {
    const { pathname, search } = window.location
    if (initialPublic && !ficaPublica) {
      const base = recipeDetailPath(currentLocale, view.id)
      router.replace(reviewSuggested ? `${base}?reviewImage=1` : base)
    } else if (reviewSuggested && !ficaPublica) router.replace(`${pathname}?reviewImage=1`)
    // `?original=` sai junto: a tela mostraria o texto de origem, e a edição gravada pareceria perdida.
    else if (/[?&](reviewImage|original)=/.test(search)) router.replace(pathname)
    // Mudar a visibilidade pode remontar a página (a URL muda): o "Editar" novo retoma o foco.
    if (ficaPublica !== initialPublic) focusOwnerEditOnNextMount()
    router.refresh()
  }

  /**
   * #196/ADR-0021: DERIVA uma Receita NÃO-própria. POST /api/recipes/[id]/derive (a base NUNCA é
   * mutada) → 201 { recipeId } → NAVEGA pra nova Receita (sua, privada). Erro (não-201, exceto o
   * 429 do teto) mostra mensagem neutra e mantém o modal aberto (a edição não se perde). #131:
   * mudança visual com imagem herdada ⇒ `?reviewImage=1`. #588: 429 `limite_derivar` (teto de
   * derivar, lido por `readDeriveLimit`) ⇒ mensagem própria com o tempo até liberar, modal aberto (a
   * edição segue lá pra tentar depois).
   */
  async function derivar() {
    if (saving) return
    // #196 (should-fix): guard barato de título-vazio ANTES do fetch. A validação saiu pro servidor
    // (400 → system.error neutro), mas evitamos o round-trip: título vazio (ou só espaços) ⇒ erro
    // local apontando ao Salvar e NÃO dispara o POST. O 400 do servidor segue como rede de segurança.
    if (buildDeriveEdits().titulo === '') {
      setErrorKey('save')
      return
    }
    setSaving(true)
    setErrorKey(null)
    const locale = deriveLocale ?? currentLocale
    try {
      const res = await fetch(
        `/api/recipes/${view.id}/derive?locale=${encodeURIComponent(locale)}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ edits: buildDeriveEdits() }),
        },
      )
      if (res.status === 201) {
        const data = (await res.json().catch(() => ({}))) as {
          recipeId: string
          imageReviewSuggested?: boolean
        }
        forgetReturnBoxes() // a cópia nova tem que aparecer em "Minhas"
        const q = data.imageReviewSuggested ? '?reviewImage=1' : ''
        // #231 (ADR-0020): a derivada nasce privada e o /derive não devolve slug — navega pro fallback
        // canônico por UUID `/{locale}/recipes/<uuid>` (que 308a pro slug). Nunca link nu sem locale.
        router.push(`${recipeDetailPath(currentLocale, data.recipeId)}${q}`)
        router.refresh()
        onSaved?.()
        return
      }
      const tempo = await readDeriveLimit(res)
      if (tempo !== null) {
        setLimiteTempo(tempo)
        setErrorKey('limite')
        return
      }
      setErrorKey('save')
    } catch {
      setErrorKey('save')
    } finally {
      setSaving(false)
    }
  }

  /**
   * #195/ADR-0021 (decisão 4): Salvar orquestra CONTEÚDO PRIMEIRO. (1) PATCH do conteúdo
   * (`owner-edit.ts`, nunca toca visibility); (2) SÓ se o rascunho de Visibilidade difere do estado
   * inicial, POST publish/unpublish por request SEPARADO. Falha parcial (PATCH ok, publish falha)
   * deixa o conteúdo salvo e mostra só o erro de visibilidade (sem perder a edição nem fechar o
   * modal) — ordem conteúdo-primeiro = a falha menos surpreendente.
   */
  async function salvar() {
    if (saving) return
    setSaving(true)
    setErrorKey(null)
    try {
      // #238: catálogo — PATCH na rota de CURADOR, SEM visibilidade nem navegação pro detalhe público
      // (o rascunho é escondido). Sucesso ⇒ `onSaved()` (a fila recarrega o item). Retorna ANTES do
      // fluxo de dono. O `buildPatch()` já manda ingredientes+tempos (a rota de curador agora aceita).
      if (isCatalog) {
        // #238 (code-review H1): OMITE `locale` do body — senão `buildPatch` manda `currentLocale` (o
        // idioma da UI do curador), e a rota gravaria o texto do `original_locale` (que o GET
        // pré-preencheu) na tradução do idioma ERRADO (corrupção cross-locale + edição "some"). Sem
        // `locale`, a rota cai em `gate.originalLocale` = o locale do prefill. Correto.
        const patch: Record<string, unknown> = { ...buildPatch() }
        delete patch.locale
        const res = await fetch(`/api/curate/recipes/${view.id}`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(patch),
        })
        if (!res.ok) {
          setDialog('none')
          setErrorKey('save')
          return
        }
        forgetReturnBoxes()
        setDialog('none')
        onSaved?.()
        return
      }
      // ── (1) Conteúdo ──────────────────────────────────────────────────────────
      const res = await fetch(`/api/recipes/${view.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(buildPatch()),
      })
      if (!res.ok) {
        // Fecha o diálogo: senão o overlay z-50 esconde o alerta (role=alert) e trava o usuário.
        setDialog('none')
        setErrorKey('save')
        return
      }
      const data = (await res.json().catch(() => ({}))) as { imageReviewSuggested?: boolean }
      forgetReturnBoxes() // listas guardadas mostrariam o texto e a visibilidade antigos
      // O conteúdo está salvo: se a visibilidade falhar abaixo, só ela segue pendente.
      setSalvo(rascunho(initialPublic))

      // ── (2) Visibilidade — SÓ se o rascunho mudou ─────────────────────────────
      // O toggle só aparece para Receitas publicáveis; mesmo assim, gateamos por
      // `showVisibilityToggle` (defesa) e por mudança real (idempotência — request só quando muda).
      if (showVisibilityToggle && draftPublic !== initialPublic) {
        const endpoint = draftPublic ? 'publish' : 'unpublish'
        let visOk = false
        try {
          const visRes = await fetch(`/api/recipes/${view.id}/${endpoint}`, { method: 'POST' })
          visOk = visRes.ok
        } catch {
          visOk = false
        }
        if (!visOk) {
          // Falha PARCIAL: o conteúdo JÁ gravou. Mantém o modal aberto, NÃO perde a edição, e
          // relê o detalhe (o conteúdo novo aparece). Mostra só o erro de visibilidade.
          setDialog('none')
          setErrorKey('visibility')
          rereadDetail(Boolean(data.imageReviewSuggested), initialPublic)
          return
        }
      }

      setDialog('none')
      const ficaPublica = showVisibilityToggle ? draftPublic : initialPublic
      rereadDetail(Boolean(data.imageReviewSuggested), ficaPublica)
      // #192: salvou ⇒ fecha o modal (o detalhe atrás reflete via router.refresh; o banner de
      // revisão de foto #131 aparece inline no detalhe, fora do modal).
      onSaved?.()
    } catch {
      // Mesma razão: o erro só fica visível com o diálogo fechado.
      setDialog('none')
      setErrorKey('save')
    } finally {
      setSaving(false)
    }
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (saving) return
    // #196: no modo derive, Salvar DERIVA direto (POST /derive). Sem confirm #277 — derivar não
    // muta a base; a derivada nasce privada (nada público a confirmar).
    if (isDerive) {
      void derivar()
      return
    }
    // Pública (#277): confirma antes de gravar — a mudança fica visível na comunidade.
    if (isPublic) {
      setDialog('confirmPublic')
      return
    }
    void salvar()
  }

  async function apagar() {
    if (deleting) return
    setDeleting(true)
    setErrorKey(null)
    try {
      const res = await fetch(`/api/recipes/${view.id}`, { method: 'DELETE' })
      if (!res.ok) {
        // Fecha o diálogo: senão o overlay z-50 esconde o alerta (role=alert) e trava o usuário.
        setDialog('none')
        setErrorKey('delete')
        setDeleting(false)
        return
      }
      // Apagada: volta para "Minhas criações" (o detalhe desta receita some).
      forgetReturnBoxes()
      setApagada(true)
      router.push(`/${currentLocale}/me/recipes`)
      router.refresh()
    } catch {
      // Mesma razão: o erro só fica visível com o diálogo fechado.
      setDialog('none')
      setErrorKey('delete')
      setDeleting(false)
    }
  }

  const restricaoLabel = (r: string) =>
    RESTRICOES.includes(r as (typeof RESTRICOES)[number])
      ? messages.restricaoLabel[r as (typeof RESTRICOES)[number]]
      : r

  // #192/ADR-0021: dentro do modal centrado o título e a moldura são do `SheetContent`
  // (SheetTitle), então o form NÃO emite seu próprio `<h2>`/`<section>` (seria heading/moldura
  // duplicada). Fora do modal (compat), mantém a section rotulada.
  const inModal = onSaved != null || onCancel != null

  const formBody = (
    <>
      <form onSubmit={onSubmit} className="flex flex-col gap-5">
        {/* #196: aviso de CÓPIA no modo derive — neutro (NÃO âmbar). Reusa `derivada.copiaAviso`. */}
        {isDerive && (
          <p className="rounded-md border border-border bg-bg px-3 py-2 text-sm text-fg">
            {messages.derivada.copiaAviso}
          </p>
        )}
        <label className="flex flex-col gap-1.5 text-sm font-medium text-fg">
          {m.campoTitulo}
          <Input
            type="text"
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
          />
        </label>

        <label className="flex flex-col gap-1.5 text-sm font-medium text-fg">
          {messages.detalhe.descricao}
          <Textarea
            rows={2}
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            className="resize-y"
          />
        </label>

        {/* #195/ADR-0021: toggle de Visibilidade — RASCUNHO local (não chama o servidor; comita no
            Salvar). Escondido para web_imported (#168) e playful (ADR-0013), que nunca publicam. */}
        {showVisibilityToggle && (
          <fieldset className="flex flex-col gap-2 rounded-md border border-border bg-bg p-3">
            <legend className="px-1 text-sm font-medium text-fg">
              {messages.visibilidade.rascunhoLegenda}
            </legend>
            <label className="inline-flex items-start gap-2 text-sm text-fg">
              <input
                type="checkbox"
                checked={draftPublic}
                onChange={(e) => setDraftPublic(e.target.checked)}
              />
              <span className="flex flex-col gap-0.5">
                <span className="font-medium">{messages.visibilidade.rascunhoTornarPublica}</span>
                <span className="text-muted">
                  {draftPublic
                    ? messages.visibilidade.rascunhoTornarPublicaAjuda
                    : messages.visibilidade.rascunhoManterPrivada}
                </span>
              </span>
            </label>
          </fieldset>
        )}

        {/* Ingredientes — linha por item (texto + quantidade + unidade). */}
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-sm font-medium text-fg">{mc.legendaIngredientes}</legend>
          <ul role="list" className="flex flex-col gap-3">
            {itens.map((item, index) => (
              <li
                key={index}
                className="flex flex-col gap-2 rounded-md border border-border bg-bg p-3 sm:flex-row sm:items-end"
              >
                <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-medium text-fg">
                  {`${mc.ingrediente} ${index + 1}`}
                  <Input
                    type="text"
                    value={item.rawText}
                    onChange={(e) => patchItem(index, { rawText: e.target.value })}
                  />
                </label>
                <label className="flex w-full flex-col gap-1.5 text-sm font-medium text-fg sm:w-24">
                  {mc.quantidade}
                  <Input
                    type="text"
                    inputMode="decimal"
                    value={item.quantidade}
                    onChange={(e) => patchItem(index, { quantidade: e.target.value })}
                  />
                </label>
                <label className="flex w-full flex-col gap-1.5 text-sm font-medium text-fg sm:w-36">
                  {mc.unidade}
                  <NativeSelect
                    value={item.unidade}
                    onChange={(e) => patchItem(index, { unidade: e.target.value })}
                    uiSize="field"
                  >
                    <option value="">{mc.unidadeNenhuma}</option>
                    {UNIDADES.map((u) => (
                      <option key={u} value={u}>
                        {messages.unidadeLabel[u]}
                      </option>
                    ))}
                  </NativeSelect>
                </label>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => removeItem(index)}
                  disabled={itens.length <= 1}
                  aria-label={`${mc.removerIngrediente} ${index + 1}`}
                  className="disabled:cursor-not-allowed disabled:border disabled:border-border disabled:opacity-50"
                >
                  {mc.removerIngrediente}
                </Button>
              </li>
            ))}
          </ul>
          <div>
            <Button type="button" variant="secondary" onClick={addItem}>
              {mc.adicionarIngrediente}
            </Button>
          </div>
        </fieldset>

        {/* Modo de preparo (um passo por linha). */}
        <label className="flex flex-col gap-1.5 text-sm font-medium text-fg">
          {messages.detalhe.passos}
          <Textarea
            rows={4}
            value={passos}
            onChange={(e) => setPassos(e.target.value)}
            className="resize-y"
          />
        </label>

        {/* #196/ADR-0021: Cozinha + categoria. ESCONDIDOS no modo derive — a rota POST /derive
            herda esses campos da base (não estão no subset de `edits` que ela aceita). Renderizá-los
            editáveis seria um trap: a edição seria descartada SILENCIOSAMENTE no Salvar. */}
        {!isDerive && (
          <div className="flex flex-col gap-4 sm:flex-row sm:gap-6">
            <label className="flex w-full flex-col gap-1.5 text-sm font-medium text-fg sm:max-w-xs">
              {mc.cozinha}
              <NativeSelect
                value={outraAtiva ? OUTRA_SENTINEL : cozinha}
                onChange={(e) => {
                  // "Outra" (#319): a opção-sentinela liga o modo cozinha-livre; um slug o desliga.
                  if (e.target.value === OUTRA_SENTINEL) {
                    setOutraAtiva(true)
                    setCozinha('')
                  } else {
                    setOutraAtiva(false)
                    setCozinha(e.target.value)
                  }
                }}
                uiSize="field"
              >
                <option value="">{mc.cozinhaNenhuma}</option>
                {/* #317: opções de cozinha do leitor data-driven (contexto), já localizadas. */}
                {cozinhaVocab.map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
                {/* "Outra" (#319): cozinha fora do vocabulário → vira sugestão pro Curador. ESCONDIDA no
                    modo catálogo (#238): a rota de curador não materializa sugestão de cozinha. */}
                {!isCatalog && (
                  <option value={OUTRA_SENTINEL}>{messages.criarWizard.cozinhaOutra}</option>
                )}
              </NativeSelect>
            </label>
            {outraAtiva && (
              <label className="flex w-full flex-col gap-1.5 text-sm font-medium text-fg sm:max-w-xs">
                {messages.criarWizard.cozinhaOutraLabel}
                <Input
                  type="text"
                  value={outra}
                  onChange={(e) => setOutra(e.target.value)}
                  placeholder={messages.criarWizard.cozinhaOutraPlaceholder}
                />
              </label>
            )}
            <label className="flex w-full flex-col gap-1.5 text-sm font-medium text-fg sm:max-w-xs">
              {messages.detalhe.categoria}
              <NativeSelect
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                uiSize="field"
              >
                <option value="">{mc.cozinhaNenhuma}</option>
                {CATEGORIAS.map((c) => (
                  <option key={c} value={c}>
                    {messages.categoriaLabel[c]}
                  </option>
                ))}
              </NativeSelect>
            </label>
          </div>
        )}

        {/* Restrições. */}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium text-fg">{mc.legendaRestricoes}</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {RESTRICOES.map((r) => (
              <label key={r} className="inline-flex items-center gap-2 text-sm text-fg">
                <input
                  type="checkbox"
                  checked={restricoes.includes(r)}
                  onChange={() => toggleRestricao(r)}
                />
                {restricaoLabel(r)}
              </label>
            ))}
          </div>
        </fieldset>

        {/* #196/ADR-0021: Porções + dificuldade. ESCONDIDOS no modo derive — herdados da base pela
            rota POST /derive (fora do subset de `edits`). Ver nota no bloco Cozinha/Categoria. */}
        {!isDerive && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:gap-6">
              <label className="flex w-full flex-col gap-1.5 text-sm font-medium text-fg sm:w-40">
                {mc.porcoes}
                <Input
                  type="number"
                  min={PORCOES.min}
                  max={PORCOES.max}
                  value={porcoes}
                  onChange={(e) => setPorcoes(e.target.value)}
                />
              </label>
              <label className="flex w-full flex-col gap-1.5 text-sm font-medium text-fg sm:w-40">
                {mc.dificuldade}
                <Input
                  type="number"
                  min={DIFICULDADE.min}
                  max={DIFICULDADE.max}
                  value={dificuldade}
                  onChange={(e) => setDificuldade(e.target.value)}
                />
              </label>
            </div>
            {/* Tempo de preparo (#261, ADR-0023): ativo + total (min), em linha própria (não estoura
                a row). Aviso honesto se ativo > total — ao salvar, o ativo é descartado (clamp do
                servidor, política de salvamento; não invalida a Receita). */}
            <div className="flex flex-col gap-4 sm:flex-row sm:gap-6">
              <label className="flex w-full flex-col gap-1.5 text-sm font-medium text-fg sm:w-40">
                {mc.tempoAtivoMin}
                <Input
                  type="number"
                  min={TEMPO_MIN.min}
                  max={TEMPO_MIN.max}
                  value={tempoAtivoMin}
                  onChange={(e) => setTempoAtivoMin(e.target.value)}
                />
              </label>
              <label className="flex w-full flex-col gap-1.5 text-sm font-medium text-fg sm:w-40">
                {mc.tempoTotalMin}
                <Input
                  type="number"
                  min={TEMPO_MIN.min}
                  max={TEMPO_MIN.max}
                  value={tempoTotalMin}
                  onChange={(e) => setTempoTotalMin(e.target.value)}
                />
              </label>
            </div>
            {tempoAtivoMin !== '' &&
              tempoTotalMin !== '' &&
              Number(tempoAtivoMin) > Number(tempoTotalMin) && (
                <p className="text-sm text-muted">{mc.tempoAtivoExcedeTotal}</p>
              )}
          </div>
        )}

        {/* Notas. */}
        <label className="flex flex-col gap-1.5 text-sm font-medium text-fg">
          {messages.detalhe.notas}
          <Textarea
            rows={2}
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            className="resize-y"
          />
        </label>

        {errorKey === 'save' && (
          <p
            role="alert"
            className="rounded-md border border-border bg-bg px-3 py-2 text-sm font-medium text-fg"
          >
            {messages.system.error}
          </p>
        )}

        {/* #588: teto de derivar estourado (só no modo derive) — tempo até liberar o próximo slot. */}
        {errorKey === 'limite' && (
          <p
            role="alert"
            className="rounded-md border border-border bg-bg px-3 py-2 text-sm font-medium text-fg"
          >
            {messages.minhasCriacoes.derivarLimite.replace('{tempo}', limiteTempo)}
          </p>
        )}

        {/* #195: falha PARCIAL no Salvar — conteúdo gravou, mas publicar/despublicar falhou. A
            edição NÃO se perde; o modal fica aberto pro usuário tentar de novo. */}
        {errorKey === 'visibility' && (
          <p
            role="alert"
            className="rounded-md border border-border bg-bg px-3 py-2 text-sm font-medium text-fg"
          >
            {messages.visibilidade.erroVisibilidadeParcial}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="submit"
            disabled={saving}
            aria-busy={saving}
            className="disabled:cursor-not-allowed disabled:border disabled:border-border disabled:opacity-70"
          >
            {saving
              ? messages.system.loading
              : isDerive
                ? messages.minhasCriacoes.criarMinhaVersao
                : isCatalog
                  ? messages.curadoria.filaEditarSalvar
                  : m.editarPublicaConfirmar}
          </Button>
          {/* #192: Cancelar fecha o modal sem gravar (só na variante modal). */}
          {onCancel && (
            <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>
              {m.editarPublicaCancelar}
            </Button>
          )}
          {/* #196/#238: Apagar fica SÓ no modo own — derive (base não é sua) e catálogo (a remoção é
              REJEITAR na fila de curadoria, não apagar a linha) o escondem. */}
          {!isDerive && !isCatalog && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => setDialog('confirmDelete')}
            >
              {messages.minhasCriacoes.apagar}
            </Button>
          )}
        </div>
      </form>

      {errorKey === 'delete' && (
        <p
          role="alert"
          className="rounded-md border border-border bg-bg px-3 py-2 text-sm font-medium text-fg"
        >
          {m.apagarErro}
        </p>
      )}

      {/* Confirmação (pública OU apagar): o diálogo da casa (ADR-0067), empilhado sobre o modal. */}
      <ConfirmDialog
        open={dialog !== 'none'}
        onOpenChange={(open) => {
          if (!open) setDialog('none')
        }}
        title={dialog === 'confirmDelete' ? m.apagarTitulo : m.editarPublicaTitulo}
        description={dialog === 'confirmDelete' ? m.apagarAviso : m.editarPublicaAviso}
        cancelLabel={dialog === 'confirmDelete' ? m.apagarCancelar : m.editarPublicaCancelar}
        confirmLabel={dialog === 'confirmDelete' ? m.apagarConfirmar : m.editarPublicaConfirmar}
        pendingLabel={dialog === 'confirmDelete' ? m.apagando : messages.system.loading}
        pending={dialog === 'confirmDelete' ? deleting : saving}
        destructive={dialog === 'confirmDelete'}
        onConfirm={() => void (dialog === 'confirmDelete' ? apagar() : salvar())}
      />
    </>
  )

  // Dentro do modal: sem moldura própria (o SheetContent é a moldura) — o SheetTitle nomeia.
  // Fora do modal (compat): a section rotulada com o próprio `<h2>`.
  if (inModal) return formBody
  return (
    <section
      aria-labelledby="editar-titulo"
      className="flex flex-col gap-6 rounded-md border border-border bg-surface px-4 py-4"
    >
      <h2 id="editar-titulo" className="font-display text-lg font-semibold text-fg">
        {messages.minhasCriacoes.editar}
      </h2>
      {formBody}
    </section>
  )
}
