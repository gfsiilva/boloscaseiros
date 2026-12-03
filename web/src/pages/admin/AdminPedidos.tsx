import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'

type Status = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'expired'

type Adicional = { addon_name: string; unit_price_cents: number }
type Item = {
  product_name: string
  flavor_name: string | null
  unit_price_cents: number
  quantity: number
  addons?: Adicional[] | null
}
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
  remaining_cents: number
  is_express?: boolean | null
  price_on_request?: boolean | null
  items?: Item[] | null
}

const filtros: { valor: Status | null; rotulo: string }[] = [
  { valor: null, rotulo: 'Todos' },
  { valor: 'pending', rotulo: 'Aguardando' },
  { valor: 'confirmed', rotulo: 'Confirmados' },
  { valor: 'completed', rotulo: 'Retirados' },
  { valor: 'cancelled', rotulo: 'Cancelados' },
  { valor: 'expired', rotulo: 'Expirados' },
]

const rotuloStatus: Record<Status, string> = {
  pending: 'Aguardando pagamento',
  confirmed: 'Confirmado',
  completed: 'Retirado e pago',
  cancelled: 'Cancelado',
  expired: 'Expirado',
}

const corStatus: Record<Status, string> = {
  pending: 'bg-[#fde2da] text-[#8f5a30]',
  confirmed: 'bg-[#e4ead9] text-[#5a6a4a]',
  completed: 'bg-[#788668] text-white',
  cancelled: 'bg-[#f3d9d7] text-[#bf5068]',
  expired: 'bg-[#e9dccb] text-[#7a5f52]',
}

function brl(centavos: number) {
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function dataBr(iso: string) {
  const [, mes, dia] = iso.split('-')
  return `${dia}/${mes}`
}

function PedidoCard({ p, aoMudar }: { p: Pedido; aoMudar: () => void }) {
  const [aberto, setAberto] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [valorSinal, setValorSinal] = useState('')
  const [saldoRecebido, setSaldoRecebido] = useState(true)

  async function chamar(nome: string, args: Record<string, unknown>) {
    setOcupado(true)
    setErro(null)
    const { error } = await supabase.rpc(nome, args)
    setOcupado(false)
    return error ? error.message : null
  }

  async function confirmar() {
    let centavos: number | null = null
    if (valorSinal.trim() !== '') {
      const numero = parseFloat(valorSinal.replace(',', '.'))
      if (Number.isNaN(numero) || numero < 0) {
        setErro('Valor inv\u00e1lido.')
        return
      }
      centavos = Math.round(numero * 100)
    }
    const msg = await chamar('admin_confirm_order', {
      p_order_id: p.order_id,
      p_amount_cents: centavos,
    })
    if (msg) setErro(msg)
    else aoMudar()
  }

  async function concluir() {
    const msg = await chamar('admin_complete_order', {
      p_order_id: p.order_id,
      p_balance_received: saldoRecebido,
    })
    if (msg) setErro(msg)
    else aoMudar()
  }

  async function cancelar() {
    if (!window.confirm(`Cancelar o pedido de ${p.customer_name}?`)) return
    const msg = await chamar('admin_cancel_order', { p_order_id: p.order_id })
    if (msg) setErro(msg)
    else aoMudar()
  }

  async function reativar() {
    let msg = await chamar('admin_reactivate_order', {
      p_order_id: p.order_id,
      p_force: false,
    })
    if (msg && window.confirm(`${msg}\n\nQuer for\u00e7ar a reativa\u00e7\u00e3o mesmo assim?`)) {
      msg = await chamar('admin_reactivate_order', {
        p_order_id: p.order_id,
        p_force: true,
      })
    }
    if (msg) setErro(msg)
    else aoMudar()
  }

  const codigo = p.short_code ?? p.order_id.slice(0, 6).toUpperCase()

  return (
    <article className="rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs text-muted-foreground">#{codigo}</p>
          <p className="font-medium text-foreground">{p.customer_name}</p>
          <p className="text-sm text-muted-foreground">{p.customer_phone}</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-medium ${corStatus[p.status]}`}>
          {rotuloStatus[p.status]}
        </span>
      </div>

      <p className="mt-3 text-sm text-foreground">
        Retirada: {dataBr(p.pickup_date)} {'\u00e0s'} {p.pickup_time.slice(0, 5)}
        {p.is_express ? ' \u00b7 Expresso' : ''}
      </p>
      <p className="text-sm text-foreground">
        {p.price_on_request ? 'Valor sob consulta' : `Total ${brl(p.total_cents)}`}
        {p.paid_cents > 0 ? ` \u00b7 Pago ${brl(p.paid_cents)}` : ''}
        {p.remaining_cents > 0 && !p.price_on_request ? ` \u00b7 Falta ${brl(p.remaining_cents)}` : ''}
      </p>

      <button
        type="button"
        onClick={() => setAberto(!aberto)}
        className="mt-2 text-sm font-medium text-[var(--caramelo-escuro)] underline"
      >
        {aberto ? 'Ocultar detalhes' : 'Ver detalhes'}
      </button>

      {aberto && (
        <div className="mt-3 rounded-lg bg-muted p-3 text-sm">
          <ul className="space-y-1">
            {(p.items ?? []).map((i, idx) => (
              <li key={idx}>
                {i.quantity}x {i.product_name}
                {i.flavor_name ? ` (${i.flavor_name})` : ''} {'\u2013'} {brl(i.unit_price_cents * i.quantity)}
                {(i.addons ?? []).map((a, k) => (
                  <div key={k} className="pl-4 text-muted-foreground">
                    + {a.addon_name} ({brl(a.unit_price_cents)})
                  </div>
                ))}
              </li>
            ))}
          </ul>
          {p.notes && (
            <p className="mt-2 text-muted-foreground">
              {'Observa\u00e7\u00f5es: '}
              {p.notes}
            </p>
          )}
        </div>
      )}

      {(p.status === 'pending' || p.status === 'confirmed') && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {p.status === 'pending' && (
            <>
              <input
                value={valorSinal}
                onChange={(e) => setValorSinal(e.target.value)}
                inputMode="decimal"
                placeholder={'Sinal recebido em R$ (vazio = 50%)'}
                className="w-56 rounded-md border border-border bg-background px-3 py-2 text-sm"
              />
              <Button onClick={confirmar} disabled={ocupado}>
                {'Confirmar pagamento'}
              </Button>
            </>
          )}
          {p.status === 'confirmed' && (
            <>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={saldoRecebido}
                  onChange={(e) => setSaldoRecebido(e.target.checked)}
                />
                {'Saldo recebido na retirada'}
              </label>
              <Button onClick={concluir} disabled={ocupado}>
                {'Concluir retirada'}
              </Button>
            </>
          )}
          <Button variant="outline" onClick={cancelar} disabled={ocupado}>
            Cancelar
          </Button>
        </div>
      )}

      {(p.status === 'cancelled' || p.status === 'expired') && (
        <div className="mt-4">
          <Button variant="outline" onClick={reativar} disabled={ocupado}>
            Reativar
          </Button>
        </div>
      )}

      {erro && <p className="mt-3 text-sm text-destructive">{erro}</p>}
    </article>
  )
}

export default function AdminPedidos() {
  const [params] = useSearchParams()
  const inicial = params.get('status') as Status | null
  const [filtro, setFiltro] = useState<Status | null>(
    inicial && ['pending', 'confirmed', 'completed', 'cancelled', 'expired'].includes(inicial)
      ? inicial
      : null,
  )
  const [recarga, setRecarga] = useState(0)
  const [resultado, setResultado] = useState<{
    chave: string
    pedidos: Pedido[]
    erro: string | null
  }>({ chave: '', pedidos: [], erro: null })

  const chave = `${filtro ?? 'todos'}|${recarga}`

  useEffect(() => {
    let ativo = true
    supabase
      .rpc('admin_list_orders', {
        p_statuses: filtro ? [filtro] : null,
        p_from: null,
        p_to: null,
        p_limit: 100,
      })
      .then(({ data, error }) => {
        if (!ativo) return
        if (error) {
          setResultado({ chave, pedidos: [], erro: error.message })
          return
        }
        const lista = Array.isArray(data) ? (data as unknown as Pedido[]) : []
        setResultado({ chave, pedidos: lista, erro: null })
      })
    return () => {
      ativo = false
    }
  }, [filtro, chave])

  const carregando = resultado.chave !== chave

  return (
    <div className="mx-auto max-w-3xl">
      <h1
        className="mb-4 text-2xl font-semibold text-foreground"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        Pedidos
      </h1>

      <div className="mb-5 flex flex-wrap gap-2">
        {filtros.map((f) => (
          <button
            key={f.rotulo}
            type="button"
            onClick={() => setFiltro(f.valor)}
            className={
              'rounded-full border px-4 py-1.5 text-sm font-medium ' +
              (filtro === f.valor
                ? 'border-transparent bg-primary text-primary-foreground'
                : 'border-border bg-card text-foreground')
            }
          >
            {f.rotulo}
          </button>
        ))}
      </div>

      {carregando && <p className="text-sm text-muted-foreground">Carregando...</p>}
      {!carregando && resultado.erro && (
        <p className="text-sm text-destructive">
          {'N\u00e3o foi poss\u00edvel carregar os pedidos: '}
          {resultado.erro}
        </p>
      )}
      {!carregando && !resultado.erro && resultado.pedidos.length === 0 && (
        <p className="text-sm text-muted-foreground">Nenhum pedido nesse filtro.</p>
      )}

      <div className="space-y-4">
        {!carregando &&
          resultado.pedidos.map((p) => (
            <PedidoCard key={p.order_id} p={p} aoMudar={() => setRecarga((n) => n + 1)} />
          ))}
      </div>
    </div>
  )
}