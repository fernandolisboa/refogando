'use client'
/**
 * Vista do DIFF da DERIVADA (#61) — renderiza o `derivedDiff` CONGELADO (recipe-diff.ts) que a
 * rota projeta SÓ pro dono da derivada (`view.derivedDiff`, owner-gated). Nunca compara contra a
 * base: itera os arrays/campos gravados e os rotula com `messages.derivada`/`detalhe`; o único
 * cálculo é remodelar o `de`/`para` dos passos gravados em entrou/saiu (`stepChanges`).
 *
 * Âmbar é EXCLUSIVO do Aviso de restrição (ADR-0004): este bloco é informativo (o que mudou em
 * relação à original), NÃO um alerta — tokens NEUTROS (border-border/bg-surface/text-muted/fg).
 *
 * `vinculoPerdido`: quando a base foi apagada (FK anulada), o diff congelado SOBREVIVE; mostramos
 * a nota de que a original sumiu mas a versão continua completa (história #289). NEUTRA.
 *
 * Sem `<h1>` (o detalhe já emite o seu): a seção abre num `<h2>` subordinado.
 *
 * ADR-0045: só o que mudou de fato. Diff vazio (cópia fiel, ex.: "Clonar") ⇒ a seção NÃO aparece
 * (sem vínculo perdido a mostrar). Passos listam só os que entraram/saíram, não as listas inteiras.
 */
import { useLocale } from '@/i18n/provider'
import { isEmptyDiff, stepChanges, type DerivedDiff } from '@/domain/recipe-diff'
import { isRestricao } from '@/domain/vocabulary'
import { formatQuantityDisplay } from '@/domain/quantity-format'

/** Junta de/para num texto legível ("a → b"), tratando null como travessão. */
function dePara(de: string | null, para: string | null): string {
  const a = de == null || de === '' ? '—' : de
  const b = para == null || para === '' ? '—' : para
  return `${a} → ${b}`
}

export function RecipeDiffView({
  diff,
  vinculoPerdido,
}: {
  diff: DerivedDiff
  vinculoPerdido?: boolean
}) {
  const { messages, locale } = useLocale()
  const m = messages.minhasCriacoes
  const md = messages.derivada

  // Quantidade no diff é número cru do `numeric(10,3)` ("3.000") — formata localizado (vírgula/fração,
  // sem zeros à toa) antes do "de → para". null/'' ficam intactos (viram travessão no `dePara`).
  const fmtQ = (v: string | null) => (v == null || v === '' ? v : formatQuantityDisplay(v, locale))

  const { ingredientes, restricoes, campos } = diff

  const restricaoLabel = (r: string) => (isRestricao(r) ? messages.restricaoLabel[r] : r)

  // Diff vazio: nada a mostrar. Com vínculo perdido, a seção sai SÓ com a nota (#289).
  const vazio = isEmptyDiff(diff)
  if (vazio && !vinculoPerdido) return null

  // Linhas de campo textual alteradas (titulo/descricao) — só as presentes.
  const camposAlterados: Array<{ rotulo: string; texto: string }> = []
  if (campos.titulo) {
    camposAlterados.push({ rotulo: messages.edicaoPropria.campoTitulo, texto: dePara(campos.titulo.de, campos.titulo.para) })
  }
  if (campos.descricao) {
    camposAlterados.push({
      rotulo: messages.detalhe.descricao,
      texto: dePara(campos.descricao.de, campos.descricao.para),
    })
  }
  // Passos: só os que entraram/saíram (ADR-0045 dec.3); reordenar sem mudar texto vira uma linha.
  const passos = campos.passos ? stepChanges(campos.passos.de, campos.passos.para) : null

  return (
    <section
      aria-labelledby="diff-titulo"
      className="flex flex-col gap-4 rounded-md border border-border bg-surface px-4 py-3"
    >
      <h2 id="diff-titulo" className="font-display text-lg font-semibold text-fg">
        {m.diffTitulo}
      </h2>

      {vinculoPerdido && (
        <p className="rounded-md border border-border bg-bg px-3 py-2 text-sm text-fg">
          {messages.edicaoPropria.vinculoPerdido}
        </p>
      )}

      {!vazio && (
        <dl className="flex flex-col gap-3 text-sm">
          {ingredientes.adicionados.length > 0 && (
            <div className="flex flex-col gap-1">
              <dt className="font-medium text-muted">{md.adicionado}</dt>
              <dd className="text-fg">
                <ul role="list" className="flex flex-col gap-0.5">
                  {ingredientes.adicionados.map((nome, i) => (
                    <li key={`add-${i}`}>{nome}</li>
                  ))}
                </ul>
              </dd>
            </div>
          )}

          {ingredientes.removidos.length > 0 && (
            <div className="flex flex-col gap-1">
              <dt className="font-medium text-muted">{md.removido}</dt>
              <dd className="text-fg">
                <ul role="list" className="flex flex-col gap-0.5">
                  {ingredientes.removidos.map((nome, i) => (
                    <li key={`rem-${i}`}>{nome}</li>
                  ))}
                </ul>
              </dd>
            </div>
          )}

          {ingredientes.quantidadeAlterada.length > 0 && (
            <div className="flex flex-col gap-1">
              <dt className="font-medium text-muted">{md.quantidadeAlterada}</dt>
              <dd className="text-fg">
                <ul role="list" className="flex flex-col gap-0.5">
                  {ingredientes.quantidadeAlterada.map((q, i) => (
                    <li key={`qty-${i}`}>
                      {q.nome}: {dePara(fmtQ(q.de), fmtQ(q.para))}
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          )}

          {(restricoes.adicionadas.length > 0 || restricoes.removidas.length > 0) && (
            <div className="flex flex-col gap-1">
              <dt className="font-medium text-muted">{md.restricaoAlterada}</dt>
              <dd className="text-fg">
                <ul role="list" className="flex flex-col gap-0.5">
                  {restricoes.adicionadas.map((r, i) => (
                    <li key={`radd-${i}`}>
                      {md.adicionado}: {restricaoLabel(r)}
                    </li>
                  ))}
                  {restricoes.removidas.map((r, i) => (
                    <li key={`rrem-${i}`}>
                      {md.removido}: {restricaoLabel(r)}
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          )}

          {camposAlterados.map((c, i) => (
            <div key={`campo-${i}`} className="flex flex-col gap-1">
              <dt className="font-medium text-muted">{c.rotulo}</dt>
              <dd className="text-fg">{c.texto}</dd>
            </div>
          ))}

          {passos && (
            <div className="flex flex-col gap-1">
              <dt className="font-medium text-muted">{messages.detalhe.passos}</dt>
              <dd className="text-fg">
                <ul role="list" className="flex flex-col gap-0.5">
                  {passos.adicionados.map((p, i) => (
                    <li key={`padd-${i}`}>
                      {md.adicionado}: {p}
                    </li>
                  ))}
                  {passos.removidos.map((p, i) => (
                    <li key={`prem-${i}`}>
                      {md.removido}: {p}
                    </li>
                  ))}
                  {passos.reordenados && <li>{md.passosReordenados}</li>}
                </ul>
              </dd>
            </div>
          )}
        </dl>
      )}
    </section>
  )
}
