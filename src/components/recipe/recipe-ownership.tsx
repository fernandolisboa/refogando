'use client'

/**
 * Posse da receita para quem está vendo (#bug "dono não gerencia a própria receita pública").
 *
 * O detalhe tem DOIS caminhos de leitura (ADR-0020): o PÚBLICO/cacheável (por slug) lê ANÔNIMO (sem
 * cookie) ⇒ `canManage` AUSENTE; e o do DONO/dinâmico (cookie) ⇒ `canManage:true` + campos owner-gated.
 * Toda receita PÚBLICA usa o caminho público (o slug é canônico), então a posse do DONO que abre a própria
 * receita pública é resolvida NO CLIENTE: `useSession` + fetch `no-store` + confiar no `canManage` do
 * SERVIDOR (nunca re-derivar posse no cliente).
 *
 * Mora num contexto porque duas partes distantes da página dependem da resposta: o "Editar" no topo
 * (`RecipeOwnerEditButton`) e a área de gestão no fim (`RecipeManagementArea`). Uma busca só para as duas.
 *
 * Resolução no caminho público:
 *  - 'idle'      → ainda buscando (ou nem começou).
 *  - 'owner'     → o servidor confirmou `canManage` (view do dono em `ownerView`).
 *  - 'not-owner' → resposta DEFINITIVA de não-posse (200 sem canManage = pública de outro; 404 = privada
 *                  de outro / inexistente).
 *  - 'error'     → INDETERMINADO (5xx/401/rede/JSON inválido).
 *
 * A view do dono é buscada de novo quando a página relê a receita (`router.refresh()` depois de salvar:
 * a prop `view` muda). Um erro nessa releitura mantém a view que já se tinha; um 404 ou um 200 sem
 * `canManage` derrubam a posse.
 *
 * `stale`: a view do dono é anterior ao último salvar ou à última releitura. Enquanto for, o "Editar" fica
 * desligado, senão o form abriria com o conteúdo de antes e um novo salvar desfaria o anterior.
 *
 * Monte com `key` de id E locale: o estado não pode passar de uma receita (ou idioma) para outra.
 */
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useSession } from '@/lib/auth-client'
import type { RecipeView } from '@/domain/recipe-read'
import { RecipeEditModal } from './recipe-edit-modal'
import { takeOwnerEditFocus } from './owner-edit-focus'
import { Button } from '@/components/ui/button'
import { Pencil } from 'lucide-react'
import { useLocale } from '@/i18n/provider'

type Resolution = 'idle' | 'owner' | 'not-owner' | 'error'

type Ownership = {
  /** A view com `canManage` (do servidor no caminho do dono; buscada no público). `null` = não é dono (ou não se sabe). */
  ownerView: RecipeView | null
  /** `ownerView` está velha: não abrir o form com ela. */
  stale: boolean
  /** O form do dono salvou: a view atual passa a ser velha até a próxima chegar. */
  markSaved: () => void
  resolution: Resolution
  sessionSettled: boolean
  loggedIn: boolean
  /** O servidor já entregou a view do dono (caminho dinâmico). */
  serverManaged: boolean
  /** #610: quem não é dono mas é o dono da BASE desta derivada. */
  creditoDoAutor: RecipeView['creditoDoAutor']
  setCreditoDoAutor: (value: RecipeView['creditoDoAutor']) => void
}

const Ctx = createContext<Ownership | null>(null)

export function RecipeOwnershipProvider({
  view,
  locale,
  children,
}: {
  view: RecipeView
  locale: string
  children: ReactNode
}) {
  const session = useSession()
  const serverManaged = view.canManage ?? false
  const sessionSettled = !session.isPending
  const loggedIn = sessionSettled && !session.error && !!session.data

  // `from` = a prop `view` para a qual esta view do dono foi buscada.
  const [fetched, setFetched] = useState<{ owner: RecipeView; from: RecipeView } | null>(null)
  const [saved, setSaved] = useState<RecipeView | null>(null)
  const [creditoDoAutor, setCreditoDoAutor] = useState<RecipeView['creditoDoAutor']>(undefined)
  const [resolution, setResolution] = useState<Resolution>('idle')

  // A view do dono que o servidor entregou fica guardada: ao publicar, a releitura passa para o caminho
  // público e o "Editar" (com o foco) não pode sumir enquanto a busca do cliente não volta.
  if (serverManaged && fetched?.from !== view) {
    setFetched({ owner: view, from: view })
    setResolution('owner')
  }

  useEffect(() => {
    // Caminho do dono (o server já sabe) ou anônimo (nunca é dono) ⇒ não busca.
    if (serverManaged || !loggedIn) return
    let cancelled = false
    const indeterminate = () => {
      setCreditoDoAutor(undefined)
      // Releitura que falhou não tira do dono o que ele já tinha.
      setResolution((current) => (current === 'owner' ? 'owner' : 'error'))
    }
    const notOwner = (credito: RecipeView['creditoDoAutor']) => {
      setFetched(null)
      setCreditoDoAutor(credito)
      setResolution('not-owner')
    }
    fetch(`/api/recipes/${view.id}?locale=${encodeURIComponent(locale)}`, { cache: 'no-store' })
      .then(async (res) => {
        if (cancelled) return
        if (res.ok) {
          const v = (await res.json()) as RecipeView
          if (cancelled) return
          // SÓ confia no `canManage` do SERVIDOR (posse imposta pela sessão).
          if (v?.canManage) {
            setCreditoDoAutor(undefined)
            setFetched({ owner: v, from: view })
            setResolution('owner')
          } else {
            notOwner(v?.creditoDoAutor) // pública de outro: 200 sem canManage.
          }
        } else if (res.status === 404) {
          notOwner(undefined) // 404 leak-safe: privada de outro / inexistente (#610: saiu do ar).
        } else {
          indeterminate() // 5xx/401/etc.
        }
      })
      .catch(() => {
        if (!cancelled) indeterminate() // rede caiu / JSON inválido.
      })
    return () => {
      cancelled = true
    }
  }, [serverManaged, loggedIn, view, locale])

  // DONO já resolvido = STICKY: um blip transitório da sessão não o joga de volta pro convite "Entrar".
  const ownerView = serverManaged ? view : resolution === 'owner' ? (fetched?.owner ?? null) : null
  const source = serverManaged ? view : (fetched?.from ?? null)
  const stale = ownerView != null && (source !== view || source === saved)

  return (
    <Ctx.Provider
      value={{
        ownerView,
        stale,
        markSaved: () => setSaved(source),
        resolution,
        sessionSettled,
        loggedIn,
        serverManaged,
        creditoDoAutor,
        setCreditoDoAutor,
      }}
    >
      {children}
    </Ctx.Provider>
  )
}

export function useRecipeOwnership(): Ownership {
  const ctx = useContext(Ctx)
  if (ctx == null) throw new Error('useRecipeOwnership fora do RecipeOwnershipProvider')
  return ctx
}

/** "Editar" do dono no topo da página, ao lado das ações da receita. Só o ícone no celular. */
export function RecipeOwnerEditButton() {
  const { messages } = useLocale()
  const { ownerView, stale, markSaved } = useRecipeOwnership()
  const button = useRef<HTMLButtonElement>(null)
  const shown = ownerView != null
  useEffect(() => takeOwnerEditFocus(button.current), [shown])
  if (ownerView == null) return null
  const label = messages.minhasCriacoes.editar
  return (
    <RecipeEditModal
      view={ownerView}
      onSaved={markSaved}
      trigger={
        // `aria-disabled`, não `disabled`: um botão desabilitado não recebe o foco de volta quando o modal fecha.
        <Button
          ref={button}
          type="button"
          variant="outline"
          className="max-sm:size-9 pointer-coarse:min-h-9 max-sm:px-0 aria-disabled:opacity-50"
          title={label}
          aria-disabled={stale || undefined}
          onClick={(e) => {
            if (stale) e.preventDefault()
          }}
        >
          <Pencil aria-hidden />
          <span className="max-sm:sr-only">{label}</span>
        </Button>
      }
    />
  )
}
