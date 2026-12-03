import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ArrowRight, Cake, Check, Clock, ShoppingBag } from 'lucide-react'
import { supabase } from '@/lib/supabase'

type Status = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'expired'

type Item = {
  product_name: string
  flavor_name: string | null
  quantity: number
}
type Pedido = {
  order_id: string
  short_code?: string | null
  status: Status
  customer_name: string
  pickup_date: string
  pickup_time: string
  total_cents: number
  price_on_request?: boolean | null
  hold_expires_at?: string | null
  created_at?: string | null
  items?: Item[] | null
}
type Caixa = { received_cents: number; expenses_cents: number; result_cents: number }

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

const diasSemana = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'S\u00e1b', 'Dom']

const caixaClasse = 'rounded-2xl border border-[#eadfce] bg-[#fffaf3] p-4'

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

function horaSp() {
  return Number(
    new Date().toLocaleString('en-GB', {
      timeZone: 'America/Sao_Paulo',
      hour: '2-digit',
      hour12: false,
    }),
  )
}

function dataExtensa() {
  const t = new Date().toLocaleDateString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })
  return t.charAt(0).toUpperCase() + t.slice(1)
}

function somaDias(iso: string, n: number) {
  const d = new Date(iso + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

function qtd(p: Pedido) {
  return (p.items ?? []).reduce((s, i) => s + i.quantity, 0)
}

function Chip({ status }: { status: Status }) {
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${corStatus[status]}`}>
      {rotuloStatus[status]}
    </span>
  )
}

function Metrica({
  titulo,
  valor,
  detalhe,
  to,
  icone,
}: {
  titulo: string
  valor: string
  detalhe: string
  to: string
  icone: React.ReactNode
}) {
  return (
    <Link to={to} className={caixaClasse + ' block transition-colors hover:bg-[#fdf3e4]'}>
      <div className="flex items-center gap-2 text-sm font-medium text-foreground">
        <span className="text-[#b77a48]">{icone}</span>
        {titulo}
      </div>
      <p
        className="mt-2 text-3xl font-semibold text-[#4b3027]"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        {valor}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{detalhe}</p>
    </Link>
  )
}

function Painel({
  titulo,
  to,
  rotuloLink,
  children,
  className,
}: {
  titulo: string
  to?: string
  rotuloLink?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <section className={caixaClasse + ' ' + (className ?? '')}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2
          className="text-lg font-semibold text-[#4b3027]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {titulo}
        </h2>
        {to && (
          <Link to={to} className="flex items-center gap-1 text-xs font-medium text-[#b77a48]">
            {rotuloLink}
            <ArrowRight className="size-3.5" />
          </Link>
        )}
      </div>
      {children}
    </section>
  )
}

export default function AdminInicio() {
  const [hoje] = useState(hojeSp)
  const [hora] = useState(horaSp)
  const [dataTxt] = useState(dataExtensa)
  const [agora] = useState(() => Date.now())
  const [resultado, setResultado] = useState<{
    pronto: boolean
    pedidos: Pedido[]
    caixa: Caixa | null
    erro: string | null
  }>({ pronto: false, pedidos: [], caixa: null, erro: null })

  useEffect(() => {
    let ativo = true
    Promise.all([
      supabase.rpc('admin_list_orders', {
        p_statuses: null,
        p_from: null,
        p_to: null,
        p_limit: 500,
      }),
      supabase.rpc('admin_cash_summary', { p_from: hoje.slice(0, 8) + '01', p_to: hoje }),
    ]).then(([ped, cx]) => {
      if (!ativo) return
      if (ped.error) {
        setResultado({ pronto: true, pedidos: [], caixa: null, erro: ped.error.message })
        return
      }
      setResultado({
        pronto: true,
        pedidos: Array.isArray(ped.data) ? (ped.data as unknown as Pedido[]) : [],
        caixa: cx.data ? (cx.data as unknown as Caixa) : null,
        erro: null,
      })
    })
    return () => {
      ativo = false
    }
  }, [hoje])

  const saudacao = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite'

  const reservaViva = (p: Pedido) =>
    !p.hold_expires_at || new Date(p.hold_expires_at).getTime() > agora
  const valido = (p: Pedido) =>
    p.status === 'confirmed' ||
    p.status === 'completed' ||
    (p.status === 'pending' && reservaViva(p))
  const porRetirada = (a: Pedido, b: Pedido) =>
    (a.pickup_date + a.pickup_time).localeCompare(b.pickup_date + b.pickup_time)

  const todos = resultado.pedidos
  const doMes = todos.filter((p) => valido(p) && p.pickup_date.slice(0, 7) === hoje.slice(0, 7))
  const aguardando = todos.filter((p) => p.status === 'pending' && reservaViva(p))
  const confirmados = todos.filter((p) => p.status === 'confirmed')
  const deHoje = todos.filter((p) => valido(p) && p.pickup_date === hoje).sort(porRetirada)
  const itensHoje = deHoje.reduce((s, p) => s + qtd(p), 0)

  const dow = new Date(hoje + 'T12:00:00Z').getUTCDay()
  const segunda = somaDias(hoje, -((dow + 6) % 7))
  const semana = diasSemana.map((rotulo, i) => {
    const data = somaDias(segunda, i)
    const total = todos
      .filter((p) => valido(p) && p.pickup_date === data)
      .reduce((s, p) => s + qtd(p), 0)
    return { rotulo, data, total }
  })
  const maxSemana = Math.max(1, ...semana.map((d) => d.total))

  const proximas = todos
    .filter((p) => valido(p) && p.status !== 'completed' && p.pickup_date >= hoje)
    .sort(porRetirada)
    .slice(0, 5)

  const chaveRecente = (p: Pedido) => p.created_at ?? p.pickup_date + p.pickup_time
  const recentes = [...todos]
    .sort((a, b) => chaveRecente(b).localeCompare(chaveRecente(a)))
    .slice(0, 5)

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6">
        <h1
          className="text-3xl font-semibold text-[#4b3027]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {saudacao + '!'}
        </h1>
        <p className="text-sm text-muted-foreground">
          {dataTxt}
          {resultado.pronto && !resultado.erro
            ? ` \u00b7 ${deHoje.length} retirada(s) hoje`
            : ''}
        </p>
      </div>

      {!resultado.pronto && <p className="text-sm text-muted-foreground">Carregando...</p>}
      {resultado.pronto && resultado.erro && (
        <p className="text-sm text-destructive">
          {'N\u00e3o foi poss\u00edvel carregar o resumo: '}
          {resultado.erro}
        </p>
      )}

      {resultado.pronto && !resultado.erro && (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metrica
              titulo={'Pedidos no m\u00eas'}
              valor={String(doMes.length)}
              detalhe={'Pela data de retirada, sem cancelados'}
              to="/admin/pedidos"
              icone={<ShoppingBag className="size-4" />}
            />
            <Metrica
              titulo="Aguardando pagamento"
              valor={String(aguardando.length)}
              detalhe={'Reserva ainda valendo'}
              to="/admin/pedidos?status=pending"
              icone={<Clock className="size-4" />}
            />
            <Metrica
              titulo="Confirmados"
              valor={String(confirmados.length)}
              detalhe={'Sinal pago, esperando retirada'}
              to="/admin/pedidos?status=confirmed"
              icone={<Check className="size-4" />}
            />
            <Metrica
              titulo={'Produ\u00e7\u00e3o de hoje'}
              valor={`${itensHoje} ${itensHoje === 1 ? 'item' : 'itens'}`}
              detalhe={'Pedidos com retirada hoje'}
              to="/admin/agenda"
              icone={<Cake className="size-4" />}
            />
          </div>

          <Painel
            titulo={'Caixa do m\u00eas'}
            to="/admin/despesas"
            rotuloLink={'Ver despesas'}
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <p className="text-xs text-muted-foreground">Recebido</p>
                <p className="text-xl font-semibold text-[#4b3027]">
                  {resultado.caixa ? brl(resultado.caixa.received_cents) : '-'}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{'Sa\u00eddas'}</p>
                <p className="text-xl font-semibold text-[#4b3027]">
                  {resultado.caixa ? brl(resultado.caixa.expenses_cents) : '-'}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Resultado</p>
                <p
                  className={
                    'text-xl font-semibold ' +
                    (resultado.caixa && resultado.caixa.result_cents < 0
                      ? 'text-destructive'
                      : 'text-[#5a6a4a]')
                  }
                >
                  {resultado.caixa ? brl(resultado.caixa.result_cents) : '-'}
                </p>
              </div>
            </div>
          </Painel>

          <div className="grid gap-5 xl:grid-cols-3">
            <Painel titulo={'Produ\u00e7\u00e3o da semana'}>
              <p className="mb-3 text-xs text-muted-foreground">
                {'Itens por dia de retirada'}
              </p>
              <div className="flex h-44 items-end gap-2">
                {semana.map((d) => (
                  <div key={d.data} className="flex h-full flex-1 flex-col justify-end">
                    <p className="mb-1 text-center text-xs font-medium text-[#4b3027]">
                      {d.total}
                    </p>
                    <div
                      className={
                        'w-full rounded-t-md ' +
                        (d.data === hoje ? 'bg-[#b77a48]' : 'bg-[#d9b48f]')
                      }
                      style={{
                        height: d.total > 0 ? `${Math.round((d.total / maxSemana) * 100)}%` : '4px',
                        opacity: d.total > 0 ? 1 : 0.4,
                      }}
                    />
                    <p className="mt-1 text-center text-xs text-muted-foreground">{d.rotulo}</p>
                  </div>
                ))}
              </div>
            </Painel>

            <Painel titulo={'Produ\u00e7\u00e3o de hoje'} to="/admin/agenda" rotuloLink="Agenda">
              {deHoje.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {'Nenhum pedido para retirada hoje.'}
                </p>
              ) : (
                <ul className="space-y-3">
                  {deHoje.map((p) => (
                    <li key={p.order_id} className="text-sm">
                      <p className="font-medium text-foreground">
                        {p.pickup_time.slice(0, 5)} {'\u00b7'} {p.customer_name}
                      </p>
                      {(p.items ?? []).map((i, k) => (
                        <p key={k} className="text-muted-foreground">
                          {i.quantity}x {i.product_name}
                          {i.flavor_name ? ` (${i.flavor_name})` : ''}
                        </p>
                      ))}
                    </li>
                  ))}
                </ul>
              )}
            </Painel>

            <Painel
              titulo={'Pr\u00f3ximas retiradas'}
              to="/admin/pedidos?status=confirmed"
              rotuloLink="Ver pedidos"
            >
              {proximas.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {'Nenhuma retirada nos pr\u00f3ximos dias.'}
                </p>
              ) : (
                <ul className="space-y-3">
                  {proximas.map((p) => (
                    <li key={p.order_id} className="flex items-center justify-between gap-2 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">{p.customer_name}</p>
                        <p className="text-xs text-muted-foreground">
                          {dataBr(p.pickup_date)} {'\u00e0s'} {p.pickup_time.slice(0, 5)}
                        </p>
                      </div>
                      <Chip status={p.status} />
                    </li>
                  ))}
                </ul>
              )}
            </Painel>
          </div>

          <Painel titulo="Pedidos recentes" to="/admin/pedidos" rotuloLink="Ver todos os pedidos">
            {recentes.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum pedido ainda.</p>
            ) : (
              <div>
                <div className="hidden gap-3 border-b border-[#eadfce] pb-2 text-xs font-medium text-muted-foreground md:grid md:grid-cols-[80px_1fr_90px_70px_110px_110px]">
                  <span>Pedido</span>
                  <span>Cliente</span>
                  <span>Retirada</span>
                  <span>{'Hor\u00e1rio'}</span>
                  <span>Valor</span>
                  <span>Status</span>
                </div>
                {recentes.map((p) => (
                  <Link
                    key={p.order_id}
                    to={`/admin/pedidos?status=${p.status}`}
                    className="grid gap-1 border-b border-[#eadfce] py-3 text-sm last:border-0 md:grid-cols-[80px_1fr_90px_70px_110px_110px] md:items-center md:gap-3"
                  >
                    <span className="text-muted-foreground">
                      #{p.short_code ?? p.order_id.slice(0, 6).toUpperCase()}
                    </span>
                    <span className="font-medium text-foreground">{p.customer_name}</span>
                    <span>{dataBr(p.pickup_date)}</span>
                    <span>{p.pickup_time.slice(0, 5)}</span>
                    <span>{p.price_on_request ? 'sob consulta' : brl(p.total_cents)}</span>
                    <span>
                      <Chip status={p.status} />
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </Painel>

          <p className="text-xs text-muted-foreground">
            {'Os pedidos usam a data de retirada. O caixa usa a data em que o pagamento foi confirmado e as despesas lan\u00e7adas. Capacidade em pontos, \u201cem produ\u00e7\u00e3o\u201d e a foto do cart\u00e3o \u201cHoje na confeitaria\u201d ficam para a pr\u00f3xima etapa.'}
          </p>
        </div>
      )}
    </div>
  )
}