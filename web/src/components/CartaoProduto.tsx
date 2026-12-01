import { Cake, Plus } from 'lucide-react'
import { Link } from 'react-router'
import { formatarReais } from '@/lib/dinheiro'
import { urlDaImagem } from '@/lib/imagens'
import type { CartaoDoCardapio } from '@/lib/tipos'

export default function CartaoProduto({ cartao }: { cartao: CartaoDoCardapio }) {
  const variosTamanhos = cartao.tamanhos.length > 1
  const urlFoto = urlDaImagem(cartao.imagePath)

  return (
    <Link
      to={`/produto/${cartao.idDoLink}`}
      className="group flex overflow-hidden rounded-3xl border border-rosa-borda bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:flex-col"
    >
      <div className="relative flex min-h-28 w-28 shrink-0 items-center justify-center overflow-hidden bg-rosa-claro text-center text-xs text-muted-foreground sm:aspect-[4/3] sm:min-h-0 sm:w-full sm:text-sm">
        {urlFoto ? (
          <img
            src={urlFoto}
            alt={cartao.nome}
            loading="lazy"
            className="absolute inset-0 size-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <Cake className="size-8 text-rose/60 sm:size-10" aria-hidden="true" />
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col p-3 sm:p-4">
        <div className="flex flex-wrap gap-2">
          {cartao.prontaEntrega && (
            <span className="rounded-full bg-sucesso px-2.5 py-0.5 text-xs text-white">
              Pronta entrega
            </span>
          )}
          {cartao.encomenda && (
            <span className="rounded-full bg-rosa-claro px-2.5 py-0.5 text-xs font-medium text-primary">
              Sob encomenda
            </span>
          )}
          {cartao.selo && (
            <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-marrom">
              {cartao.selo}
            </span>
          )}
        </div>

        <h2 className="mt-2 text-lg sm:text-base lg:text-lg">{cartao.nome}</h2>

        {cartao.descricao && (
          <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
            {cartao.descricao}
          </p>
        )}

        {variosTamanhos && (
          <p className="mt-1 text-xs text-muted-foreground">
            Tamanhos: {cartao.tamanhos.join(' · ')}
          </p>
        )}

        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <p className="text-base font-semibold text-primary sm:text-lg">
            {cartao.valorACombinar
              ? 'Valor a combinar'
              : `${variosTamanhos ? 'a partir de ' : ''}${formatarReais(cartao.precoAPartirDe)}`}
          </p>
          <span
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition group-hover:scale-110"
          >
            <Plus className="size-5" />
          </span>
        </div>
      </div>
    </Link>
  )
}