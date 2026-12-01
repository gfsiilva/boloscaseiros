import { useEffect, useState } from 'react'
import {
  CalendarClock,
  Heart,
  MapPin,
  MessageCircle,
  Sparkles,
  type LucideIcon,
} from 'lucide-react'
import { Link } from 'react-router'
import CartaoProduto from '@/components/CartaoProduto'
import { CAMPOS_PRODUTO, montarCartoes } from '@/lib/cardapio'
import { urlDaImagem } from '@/lib/imagens'
import { NOME_LOJA, NUMERO_WHATSAPP, numeroWhatsappValido } from '@/lib/loja'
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
    <div className="space-y-12">
      <section className="relative overflow-hidden rounded-[2rem] bg-linear-to-br from-rosa-claro via-white to-rosa-claro p-6 sm:p-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 size-44 rounded-full bg-rose/15"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-14 -left-12 size-48 rounded-full bg-rose/10"
        />

        <div className="relative grid gap-8 lg:grid-cols-2 lg:items-center lg:gap-10">
          <div>
            <p className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold tracking-widest text-primary shadow-sm">
              <Sparkles className="size-3.5" aria-hidden="true" />
              BOLOS CASEIROS
            </p>
            <h1 className="mt-3 text-4xl leading-tight lg:text-5xl">
              Bolos que transformam momentos em{' '}
              <span className="text-primary">memórias</span>
            </h1>
            <p className="mt-3 text-marrom-suave">
              Feitos em casa, com carinho. Escolha o seu bolo, o dia da retirada e finalize pelo
              WhatsApp.
            </p>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Link
                to="/cardapio"
                className="inline-flex min-h-12 items-center justify-center rounded-full bg-primary px-8 font-semibold text-primary-foreground shadow-md shadow-rose/30 transition hover:-translate-y-0.5 hover:opacity-95"
              >
                Ver cardápio
              </Link>
              {numeroWhatsappValido() && (
                <a
                  href={linkWhatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-sucesso px-8 font-semibold text-white shadow-md transition hover:-translate-y-0.5 hover:opacity-95"
                >
                  <MessageCircle className="size-5" aria-hidden="true" />
                  Fale no WhatsApp
                </a>
              )}
            </div>
          </div>

          <div className="relative aspect-[4/3] overflow-hidden rounded-[2rem] border-4 border-white bg-rosa-claro shadow-lg">
            {fotoHero ? (
              <img
                src={fotoHero}
                alt="Bolo caseiro da Juliete"
                className="absolute inset-0 size-full object-cover"
              />
            ) : (
              <span className="flex size-full items-center justify-center text-marrom-suave">
                Foto em breve
              </span>
            )}
            <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-primary shadow">
              <Heart className="size-3.5 fill-current" aria-hidden="true" />
              Feito com carinho
            </span>
          </div>
        </div>
      </section>

      <ul className="grid gap-3 sm:grid-cols-3">
        {SELOS.map(({ Icone, titulo, texto }) => (
          <li
            key={titulo}
            className="flex items-start gap-3 rounded-3xl border border-rosa-borda bg-white p-4 shadow-sm"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-rosa-claro text-primary">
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
          <div className="text-center">
            <p className="text-xs font-semibold tracking-widest text-primary">NOSSO CARDÁPIO</p>
            <h2 className="mt-1 text-3xl">Nossos bolos</h2>
            <Heart className="mx-auto mt-2 size-4 fill-rose text-rose" aria-hidden="true" />
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
            {destaques.map((cartao) => (
              <CartaoProduto key={cartao.chave} cartao={cartao} />
            ))}
          </div>

          <div className="mt-6 text-center">
            <Link
              to="/cardapio"
              className="inline-flex min-h-12 items-center rounded-full border-2 border-primary px-8 font-semibold text-primary transition hover:bg-rosa-claro"
            >
              Ver cardápio completo
            </Link>
          </div>
        </section>
      )}
    </div>
  )
}