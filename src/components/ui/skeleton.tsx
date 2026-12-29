/**
 * Esqueleto de carregamento de uma seção que busca no cliente (listas, salvos, despensa): o desenho do que
 * vem, mais o texto de "carregando" para o leitor de tela. Sem `label` é só o desenho, para a tela que já
 * anuncia o carregamento numa região viva própria (que persiste entre buscas). Dentro de uma região viva que
 * só tem o esqueleto, use `inLiveRegion`: o texto vai, sem um `status` aninhado. A animação respeita
 * `prefers-reduced-motion` (gate global no globals.css).
 *
 * O esqueleto é mais baixo que o conteúdo: `data-carregando` esconde o rodapé enquanto ele está na tela
 * (regra no globals.css), senão o rodapé pinta logo abaixo e salta quando o conteúdo chega. `form` é o desenho
 * alto de um formulário: empurra o que vem depois dele para fora da tela, onde o salto não aparece.
 */
export function LoadingSkeleton({
  label,
  shape = 'rows',
  inLiveRegion = false,
}: {
  label?: string
  shape?: 'rows' | 'cards' | 'form'
  inLiveRegion?: boolean
}) {
  return (
    <div data-carregando="" role={label && !inLiveRegion ? 'status' : undefined}>
      {label && <span className="sr-only">{label}</span>}
      <div
        aria-hidden
        className={
          shape === 'cards'
            ? 'grid animate-pulse gap-4 sm:grid-cols-2'
            : shape === 'form'
              ? 'flex max-w-xl animate-pulse flex-col gap-6'
              : 'flex animate-pulse flex-col gap-2'
        }
      >
        {shape === 'cards' ? (
          <>
            <div className="h-56 rounded-xl bg-surface" />
            <div className="h-56 rounded-xl bg-surface max-sm:hidden" />
          </>
        ) : shape === 'form' ? (
          // Alturas do formulário de Perfil sem links: nome, @, e-mail, bio, habilidade, links e Salvar.
          ['h-[3.75rem]', 'h-[4.75rem]', 'h-[4.75rem]', 'h-[8.5rem]', 'h-[4.75rem]', 'h-[4.5rem]', 'h-9'].map(
            (height, i) => <div key={i} className={`${height} shrink-0 rounded-xl bg-surface`} />,
          )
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
