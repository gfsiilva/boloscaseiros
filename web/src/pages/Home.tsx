import { useEffect, useState } from 'react'
import { CalendarClock, Heart, MapPin, MessageCircle, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import CartaoProduto from '@/components/CartaoProduto'
import { CAMPOS_PRODUTO, montarCartoes } from '@/lib/cardapio'
import { NOME_LOJA, NUMERO_WHATSAPP, numeroWhatsappValido } from '@/lib/loja'
import { urlDaImagem } from '@/lib/imagens'
import { supabase } from '@/lib/supabase'
import type { CartaoDoCardapio, Produto } from '@/lib/tipos'

// TEMPORARIO: estes textos ainda estao fixos aqui. Depois vao para o banco
// (business_settings), para a dona editar sem mexer no codigo.
const SELOS: { Icone: LucideIcon; titulo: string; texto: string }[] = [
  { Icone: Heart, titulo: 'Feito em casa', texto: 'Receitas caseiras, com carinho.' },
  {
    Icone: CalendarClock,
    titulo: 'Encomende com antecedência',
    texto: 'Escolha o dia da retirada.',
  },
  { Icone: MapPin, titulo: 'Retirada na Asa Norte 211', texto: 'Brasília - DF, sem entrega.' },
]

const QTD_DESTAQUES = 3

export default function Home() {
  const [destaques, setDestaques] = useState<CartaoDoCardapio[] | null>(null)

  useEffect(() => {
    let cancelado = false

    async function carregar() {
      const { data, error } = await supabase
        .from('products')
        .select(CAMPOS_PRODUTO)
        .eq('active', true)
        .is('deleted_at', null)
        .order('name')

      if (cancelado) return
      if (error) {
        // a Home segue funcionando sem a vitrine
        console.error('Nao foi possivel carregar os destaques:', error)
        setDestaques([])
        return
      }
      const cartoes = montarCartoes(data as unknown as Produto[])
      setDestaques(cartoes.slice(0, QTD_DESTAQUES))
    }

    carregar()

    return () => {
      cancelado = true
    }
  }, [])

  const fotoHero = urlDaImagem(destaques?.find((c) => c.imagePath)?.imagePath)

  const linkWhatsapp = `https://wa.me/${NUMERO_WHATSAPP}?text=${encodeURIComponent(
    `Olá! Vim pelo site da ${NOME_LOJA} e gostaria de fazer uma encomenda.`,
  )}`

  return (
    <div className="space-y-10">
      <section className="grid gap-6 lg:grid-cols-2 lg:items-center lg:gap-10">
        <div>
          <p className="text-sm tracking-widest text-rose">BOLOS CASEIROS</p>
          <h1 className="mt-2 text-4xl leading-tight lg:text-5xl">
            Bolos que transformam momentos em memórias
          </h1>
          <p className="mt-3 text-marrom-suave">
            Feitos em casa, com carinho. Escolha o seu bolo, o dia da retirada e finalize pelo
            WhatsApp.
          </p>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Link
              to="/cardapio"
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-caramelo-escuro px-8 font-semibold text-white hover:opacity-90"
            >
              Ver cardápio
            </Link>
            {numeroWhatsappValido() && (
              <a
                href={linkWhatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-sucesso px-8 font-semibold text-white hover:opacity-90"
              >
                <MessageCircle className="size-5" aria-hidden="true" />
                Fale no WhatsApp
              </a>
            )}
          </div>
        </div>

        <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-3xl bg-pessego text-marrom-suave">
          {fotoHero ? (
            <img
              src={fotoHero}
              alt="Bolo caseiro da Juliete"
              className="absolute inset-0 size-full object-cover"
            />
          ) : (
            'Foto em breve'
          )}
        </div>
      </section>

      <ul className="grid gap-3 sm:grid-cols-3">
        {SELOS.map(({ Icone, titulo, texto }) => (
          <li
            key={titulo}
            className="flex items-start gap-3 rounded-2xl border border-bege bg-white p-4"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-pessego text-caramelo-escuro">
              <Icone className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="font-semibold text-marrom">{titulo}</p>
              <p className="text-sm text-marrom-suave">{texto}</p>
            </div>
          </li>
        ))}
      </ul>

      {destaques === null && <p className="text-marrom-suave">Carregando os bolos...</p>}

      {destaques !== null && destaques.length > 0 && (
        <section>
          <h2 className="text-2xl">Nossos bolos</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
            {destaques.map((cartao) => (
              <CartaoProduto key={cartao.chave} cartao={cartao} />
            ))}
          </div>
          <Link
            to="/cardapio"
            className="mt-4 inline-flex min-h-12 items-center font-semibold text-caramelo-escuro underline underline-offset-2"
          >
            Ver cardápio completo
          </Link>
        </section>
      )}
    </div>
  )
}