// @vitest-environment jsdom
import { useState } from 'react'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { neighborIds, useFocusRescue } from '@/lib/use-focus-rescue'

afterEach(cleanup)

/** Lista de botões que se tiram; `lento` = só saem quando alguém clica em "servidor respondeu". */
function Lista({ itens, lento = false }: { itens: string[]; lento?: boolean }) {
  const [lista, setLista] = useState(itens)
  const [saindo, setSaindo] = useState<string | null>(null)
  const rescue = useFocusRescue()
  const id = (nome: string) => `item-${nome}`
  const tirar = (nome: string) => setLista((prev) => prev.filter((n) => n !== nome))
  return (
    <>
      <h2 id="titulo" tabIndex={-1}>
        título
      </h2>
      {lista.map((nome) => (
        <button
          key={nome}
          id={id(nome)}
          disabled={saindo != null && saindo !== nome}
          onClick={() => {
            rescue(...neighborIds(lista, nome, id), 'titulo')
            if (lento) setSaindo(nome)
            else tirar(nome)
          }}
        >
          {nome}
        </button>
      ))}
      <input aria-label="outro" />
      <button
        onClick={() => {
          tirar(saindo!)
          setSaindo(null)
        }}
      >
        servidor respondeu
      </button>
    </>
  )
}

function usar(nome: string) {
  const botao = screen.getByRole('button', { name: nome })
  botao.focus()
  fireEvent.click(botao)
}

describe('useFocusRescue', () => {
  it('vai ao vizinho seguinte, senão ao anterior, senão ao título', () => {
    render(<Lista itens={['a', 'b', 'c']} />)
    usar('b')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'c' }))
    usar('c')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'a' }))
    usar('a')
    expect(document.activeElement).toBe(screen.getByRole('heading'))
  })

  it('espera o botão sair e o vizinho destravar, sem pular para o título', () => {
    render(<Lista itens={['a', 'b']} lento />)
    usar('a')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'a' }))
    fireEvent.click(screen.getByRole('button', { name: 'servidor respondeu' }))
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'b' }))
  })

  it('sem foco no botão (Safari com mouse) não faz nada', () => {
    render(<Lista itens={['a', 'b']} />)
    fireEvent.click(screen.getByRole('button', { name: 'a' }))
    expect(document.activeElement).toBe(document.body)
  })

  it('resgata o foco que o diálogo do Radix puxou para a própria caixa', () => {
    render(
      <div role="dialog" tabIndex={-1}>
        <Lista itens={['a', 'b']} lento />
      </div>,
    )
    usar('a')
    screen.getByRole('dialog').focus()
    fireEvent.click(screen.getByRole('button', { name: 'servidor respondeu' }))
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'b' }))
  })

  it('não puxa o foco de quem já foi para outro controle', () => {
    render(<Lista itens={['a', 'b']} lento />)
    usar('a')
    const campo = screen.getByRole('textbox', { name: 'outro' })
    campo.focus()
    fireEvent.click(screen.getByRole('button', { name: 'servidor respondeu' }))
    expect(document.activeElement).toBe(campo)
  })
})
