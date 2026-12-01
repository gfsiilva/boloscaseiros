import { useState } from 'react'
import { Link } from 'react-router'
import { MessageCircle, Minus, Plus } from 'lucide-react'
import { formatarReais } from '@/lib/dinheiro'
import {
  entradaCentavos,
  personalizadoMisturado,
  temPrecoSobConsulta,
  totalCentavos,
} from '@/lib/carrinho'
import { numeroWhatsappValido } from '@/lib/loja'
import { useCarrinho } from '@/lib/useCarrinho'
import { linkDuvidasPersonalizado } from '@/lib/whatsapp'

export default function Carrinho() {
  const { itens, alterarQuantidade, remover } = useCarrinho()
  const [queroEncomendar, setQueroEncomendar] = useState(false)

  if (itens.length === 0) {
    return (
      <section>
        <h1 className="text-3xl">Meu carrinho</h1>
        <p className="mt-2 text-muted-foreground">Seu carrinho está vazio.</p>
        <Link
          to="/cardapio"
          className="mt-5 inline-flex min-h-12 items-center rounded-full bg-primary px-6 text-primary-foreground transition hover:opacity-90"
        >
          Ver o cardápio
        </Link>
      </section>
    )
  }

  const aCombinar = temPrecoSobConsulta(itens)
  const misturado = personalizadoMisturado(itens)
  const total = totalCentavos(itens)
  const entrada = entradaCentavos(total)
  const continuarLiberado = !misturado && (!aCombinar || queroEncomendar)

  const classeContinuar =
    'mt-5 flex min-h-12 w-full items-center justify-center rounded-full bg-primary px-6 text-primary-foreground transition hover:opacity-90'

  return (
    <section>
      <h1 className="text-3xl">Meu carrinho</h1>

      <div className="mt-6 grid gap-6 md:grid-cols-[1fr_20rem] md:items-start">
        <ul className="space-y-3">
          {itens.map((item) => {
            const detalhes = [item.tamanho, item.nomeSabor].filter(Boolean).join(' · ')
            return (
              <li key={item.id} className="rounded-2xl bg-card p-4">
                <div className="flex justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-lg">{item.nomeProduto}</h2>
                    {detalhes && <p className="text-sm text-muted-foreground">{detalhes}</p>}
                    {item.adicionais.length > 0 && (
                      <p className="text-sm text-muted-foreground">
                        Adicionais: {item.adicionais.map((a) => a.nome).join(', ')}
                      </p>
                    )}
                    {item.observacoes && (
                      <p className="mt-1 break-words text-sm italic text-muted-foreground">
                        Obs.: {item.observacoes}
                      </p>
                    )}
                  </div>
                  <p className="shrink-0 font-semibold text-primary">
                    {item.precoSobConsulta
                      ? 'A combinar'
                      : formatarReais(item.precoUnitarioCentavos * item.quantidade)}
                  </p>
                </div>

                <div className="mt-3 flex items-center justify-between">
                  {item.precoSobConsulta ? (
                    <span className="text-sm text-muted-foreground">1 bolo por pedido</span>
                  ) : (
                    <div className="flex items-center gap-1 rounded-full border border-border">
                      <button
                        type="button"
                        aria-label="Diminuir quantidade"
                        className="flex size-11 items-center justify-center disabled:opacity-40"
                        disabled={item.quantidade <= 1}
                        onClick={() => alterarQuantidade(item.id, item.quantidade - 1)}
                      >
                        <Minus className="size-4" />
                      </button>
                      <span className="w-8 text-center" aria-live="polite">
                        {item.quantidade}
                      </span>
                      <button
                        type="button"
                        aria-label="Aumentar quantidade"
                        className="flex size-11 items-center justify-center disabled:opacity-40"
                        disabled={item.quantidade >= item.maxPorPedido}
                        onClick={() => alterarQuantidade(item.id, item.quantidade + 1)}
                      >
                        <Plus className="size-4" />
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    className="min-h-11 px-2 text-sm text-muted-foreground underline hover:text-foreground"
                    onClick={() => remover(item.id)}
                  >
                    Remover
                  </button>
                </div>
              </li>
            )
          })}
        </ul>

        <aside className="rounded-2xl bg-secondary p-5 md:sticky md:top-6">
          <h2 className="text-xl">Resumo</h2>

          {aCombinar ? (
            <div className="mt-3 text-sm">
              <p className="font-semibold text-primary">Valor a combinar pelo WhatsApp</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Não há entrada agora. Tamanho e valor são combinados com a loja.
              </p>
            </div>
          ) : (
            <>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt>Total</dt>
                  <dd className="font-semibold">{formatarReais(total)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Entrada (50%)</dt>
                  <dd className="font-semibold text-primary">{formatarReais(entrada)}</dd>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <dt>Saldo na retirada</dt>
                  <dd>{formatarReais(total - entrada)}</dd>
                </div>
              </dl>

              <p className="mt-3 text-xs text-muted-foreground">
                A entrada de 50% confirma o seu pedido. Você combina o pagamento pelo WhatsApp.
              </p>
            </>
          )}

          {misturado && (
            <p
              role="alert"
              className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"
            >
              O Caseirinho Personalizado precisa ser pedido sozinho. Remova os outros bolos (ou o
              personalizado) para continuar.
            </p>
          )}

          {aCombinar && !misturado && (
            <>
              <label className="mt-4 flex min-h-11 cursor-pointer items-start gap-3 text-sm text-marrom">
                <input
                  type="checkbox"
                  checked={queroEncomendar}
                  onChange={(e) => setQueroEncomendar(e.target.checked)}
                  className="mt-0.5 size-6 shrink-0 accent-primary"
                />
                <span>Quero encomendar</span>
              </label>
              <p className="mt-1 text-xs text-muted-foreground">
                Toda personalização, tamanho e valor são combinados pelo WhatsApp. Só siga com o
                pedido se você realmente quer encomendar, porque ele reserva um horário da agenda.
                Se tem apenas dúvidas, fale com a gente pelo WhatsApp.
              </p>
            </>
          )}

          {continuarLiberado ? (
            <Link to="/agendamento" className={classeContinuar}>
              Continuar
            </Link>
          ) : (
            <button
              type="button"
              disabled
              className={`${classeContinuar} cursor-not-allowed opacity-50`}
            >
              Continuar
            </button>
          )}

          {aCombinar && !misturado && numeroWhatsappValido() && (
            <a
              href={linkDuvidasPersonalizado()}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-sucesso px-6 font-semibold text-white transition hover:opacity-90"
            >
              <MessageCircle className="size-5" aria-hidden="true" />
              Só tenho dúvidas
            </a>
          )}

          <Link
            to="/cardapio"
            className="mt-2 flex min-h-11 w-full items-center justify-center text-sm text-muted-foreground underline"
          >
            Adicionar mais bolos
          </Link>
        </aside>
      </div>
    </section>
  )
}