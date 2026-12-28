'use client'
/**
 * Botão Seguir COMPACTO do trilho "Cozinheiros pra seguir" (#278) — versão densa do botão do perfil
 * (`ProfileFollowSection`), SEM contador de seguidores e SEM GET-no-mount: o estado é semeado por prop
 * (zero fetch por item — evita N requisições num trilho de N cartões). O trilho EXCLUI os já-seguidos no
 * servidor (todo item nasce "não-seguindo"); o diretório `/cooks` logado os mantém com `initialFollowing`.
 *
 * Reusa o seam `useFollowToggle` (mesma lógica otimista + revert do perfil). Otimismo no clique; no erro
 * reverte e mostra um aviso neutro curto. NÃO remove o cartão ao seguir (evita salto de layout) — só
 * troca o rótulo pra "Seguindo".
 */
import { followInviteClassName } from '@/components/button'
import { Button } from '@/components/ui/button'
import { useFollowToggle } from '@/hooks/use-follow-toggle'
import { cn } from '@/lib/utils'

export type CookFollowLabels = {
  seguir: string
  seguindo: string
  erroSeguir: string
}

export function CookFollowButton({
  handle,
  initialFollowing = false,
  labels,
}: {
  handle: string
  initialFollowing?: boolean
  labels: CookFollowLabels
}) {
  const { isFollowing, busy, error, toggle } = useFollowToggle({ handle, initialFollowing })

  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        type="button"
        size="sm"
        variant={isFollowing ? 'secondary' : 'outline'}
        onClick={() => void toggle()}
        disabled={busy}
        aria-pressed={isFollowing}
        aria-busy={busy}
        // Mesma pílula nos dois estados (não muda de forma ao clicar). "Seguir" é o convite (tinta de páprica);
        // "Seguindo" é estado já feito, discreto: nunca o botão mais forte do cartão.
        className={cn(
          'rounded-full disabled:opacity-70',
          isFollowing ? 'text-muted' : followInviteClassName,
        )}
      >
        {isFollowing ? labels.seguindo : labels.seguir}
      </Button>
      {error && (
        <span role="alert" className="text-xs font-medium text-fg">
          {labels.erroSeguir}
        </span>
      )}
    </div>
  )
}
