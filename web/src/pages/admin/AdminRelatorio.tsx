import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router'
import LimpezaContatos from '@/components/admin/LimpezaContatos'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'

type Status = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'expired'

type Pedido = {
  order_id: string
  short_code?: string | null
  status: Status
  customer_name: string
  customer_phone: string
  pickup_date: string
  pickup_time: string
  notes: string | null
  total_cents: number
  paid_cents: number
  price_on_request?: boolean | null
  items?:
    | {
        product_name: string
        flavor_name: string | null
        quantity: number
        addons?: { addon_name: string }[] | null
      }[]
    | null
}

// a funcao admin_list_orders devolve no maximo 200 pedidos por consulta
const LIMITE = 200

const rotulo: Record<Status, string> = {
  pending: 'Aguardando PIX',
  confirmed: 'Confirmado',
  completed: 'Entregue',
  cancelled: 'Cancelado',
  expired: 'Expirado',
}

// data de hoje (ou de dias atras) no fuso da loja, no formato AAAA-MM-DD
function diaDaLoja(diasAtras: number) {
  const data = new Date(Date.now() - diasAtras * 24 * 60 * 60 * 1000)
  return data.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
}

function dataBr(iso: string) {
  const [ano, mes, dia] = iso.split('-')
  return `${dia}/${mes}/${ano}`
}

function brl(centavos: number) {
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function descricao(p: Pedido) {
  return (p.items ?? []).map((i) => {
    const sabor = i.flavor_name ? ` - ${i.flavor_name}` : ''
    const extras = (i.addons ?? []).map((a) => a.addon_name).join(', ')
    return `${i.quantity}x ${i.product_name}${sabor}${extras ? ` (+ ${extras})` : ''}`
  })
}

function Folha({ pedidos, de, ate }: { pedidos: Pedido[]; de: string; ate: string }) {
  const validos = pedidos.filter((p) => p.status === 'confirmed' || p.status === 'completed')
  const total = validos.reduce((s, p) => s + p.total_cents, 0)
  const recebido = validos.reduce((s, p) => s + p.paid_cents, 0)

  return (
    <div className="text-sm text-black">
      <h2 className="text-lg font-semibold">Juliete Bolos Caseiros - Relatório de pedidos</h2>
      <p>{`Retiradas de ${dataBr(de)} a ${dataBr(ate)}`}</p>
      <p className="mb-3 font-semibold">
        {`${validos.length} pedidos confirmados ou entregues | Valor: ${brl(total)} | Recebido: ${brl(recebido)}`}
      </p>

      <table className="w-full border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-black">
            <th className="py-1 pr-2">Retirada</th>
            <th className="py-1 pr-2">Cliente</th>
            <th className="py-1 pr-2">Pedido</th>
            <th className="py-1 pr-2">Situação</th>
            <th className="py-1 text-right">Valor</th>
          </tr>
        </thead>
        <tbody>
          {pedidos.map((p) => (
            <tr key={p.order_id} className="break-inside-avoid border-b border-gray-300 align-top">
              <td className="py-1 pr-2">
                {dataBr(p.pickup_date)}
                <br />
                {p.pickup_time.slice(0, 5)}
              </td>
              <td className="py-1 pr-2">
                {p.customer_name}
                <br />
                {p.customer_phone.startsWith('removido-') ? 'Contato apagado' : p.customer_phone}
              </td>
              <td className="py-1 pr-2">
                <strong>{'#' + (p.short_code ?? p.order_id.slice(0, 6).toUpperCase())}</strong>
                {descricao(p).map((linha, k) => (
                  <div key={k}>{linha}</div>
                ))}
                {p.notes && <div className="italic">{'Obs.: ' + p.notes}</div>}
              </td>
              <td className="py-1 pr-2">{rotulo[p.status]}</td>
              <td className="py-1 text-right">
                {p.price_on_request ? 'Sob consulta' : brl(p.total_cents)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function AdminRelatorio() {
  const [de, setDe] = useState(() => diaDaLoja(6))
  const [ate, setAte] = useState(() => diaDaLoja(0))
  const [resultado, setResultado] = useState<{
    chave: string
    pedidos: Pedido[]
    erro: string | null
  }>({ chave: '', pedidos: [], erro: null })

  const chave = `${de}|${ate}`
  const periodoValido = de !== '' && ate !== '' && de <= ate

  useEffect(() => {
    if (!periodoValido) return
    let ativo = true
    // o banco filtra pela data de retirada
    supabase
      .rpc('admin_list_orders', { p_statuses: null, p_from: de, p_to: ate, p_limit: LIMITE })
      .then(({ data, error }) => {
        if (!ativo) return
        setResultado({
          chave: `${de}|${ate}`,
          pedidos: Array.isArray(data) ? (data as unknown as Pedido[]) : [],
          erro: error?.message ?? null,
        })
      })
    return () => {
      ativo = false
    }
  }, [de, ate, periodoValido])

  // so mostra o resultado quando ele pertence ao periodo escolhido
  const pronto = periodoValido && resultado.chave === chave
  const doPeriodo = pronto ? resultado.pedidos : []
  const incompleto = doPeriodo.length >= LIMITE

  const podeGerar = pronto && !resultado.erro && doPeriodo.length > 0 && !incompleto

  function gerarPdf() {
    const tituloAntigo = document.title
    document.title = `relatorio-bolos ${de} a ${ate}`
    window.print()
    document.title = tituloAntigo
  }

  const campo = 'mt-1 block rounded-lg border border-[#f3d9d7] bg-white px-3 py-2 text-sm'

  return (
    <div className="mx-auto max-w-6xl">
      <style>{`
        .folha-impressao { display: none; }
        @media print {
          @page { margin: 12mm; }
          body > *:not(.folha-impressao) { display: none !important; }
          .folha-impressao { display: block; background: white; }
        }
      `}</style>

      <Link to="/admin/pedidos" className="text-sm underline">
        Voltar para Pedidos
      </Link>
      <h1 className="mt-2 text-3xl font-semibold text-[#4b3027]">Relatório</h1>
      <p className="mb-4 text-sm text-muted-foreground">
        Escolha o período, clique em gerar e selecione "Salvar como PDF".
      </p>

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="text-sm">
          De
          <input type="date" value={de} onChange={(e) => setDe(e.target.value)} className={campo} />
        </label>
        <label className="text-sm">
          Até
          <input type="date" value={ate} onChange={(e) => setAte(e.target.value)} className={campo} />
        </label>
        <Button disabled={!podeGerar} onClick={gerarPdf}>
          Gerar PDF
        </Button>
      </div>

      {!periodoValido && <p className="text-sm">Escolha um período válido.</p>}
      {periodoValido && !pronto && <p className="text-sm">Carregando...</p>}
      {pronto && resultado.erro && <p className="text-sm text-destructive">{resultado.erro}</p>}
      {incompleto && (
        <p className="mb-3 text-sm text-destructive">
          O período chegou ao limite de {LIMITE} pedidos. Escolha um período menor.
        </p>
      )}
      {pronto && !resultado.erro && doPeriodo.length === 0 && (
        <p className="text-sm text-muted-foreground">Nenhum pedido nesse período.</p>
      )}

      {podeGerar && (
        <>
          <div className="overflow-x-auto rounded-xl border border-[#f3d9d7] bg-white p-4">
            <Folha pedidos={doPeriodo} de={de} ate={ate} />
          </div>
          {createPortal(
            <div className="folha-impressao">
              <Folha pedidos={doPeriodo} de={de} ate={ate} />
            </div>,
            document.body,
          )}
        </>
      )}

      <LimpezaContatos />
    </div>
  )
}