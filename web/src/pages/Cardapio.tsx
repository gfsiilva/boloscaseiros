import { useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import CartaoProduto from '@/components/CartaoProduto'
import { CAMPOS_PRODUTO, montarCartoes } from '@/lib/cardapio'
import type { CartaoDoCardapio, Categoria, Produto } from '@/lib/tipos'

type Ordem = 'menor-preco' | 'maior-preco' | 'nome'

// Tira acentos e maiusculas para a busca achar "limao" em "Limão"
function simplificar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function ordenar(cartoes: CartaoDoCardapio[], ordem: Ordem): CartaoDoCardapio[] {
  const copia = [...cartoes]
  if (ordem === 'maior-preco') return copia.sort((a, b) => b.precoAPartirDe - a.precoAPartirDe)
  if (ordem === 'nome') return copia.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  return copia.sort((a, b) => a.precoAPartirDe - b.precoAPartirDe)
}

const campo =
  'block min-h-12 w-full rounded-xl border border-bege bg-white text-base text-marrom placeholder:text-marrom-suave/60 focus:border-caramelo focus:outline-none focus:ring-2 focus:ring-caramelo/30'

export default function Cardapio() {
  const [categorias, setCategorias] = useState<Categoria[] | null>(null)
  const [produtos, setProdutos] = useState<Produto[]>([])
  const [erro, setErro] = useState<string | null>(null)
  const [ativa, setAtiva] = useState<string>('todas')
  const [busca, setBusca] = useState('')
  const [ordem, setOrdem] = useState<Ordem>('menor-preco')

  useEffect(() => {
    let cancelado = false

    async function carregar() {
      const [resCategorias, resProdutos] = await Promise.all([
        supabase.from('categories').select('id, name').eq('active', true).order('name'),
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

      <div className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_13rem]">
        <div className="relative">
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

        <div>
          <label htmlFor="ordem" className="sr-only">
            Ordenar por
          </label>
          <select
            id="ordem"
            value={ordem}
            onChange={(e) => setOrdem(e.target.value as Ordem)}
            className={`${campo} px-4`}
          >
            <option value="menor-preco">Ordenar: menor preço</option>
            <option value="maior-preco">Ordenar: maior preço</option>
            <option value="nome">Ordenar: nome (A a Z)</option>
          </select>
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
        <div className="mt-8 rounded-2xl border border-bege bg-white p-6 text-center">
          <p className="font-semibold text-marrom">Nenhum bolo encontrado.</p>
          <p className="mt-1 text-sm text-marrom-suave">
            Tente outra palavra ou escolha outra categoria.
          </p>
          {busca !== '' && (
            <button
              type="button"
              onClick={() => setBusca('')}
              className="mt-3 inline-flex min-h-11 items-center font-semibold text-caramelo-escuro underline underline-offset-2"
            >
              Limpar busca
            </button>
          )}
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
          {cartoes.map((cartao) => (
            <CartaoProduto key={cartao.chave} cartao={cartao} />
          ))}
        </div>
      )}
    </section>
  )
}