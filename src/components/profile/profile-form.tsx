'use client'
/**
 * Formulário de edição de perfil (#124, frente Perfil — primeira fatia: nome + bio). Espelha a
 * disciplina do `MyRecipesList` (guard de sessão no client; só busca depois que a sessão resolveu)
 * e do `RecipeEditForm` (consome o ROUTE HANDLER via `fetch`, nunca Server Action — ADR-0010).
 *
 * Fluxo: ao montar, GET /api/me carrega { name, email, bio, handle } nos campos. `email` é
 * READ-ONLY (identidade) — input disabled, nunca enviado. Ao salvar, PATCH /api/me com
 * { name, bio, handle }; o form reflete os valores retornados e mostra "Perfil salvo." (live
 * region). Erros genéricos do servidor NUNCA vazam a mensagem crua — só a chave `perfil.erro`.
 *
 * Handle (#128): editável, com FEEDBACK INLINE específico. Os códigos de erro da rota
 * (handle_taken / handle_reserved / handle_invalid) mapeiam para mensagens traduzidas
 * embaixo do campo — o usuário sabe exatamente por que o handle foi recusado (≠ erro genérico).
 *
 * Owner-only de verdade é server-side (`requireSession` na rota); aqui o guard é só afordância de
 * chrome (Visitante vê o convite de entrar, não o form).
 */
import { useCallback, useEffect, useState } from 'react'
import Link from '@/components/locale-link'
import { usePathname, useRouter } from 'next/navigation'
import { useLocale } from '@/i18n/provider'
import { useAccountView } from '@/lib/use-account-view'
import { forgetReturnBoxes } from '@/lib/use-return-box'
import { useUnsavedChanges } from '@/components/profile/unsaved-changes'
import { LoadError } from '@/components/ui/load-error'
import { LoadingSkeleton } from '@/components/ui/skeleton'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { LINKS_MAX, LINK_TIPOS, safeHttpUrl, type LinkTipo, type ProfileLink } from '@/domain/links'
import { NIVEIS_CHEF } from '@/domain/briefing'
import { NativeSelect } from '@/components/ui/native-select'

type Status = 'loading' | 'idle' | 'saving' | 'saved' | 'error'
type Profile = {
  id: string
  name: string
  email: string
  bio: string | null
  handle: string
  links: ProfileLink[]
  nivelPadrao: string | null
}
/** Erro específico do handle, traduzível inline (≠ erro genérico do form). */
type HandleError = 'taken' | 'reserved' | 'invalid' | null

const BIO_MAX_LEN = 280

/** Mapeia o `error` do PATCH /api/me para o erro inline de handle (ou null se não for de handle). */
function handleErrorFor(code: string | undefined): HandleError {
  switch (code) {
    case 'handle_taken':
      return 'taken'
    case 'handle_reserved':
      return 'reserved'
    case 'handle_invalid':
      return 'invalid'
    default:
      return null
  }
}

/** Linha editável do editor de links: o `url` pode estar incompleto enquanto o usuário digita. */
type LinkRow = { tipo: LinkTipo; url: string }

/** Os campos editáveis como um texto só, para saber se há mudança por salvar. Linha de link vazia não conta. */
function fingerprint(name: string, bio: string, handle: string, links: LinkRow[], nivel: string): string {
  const filled = links.filter((l) => l.url.trim() !== '').map((l) => [l.tipo, l.url])
  return JSON.stringify([name, bio, handle, filled, nivel])
}

/**
 * Rótulo i18n para cada tipo de link. Mapa fechado sobre `LINK_TIPOS` (allowlist do domínio):
 * acrescentar um tipo lá quebra o typecheck aqui até traduzir, mantendo a paridade.
 */
function linkTipoLabel(m: { linkTipoInstagram: string; linkTipoX: string; linkTipoGithub: string; linkTipoYoutube: string; linkTipoSite: string }, tipo: LinkTipo): string {
  switch (tipo) {
    case 'instagram':
      return m.linkTipoInstagram
    case 'x':
      return m.linkTipoX
    case 'github':
      return m.linkTipoGithub
    case 'youtube':
      return m.linkTipoYoutube
    case 'site':
      return m.linkTipoSite
  }
}

export function ProfileForm() {
  const { messages } = useLocale()
  const m = messages.perfil
  const account = useAccountView()
  const pathname = usePathname()
  const returnTo = pathname ?? '/me/profile'
  // Visitante só busca depois que a sessão resolveu E está logado (sem disparar um 401 inútil).
  const authed = account.view === 'in'

  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [bio, setBio] = useState('')
  const [handle, setHandle] = useState('')
  const [handleError, setHandleError] = useState<HandleError>(null)
  const [links, setLinks] = useState<LinkRow[]>([])
  // Nível de habilidade padrão (#421): '' = sem preferência (o servidor guarda NULL = eixo neutro).
  const [nivelPadrao, setNivelPadrao] = useState<string>('')
  const [status, setStatus] = useState<Status>('loading')
  // O que o servidor tem (lido ou salvo por último); `null` até a carga dar certo.
  const [saved, setSaved] = useState<string | null>(null)
  // Incrementar re-dispara a carga ("Tentar de novo").
  const [attempt, setAttempt] = useState(0)
  const router = useRouter()
  useUnsavedChanges(authed && saved !== null && saved !== fingerprint(name, bio, handle, links, nivelPadrao))

  /** Mostra o que o servidor devolveu e passa a comparar com isso. */
  const show = useCallback((p: Profile) => {
    const rows = (p.links ?? []).map((l) => ({ tipo: l.tipo, url: l.url }))
    setName(p.name)
    setBio(p.bio ?? '')
    setHandle(p.handle)
    setLinks(rows)
    setNivelPadrao(p.nivelPadrao ?? '')
    setSaved(fingerprint(p.name, p.bio ?? '', p.handle, rows, p.nivelPadrao ?? ''))
  }, [])

  // Carrega o perfil ao montar (só logado). AbortController cancela no unmount.
  useEffect(() => {
    if (!authed) return
    const controller = new AbortController()
    void (async () => {
      try {
        setStatus('loading')
        const res = await fetch('/api/me', { signal: controller.signal })
        if (!res.ok) {
          setStatus('error')
          return
        }
        const p = (await res.json()) as Profile
        setEmail(p.email)
        show(p)
        setStatus('idle')
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setStatus('error')
      }
    })()
    return () => controller.abort()
  }, [authed, show, attempt])

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setStatus('saving')
    setHandleError(null)
    try {
      const res = await fetch('/api/me', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        // Envia os links trimados; o servidor é a fonte de verdade da validação (esquema seguro,
        // contagem, tipo). O bloqueio client-side abaixo só evita um round-trip óbvio.
        body: JSON.stringify({
          name,
          bio,
          handle,
          links: links.map((l) => ({ tipo: l.tipo, url: l.url.trim() })),
          // '' → null (limpa o default = eixo neutro); NivelChef → grava. O servidor valida (isNivelChef).
          nivelPadrao: nivelPadrao === '' ? null : nivelPadrao,
        }),
      })
      if (!res.ok) {
        // Distingue um erro DE HANDLE (feedback inline específico) de um erro genérico.
        const body = (await res.json().catch(() => ({}))) as { error?: string }
        const he = handleErrorFor(body.error)
        if (he) {
          setHandleError(he)
          setStatus('idle') // erro de campo, não falha global do form
        } else {
          setStatus('error')
        }
        return
      }
      const p = (await res.json()) as Profile
      // Nome e @ aparecem na autoria das receitas, que ficam 5 minutos no cache do roteador (ADR-0053): limpa.
      router.refresh()
      // As listas guardadas para o "voltar" mostrariam o nome e o @ antigos (ADR-0066).
      forgetReturnBoxes()
      // Reflete os valores canônicos retornados pelo servidor (name trimado, bio vazia → null,
      // handle normalizado pra minúsculas, links normalizados/trimados).
      show(p)
      setStatus('saved')
    } catch {
      setStatus('error')
    }
  }

  // ── Editor de links (#127): add/remove de linhas, teto de LINKS_MAX ──────────
  function addLink() {
    setStatus('idle')
    setLinks((prev) => (prev.length >= LINKS_MAX ? prev : [...prev, { tipo: LINK_TIPOS[0], url: '' }]))
  }
  function removeLink(index: number) {
    setStatus('idle')
    setLinks((prev) => prev.filter((_, i) => i !== index))
  }
  function setLinkTipo(index: number, tipo: LinkTipo) {
    setStatus('idle')
    setLinks((prev) => prev.map((l, i) => (i === index ? { ...l, tipo } : l)))
  }
  function setLinkUrl(index: number, url: string) {
    setStatus('idle')
    setLinks((prev) => prev.map((l, i) => (i === index ? { ...l, url } : l)))
  }
  /** Uma linha é inválida se tem URL preenchida mas não é http(s) segura (feedback inline). */
  function isLinkUrlInvalid(url: string): boolean {
    return url.trim().length > 0 && safeHttpUrl(url) === null
  }

  // ── Guard de sessão (Visitante não tem perfil pra editar) ───────────────────
  if (account.view === 'pending') return <LoadingSkeleton label={messages.system.loading} shape="form" />
  if (account.view === 'unknown') return <LoadError message={messages.system.error} onRetry={account.retry} />
  if (!authed) {
    return (
      <div className="flex flex-col items-start gap-4">
        <p className="text-muted">{m.precisaEntrar}</p>
        <Button asChild>
          <Link href={`/sign-in?returnTo=${encodeURIComponent(returnTo)}`}>{messages.nav.signIn}</Link>
        </Button>
      </div>
    )
  }

  if (status === 'loading') return <LoadingSkeleton label={messages.system.loading} shape="form" />
  // Sem a leitura, o formulário sairia vazio, e salvar apagaria a bio e os links guardados.
  if (status === 'error' && saved === null) {
    return (
      <LoadError
        message={messages.system.error}
        onRetry={() => {
          setStatus('loading')
          setAttempt((n) => n + 1)
        }}
      />
    )
  }

  // Só leitura enquanto salva: a resposta substitui os campos, e o digitado no meio sumiria.
  const locked = status === 'saving'

  return (
    <form onSubmit={onSubmit} className="flex max-w-xl flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="profile-name" className="text-sm font-medium text-fg">
          {m.nome}
        </label>
        <Input
          id="profile-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          readOnly={locked}
          required
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="profile-handle" className="text-sm font-medium text-fg">
          {m.handle}
        </label>
        <Input
          id="profile-handle"
          type="text"
          value={handle}
          onChange={(e) => {
            setHandle(e.target.value)
            setHandleError(null) // limpa o erro ao editar (feedback some quando o usuário corrige)
          }}
          required
          readOnly={locked}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={handleError !== null}
          aria-describedby={handleError ? 'profile-handle-error' : 'profile-handle-hint'}
        />
        {handleError ? (
          <p id="profile-handle-error" role="alert" className="text-xs font-medium text-fg">
            {handleError === 'taken' && m.handleEmUso}
            {handleError === 'reserved' && m.handleReservado}
            {handleError === 'invalid' && m.handleInvalido}
          </p>
        ) : (
          <p id="profile-handle-hint" className="text-xs text-muted">
            {m.handleDica.replace('{handle}', handle || m.handlePlaceholder)}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="profile-email" className="text-sm font-medium text-fg">
          {m.email}
        </label>
        <Input
          id="profile-email"
          type="email"
          value={email}
          disabled
          readOnly
          className="cursor-not-allowed opacity-70"
        />
        <p className="text-xs text-muted">{m.emailDica}</p>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="profile-bio" className="text-sm font-medium text-fg">
          {m.bio}
        </label>
        <Textarea
          id="profile-bio"
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          readOnly={locked}
          maxLength={BIO_MAX_LEN}
          rows={4}
          placeholder={m.bioPlaceholder}
          className="resize-y"
        />
        <p className="self-end text-xs text-muted">{m.bioContador.replace('{n}', String(bio.length))}</p>
      </div>

      {/* Nível de habilidade padrão (#421, ADR-0029 dec.2): default do eixo de geração. */}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="profile-nivel" className="text-sm font-medium text-fg">
          {m.nivelPadrao}
        </label>
        <NativeSelect
          id="profile-nivel"
          value={nivelPadrao}
          onChange={(e) => {
            setNivelPadrao(e.target.value)
            setStatus('idle')
          }}
          uiSize="field"
          disabled={locked}
        >
          <option value="">{m.nivelPadraoNenhum}</option>
          {NIVEIS_CHEF.map((n) => (
            <option key={n} value={n}>
              {messages.nivelChefLabel[n]}
            </option>
          ))}
        </NativeSelect>
        <p className="text-xs text-muted">{m.nivelPadraoDica}</p>
      </div>

      {/* Editor de links (#127): até LINKS_MAX linhas (tipo + url), add/remove inline. */}
      <fieldset className="flex flex-col gap-3">
        <legend className="text-sm font-medium text-fg">{m.links}</legend>
        <p className="text-xs text-muted">{m.linksDica}</p>

        {links.length > 0 && (
          <ul className="flex flex-col gap-3">
            {links.map((link, i) => {
              const invalid = isLinkUrlInvalid(link.url)
              const errId = `profile-link-${i}-error`
              return (
                <li key={i} className="flex flex-col gap-1.5">
                  <div className="flex items-start gap-2">
                    <label htmlFor={`profile-link-tipo-${i}`} className="sr-only">
                      {m.linkTipoRotulo}
                    </label>
                    <NativeSelect
                      id={`profile-link-tipo-${i}`}
                      value={link.tipo}
                      onChange={(e) => setLinkTipo(i, e.target.value as LinkTipo)}
                      uiSize="field"
                      className="w-32 shrink-0"
                      disabled={locked}
                    >
                      {LINK_TIPOS.map((tipo) => (
                        <option key={tipo} value={tipo}>
                          {linkTipoLabel(m, tipo)}
                        </option>
                      ))}
                    </NativeSelect>

                    <label htmlFor={`profile-link-url-${i}`} className="sr-only">
                      {m.linkUrlRotulo}
                    </label>
                    <Input
                      id={`profile-link-url-${i}`}
                      type="url"
                      inputMode="url"
                      value={link.url}
                      onChange={(e) => setLinkUrl(i, e.target.value)}
                      readOnly={locked}
                      placeholder={m.linkUrlPlaceholder}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      aria-invalid={invalid}
                      aria-describedby={invalid ? errId : undefined}
                      className="grow"
                    />

                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => removeLink(i)}
                      disabled={locked}
                      aria-label={m.linkRemover}
                      className="shrink-0"
                    >
                      {m.linkRemover}
                    </Button>
                  </div>
                  {invalid && (
                    <p id={errId} role="alert" className="text-xs font-medium text-fg">
                      {m.linkInvalido}
                    </p>
                  )}
                </li>
              )
            })}
          </ul>
        )}

        {links.length < LINKS_MAX && (
          <Button type="button" variant="secondary" size="sm" onClick={addLink} disabled={locked} className="self-start">
            {m.linkAdicionar}
          </Button>
        )}
      </fieldset>

      <div className="flex items-center gap-4">
        <Button type="submit" disabled={status === 'saving'}>
          {status === 'saving' ? m.salvando : m.salvar}
        </Button>
      </div>

      {/* Live region: mensagens efêmeras curtas (sucesso/erro). */}
      <div aria-live="polite" className="text-sm">
        {status === 'saved' && <p className="font-medium text-fg">{m.salvo}</p>}
        {status === 'error' && (
          <p role="alert" className="font-medium text-fg">
            {m.erro}
          </p>
        )}
      </div>
    </form>
  )
}
