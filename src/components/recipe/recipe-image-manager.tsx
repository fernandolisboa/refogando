'use client'
/**
 * Estúdio de imagem da receita (#130/#132/#222, ADR-0016/0017/0022) — bloco do DONO. Irmão do
 * `RecipeDetailView` (PURO): a page o renderiza SÓ quando `view.canManage` (dono). Espelha a
 * disciplina do `RecipeVisibilityControls` (consome ROUTE HANDLER via `fetch` — ADR-0010 — e
 * `router.refresh()` ao mudar) e do `AvatarUploader` (#126: valida tipo no client + REDIMENSIONA
 * antes de subir). O servidor é a verdade (ownership, lineage, ref-count, tipo/tamanho); isto é
 * afordância.
 *
 * #222 (galeria re-selecionável + preview):
 *  - "Gerar com IA" abre um MODAL de PREVIEW (Sheet center): gera → mostra a imagem; "Usar esta"
 *    SELECIONA a face (POST .../select → refresh, fecha); "Gerar outra" gera de novo e troca o
 *    preview (as anteriores ficam na galeria server-side, deselecionadas). A face NÃO muda até
 *    "Usar esta". DECISION 6: se houve ≥1 geração e o dono fecha SEM selecionar, chamamos
 *    `router.refresh()` no fechar (os previews já estão persistidos ⇒ a galeria server-rendered
 *    reflete-os; senão "cadê minhas gerações").
 *  - GALERIA: thumbnails (uploads + geradas) com selo "✨ gerada por IA"; clicar SELECIONA; apagar
 *    APAGA (DELETE .../images/[imageId]); 409 in_use ⇒ mensagem amigável (a deleção da face em uso
 *    é bloqueada — a UI também desabilita apagar na selecionada).
 *  - Upload (Adicionar/Trocar) auto-seleciona; "Remover foto" DESSELECIONA (volta ao placeholder).
 */
import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useLocale } from '@/i18n/provider'
import { neighborIds, useFocusRescue } from '@/lib/use-focus-rescue'
import { useSession } from '@/lib/auth-client'
import { resizeImage } from '@/lib/image-resize'
import { forgetReturnBoxes } from '@/lib/use-return-box'
import { formatCountdown } from '@/lib/countdown'
import { FocusSafeButton } from '@/components/ui/focus-safe-button'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet'
import type { GalleryImage } from '@/domain/recipe-read'
// #223: cap do refino vem do domínio (módulo client-safe: puro, sem DB/IO) — evita drift cliente/servidor.
import { IMAGE_PROMPT_OVERRIDE_MAX } from '@/domain/image-prompt'
// ADR-0044: registros de cenário (módulo client-safe, sem zod nem o prompt do diretor).
import { IMAGE_SCENE_REGISTROS, isImageSceneRegistro, type ImageSceneRegistro } from '@/domain/image-scene'
import { ChevronDownIcon, ChevronUpIcon } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
// Fase 2 de billing (flag-off): upsell no limite de cota, só pro dono `free` da sessão.
import { isFreePlanUser } from '@/domain/plan'
import { imageSrcSetProps } from '@/domain/image-variants'
import { QuotaUpsellCard } from './quota-upsell-card'

const ACCEPT = 'image/jpeg,image/png,image/webp'
/** Cap (2 MB) — espelha MAX_BYTES da rota; barra cedo um arquivo grande pós-resize. */
const MAX_BYTES = 2 * 1024 * 1024
/** Maior dimensão do prato (px): maior que o avatar (foto hero, não miniatura). */
const MAX_DIM = 1280

/** Destinos do foco quando o botão usado sai da tela. */
const GERAR_ID = 'imagem-gerar'
const ARQUIVO_ID = 'imagem-arquivo'
const TITULO_ID = 'imagem-titulo'
const REFINAR_ID = 'imagem-refinar'
const editarId = (imageId: string) => `imagem-editar-${imageId}`

type Status = 'idle' | 'busy'
type ImageError = null | 'tipo' | 'grande' | 'falha'

function extFor(type: string): string {
  if (type === 'image/png') return 'png'
  if (type === 'image/jpeg') return 'jpg'
  return 'webp'
}

/** Imagem-preview devolvida por POST .../image/generate (#222/#223): `{ image, basePrompt }`. */
// #285: `editedFromId` ≠ null ⇒ é uma VARIANTE editada (image-to-image) ⇒ selo "Editada com IA".
type PreviewImage = { id: string; url: string; aiGenerated: boolean; editedFromId?: string | null }

export function RecipeImageManager({
  recipeId,
  hasImage,
  gallery = [],
  reviewSuggested = false,
  aiGenEnabled = true,
  imageGenBlocked = false,
}: {
  recipeId: string
  hasImage: boolean
  /**
   * #222: galeria de imagens da linhagem (uploads + geradas), owner-gated na view. Os thumbnails
   * permitem selecionar/apagar. Default `[]` (defensivo: a view sempre traz a galeria pro dono).
   */
  gallery?: ReadonlyArray<GalleryImage>
  /**
   * #131: a versão atual herdou a imagem (carry-forward) E uma mudança VISUAL (título/ingredientes/
   * cozinha) tornou a foto possivelmente desatualizada ⇒ destaca um aviso sugerindo revisar. Só
   * relevante quando há imagem (sem foto, nada a revisar).
   */
  reviewSuggested?: boolean
  /**
   * #134: geração de imagem por IA LIGADA na config do admin (a view do dono carrega o flag). `false`
   * ⇒ esconde a ação "Gerar com IA" (o upload de foto continua). Default `true`. O servidor reimpõe o gate (403).
   */
  aiGenEnabled?: boolean
  /**
   * #226 (ADR-0022 dec.3 / 1º gancho do ADR-0007): o Curador BLOQUEOU a geração-de-imagem-por-IA DESTE
   * usuário (abuso confirmado). `true` ⇒ esconde "Gerar com IA" + mostra uma nota clara (role=status).
   * DISTINTO de `aiGenEnabled=false` (config-global do admin): este é a restrição por-CONTA. O upload de
   * foto SEGUE funcionando (a restrição é só sobre a geração-por-IA). Default `false`. O servidor é a
   * verdade (403 geracao_bloqueada — coberto em `onGenerate` como defesa-em-profundidade).
   */
  imageGenBlocked?: boolean
}) {
  const { messages } = useLocale()
  const m = messages.detalhe
  const cenarioLabel = messages.cenarioLabel
  const router = useRouter()
  /** A foto da Receita mudou: relê a página e esquece as listas guardadas com a miniatura antiga (ADR-0066). */
  function faceChanged() {
    forgetReturnBoxes()
    router.refresh()
  }
  // Fase 2 de billing (flag-off): este componente só monta pro DONO (`view.canManage`), então a
  // sessão já está presente aqui — só o plano decide se o upsell aparece no limite.
  const session = useSession()
  const isFreePlanViewer =
    session.data != null &&
    isFreePlanUser((session.data.user as { plan?: string | null }).plan)

  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState<ImageError>(null)
  // #132: geração por IA — erro próprio ('falha'|'limite'|'desabilitada'|'bloqueada') + countdown no teto.
  // #226: 'bloqueada' = o Curador bloqueou a geração-por-IA deste usuário (defesa-em-profundidade no modal).
  const [genError, setGenError] = useState<null | 'falha' | 'limite' | 'desabilitada' | 'bloqueada'>(null)
  const [countdown, setCountdown] = useState('')
  // #222: estado do modal de preview.
  const [modalOpen, setModalOpen] = useState(false)
  const [preview, setPreview] = useState<PreviewImage | null>(null)
  // #223: refino ancorado — campo de refino livre, base read-only (revelado por botão), e o
  // prompt-base devolvido pelo servidor (o cliente NUNCA envia o base; só o refino).
  const [refino, setRefino] = useState('')
  const [showRefino, setShowRefino] = useState(false)
  const [basePrompt, setBasePrompt] = useState<string | null>(null)
  // ADR-0044: cenário escolhido no modal ('' = automático: o diretor de arte escolhe pela receita) e o
  // cenário que o servidor usou na última geração (pra mostrar "Cenário: …"; null na edição).
  const [cena, setCena] = useState<ImageSceneRegistro | ''>('')
  const [cenaUsada, setCenaUsada] = useState<ImageSceneRegistro | null>(null)
  // DECISION 6: houve ≥1 geração nesta sessão de modal? ⇒ refresh ao fechar sem selecionar.
  const [generatedThisSession, setGeneratedThisSession] = useState(false)
  // #265: geração-EM-CURSO (≠ `busy` genérico). Distingue "gerando" de operações da galeria
  // (selecionar/apagar) — só com isto o corpo do modal mostra "Gerando…" (e não some a galeria).
  const [generating, setGenerating] = useState(false)
  // #285 (image-to-image): id da imagem-base no MODO EDIÇÃO (entrado via "Editar a partir desta"). null
  // ⇒ geração do zero. Setado ⇒ a geração POSTa { sourceImageId } e o refino é instrução de edição.
  const [editBaseId, setEditBaseId] = useState<string | null>(null)
  // #222/#225: erro de seleção/deleção na galeria ('falha'|'emUso'|'moderada').
  const [galleryError, setGalleryError] = useState<null | 'falha' | 'emUso' | 'moderada'>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const rescueFocus = useFocusRescue()
  // Quem abriu o modal: o Sheet não tem `Trigger`, então sem isto o fechar deixa o foco no `body`.
  const openerId = useRef<string>(GERAR_ID)
  const busy = status === 'busy'
  // #225 (US21): a face pública atual (a imagem selecionada) foi moderada ⇒ o público vê um placeholder
  // (gate #133). Sugere ao dono escolher outra como capa.
  const selectedModerated = gallery.some((g) => g.selected && g.moderated)

  // #132/#222/#223: gera a imagem por IA como PREVIEW (acrescenta à galeria deselecionada; devolve
  // `{ image, basePrompt }`). O cliente envia SÓ o refino (texto livre, cap 200) — o servidor sempre
  // re-deriva e re-compõe o base (#214); base read-only nunca é postado.
  async function onGenerate() {
    setGenError(null)
    setError(null)
    setStatus('busy')
    setGenerating(true)
    try {
      const trimmed = refino.trim()
      // #285: no MODO EDIÇÃO (editBaseId setado) inclui sourceImageId — o servidor edita a partir dela.
      const payload = {
        ...(trimmed ? { prompt: trimmed } : {}),
        ...(editBaseId ? { sourceImageId: editBaseId } : {}),
        // ADR-0044: só manda o cenário quando escolhido e fora da edição (a edição mantém a cena da foto).
        ...(cena && !editBaseId ? { cena } : {}),
      }
      const res = await fetch(`/api/recipes/${recipeId}/image/generate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (res.status === 429) {
        const b = (await res.json().catch(() => ({}))) as { retryAfterMs?: number }
        setCountdown(formatCountdown(b.retryAfterMs ?? 0))
        setGenError('limite')
        setStatus('idle')
        return
      }
      // 403 → aviso próprio por motivo. #226: o Curador bloqueou a geração-por-IA deste usuário
      // (`geracao_bloqueada`) — distinto de #134 `geracao_desabilitada` (config-global do admin).
      // Defesa-em-profundidade: a UI já esconde o botão ao bloqueado, mas o servidor é a verdade.
      if (res.status === 403) {
        const b = (await res.json().catch(() => ({}))) as { error?: string }
        setGenError(b.error === 'geracao_bloqueada' ? 'bloqueada' : 'desabilitada')
        setStatus('idle')
        return
      }
      if (!res.ok) {
        setGenError('falha')
        setStatus('idle')
        return
      }
      const body = (await res.json().catch(() => ({}))) as {
        image?: PreviewImage
        basePrompt?: string
        scene?: { registro?: unknown } | null
      }
      if (body.image) setPreview(body.image)
      setCenaUsada(isImageSceneRegistro(body.scene?.registro) ? body.scene.registro : null)
      // #223: guarda o prompt-base devolvido (pro reveal read-only). Vem do servidor a cada geração.
      if (typeof body.basePrompt === 'string') setBasePrompt(body.basePrompt)
      setGeneratedThisSession(true) // DECISION 6: a galeria server-side mudou
      setStatus('idle')
    } catch {
      setGenError('falha')
      setStatus('idle')
    } finally {
      setGenerating(false)
    }
  }

  /**
   * "Gerar com IA": abre o modal no ESTADO DE REPOUSO (galeria). #265: NÃO gera ao abrir — a
   * geração só ocorre no clique explícito de "Gerar" (senão queima uma imagem da cota só de abrir).
   */
  function onOpenModal() {
    openerId.current = GERAR_ID
    setPreview(null)
    setGenError(null)
    // #265: galeria mora no modal agora (estado de repouso) — zere o erro da galeria ao abrir pra
    // um erro de ação na PÁGINA (ex.: 409 in_use de um apagar) não vazar pro modal recém-aberto.
    setGalleryError(null)
    setGeneratedThisSession(false)
    // #223: estado de refino zerado a cada abertura (não persiste entre sessões de modal).
    setRefino('')
    setShowRefino(false)
    setBasePrompt(null)
    setCena('')
    setCenaUsada(null)
    // #285: from-scratch zera o modo edição (defesa: nunca vazar um sourceImageId stale numa geração
    // do zero — entrada autoritativa, não depende do fechamento anterior ter limpado).
    setEditBaseId(null)
    setModalOpen(true)
  }

  /**
   * #285 "Editar a partir desta": entra no MODO EDIÇÃO (imagem-base = `imageId`), abre o modal e revela
   * o refino (aqui = instrução de edição). NÃO gera — só no clique de "Gerar". Funciona da galeria da
   * PÁGINA (abre o modal) e da galeria DENTRO do modal (troca a base).
   */
  function onEditFrom(imageId: string) {
    if (!modalOpen) openerId.current = editarId(imageId)
    setEditBaseId(imageId)
    setPreview(null)
    setGenError(null)
    setGalleryError(null)
    setGeneratedThisSession(false)
    setRefino('')
    setShowRefino(true)
    setBasePrompt(null)
    setCena('') // a edição não usa cenário; "Cancelar edição" volta ao Automático
    setCenaUsada(null)
    setModalOpen(true)
  }

  /** Fecha o modal; DECISION 6: refresh se houve geração e nada foi selecionado (face inalterada). */
  function onModalOpenChange(open: boolean) {
    setModalOpen(open)
    if (!open) {
      if (generatedThisSession) router.refresh()
      setGeneratedThisSession(false)
      setPreview(null)
      // #223: reset do refino ao fechar (a próxima abertura começa limpa).
      setRefino('')
      setShowRefino(false)
      setBasePrompt(null)
      setCena('')
      setCenaUsada(null)
      // #285: sai do modo edição ao fechar.
      setEditBaseId(null)
    }
  }

  /** "Usar esta": SELECIONA o preview como face → refresh, fecha (sem o refresh do close). */
  async function onUseThis() {
    if (!preview) return
    setStatus('busy')
    try {
      const res = await fetch(`/api/recipes/${recipeId}/images/${preview.id}/select`, { method: 'POST' })
      if (!res.ok) {
        setGenError('falha')
        setStatus('idle')
        return
      }
      setStatus('idle')
      setModalOpen(false)
      setGeneratedThisSession(false) // já demos refresh; evita um 2º no close
      setPreview(null)
      setEditBaseId(null) // #285: sai do modo edição ao aplicar
      faceChanged()
    } catch {
      setGenError('falha')
      setStatus('idle')
    }
  }

  /** Galeria: SELECIONA uma imagem existente (clicar no thumbnail). */
  async function onSelect(imageId: string) {
    setGalleryError(null)
    setStatus('busy')
    try {
      const res = await fetch(`/api/recipes/${recipeId}/images/${imageId}/select`, { method: 'POST' })
      // #225: 409 imagem_moderada — uma imagem moderada (#133) não vira face pública (o servidor é a
      // verdade; a UI já desabilita selecionar a moderada, mas cobre a corrida de moderar-no-meio).
      if (res.status === 409) {
        setGalleryError('moderada')
        setStatus('idle')
        return
      }
      if (!res.ok) {
        setGalleryError('falha')
        setStatus('idle')
        return
      }
      setStatus('idle')
      faceChanged()
    } catch {
      setGalleryError('falha')
      setStatus('idle')
    }
  }

  /** Galeria: APAGA uma imagem (409 in_use ⇒ mensagem amigável, nada destruído). */
  async function onDelete(imageId: string) {
    // Ao vizinho vai o "Editar a partir desta": está sempre ativo, e um segundo Enter não apaga nem troca a capa.
    // No modal os botões da página estão fora do alcance: ali o destino é o "Refinar", que não gera nada.
    const fallback = modalOpen ? [REFINAR_ID] : [GERAR_ID, ARQUIVO_ID]
    rescueFocus(...neighborIds(gallery.map((g) => g.id), imageId, editarId), ...fallback)
    setGalleryError(null)
    setStatus('busy')
    try {
      const res = await fetch(`/api/recipes/${recipeId}/images/${imageId}`, { method: 'DELETE' })
      if (res.status === 409) {
        setGalleryError('emUso')
        setStatus('idle')
        return
      }
      if (!res.ok) {
        setGalleryError('falha')
        setStatus('idle')
        return
      }
      setStatus('idle')
      router.refresh()
    } catch {
      setGalleryError('falha')
      setStatus('idle')
    }
  }

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setError(null)
    if (!ACCEPT.split(',').includes(file.type)) {
      setError('tipo')
      resetInput()
      return
    }
    setStatus('busy')
    try {
      const blob = await resizeImage(file, { maxDim: MAX_DIM })
      if (blob.size > MAX_BYTES) {
        setError('grande')
        setStatus('idle')
        return
      }
      const fd = new FormData()
      fd.append('file', blob, `prato.${extFor(blob.type)}`)
      const res = await fetch(`/api/recipes/${recipeId}/image`, { method: 'POST', body: fd })
      if (!res.ok) {
        setError('falha')
        setStatus('idle')
        return
      }
      setStatus('idle')
      faceChanged() // relê a page server → o hero reflete a nova foto
    } catch {
      setError('falha')
      setStatus('idle')
    } finally {
      resetInput()
    }
  }

  async function onRemove() {
    rescueFocus(GERAR_ID, ARQUIVO_ID)
    setError(null)
    setStatus('busy')
    try {
      const res = await fetch(`/api/recipes/${recipeId}/image`, { method: 'DELETE' })
      if (!res.ok) {
        setError('falha')
        setStatus('idle')
        return
      }
      setStatus('idle')
      faceChanged()
    } catch {
      setError('falha')
      setStatus('idle')
    }
  }

  /** Limpa o input pra permitir re-selecionar o MESMO arquivo (onChange só dispara se muda). */
  function resetInput() {
    if (fileRef.current) fileRef.current.value = ''
  }

  return (
    <section
      aria-labelledby="imagem-titulo"
      className="flex flex-col gap-3 rounded-md border border-border bg-surface px-4 py-3"
    >
      <div className="flex flex-col gap-1">
        <h2 id={TITULO_ID} tabIndex={-1} className="font-display text-lg font-semibold text-fg">
          {m.imagemTitulo}
        </h2>
        <p className="max-w-[60ch] text-sm text-muted">{m.imagemDescricao}</p>
      </div>

      {/* #131: aviso de revisão quando a versão mudou visualmente e herdou a foto antiga. */}
      {reviewSuggested && hasImage && (
        <p
          role="status"
          className="max-w-[60ch] rounded-md border border-border bg-bg px-3 py-2 text-sm font-medium text-fg"
        >
          {m.imagemRevisar}
        </p>
      )}

      {/* #225 (US21): a face SELECIONADA foi moderada — o público vê um placeholder; nudge p/ escolher outra. */}
      {selectedModerated && (
        <p
          role="status"
          className="max-w-[60ch] rounded-md border border-border bg-bg px-3 py-2 text-sm font-medium text-fg"
        >
          {m.imagemSelecionadaModerada}
        </p>
      )}

      {/* #226 (ADR-0022 dec.3): o Curador BLOQUEOU a geração-de-imagem-por-IA deste usuário (abuso
          confirmado) ⇒ nota clara (role=status) + esconde "Gerar com IA" abaixo. O upload SEGUE. */}
      {imageGenBlocked && (
        <p
          role="status"
          className="max-w-[60ch] rounded-md border border-border bg-bg px-3 py-2 text-sm font-medium text-fg"
        >
          {m.imagemGerarBloqueadaNota}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {/* #222: "Gerar com IA" abre o MODAL de preview (#207: ação primária, antes do upload).
            #134: escondido quando a geração está desligada na config do admin (`aiGenEnabled=false`).
            #226: também escondido quando o Curador bloqueou a geração-por-IA deste usuário (a nota
            acima explica). O upload SEGUE — a restrição é só sobre a geração-por-IA. */}
        {aiGenEnabled && !imageGenBlocked && (
          <Button id={GERAR_ID} type="button" variant="secondary" size="sm" onClick={onOpenModal} disabled={busy}>
            {m.imagemGerar}
          </Button>
        )}
        <Button
          asChild
          variant="secondary"
          className={busy ? 'cursor-not-allowed opacity-70 pointer-events-none' : 'cursor-pointer'}
        >
          <label>
            {busy ? m.imagemEnviando : hasImage ? m.imagemTrocar : m.imagemAdicionar}
            <input
              id={ARQUIVO_ID}
              ref={fileRef}
              type="file"
              accept={ACCEPT}
              onChange={onPick}
              disabled={busy}
              className="sr-only"
            />
          </label>
        </Button>
        {hasImage && (
          <Button type="button" variant="secondary" size="sm" onClick={onRemove} disabled={busy}>
            {m.imagemRemover}
          </Button>
        )}
      </div>

      {/* #222/#265: GALERIA re-selecionável (uploads + geradas) — MESMO componente do modal
          (fonte única). Na página é o bloco do dono; no modal é o estado de repouso. Escondida
          enquanto o modal está aberto (gate `!modalOpen`) pra não duplicar no DOM — o modal já
          mostra a galeria por cima; assim só existe UMA cópia montada por vez. */}
      {!modalOpen && (
        <RecipeImageGallery
          gallery={gallery}
          busy={busy}
          onSelect={onSelect}
          onDelete={onDelete}
          onEditFrom={onEditFrom}
          error={galleryError}
        />
      )}

      <div aria-live="polite" className="text-sm">
        {error === 'tipo' && (
          <p role="alert" className="font-medium text-fg">
            {m.imagemTipoInvalido}
          </p>
        )}
        {error === 'grande' && (
          <p role="alert" className="font-medium text-fg">
            {m.imagemGrande}
          </p>
        )}
        {error === 'falha' && (
          <p role="alert" className="font-medium text-fg">
            {m.imagemErro}
          </p>
        )}
        {/* #222/#265: os erros de seleção/deleção da galeria ficam co-locados no RecipeImageGallery
            (aparecem na página E no modal). Os erros da geração (falha/limite/desabilitada/bloqueada)
            são surfados DENTRO do modal — não duplicamos aqui (evita mensagem em dobro). */}
      </div>

      {/* #222: MODAL de PREVIEW da geração (Sheet center, precedente recipe-edit-modal). */}
      <Sheet open={modalOpen} onOpenChange={onModalOpenChange}>
        <SheetContent
          side="center"
          closeLabel={m.imagemFechar}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            // Fechar durante uma geração deixa os botões travados: aí o destino é o título da seção.
            const target = [openerId.current, GERAR_ID, ARQUIVO_ID, TITULO_ID]
              .map((id) => document.getElementById(id))
              .find((el) => el != null && !el.matches(':disabled'))
            target?.focus()
          }}
        >
          <SheetHeader>
            <SheetTitle>{m.imagemPreviewTitulo}</SheetTitle>
            <SheetDescription>{m.imagemPreviewDescricao}</SheetDescription>
          </SheetHeader>

          <div className="flex flex-col items-center gap-3">
            {/* #285: banner do MODO EDIÇÃO (image-to-image). "Cancelar edição" volta à geração do zero. */}
            {editBaseId && (
              <div
                role="status"
                className="flex w-full items-center justify-between gap-2 rounded-md border border-border bg-bg px-3 py-2 text-sm"
              >
                <span className="font-medium text-fg">{m.imagemEditandoDesta}</span>
                <FocusSafeButton
                  type="button"
                  onClick={() => {
                    rescueFocus(REFINAR_ID) // não o "Gerar": um segundo Enter gastaria uma geração
                    setEditBaseId(null)
                  }}
                  disabled={busy}
                  className="inline-flex min-h-6 min-w-6 items-center text-muted underline hover:text-fg disabled:opacity-50"
                >
                  {m.imagemCancelarEdicao}
                </FocusSafeButton>
              </div>
            )}
            {preview ? (
              <div className="flex flex-col items-center gap-1">
                {/* eslint-disable-next-line @next/next/no-img-element -- preview de blob público */}
                <img src={preview.url} alt={m.imagemPreviewTitulo} className="max-h-80 w-auto rounded-md border border-border" />
                {/* #285: selo do preview — "Editada com IA" se veio de uma base, senão "Gerada por IA". */}
                <span className="text-xs text-muted">
                  {/* ADR-0044: com o cenário que o servidor usou nesta imagem (o do diretor, as regras ou o escolhido). */}
                  {cenaUsada
                    ? m.imagemSeloComCenario
                        .replace('{selo}', preview.editedFromId ? m.imagemSeloIaEditada : m.imagemSeloIa)
                        .replace('{cenario}', cenarioLabel[cenaUsada])
                    : preview.editedFromId
                      ? m.imagemSeloIaEditada
                      : m.imagemSeloIa}
                </span>
              </div>
            ) : generating ? (
              <p className="py-8 text-sm text-muted">{m.imagemGerando}</p>
            ) : (
              // #265: estado de REPOUSO — a galeria (mesmo componente da página). Abrir o modal NÃO
              // gera; a geração só ocorre no clique de "Gerar" abaixo. Galeria vazia ⇒ empty-state.
              <div className="w-full">
                <RecipeImageGallery
                  gallery={gallery}
                  busy={busy}
                  onSelect={onSelect}
                  onDelete={onDelete}
                  onEditFrom={onEditFrom}
                  error={galleryError}
                />
              </div>
            )}

            <div aria-live="polite" className="text-sm">
              {genError === 'limite' && (
                <p role="alert" className="font-medium text-fg">
                  {m.imagemLimite.replace('{tempo}', countdown)}
                </p>
              )}
              {/* Fase 2 de billing (flag-off): upsell ESTÁTICO junto do countdown, só pro `free`. */}
              {genError === 'limite' && isFreePlanViewer && (
                <div className="mt-2">
                  <QuotaUpsellCard />
                </div>
              )}
              {genError === 'desabilitada' && (
                <p role="alert" className="font-medium text-fg">
                  {m.imagemGerarDesabilitada}
                </p>
              )}
              {/* #226: o Curador bloqueou a geração-por-IA deste usuário (defesa-em-profundidade — o
                  botão já é escondido, mas o servidor é a verdade; cobre a corrida de bloquear no meio). */}
              {genError === 'bloqueada' && (
                <p role="alert" className="font-medium text-fg">
                  {m.imagemGerarBloqueada}
                </p>
              )}
              {genError === 'falha' && (
                <p role="alert" className="font-medium text-fg">
                  {m.imagemGerarErro}
                </p>
              )}
            </div>

            {/* #223: refino ancorado — disclosure (chevron ⌄/⌃, `aria-expanded`) que revela o prompt-base
                read-only + um campo de refino livre. O base NUNCA é editável/postado: o cliente envia só o
                refino; o servidor re-deriva e re-compõe o base (template estruturado, #214). Fica numa
                caixa da largura do modal, cabeçalho clicável em cima e o conteúdo dentro dela. */}
            <div className="w-full rounded-md border border-border">
              <button
                id={REFINAR_ID}
                type="button"
                onClick={() => setShowRefino((v) => !v)}
                aria-expanded={showRefino}
                aria-controls="imagem-refino"
                className="flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-sm font-medium text-fg hover:bg-brand/10"
              >
                {m.imagemRefinar}
                {showRefino ? (
                  <ChevronUpIcon aria-hidden className="size-4 shrink-0 text-muted" />
                ) : (
                  <ChevronDownIcon aria-hidden className="size-4 shrink-0 text-muted" />
                )}
              </button>
              {/* Sempre no DOM (o `aria-controls` aponta pra ele); `hidden` quando fechado. */}
              <div
                id="imagem-refino"
                hidden={!showRefino}
                className="flex flex-col gap-2 border-t border-border px-3 py-3 text-sm"
              >
                {basePrompt && (
                  <div className="flex flex-col gap-1">
                    <span className="font-medium text-muted">{m.imagemPromptBase}</span>
                    {/* Base READ-ONLY: <p> simples (não <output>) — evita role=status/aria-live
                        fazer o leitor de tela anunciar o prompt inteiro ao revelar (a11y, #223).
                        Não é campo editável e nunca é postado: o cliente só envia o refino. */}
                    <p className="block whitespace-pre-wrap rounded-md border border-border bg-bg px-3 py-2 text-muted">
                      {basePrompt}
                    </p>
                  </div>
                )}
                <label className="flex flex-col gap-1">
                  <span className="font-medium text-fg">{m.imagemPromptRotulo}</span>
                  <textarea
                    value={refino}
                    onChange={(e) => setRefino(e.target.value)}
                    maxLength={IMAGE_PROMPT_OVERRIDE_MAX}
                    rows={2}
                    placeholder={editBaseId ? m.imagemEdicaoPlaceholder : m.imagemPromptPlaceholder}
                    disabled={busy}
                    className="rounded-md border border-border bg-bg px-3 py-2 text-fg"
                  />
                </label>
              </div>
            </div>

            {/* #265: rodapé condicional ao preview. Em REPOUSO (sem preview) só há o CTA primário
                "Gerar" — a geração é explícita. Com preview: "Usar esta" + "Gerar outra" (como antes).
                ADR-0044: o cenário mora no próprio botão de gerar (botão dividido): clicar no texto gera,
                a seta abre a lista de cenários, e o escolhido aparece no rótulo ("Gerar · Bistrô"). Na
                edição não há seta: a cena vem da imagem-base. */}
            <div className="flex flex-wrap items-center justify-center gap-3">
              {preview && (
                <Button type="button" size="sm" onClick={onUseThis} disabled={busy}>
                  {m.imagemUsarEsta}
                </Button>
              )}
              {/* #285: no modo edição, "Gerar" exige a instrução de edição (refino não-vazio). */}
              <GenerateSplitButton
                label={generating ? m.imagemGerando : preview ? m.imagemGerarOutra : m.imagemGerarAgora}
                variant={preview ? 'secondary' : 'default'}
                onGenerate={onGenerate}
                disabled={busy || (!!editBaseId && !refino.trim())}
                cena={editBaseId ? null : cena}
                onCenaChange={setCena}
              />
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </section>
  )
}

/**
 * ADR-0044: o botão de gerar com o cenário embutido (botão dividido). A parte do texto gera; a seta ao
 * lado, colada e com o mesmo estilo, abre a lista de cenários (`role=menuitemradio`, setas e Escape
 * do Radix). Escolher troca o rótulo ("Gerar · Bistrô"); "Automático" volta ao rótulo simples e deixa o
 * diretor de arte decidir pela receita. `cena === null` ⇒ edição de imagem: sem seta (a cena vem da
 * imagem-base). O menu fica MODAL (o padrão do Radix), mesmo dentro do modal de imagem: com `modal={false}`
 * o scroll-lock do Dialog engoliria a rolagem do menu (portal fora dele) numa tela baixa.
 */
function GenerateSplitButton({
  label,
  variant,
  onGenerate,
  disabled,
  cena,
  onCenaChange,
}: {
  label: string
  variant: 'default' | 'secondary'
  onGenerate: () => void
  disabled: boolean
  cena: ImageSceneRegistro | '' | null
  onCenaChange: (cena: ImageSceneRegistro | '') => void
}) {
  const { messages } = useLocale()
  const m = messages.detalhe
  const cenarioLabel = messages.cenarioLabel
  if (cena === null) {
    return (
      <Button
        type="button"
        size="sm"
        variant={variant}
        onClick={onGenerate}
        disabled={disabled}
        className="pointer-coarse:min-h-11"
      >
        {label}
      </Button>
    )
  }
  const atual = cena ? cenarioLabel[cena] : m.imagemCenarioAutomatico
  return (
    <div className="inline-flex max-w-full min-w-0">
      <Button
        type="button"
        size="sm"
        variant={variant}
        onClick={onGenerate}
        disabled={disabled}
        className="min-w-0 rounded-r-none pointer-coarse:min-h-11"
      >
        {/* Rótulo longo ("Gerar outra · Rústico e tradicional") corta com reticências num celular estreito. */}
        <span className="truncate">
          {cena ? m.imagemGerarNoCenario.replace('{acao}', label).replace('{cenario}', cenarioLabel[cena]) : label}
        </span>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="sm"
            variant={variant}
            disabled={disabled}
            aria-label={m.imagemCenarioEscolher.replace('{cenario}', atual)}
            className={cn(
              'rounded-l-none px-2 pointer-coarse:min-h-11',
              variant === 'default' ? 'border-l border-primary-foreground/30' : '-ml-px',
            )}
          >
            <ChevronDownIcon aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>{m.imagemCenarioRotulo}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={cena}
            onValueChange={(v) => onCenaChange(isImageSceneRegistro(v) ? v : '')}
          >
            <DropdownMenuRadioItem value="">{m.imagemCenarioAutomatico}</DropdownMenuRadioItem>
            <DropdownMenuSeparator />
            {IMAGE_SCENE_REGISTROS.map((r) => (
              <DropdownMenuRadioItem key={r} value={r}>
                {cenarioLabel[r]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

/**
 * #222/#265: galeria re-selecionável (uploads + geradas) — apresentacional, fonte ÚNICA. Renderizada
 * na PÁGINA (bloco do dono) OU dentro do modal de geração (estado de repouso): o chamador esconde a
 * cópia da página enquanto o modal está aberto (`!modalOpen`), então só UMA existe no DOM por vez —
 * sem aria-live/thumbnails duplicados. Clicar SELECIONA; apagar APAGA. A face em uso e as
 * imagens moderadas (#133/#225) ficam desabilitadas por afordância (o servidor é a verdade). O slot de
 * erro (falha/in_use/moderada) é co-locado aqui pra aparecer em ambos os contextos.
 */
function RecipeImageGallery({
  gallery,
  busy,
  onSelect,
  onDelete,
  onEditFrom,
  error,
}: {
  gallery: ReadonlyArray<GalleryImage>
  busy: boolean
  onSelect: (imageId: string) => void
  onDelete: (imageId: string) => void
  /** #285: "Editar a partir desta" (image-to-image) — entra no modo edição com esta imagem-base. */
  onEditFrom: (imageId: string) => void
  error: null | 'falha' | 'emUso' | 'moderada'
}) {
  const { messages } = useLocale()
  const m = messages.detalhe
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-medium text-muted">{m.imagemGaleria}</h3>
      {gallery.length === 0 ? (
        <p className="text-sm text-muted">{m.imagemGaleriaVazia}</p>
      ) : (
        <ul className="flex flex-wrap gap-3">
          {gallery.map((img) => (
            <li key={img.id} className="flex flex-col items-stretch gap-1">
              <FocusSafeButton
                type="button"
                onClick={() => onSelect(img.id)}
                // #225: imagem moderada (#133) não vira face pública ⇒ select desabilitado por afordância
                // (o servidor reimpõe — 409 imagem_moderada).
                disabled={busy || img.selected || img.moderated}
                aria-pressed={img.selected}
                className={`relative overflow-hidden rounded-md border ${img.selected ? 'border-brand-ink ring-2 ring-brand-ink' : 'border-border'} ${busy ? 'opacity-70' : ''} ${img.moderated ? 'opacity-60' : ''}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- thumbnail de blob público; sem otimização */}
                <img
                  // Achado I (0077): a miniatura baixa o derivado de ~400 px. `img.url` segue sendo o
                  // original (o preview e o "Editar a partir desta" do servidor leem o original).
                  {...imageSrcSetProps(img.srcSet, 'galleryThumb')}
                  src={img.url}
                  alt={m.imagemTitulo}
                  className="size-20 object-cover"
                />
                {/* #285: selo distinto — "editada com IA" quando é variante de outra imagem (editedFromId),
                    senão "gerada por IA". Toda imagem editada é ai_generated, então a condição cobre ambas. */}
                {img.aiGenerated && (
                  <span className="absolute bottom-0 left-0 right-0 bg-fg/60 px-1 py-0.5 text-[10px] text-bg">
                    {img.editedFromId ? m.imagemSeloIaEditada : m.imagemSeloIa}
                  </span>
                )}
                {/* #225: marcador "removida" — distinto do selo de IA (topo, tom de alerta). */}
                {img.moderated && (
                  <span className="absolute left-0 right-0 top-0 bg-fg/70 px-1 py-0.5 text-[10px] text-bg">
                    {m.imagemRemovida}
                  </span>
                )}
              </FocusSafeButton>
              <div className="flex items-center justify-between gap-1 text-xs">
                {img.moderated ? (
                  <span className="font-medium text-muted">{m.imagemRemovida}</span>
                ) : img.selected ? (
                  <span className="font-medium text-fg">{m.imagemSelecionada}</span>
                ) : (
                  <span className="text-muted">{m.imagemSelecionar}</span>
                )}
                {/* A face em uso não pode ser apagada (in_use); desabilita por afordância. */}
                <FocusSafeButton
                  type="button"
                  onClick={() => onDelete(img.id)}
                  disabled={busy || img.selected}
                  className="inline-flex min-h-6 min-w-6 items-center text-muted underline hover:text-fg disabled:no-underline disabled:opacity-50"
                >
                  {m.imagemApagar}
                </FocusSafeButton>
              </div>
              {/* #285: "Editar a partir desta" (image-to-image). Habilitado mesmo na MODERADA (pode ser
                  fonte — ADR-0022 dec.4; a variante re-entra na revisão). Só `busy` desabilita. */}
              <FocusSafeButton
                type="button"
                id={editarId(img.id)}
                onClick={() => onEditFrom(img.id)}
                disabled={busy}
                className="inline-flex min-h-6 items-center text-left text-xs text-muted underline hover:text-fg disabled:no-underline disabled:opacity-50"
              >
                {m.imagemEditarDesta}
              </FocusSafeButton>
            </li>
          ))}
        </ul>
      )}
      <div aria-live="polite" className="text-sm">
        {error === 'falha' && (
          <p role="alert" className="font-medium text-fg">
            {m.imagemErro}
          </p>
        )}
        {error === 'emUso' && (
          <p role="alert" className="font-medium text-fg">
            {m.imagemApagarEmUso}
          </p>
        )}
        {/* #225: 409 imagem_moderada — tentar selecionar uma imagem moderada como capa. */}
        {error === 'moderada' && (
          <p role="alert" className="font-medium text-fg">
            {m.imagemModeradaNaoSelecionavel}
          </p>
        )}
      </div>
    </div>
  )
}
