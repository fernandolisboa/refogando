'use client'
/**
 * Drawer "Nova receita" (#191, ADR-0021) — a criação por IA deixa a tela /create lotada e migra
 * para um DRAWER da direita (sobre a primitiva `Sheet`/Radix Dialog), aberto pelo botão "Criar"
 * do nav (por cima da tela atual, sem navegar) e pelo shell `/create` (semeado por deep-links).
 *
 * Esta FATIA entrega: o método-picker (3 cards) + o caminho **Prompt aberto** (`free_text`)
 * ponta-a-ponta, reusando `CreateStructuredExperience` (forçada em `free_text`, toggle interno
 * oculto). Os outros dois caminhos (Estruturado / Conversa) ficam como placeholders "em breve"
 * até as fatias #2/#3 — mas a SEMEADURA por `?q`/`?resume`/`?mode=conversa` já roteia certo.
 *
 * SEAM de heading/foco (F1 CANCELADO): o `<h1>` do nome da Receita e o `headingRef`/foco-ao-gerar
 * continuam DENTRO de `CreateStructuredExperience` — NÃO sobem para este shell. O `SheetTitle`
 * (Radix `Dialog.Title`) dá o NOME ACESSÍVEL do diálogo: é `<h2>`, e só na `/create` sem Receita na tela
 * vira o `<h1>` (`titleAsHeading`, handoff 110). O Radix foca o painel ao abrir; o `useEffect` do componente interno move o
 * foco para o `<h1>` da Receita na transição "gerou".
 *
 * Reabrir o drawer RESETA o wizard (paridade com o protótipo) via `key` no conteúdo interno —
 * assim trocar de método/gerar/voltar ao picker é estado local, sem vazar entre aberturas.
 *
 * NAVEGAR FECHA A GAVETA (handoff 74): "Ver receita", "Ver cardápio", o autor, "Entrar" e o
 * voltar/avançar do navegador levam a outra página, e o header (onde a gaveta mora) persiste entre
 * rotas. Sem fechar, a página nova carregava por trás do painel e do fundo borrado. Ver
 * `useFecharAoNavegar`.
 *
 * TEXTO DIGITADO NÃO SE PERDE SEM PERGUNTA (ADR-0067): com texto no caminho ativo, Escape, X, clique fora,
 * `‹` de volta ao picker, link da gaveta, troca de rota e o voltar do navegador pedem confirmação
 * (`useDiscardGuard`). Sem texto, fecham como sempre.
 *
 * RECEITA PRONTA NÃO SOME COM UM CLIQUE FORA (ADR-0067, adendo 2026-12-31): quem pede uma receita e volta
 * depois clica em qualquer lugar da tela. Durante a geração esse clique já não fechava; com o resultado na
 * tela também não fecha. Fechar é o X, o Escape ou sair por um link; o cabeçalho (com o X) não rola com o
 * conteúdo. E, ao reabrir, o picker oferece a última Receita gerada, até ela ser aberta por aqui.
 */
import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { useLocale } from '@/i18n/provider'
import { useAccountView } from '@/lib/use-account-view'
import { AccountCheckNotice } from '@/components/account-check-notice'
import { useDiscardGuard } from '@/components/discard-guard'
import Link from '@/components/locale-link'
import type { ReportedRecipe, ReportedResult } from '@/hooks/use-report-result'
import { VisitorInvite } from './visitor-invite'
import { splitLocalePrefix } from '@/i18n/locale-path'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { CreateStructuredExperience } from './create-structured-experience'
import { CreateStructuredWizard } from './create-structured-wizard'
import { CreateConversaExperience } from './create-conversa-experience'

/** Caminho escolhido no método-picker. `null` = ainda no picker. */
type Method = null | 'estruturado' | 'prompt' | 'conversa'

export function CreateDrawer({
  open,
  onOpenChange,
  // Semeadura por deep-link (ADR-0021, dec. 2). Lidos pelo shell `/create` a partir da URL;
  // o nav passa-os ausentes (abre limpo no método-picker).
  //  - `initialQ` (#166): termo da ponte "gerar com IA" da Busca → entra no Prompt aberto já
  //    preenchido (o usuário ainda aciona "Gerar receita"; a Busca nunca gera).
  //  - `resumeSessionId`/`conversaHint`: retomada de Conversa → roteia pro caminho Conversa
  //    (placeholder nesta fatia, mas a semeadura NÃO pode quebrar).
  initialQ,
  resumeSessionId,
  conversaHint = false,
  // Na `/create` a gaveta é a página: o título dela é o `<h1>` (enquanto não há Receita, que traz o seu).
  titleAsHeading = false,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialQ?: string
  resumeSessionId?: string
  conversaHint?: boolean
  titleAsHeading?: boolean
}) {
  const { messages } = useLocale()
  const d = messages.criarDrawer

  // #191 (ADR-0021, dec. 5): o drawer é "aberto e bloqueante" enquanto uma geração está EM VOO.
  // Fechar no meio (ESC/scrim/X) desmontaria `CreateStructuredExperience` e ORFANARIA o
  // `POST /api/generations` (o servidor conclui, cria a Receita e consome cap, mas o usuário não
  // vê). Não há cancel/abort hoje — a geração é bounded por `maxDuration=60`; mantemos o painel
  // aberto até resolver. O inner sinaliza o loading via `onLoadingChange`; aqui interceptamos
  // ESC / pointer-down-outside / o `onOpenChange` do X e bloqueamos o dismiss enquanto `generating`.
  const [generating, setGenerating] = useState(false)

  // #193: o wizard estruturado registra um handler de "voltar" STEP-AWARE (passo>0 volta um
  // passo; passo 0 volta ao método-picker) e o stepper a renderizar no header. O `‹` do header
  // delega ao handler quando há um; senão volta ao picker. `null` = sem wizard ativo.
  const [wizardBack, setWizardBack] = useState<(() => void) | null>(null)
  const [stepNode, setStepNode] = useState<ReactNode>(null)

  // ADR-0067: o caminho ativo conta se há texto digitado e se há uma Receita na tela.
  const [dirty, setDirty] = useState(false)
  // O resultado na tela (a Receita, a escolha entre as duas variações ou "criada, mas não carregou").
  const [result, setResult] = useState<ReportedResult | null>(null)
  const recipeShown = result?.recipe != null
  // Sobrevive ao fechar: é por aqui que se volta a uma Receita que saiu da tela sem ser aberta.
  const [lastRecipe, setLastRecipe] = useState<(ReportedRecipe & { opened?: boolean }) | null>(null)
  const handleResultChange = useCallback((next: ReportedResult | null) => {
    setResult(next)
    // Resultado novo sem Receita para mostrar apaga o atalho: ele diria "última" de uma anterior.
    if (next) setLastRecipe(next.recipe)
  }, [])
  const accountView = useAccountView().view
  const isVisitor = accountView === 'out'
  const pathname = usePathname()

  // Todo caminho que descartaria texto passa por aqui; durante a geração, nada fecha.
  const guard = useDiscardGuard({
    dirty: open && dirty,
    busy: open && generating,
    onDiscard: () => onOpenChange(false),
  })
  const fechar = () => guard.request(() => onOpenChange(false))

  // O X (`SheetClose`), o Escape e o clique fora chegam aqui — abrir sempre passa.
  const handleOpenChange = (next: boolean) => {
    if (next) onOpenChange(true)
    else fechar()
  }

  const fecharSeLinkParaEstaPagina = useFecharAoNavegar(open, generating, onOpenChange, fechar)

  // Link da gaveta com texto digitado (fase de CAPTURA, antes do `Link` navegar): pergunta primeiro e,
  // confirmado, repete o clique.
  const linkConfirmado = useRef(false)
  function protegerTexto(e: MouseEvent) {
    if (!dirty || linkConfirmado.current) return
    const link = linkDeSaida(e)
    if (!link) return
    e.preventDefault()
    e.stopPropagation()
    guard.request(() => {
      linkConfirmado.current = true
      link.click()
      linkConfirmado.current = false
      onOpenChange(false)
    })
  }

  // Quem seguiu o link para a Receita não precisa mais do atalho: ele sai na próxima abertura (e não agora,
  // para o cartão não sumir enquanto a página carrega).
  function marcarReceitaAberta(e: MouseEvent) {
    const link = linkDeSaida(e)
    if (link && link.pathname === lastRecipe?.href) setLastRecipe({ ...lastRecipe, opened: true })
  }

  // Método escolhido. Reaberturas re-semeiam o método inicial a partir dos deep-links.
  const seededMethod = (): Method => {
    if (initialQ && initialQ.trim() !== '') return 'prompt'
    if (resumeSessionId || conversaHint) return 'conversa'
    return null
  }
  const [method, setMethod] = useState<Method>(seededMethod)
  // Reabrir o drawer reseta o wizard ao método semeado (paridade com openDrawer do protótipo) e
  // `nonce` força a remontagem do conteúdo interno (limpa o estado de CreateStructuredExperience).
  // Em vez de um effect (que dispararia o lint `set-state-in-effect`), seguimos o padrão React de
  // AJUSTAR estado DURANTE o render quando um valor-chave muda — aqui, a TRANSIÇÃO de `open` para
  // `true` (e a assinatura dos deep-links). `prevOpenSig` guarda o último (open + assinatura)
  // processado; quando o drawer passa a estar aberto com uma assinatura nova, re-semeamos.
  const [nonce, setNonce] = useState(0)
  const seedSig = open ? `open:${initialQ ?? ''}:${resumeSessionId ?? ''}:${conversaHint}` : 'closed'
  const [prevSeedSig, setPrevSeedSig] = useState(seedSig)
  if (seedSig !== prevSeedSig) {
    setPrevSeedSig(seedSig)
    if (open) {
      setMethod(seededMethod())
      setNonce((n) => n + 1)
      // Reabrir limpa o chrome do wizard (handler/stepper) — a remontagem o re-registra.
      setWizardBack(null)
      setStepNode(null)
      if (lastRecipe?.opened) setLastRecipe(null)
    }
  }

  // Voltar ao método-picker pelo header: zera o estado e o chrome do wizard (pergunta se há texto).
  function voltarParaPicker() {
    guard.request(() => {
      setMethod(null)
      setWizardBack(null)
      setStepNode(null)
    })
  }

  // O `‹` do header delega ao back STEP-AWARE do wizard quando ativo; senão volta ao picker.
  const handleHeaderBack = wizardBack ?? voltarParaPicker

  const headerTitle =
    method === null
      ? d.tituloPicker
      : method === 'prompt'
        ? d.tituloPrompt
        : method === 'estruturado'
          ? d.tituloEstruturado
          : d.tituloConversa

  const hasBack = method !== null
  const Titulo = titleAsHeading && !recipeShown ? 'h1' : 'h2'

  const methodCards: { key: Exclude<Method, null>; title: string; desc: string }[] = [
    { key: 'estruturado', title: d.metodoEstruturadoTitulo, desc: d.metodoEstruturadoDesc },
    { key: 'prompt', title: d.metodoPromptTitulo, desc: d.metodoPromptDesc },
    { key: 'conversa', title: d.metodoConversaTitulo, desc: d.metodoConversaDesc },
  ]

  return (
    <>
      <Sheet open={open} onOpenChange={handleOpenChange}>
        <SheetContent
          side="right"
          closeLabel={d.fechar}
          // Largura: no celular, tela cheia até os 384 px do `max-w-sm` da primitiva; no tablet, 672 px
          // (`sm:max-w-2xl`); do desktop para cima, 768 px (`lg:max-w-3xl`). Era 512 px (`sm:max-w-lg`)
          // até o handoff 82 e 448 px até o handoff 70.
          className="w-full gap-0 sm:max-w-2xl lg:max-w-3xl"
          onClickCapture={protegerTexto}
          onClick={(e) => {
            marcarReceitaAberta(e)
            fecharSeLinkParaEstaPagina(e)
          }}
          // Bloqueia o dismiss por ESC / clique fora enquanto a geração roda (ver `generating`).
          // O `preventDefault` impede o Radix de fechar; o painel segue "aberto e bloqueante".
          onEscapeKeyDown={(e) => {
            if (generating || vemDeDialogoPorCima(e.target)) e.preventDefault()
          }}
          // Com o resultado na tela, o clique fora continua sem fechar: seria a pessoa voltando à janela.
          onPointerDownOutside={(e) => {
            if (generating || result) e.preventDefault()
          }}
        >
          {/* Fora da área que rola: com o clique fora desligado, o X tem de estar sempre à vista. */}
          <SheetHeader className="-mx-6 flex shrink-0 flex-col gap-0 border-b border-border px-6 pb-4">
            <div className="flex flex-row items-start gap-3">
              {hasBack && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={d.voltar}
                  // #193 (ADR-0021 dec.5 "aberto e bloqueante"): o `‹` também trava enquanto a
                  // geração corre — clicar desmontaria o wizard/inner e ORFANARIA o
                  // POST /api/generations (igual ao ESC/scrim/X, já bloqueados via `generating`).
                  disabled={generating}
                  onClick={handleHeaderBack}
                  className="-ml-2 shrink-0"
                >
                  ‹
                </Button>
              )}
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-[0.64rem] font-semibold uppercase tracking-[0.16em] text-brand-ink">
                  {d.kicker}
                </span>
                <SheetTitle
                  asChild
                  className="font-display text-xl font-semibold tracking-tight text-fg"
                >
                  <Titulo>{headerTitle}</Titulo>
                </SheetTitle>
                <SheetDescription className="sr-only">{d.descricaoAcessivel}</SheetDescription>
              </div>
            </div>
            {/* Stepper do wizard estruturado (#193) — reportado pelo componente interno. */}
            {stepNode}
          </SheetHeader>

          {/* `relative`: os `sr-only` (absolutos) que recebem foco têm de rolar com este `div`. */}
          <div className="relative -mx-6 -mb-6 flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 pt-6 pb-6">
            {/* Método-picker (3 cards). Escolher um card troca o estado local — não navega. */}
            {method === null && (
              <div className="flex flex-col gap-4">
                <AccountCheckNotice />
                {isVisitor && (
                  <VisitorInvite message={messages.criar.precisaEntrar} returnTo={pathname ?? '/create'} />
                )}
                {methodCards.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => setMethod(c.key)}
                    className="flex items-center gap-4 rounded-lg border border-border bg-surface p-4 text-left shadow-sm transition-colors hover:border-brand/60 hover:bg-brand/5"
                  >
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="font-display text-base font-semibold tracking-tight text-fg">
                        {c.title}
                      </span>
                      <span className="text-sm text-muted">{c.desc}</span>
                    </span>
                    <span aria-hidden className="shrink-0 text-muted">
                      ›
                    </span>
                  </button>
                ))}
                {accountView === 'in' && lastRecipe && (
                  <Link
                    href={lastRecipe.href}
                    className="flex items-center gap-4 rounded-lg px-4 py-3 transition-colors hover:bg-brand/5"
                  >
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-sm text-muted">{d.ultimaReceita}</span>
                      <span className="font-display text-base font-semibold tracking-tight text-brand-ink">
                        {lastRecipe.name}
                      </span>
                    </span>
                    <span aria-hidden className="shrink-0 text-muted">
                      ›
                    </span>
                  </Link>
                )}
              </div>
            )}

            {/* Prompt aberto (free_text) — ponta-a-ponta. Reusa o cérebro de geração existente; o
                seam de heading/foco (h1 do nome da Receita ao gerar) mora DENTRO dele. `key` remonta
                a cada abertura/escolha de método (estado limpo). */}
            {method === 'prompt' && (
              <CreateStructuredExperience
                key={`prompt-${nonce}`}
                forceMode="free_text"
                hideModeToggle
                hideIntro
                initialFreeText={initialQ}
                onLoadingChange={setGenerating}
                onDirtyChange={setDirty}
                onResultChange={handleResultChange}
              />
            )}

            {/* Formulário estruturado (#193) — wizard de 3 passos que monta o Briefing e gera via o
                caminho `structured` (POST /api/generations). Reusa o motor de geração/result/cap/erro
                do spine (`useRecipeGeneration` + `GenerationResultRegion`); o `‹` do header delega ao
                back step-aware do wizard e o stepper sobe pro header. `key` remonta a cada abertura. */}
            {method === 'estruturado' && (
              <CreateStructuredWizard
                key={`estruturado-${nonce}`}
                onExit={voltarParaPicker}
                // `setState` com função-valor: embrulha (senão React trataria o handler como updater).
                // `null` zera o chrome (sem wizard ativo) → o `‹` volta ao método-picker.
                onBackHandlerChange={(h) => setWizardBack(h ? () => h : null)}
                onStepLabelChange={setStepNode}
                onLoadingChange={setGenerating}
                onDirtyChange={setDirty}
                onResultChange={handleResultChange}
              />
            )}
            {/* Conversa (#194) — chat multi-turno + "Destilar receita". REUSA o cérebro do Modo
                conversa (`useConversationChat`): stream NDJSON, destilação bloqueante, retomada (#15)
                e cap #167. Conversa IDLE NÃO tem `<h1>` (o `SheetTitle` é o `<h2>` do diálogo); o nome
                da Receita destilada vira o ÚNICO `<h1>`. `resumeSessionId` reidrata a retomada; `key`
                remonta a cada abertura/escolha de método (estado limpo). */}
            {method === 'conversa' && (
              <CreateConversaExperience
                key={`conversa-${nonce}`}
                resumeSessionId={resumeSessionId}
                onLoadingChange={setGenerating}
                onDirtyChange={setDirty}
                onResultChange={handleResultChange}
              />
            )}
          </div>
        </SheetContent>
      </Sheet>
      {guard.dialog}
    </>
  )
}

/**
 * Fecha a gaveta quando a pessoa sai da página por um link dela ou pelo voltar/avançar.
 *
 *  - TROCA DE ROTA: o `pathname` mudou com a gaveta aberta → fecha (`fechar`: com texto digitado, a
 *    gaveta fica aberta sobre a página nova e pergunta antes). O `usePathname` só muda quando
 *    a navegação (uma transição do App Router) é montada: na receita, que não tem `loading.tsx`
 *    desde o handoff 71, quando a página chega, então o painel some junto com a página antiga, sem
 *    mostrá-la de novo no meio do caminho; nas rotas de `(com-carregamento)`, quando o esqueleto
 *    aparece. Enquanto a geração está EM VOO, não fecha: desmontar o conteúdo orfanaria o
 *    `POST /api/generations` (ADR-0021 dec. 5, igual ao ESC/scrim/X).
 *  - LINK PARA A PRÓPRIA PÁGINA: o `pathname` não muda, então o efeito acima não dispara (ex.:
 *    "Ver cardápio" com a gaveta aberta sobre o próprio Cardápio). Um clique simples num link
 *    interno para o caminho da página atual fecha na hora. A `/create` fica de fora: lá os links
 *    da gaveta (`/create?mode=conversa`) a RE-SEMEIAM, não saem dela. Âncoras (`#…`), nova aba,
 *    download e cliques com modificador também ficam de fora. Aqui o caminho atual vem de
 *    `window.location` (o `usePathname` pode ser `null` fora do AppRouter; no clique, a URL do
 *    documento é a da página na tela).
 */
function useFecharAoNavegar(
  open: boolean,
  generating: boolean,
  onOpenChange: (open: boolean) => void,
  // O fechar que pergunta antes, se há texto (ADR-0067): a troca de rota não joga nada fora sozinha.
  fechar: () => void,
): (e: MouseEvent) => void {
  const pathname = usePathname()
  const lastPathnameRef = useRef(pathname)
  useEffect(() => {
    if (lastPathnameRef.current === pathname) return
    lastPathnameRef.current = pathname
    if (open && !generating) fechar()
  }, [pathname, open, generating, fechar])

  return (e) => {
    if (generating) return
    const link = linkDeSaida(e)
    if (!link) return
    const destino = new URL(link.href)
    const atual = splitLocalePrefix(window.location.pathname)
    if (atual.rest === '/create') return
    // Link sem locale (`/me/meal-plan`): o proxy o prefixa com o locale atual, então compara sem o
    // prefixo. Link COM locale compara inteiro: o de outro locale troca o `pathname` (o efeito fecha).
    const alvo = splitLocalePrefix(destino.pathname)
    const mesmaPagina =
      alvo.locale === null ? alvo.rest === atual.rest : destino.pathname === window.location.pathname
    if (!mesmaPagina) return
    onOpenChange(false)
  }
}

/**
 * O Escape veio de um diálogo aberto por cima da gaveta que não é do Radix (o Modo cozinha da Receita)? O
 * Radix ouve o Escape no `document`, antes dele, e fecharia a gaveta junto.
 */
function vemDeDialogoPorCima(target: EventTarget | null): boolean {
  const dialog = target instanceof Element ? target.closest('[role="dialog"]') : null
  return dialog != null && dialog.getAttribute('data-slot') !== 'sheet-content'
}

/**
 * O link interno que um clique simples vai seguir nesta aba; `null` para nova aba, download, clique com
 * modificador, âncora (`#…`) e outra origem (essa recarrega a página, e o `beforeunload` cobre).
 */
function linkDeSaida(e: MouseEvent): HTMLAnchorElement | null {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null
  const link = e.target instanceof Element ? e.target.closest('a[href]') : null
  if (!(link instanceof HTMLAnchorElement)) return null
  if ((link.target && link.target !== '_self') || link.hasAttribute('download')) return null
  // `link.href` já é absoluto; um href malformado volta cru e o `new URL` lança. (Sem
  // `URL.canParse`: falta no Safari 16 e no Chrome 111, que o browserslist do Next cobre.)
  let destino: URL
  try {
    destino = new URL(link.href)
  } catch {
    return null
  }
  return destino.origin === window.location.origin && destino.hash === '' ? link : null
}
