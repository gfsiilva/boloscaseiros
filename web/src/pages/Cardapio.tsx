import { useEffect, useRef, useState } from 'react'
import { Check, Search, SlidersHorizontal } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import CartaoProduto from '@/components/CartaoProduto'
import { CAMPOS_PRODUTO, montarCartoes } from '@/lib/cardapio'
import type { CartaoDoCardapio, Categoria, Produto } from '@/lib/tipos'

type Ordem = 'menor-preco' | 'maior-preco' | 'nome'

const ORDENS: { valor: Ordem; texto: string }[] = [
  { valor: 'menor-preco', texto: 'Menor preço' },
  { valor: 'maior-preco', texto: 'Maior preço' },
  { valor: 'nome', texto: 'Nome (A a Z)' },
]

// Tira acentos e maiusculas para a busca achar "limao" em "Limão"
function simplificar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

// Cards com valor a combinar (sem preco) ficam sempre no fim, em qualquer ordem
function ordenar(cartoes: CartaoDoCardapio[], ordem: Ordem): CartaoDoCardapio[] {
  const comparar = (a: CartaoDoCardapio, b: CartaoDoCardapio): number => {
    if (ordem === 'maior-preco') return b.precoAPartirDe - a.precoAPartirDe
    if (ordem === 'nome') return a.nome.localeCompare(b.nome, 'pt-BR')
    return a.precoAPartirDe - b.precoAPartirDe
  }
  return [...cartoes].sort((a, b) => {
    if (a.valorACombinar !== b.valorACombinar) return a.valorACombinar ? 1 : -1
    return comparar(a, b)
  })
}

const campo =
  'block min-h-12 w-full rounded-xl border border-border bg-white text-base text-marrom placeholder:text-marrom-suave/60 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30'

export default function Cardapio() {
  const [categorias, setCategorias] = useState<Categoria[] | null>(null)
  const [produtos, setProdutos] = useState<Produto[]>([])
  const [erro, setErro] = useState<string | null>(null)
  const [ativa, setAtiva] = useState<string>('todas')
  const [busca, setBusca] = useState('')
  const [ordem, setOrdem] = useState<Ordem>('menor-preco')
  const [menuAberto, setMenuAberto] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelado = false

    async function carregar() {
      const [resCategorias, resProdutos] = await Promise.all([
        supabase
          .from('categories')
          .select('id, name, sort_order, description')
          .eq('active', true)
          .order('sort_order')
          .order('name'),
        supabase
          .from('products')
          .select(CAMPOS_PRODUTO)
          .eq('active', true)
          .is('deleted_at', null)
          .order('name'),
      ])

      if (cancelado) return
      if (resCategorias.error) return setErro(resCategorias.error.message)
      if (resProdutos.error) return setErro(resProdutos.error.message)

      setCategorias(resCategorias.data as Categoria[])
      setProdutos(resProdutos.data as unknown as Produto[])
    }

    carregar()

    return () => {
      cancelado = true
    }
  }, [])

  // Com o menu aberto: toque fora ou tecla Esc fecham
  useEffect(() => {
    if (!menuAberto) return

    const aoTocarFora = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuAberto(false)
      }
    }
    const aoApertarTecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuAberto(false)
    }

    document.addEventListener('pointerdown', aoTocarFora)
    document.addEventListener('keydown', aoApertarTecla)
    return () => {
      document.removeEventListener('pointerdown', aoTocarFora)
      document.removeEventListener('keydown', aoApertarTecla)
    }
  }, [menuAberto])

  if (erro) {
    return <p className="text-destructive">Não foi possível carregar o cardápio: {erro}</p>
  }

  if (categorias === null) {
    return <p className="text-muted-foreground">Carregando o cardápio...</p>
  }

  // 1) categoria, 2) agrupa os tamanhos, 3) busca, 4) ordem
  const daCategoria =
    ativa === 'todas' ? produtos : produtos.filter((p) => p.category_id === ativa)
  const termo = simplificar(busca.trim())
  const encontrados = montarCartoes(daCategoria).filter(
    (c) => termo === '' || simplificar(`${c.nome} ${c.descricao ?? ''}`).includes(termo),
  )
  const cartoes = ordenar(encontrados, ordem)

  // "Todos" sem busca: uma secao por categoria, na ordem do banco
  const emSecoes = ativa === 'todas' && termo === ''
  const secoes = categorias
    .map((c) => ({
      categoria: c,
      cartoes: ordenar(
        montarCartoes(produtos.filter((p) => p.category_id === c.id)),
        ordem,
      ),
    }))
    .filter((s) => s.cartoes.length > 0)

  const classePilula = (selecionada: boolean) =>
    `shrink-0 rounded-full px-4 py-2.5 text-sm transition ${
      selecionada
        ? 'bg-primary text-primary-foreground'
        : 'bg-secondary text-foreground hover:bg-accent'
    }`

  return (
    <section>
      <h1 className="text-3xl">Nosso cardápio</h1>
      <p className="mt-1 text-muted-foreground">Bolos caseiros para todas as ocasiões.</p>

      <div className="mt-5 flex gap-2">
        <div className="relative min-w-0 flex-1">
          <label htmlFor="busca" className="sr-only">
            Buscar bolo
          </label>
          <Search
            className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-marrom-suave"
            aria-hidden="true"
          />
          <input
            id="busca"
            type="search"
            autoComplete="off"
            placeholder="Buscar bolo"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className={`${campo} pl-12 pr-4`}
          />
        </div>

        <div ref={menuRef} className="relative shrink-0">
          <button
            type="button"
            aria-label="Ordenar o cardápio"
            aria-haspopup="menu"
            aria-expanded={menuAberto}
            onClick={() => setMenuAberto((aberto) => !aberto)}
            className="relative flex size-12 items-center justify-center rounded-xl border border-border bg-white text-marrom hover:border-primary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
          >
            <SlidersHorizontal className="size-5" aria-hidden="true" />
            {ordem !== 'menor-preco' && (
              <span
                className="absolute right-2 top-2 size-2.5 rounded-full bg-primary"
                aria-hidden="true"
              />
            )}
          </button>

          {menuAberto && (
            <div
              role="menu"
              aria-label="Ordenar por"
              className="absolute right-0 top-full z-30 mt-2 w-56 rounded-xl border border-border bg-white p-1 shadow-lg"
            >
              <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-marrom-suave">
                Ordenar por
              </p>
              {ORDENS.map((o) => (
                <button
                  key={o.valor}
                  type="button"
                  role="menuitemradio"
                  aria-checked={ordem === o.valor}
                  onClick={() => {
                    setOrdem(o.valor)
                    setMenuAberto(false)
                  }}
                  className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-sm hover:bg-muted ${
                    ordem === o.valor ? 'font-semibold text-primary' : 'text-marrom'
                  }`}
                >
                  {o.texto}
                  {ordem === o.valor && <Check className="size-4" aria-hidden="true" />}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          aria-pressed={ativa === 'todas'}
          className={classePilula(ativa === 'todas')}
          onClick={() => setAtiva('todas')}
        >
          Todos
        </button>
        {categorias.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={ativa === c.id}
            className={classePilula(ativa === c.id)}
            onClick={() => setAtiva(c.id)}
          >
            {c.name}
          </button>
        ))}
      </div>

      {cartoes.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-border bg-white p-6 text-center">
          <p className="font-semibold text-marrom">Nenhum bolo encontrado.</p>
          <p className="mt-1 text-sm text-marrom-suave">
            Tente outra palavra ou escolha outra categoria.
          </p>
          {busca !== '' && (
            <button
              type="button"
              onClick={() => setBusca('')}
              className="mt-3 inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-2"
            >
              Limpar busca
            </button>
          )}
        </div>
      ) : emSecoes ? (
        <div className="mt-6 space-y-10">
          {secoes.map(({ categoria, cartoes: lista }) => (
            <section key={categoria.id}>
              <h2 className="text-2xl">{categoria.name}</h2>
              {categoria.description && (
                <p className="mt-1 text-sm text-muted-foreground">{categoria.description}</p>
              )}
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
                {lista.map((cartao) => (
                  <CartaoProduto key={cartao.chave} cartao={cartao} />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
          {cartoes.map((cartao) => (
            <CartaoProduto key={cartao.chave} cartao={cartao} />
          ))}
        </div>
      )}
    </section>
  )
}