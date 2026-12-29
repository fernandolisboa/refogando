/**
 * Esqueleto de carregamento de uma seção que busca no cliente (listas, salvos, despensa): o desenho do que
 * vem, mais o texto de "carregando" para o leitor de tela. Sem `label` é só o desenho, para a tela que já
 * anuncia o carregamento numa região viva própria (que persiste entre buscas). Dentro de uma região viva que
 * só tem o esqueleto, use `inLiveRegion`: o texto vai, sem um `status` aninhado. A animação respeita
 * `prefers-reduced-motion` (gate global no globals.css).
 */
export function LoadingSkeleton({
  label,
  shape = 'rows',
  inLiveRegion = false,
}: {
  label?: string
  shape?: 'rows' | 'cards'
  inLiveRegion?: boolean
}) {
  return (
    <div role={label && !inLiveRegion ? 'status' : undefined}>
      {label && <span className="sr-only">{label}</span>}
      <div
        aria-hidden
        className={shape === 'cards' ? 'grid animate-pulse gap-4 sm:grid-cols-2' : 'flex animate-pulse flex-col gap-2'}
      >
        {shape === 'cards' ? (
          <>
            <div className="h-56 rounded-xl bg-surface" />
            <div className="h-56 rounded-xl bg-surface max-sm:hidden" />
          </>
        ) : (
          <>
            <div className="h-14 rounded-xl bg-surface" />
            <div className="h-14 rounded-xl bg-surface" />
            <div className="h-14 rounded-xl bg-surface" />
          </>
        )}
      </div>
    </div>
  )
}
