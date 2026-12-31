'use client'
/**
 * Caminho CONVERSA do drawer "Nova receita" (#194, ADR-0021). Torna FUNCIONAL o card que era
 * placeholder "em breve": um chat multi-turno que destila a conversa numa Receita. É a
 * contraparte enxuta da `ConversaFocusedView` (a vista focada de `/create`), enxugada para
 * caber no DRAWER.
 *
 * REUSO total do cérebro: o stream NDJSON, a destilação bloqueante, os estados (streaming/
 * distilling/result/error/dropped), a retomada (#15) e o cap #167 (429 nunca consome cap) vivem
 * em `useConversationChat` — NÃO reimplementamos nada disso. Aqui só montamos a JSX do drawer a
 * partir do "bag" do hook e reportamos o loading ao shell (`onLoadingChange`) para o drawer
 * travar o dismiss enquanto uma destilação está EM VOO (igual aos caminhos Prompt/Estruturado).
 *
 * MODELO de destilação (espelha a `ConversaFocusedView`): a Receita aparece como TERMINAL de
 * CADA turno de sucesso — o servidor decide o desfecho `recipe` ao FIM do turno (a UI só anexa
 * a fala do Usuário e posta; `handleTerminal` commita a Receita). NÃO há botão autônomo de
 * "destilar" no caminho feliz: `redestilar` só é legítimo nos estados `error`/`dropped`, onde o
 * transcript local TERMINA em 'user' (a fala do Assistente do turno falho não foi commitada).
 * Após um turno de SUCESSO o transcript termina em 'assistant' e re-POSTá-lo daria 400 no
 * servidor (`parseTranscript` → `ultima_fala_nao_usuario`). Por isso o "destilar" autônomo NÃO
 * existe aqui; o re-destilar/retomar vive só nos CTAs dos frames de erro/queda abaixo.
 *
 * GUARD de sessão (decisão 4, igual aos outros 2 caminhos do MESMO drawer): Visitante não usa o
 * chat — sem o guard, anônimo manda mensagem → 401 pré-stream → `dropped` (loop de "queda"
 * enganoso). CRÍTICO: a CTA "precisa entrar" usa `<p>` (NÃO `<h1>`) para PRESERVAR a invariante
 * "Conversa idle não tem `<h1>`" do drawer (o `SheetTitle` é o `<h2>` do diálogo).
 *
 * INVARIANTE de heading (#194): a Conversa IDLE NÃO tem `<h1>` — o drawer já tem seu nome
 * acessível pelo `SheetTitle` (um `<h2>` do Radix; na `/create`, o `<h1>`). Quando a destilação cai em `result`, o nome
 * da Receita renderizado por `RecipeDetailView` vira o ÚNICO `<h1>` do documento. Diferente da
 * vista focada, NÃO renderizamos um `titulo`/`descricao` de página — o header do drawer já o faz.
 *
 * Diferenças de UI vs. a vista focada (deliberadas, para o drawer): sem o heading/descrição de
 * página e sem placeholders rotativos. Apagar/Ver transcrição/Nova conversa ficam fora desta
 * fatia (a reabertura do drawer já zera o estado via `key`).
 */
import { useEffect } from 'react'
import Link from '@/components/locale-link'
import { usePathname } from 'next/navigation'
import { useLocale } from '@/i18n/provider'
import { useReportFlag } from '@/hooks/use-report-flag'
import { useReportResult, type ReportedResult } from '@/hooks/use-report-result'
import { VisitorInvite } from './visitor-invite'
import { useSession } from '@/lib/auth-client'
import { useAccountView } from '@/lib/use-account-view'
import { LoadError } from '@/components/ui/load-error'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { RetryButton } from '@/components/ui/retry-button'
import { Textarea } from '@/components/ui/textarea'
import { useConversationChat } from '@/hooks/use-conversation-chat'
import { recipeDetailPath } from '@/domain/recipe-detail-route'
import { lastExchange } from './conversa-focused-view'
import { RecipeDetailView } from './recipe-detail-view'
import { PortionScaleProvider } from './recipe-portion-scale-context'
import { useCozinhaVocab } from '@/components/i18n/cozinha-vocab-provider'
import { resolveCozinhaLabel } from '@/domain/cozinha-label'
// Fase 2 de billing (flag-off): upsell no limite de cota, só pro dono `free` da sessão.
import { isFreePlanUser } from '@/domain/plan'
import { QuotaUpsellCard } from './quota-upsell-card'
import { GeneratedRecipePlanAction } from '@/components/meal-plan/generated-recipe-plan-action'
import { useSelecaoRestricoes } from '@/components/profile/restricoes-perfil-provider'
import { RestricoesPedidoChips } from '@/components/profile/restricoes-pedido-chips'

export function CreateConversaExperience({
  resumeSessionId,
  onLoadingChange,
  onDirtyChange,
  onResultChange,
}: {
  resumeSessionId?: string
  onLoadingChange?: (loading: boolean) => void
  /** ADR-0067: há mensagem digitada (ou enviada sem virar receita) que se perderia ao fechar. */
  onDirtyChange?: (dirty: boolean) => void
  /** O resultado na tela: a Receita (com o seu `<h1>`) ou "criada, mas não carregou". */
  onResultChange?: (result: ReportedResult | null) => void
}) {
  const { locale, messages } = useLocale()
  const m = messages.conversa
  const d = messages.criarDrawer
  const cozinhaVocab = useCozinhaVocab() // #317: rótulo de cozinha do leitor (contexto ativo)
  const session = useSession()
  const account = useAccountView()
  const pathname = usePathname()
  const returnTo = pathname ?? '/create'

  // ADR-0041: as Restrições salvas no perfil valem para a conversa (chips já marcados acima do campo); tirar
  // uma vale a partir do próximo turno. Vão em cada POST — o servidor não as guarda na Session.
  const selRestricoes = useSelecaoRestricoes()
  const restricoesPedidas = selRestricoes.doPedido

  const {
    transcript,
    input,
    status,
    liveAssistant,
    result,
    view,
    errorKey,
    loadFailed,
    resuming,
    resumeFailed,
    inFlight,
    setInput,
    setStatus,
    headingRef,
    inputRef,
    carregarReceita,
    onSubmit,
    onKeyDown,
    redestilar,
  } = useConversationChat({ locale, resumeSessionId, sessionReady: account.view === 'in', restricoes: restricoesPedidas })

  // Reporta o loading ao shell do drawer: enquanto uma destilação corre (streaming/distilling), o
  // drawer trava ESC/scrim/X (igual aos outros caminhos) — fechar orfanaria a geração em voo.
  useEffect(() => {
    onLoadingChange?.(inFlight)
  }, [inFlight, onLoadingChange])

  // ADR-0067: o que está no campo, ou o que foi enviado e não virou receita (erro, queda, impossível).
  // O turno que deu certo já está salvo com a Receita.
  const semReceita =
    status === 'error' ||
    status === 'dropped' ||
    (status === 'result' && result?.outcome === 'impossible')
  useReportFlag(input.trim() !== '' || (semReceita && transcript.length > 0), onDirtyChange)
  const temResultado = status === 'result' && result != null && result.outcome !== 'impossible'
  useReportResult(
    temResultado,
    temResultado && !loadFailed && view != null && result.recipeId
      ? { href: recipeDetailPath(locale, result.recipeId), name: view.name }
      : null,
    onResultChange,
  )

  const carregando = (
    <div aria-busy="true" className="text-muted">
      {messages.system.loading}
    </div>
  )
  // Sessão ainda resolvendo: aguarda, sem piscar o chat vazio nem a CTA de "precisa entrar".
  if (account.view === 'pending') return carregando
  if (account.view === 'unknown') return <LoadError message={messages.system.contaNaoVerificada} onRetry={account.retry} />
  // ── Guard de sessão (decisão 4) — Visitante NÃO usa o chat. Sem isto, anônimo manda mensagem →
  // 401 pré-stream → `dropped` (loop de "queda" enganoso). Espelha os outros 2 caminhos do MESMO
  // drawer (Estruturado/Prompt). CRÍTICO: usa `<p>` (NÃO `<h1>`) p/ preservar a invariante
  // "Conversa idle não tem `<h1>`" do drawer (o `SheetTitle` já é o `<h2>` do diálogo).
  if (!session.data) {
    return (
      <VisitorInvite message={m.precisaEntrar} returnTo={returnTo} />
    )
  }
  if (resuming) return carregando
  // Retomada falhou (404/rede): mensagem clara + saída para uma conversa nova (NÃO um chat vazio
  // quebrado). Na ENTRADA limpa do Modo Conversa unificado (a tela CRIAR), `/create?mode=conversa`.
  if (resumeFailed) {
    return (
      <div className="flex flex-col gap-4">
        <p role="alert" className="text-muted">
          {m.retomarFalhou}
        </p>
        <Button asChild>
          <Link href="/create?mode=conversa">{m.novaConversa}</Link>
        </Button>
      </div>
    )
  }

  // Fase 2 de billing (flag-off): os guards acima já garantem sessão presente — só o plano
  // decide se o upsell de limite aparece.
  const isFreePlanViewer = isFreePlanUser((session.data.user as { plan?: string | null }).plan)

  const exchange = lastExchange(transcript)

  return (
    <div className="flex flex-col gap-6">
      <p className="text-muted">{d.conversaIntro}</p>

      {/* VISTA FOCADA — só o último par de falas (não um log). `aria-live` anuncia a troca; o
          histórico completo NÃO é exposto nesta fatia do drawer. */}
      <section aria-label={d.tituloConversa} className="flex flex-col gap-4">
        <div role="log" aria-live="polite" aria-busy={inFlight} className="flex flex-col gap-4">
          {exchange.user && (
            <div className="self-end max-w-[85%] rounded-md rounded-br-none border border-border bg-surface px-4 py-2.5">
              <p className="text-xs font-medium text-muted">{m.voce}</p>
              <p className="whitespace-pre-wrap text-pretty text-fg">{exchange.user.content}</p>
            </div>
          )}
          {/* A bolha VIVA (tokens em streaming) tem prioridade; senão a resposta commitada do
              último par. Só uma das duas aparece. */}
          {liveAssistant !== '' ? (
            <div className="self-start max-w-[85%] rounded-md rounded-bl-none border border-border bg-bg px-4 py-2.5">
              <p className="text-xs font-medium text-muted">{m.respostaIA}</p>
              <p className="whitespace-pre-wrap text-pretty text-fg">{liveAssistant}</p>
            </div>
          ) : (
            exchange.assistant && (
              <div className="self-start max-w-[85%] rounded-md rounded-bl-none border border-border bg-bg px-4 py-2.5">
                <p className="text-xs font-medium text-muted">{m.respostaIA}</p>
                <p className="whitespace-pre-wrap text-pretty text-fg">
                  {exchange.assistant.content}
                </p>
              </div>
            )
          )}
        </div>

        {/* Indicador de fase em voo (sutil, neutro). */}
        <div role="status" aria-live="polite" className="min-h-0">
          {status === 'streaming' && liveAssistant === '' && (
            <p className="text-sm text-muted">{m.pensando}</p>
          )}
          {status === 'distilling' && <p className="text-sm text-muted">{m.destilando}</p>}
        </div>
      </section>

      {/* Entrada — sempre disponível (multi-turno); travada no turno em voo via fieldset. */}
      <form onSubmit={onSubmit} aria-busy={inFlight}>
        {/* Sem `disabled` no fieldset: ele tiraria o foco da caixa (ou do botão) a cada envio. */}
        <fieldset className={cn('flex flex-col gap-3 border-0 p-0', inFlight && 'opacity-60')}>
          <label htmlFor="conversa-drawer-input" className="text-sm font-medium text-fg">
            {m.inputLabel}
          </label>
          <Textarea
            id="conversa-drawer-input"
            ref={inputRef}
            rows={3}
            value={input}
            readOnly={inFlight}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={m.inputPlaceholder}
            className="resize-y"
          />
          <RestricoesPedidoChips
            perfil={selRestricoes.perfil}
            selecionadas={restricoesPedidas}
            onToggle={selRestricoes.alternar}
            disabled={inFlight}
          />
          <div className="flex flex-wrap items-center gap-3">
            {/* "Enviar" é a ÚNICA ação primária. A Receita aparece como TERMINAL de cada turno de
                sucesso (o servidor decide o desfecho `recipe` ao fim do turno) — NÃO há botão
                autônomo de "destilar" no caminho feliz: re-POSTar um transcript que termina em
                'assistant' daria 400 (`ultima_fala_nao_usuario`). O re-destilar/retomar vive só
                nos CTAs dos frames de erro/queda abaixo, onde o transcript termina em 'user'. */}
            <Button
              type="submit"
              aria-busy={inFlight}
              disabled={inFlight || input.trim() === ''}
              className="disabled:cursor-not-allowed disabled:opacity-70"
            >
              {inFlight ? m.enviando : m.enviar}
            </Button>
          </div>
        </fieldset>
      </form>

      {/* Região de RESULTADO/erro — PRÉ-existe (mesmo vazia) p/ o `aria-live` ser anunciado. O
          `headingRef` (foco no swap de estado) pousa no TOPO desta região; a Receita é o HERÓI e
          seu nome é o ÚNICO `<h1>`. */}
      <div
        ref={headingRef as unknown as React.RefObject<HTMLDivElement>}
        tabIndex={-1}
        aria-live="polite"
        className="flex flex-col gap-6 rounded-sm outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-bg"
      >
        {/* Frame terminal de ERRO → erro de sistema neutro + CTA RE-DESTILAR. */}
        {status === 'error' && errorKey != null && (
          <div className="flex flex-col gap-3">
            <p
              role="alert"
              className="rounded-md border border-border bg-surface px-3 py-2 text-sm font-medium text-fg"
            >
              {errorKey === 'conflito_concorrente'
                ? m.erroConflito
                : errorKey === 'limite_geracao'
                  ? messages.criar.erroLimiteGeracao
                  : m.erroGeracao}
            </p>
            {/* Fase 2 de billing (flag-off): upsell ESTÁTICO junto da mensagem de limite, só `free`. */}
            {errorKey === 'limite_geracao' && isFreePlanViewer && <QuotaUpsellCard />}
            <div>
              <RetryButton type="button" variant="secondary" onClick={redestilar}>
                {m.redestilar}
              </RetryButton>
            </div>
          </div>
        )}

        {/* QUEDA de stream (sem frame terminal) — DISTINTA do erro: aviso + RETOMAR. */}
        {status === 'dropped' && (
          <div className="flex flex-col gap-3 rounded-md border border-border bg-surface px-4 py-3">
            <p className="font-medium text-fg">{m.quedaTitulo}</p>
            <p className="text-sm text-muted">{m.quedaNota}</p>
            <div>
              <RetryButton type="button" variant="secondary" onClick={redestilar}>
                {m.retomar}
              </RetryButton>
            </div>
          </div>
        )}

        {/* Resultado da destilação — a Receita como HERÓI. */}
        {status === 'result' &&
          result != null &&
          (result.outcome === 'impossible' ? (
            <>
              <p className="text-fg">{m.resultadoImpossivel}</p>
              {result.advisory && <p className="max-w-[60ch] text-muted">{result.advisory}</p>}
            </>
          ) : loadFailed || view == null ? (
            <>
              <p className="text-fg">{m.erroCarregarReceita}</p>
              {result.advisory && <p className="max-w-[60ch] text-muted">{result.advisory}</p>}
              <div>
                <RetryButton
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setStatus('distilling')
                    void carregarReceita(result)
                  }}
                >
                  {m.tentarCarregarNovamente}
                </RetryButton>
              </div>
            </>
          ) : (
            <>
              {/* Banner de desfecho — neutro (âmbar é EXCLUSIVO do Aviso de restrição). */}
              {result.outcome === 'playful' ? (
                <div className="flex flex-col gap-1 rounded-md border border-border bg-surface px-4 py-3">
                  <p className="font-medium text-fg">{m.playfulTitulo}</p>
                  <p className="text-sm text-muted">{m.playfulNota}</p>
                </div>
              ) : (
                <p className="font-medium text-fg">
                  {result.outcome === 'degraded' ? m.resultadoDegradado : m.resultadoSucesso}
                </p>
              )}

              {/* Comentário consultivo (advisory) — FORA do objeto Receita (CONTEXT.md). */}
              {result.advisory && (
                <p className="max-w-[60ch] text-muted">
                  <span className="font-medium text-fg">{m.consultoria}:</span> {result.advisory}
                </p>
              )}

              {/* A Receita destilada como HERÓI — REUSO total. `<h1>{view.name}` é o ÚNICO `<h1>`.
                  #453: `PortionScaleProvider` com `key={view.id}` — nova destilação troca `view`. */}
              <PortionScaleProvider key={view.id} originalPorcoes={view.porcoes ?? 1}>
                <RecipeDetailView
                  view={view}
                  m={messages}
                  locale={locale}
                  cozinhaLabel={resolveCozinhaLabel(cozinhaVocab, view.facets.cozinha)}
                />
              </PortionScaleProvider>

              <div className="flex flex-wrap items-center gap-3">
                {/* Salvar/publicar REUSA a #59: navega pro detalhe. A Receita JÁ está persistida. */}
                {result.recipeId && (
                  <Button asChild>
                    {/* #231 (ADR-0020): a destilação não devolve slug — linka o fallback canônico por
                        UUID `/{locale}/recipes/<uuid>` (que 308a pro slug). Nunca link nu sem locale. */}
                    <Link href={recipeDetailPath(locale, result.recipeId)}>{m.verReceita}</Link>
                  </Button>
                )}
                {/* ADR-0040: pôr a Receita destilada no Cardápio (brincadeira não passa no gate). */}
                {result.recipeId && result.outcome !== 'playful' && (
                  <GeneratedRecipePlanAction recipeId={result.recipeId} />
                )}
              </div>
            </>
          ))}
      </div>
    </div>
  )
}
