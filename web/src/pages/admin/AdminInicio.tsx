import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { supabase } from '@/lib/supabase'

type Status = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'expired'

type Pedido = {
  order_id: string
  short_code?: string | null
  status: Status
  customer_name: string
  pickup_date: string
  pickup_time: string
  total_cents: number
  paid_cents: number
  remaining_cents: number
  price_on_request?: boolean | null
  hold_expires_at?: string | null
}

type Periodo = 'hoje' | 'semana' | 'mes' | 'tudo'

const periodos: { valor: Periodo; rotulo: string }[] = [
  { valor: 'hoje', rotulo: 'Hoje' },
  { valor: 'semana', rotulo: '7 dias' },
  { valor: 'mes', rotulo: 'M\u00eas' },
  { valor: 'tudo', rotulo: 'Tudo' },
]

const rotuloStatus: Record<Status, string> = {
  pending: 'Aguardando',
  confirmed: 'Confirmado',
  completed: 'Retirado',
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

function hojeSp() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
}

function somaDias(iso: string, n: number) {
  const d = new Date(iso + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

function Metrica({
  titulo,
  valor,
  detalhe,
  to,
}: {
  titulo: string
  valor: string
  detalhe: string
  to: string
}) {
  return (
    <Link
      to={to}
      className="block rounded-xl border border-border bg-card p-4 transition-colors hover:bg-muted"
    >
      <p className="text-sm text-muted-foreground">{titulo}</p>
      <p
        className="mt-1 text-2xl font-semibold text-foreground"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        {valor}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{detalhe}</p>
    </Link>
  )
}

function Linha({ p }: { p: Pedido }) {
  const codigo = p.short_code ?? p.order_id.slice(0, 6).toUpperCase()
  return (
    <li>
      <Link
        to={`/admin/pedidos?status=${p.status}`}
        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted p-2 text-sm hover:bg-[var(--bege)]"
      >
        <span>
          <span className="text-muted-foreground">#{codigo}</span> {p.customer_name}
        </span>
        <span className="flex items-center gap-2 text-muted-foreground">
          {dataBr(p.pickup_date)} {p.pickup_time.slice(0, 5)}
          {' \u00b7 '}
          {p.price_on_request ? 'sob consulta' : brl(p.total_cents)}
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${corStatus[p.status]}`}>
            {rotuloStatus[p.status]}
          </span>
        </span>
      </Link>
    </li>
  )
}

function Lista({
  titulo,
  vazio,
  pedidos,
}: {
  titulo: string
  vazio: string
  pedidos: Pedido[]
}) {
  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2
          className="text-lg font-semibold text-foreground"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {titulo}
        </h2>
        <span className="text-xl font-semibold text-primary">{pedidos.length}</span>
      </div>
      {pedidos.length === 0 ? (
        <p className="text-sm text-muted-foreground">{vazio}</p>
      ) : (
        <ul className="space-y-2">
          {pedidos.map((p) => (
            <Linha key={p.order_id} p={p} />
          ))}
        </ul>
      )}
    </section>
  )
}

export default function AdminInicio() {
  const [periodo, setPeriodo] = useState<Periodo>('mes')
  const [resultado, setResultado] = useState<{
    pronto: boolean
    pedidos: Pedido[]
    erro: string | null
  }>({ pronto: false, pedidos: [], erro: null })

  useEffect(() => {
    let ativo = true
    supabase
      .rpc('admin_list_orders', {
        p_statuses: null,
        p_from: null,
        p_to: null,
        p_limit: 500,
      })
      .then(({ data, error }) => {
        if (!ativo) return
        if (error) {
          setResultado({ pronto: true, pedidos: [], erro: error.message })
          return
        }
        setResultado({
          pronto: true,
          pedidos: Array.isArray(data) ? (data as unknown as Pedido[]) : [],
          erro: null,
        })
      })
    return () => {
      ativo = false
    }
  }, [])

  const hoje = hojeSp()
  const agora = Date.now()
  const porRetirada = (a: Pedido, b: Pedido) =>
    (a.pickup_date + a.pickup_time).localeCompare(b.pickup_date + b.pickup_time)

  const noPeriodo = (p: Pedido) => {
    if (periodo === 'hoje') return p.pickup_date === hoje
    if (periodo === 'semana') return p.pickup_date >= somaDias(hoje, -6) && p.pickup_date <= hoje
    if (periodo === 'mes') return p.pickup_date.slice(0, 7) === hoje.slice(0, 7)
    return true
  }

  const todos = resultado.pedidos
  const confirmadosPeriodo = todos.filter((p) => p.status === 'confirmed' && noPeriodo(p))
  const concluidosPeriodo = todos.filter((p) => p.status === 'completed' && noPeriodo(p))

  const recebido = [...confirmadosPeriodo, ...concluidosPeriodo].reduce(
    (s, p) => s + p.paid_cents,
    0,
  )
  const aReceber = confirmadosPeriodo.reduce((s, p) => s + p.remaining_cents, 0)
  const vendido = concluidosPeriodo.reduce((s, p) => s + p.total_cents, 0)
  const ticket = concluidosPeriodo.length > 0 ? Math.round(vendido / concluidosPeriodo.length) : 0

  const aguardando = todos
    .filter(
      (p) =>
        p.status === 'pending' &&
        (!p.hold_expires_at || new Date(p.hold_expires_at).getTime() > agora),
    )
    .sort(porRetirada)
  const totalAguardando = aguardando.reduce((s, p) => s + p.total_cents, 0)

  const deHoje = todos
    .filter(
      (p) =>
        p.pickup_date === hoje &&
        (p.status === 'confirmed' ||
          p.status === 'completed' ||
          (p.status === 'pending' && aguardando.includes(p))),
    )
    .sort(porRetirada)
  const proximas = todos
    .filter((p) => p.status === 'confirmed' && p.pickup_date > hoje)
    .sort(porRetirada)
    .slice(0, 8)

  return (
    <div className="mx-auto max-w-3xl">
      <h1
        className="mb-4 text-2xl font-semibold text-foreground"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        Painel da loja
      </h1>

      {!resultado.pronto && <p className="text-sm text-muted-foreground">Carregando...</p>}
      {resultado.pronto && resultado.erro && (
        <p className="text-sm text-destructive">
          {'N\u00e3o foi poss\u00edvel carregar o resumo: '}
          {resultado.erro}
        </p>
      )}

      {resultado.pronto && !resultado.erro && (
        <div className="space-y-5">
          <div>
            <div className="mb-3 flex flex-wrap gap-2">
              {periodos.map((x) => (
                <button
                  key={x.valor}
                  type="button"
                  onClick={() => setPeriodo(x.valor)}
                  className={
                    'rounded-full border px-4 py-1.5 text-sm font-medium ' +
                    (periodo === x.valor
                      ? 'border-transparent bg-primary text-primary-foreground'
                      : 'border-border bg-card text-foreground')
                  }
                >
                  {x.rotulo}
                </button>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Metrica
                titulo="Recebido"
                valor={brl(recebido)}
                detalhe={'Sinais e saldos dos pedidos confirmados e retirados'}
                to="/admin/pedidos?status=completed"
              />
              <Metrica
                titulo="A receber"
                valor={brl(aReceber)}
                detalhe={`${confirmadosPeriodo.length} pedido(s) confirmado(s) esperando retirada`}
                to="/admin/pedidos?status=confirmed"
              />
              <Metrica
                titulo={'Vendas conclu\u00eddas'}
                valor={brl(vendido)}
                detalhe={`${concluidosPeriodo.length} retirado(s) \u00b7 ticket m\u00e9dio ${brl(ticket)}`}
                to="/admin/pedidos?status=completed"
              />
              <Metrica
                titulo="Aguardando pagamento"
                valor={brl(totalAguardando)}
                detalhe={`${aguardando.length} pedido(s) com a reserva valendo`}
                to="/admin/pedidos?status=pending"
              />
            </div>
          </div>

          <Lista
            titulo="Hoje na confeitaria"
            vazio="Nenhum pedido para retirada hoje."
            pedidos={deHoje}
          />
          <Lista
            titulo={'Pr\u00f3ximas retiradas'}
            vazio={'Nenhuma retirada confirmada nos pr\u00f3ximos dias.'}
            pedidos={proximas}
          />

          <p className="text-xs text-muted-foreground">
            {'Os valores usam a data de retirada do pedido. Sa\u00eddas e despesas ainda n\u00e3o s\u00e3o controladas pelo painel.'}
          </p>
        </div>
      )}

      <Link
        to="/admin/pedidos"
        className="mt-6 inline-block rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground"
      >
        Ver todos os pedidos
      </Link>
    </div>
  )
}