import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ArrowRight, CalendarDays, Cake, Check, Clock, ShoppingBag } from 'lucide-react'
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
  pending: 'bg-[#fdeeee] text-[#bf5068]',
  confirmed: 'bg-[#e4ead9] text-[#5a6a4a]',
  completed: 'bg-[#788668] text-white',
  cancelled: 'bg-[#f3d9d7] text-[#4b3027]',
  expired: 'bg-muted text-muted-foreground',
}

const diasSemana = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'S\u00e1b', 'Dom']

const caixaClasse = 'min-w-0 rounded-2xl border border-[#f3d9d7] bg-white p-4 shadow-sm'

const colunas = 'md:grid-cols-[72px_minmax(0,1fr)_56px_52px_88px_100px]'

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

function plural(n: number, um: string, varios: string) {
  return `${n} ${n === 1 ? um : varios}`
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
  fundo,
}: {
  titulo: string
  valor: string
  detalhe: string
  to: string
  icone: React.ReactNode
  fundo: string
}) {
  return (
    <Link
      to={to}
      className={'block rounded-2xl border border-[#f3d9d7] p-4 shadow-sm hover:shadow ' + fundo}
    >
      <div className="flex items-center gap-2 text-sm font-medium text-foreground">
        <span className="rounded-full bg-white p-2 text-[#bf5068]">{icone}</span>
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
    <section className={caixaClasse + ' flex flex-col ' + (className ?? '')}>
      <h2
        className="mb-3 text-lg font-semibold text-[#4b3027]"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        {titulo}
      </h2>
      {children}
      {to && (
        <Link
          to={to}
          className="mt-auto flex items-center justify-end gap-1 pt-3 text-xs font-medium text-[#bf5068]"
        >
          {rotuloLink}
          <ArrowRight className="size-3.5" />
        </Link>
      )}
    </section>
  )
}

function ValorCaixa({ rotulo, valor, cor }: { rotulo: string; valor: string; cor: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{rotulo}</p>
      <p className={'text-xl font-semibold ' + cor}>{valor}</p>
    </div>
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
        p_limit: 200,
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
  const faltaRetirar = deHoje.filter((p) => p.status !== 'completed').length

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
    .slice(0, 4)

  const chaveRecente = (p: Pedido) => p.created_at ?? p.pickup_date + p.pickup_time
  const recentes = [...todos]
    .sort((a, b) => chaveRecente(b).localeCompare(chaveRecente(a)))
    .slice(0, 5)

  const caixa = resultado.caixa

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1
            className="text-3xl font-semibold text-[#4b3027]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {saudacao + '!'}
          </h1>
          <p className="text-sm text-muted-foreground">
            {resultado.pronto && !resultado.erro
              ? `Hoje: ${plural(itensHoje, 'item', 'itens')} em ${plural(deHoje.length, 'retirada', 'retiradas')}.`
              : 'Resumo da loja'}
          </p>
        </div>
        <p className="flex items-center gap-2 rounded-lg border border-[#f3d9d7] px-4 py-2 text-sm text-foreground">
          <CalendarDays className="size-4 text-[#bf5068]" />
          {dataTxt}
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
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metrica
              titulo={'Pedidos no m\u00eas'}
              valor={String(doMes.length)}
              detalhe={'Pela data de retirada'}
              to="/admin/pedidos"
              icone={<ShoppingBag className="size-4" />}
              fundo="bg-white"
            />
            <Metrica
              titulo="Aguardando pagamento"
              valor={String(aguardando.length)}
              detalhe={'Reserva ainda valendo'}
              to="/admin/pedidos?status=pending"
              icone={<Clock className="size-4" />}
              fundo="bg-[#fdeeee]"
            />
            <Metrica
              titulo="Confirmados"
              valor={String(confirmados.length)}
              detalhe={'Sinal pago, esperando retirada'}
              to="/admin/pedidos?status=confirmed"
              icone={<Check className="size-4" />}
              fundo="bg-[#f1f4ec]"
            />
            <Metrica
              titulo={'Produ\u00e7\u00e3o de hoje'}
              valor={plural(itensHoje, 'item', 'itens')}
              detalhe={'Pedidos com retirada hoje'}
              to="/admin/agenda"
              icone={<Cake className="size-4" />}
              fundo="bg-[#fdeeee]"
            />
          </div>

          <section className={caixaClasse}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2
                className="text-lg font-semibold text-[#4b3027]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {'Caixa do m\u00eas'}
              </h2>
              <Link
                to="/admin/despesas"
                className="flex items-center gap-1 text-xs font-medium text-[#bf5068]"
              >
                Ver despesas
                <ArrowRight className="size-3.5" />
              </Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <ValorCaixa
                rotulo="Recebido"
                valor={caixa ? brl(caixa.received_cents) : '-'}
                cor="text-[#4b3027]"
              />
              <ValorCaixa
                rotulo={'Sa\u00eddas'}
                valor={caixa ? brl(caixa.expenses_cents) : '-'}
                cor="text-[#4b3027]"
              />
              <ValorCaixa
                rotulo="Resultado"
                valor={caixa ? brl(caixa.result_cents) : '-'}
                cor={caixa && caixa.result_cents < 0 ? 'text-destructive' : 'text-[#5a6a4a]'}
              />
            </div>
          </section>

          <div className="grid gap-4 xl:grid-cols-3">
            <Painel titulo={'Produ\u00e7\u00e3o da semana'}>
              <p className="mb-3 text-xs text-muted-foreground">
                {'Itens por dia de retirada'}
              </p>
              <div className="flex h-48 items-end gap-2">
                {semana.map((d) => (
                  <div key={d.data} className="flex h-full flex-1 flex-col">
                    <div className="flex min-h-0 flex-1 flex-col justify-end">
                      <p className="mb-1 text-center text-xs font-medium text-[#4b3027]">
                        {d.total}
                      </p>
                      <div
                        className={
                          'w-full shrink rounded-t-md ' +
                          (d.data === hoje ? 'bg-[#bf5068]' : 'bg-[#e3a3b0]')
                        }
                        style={{
                          height: d.total > 0 ? `${Math.round((d.total / maxSemana) * 85)}%` : '4px',
                          opacity: d.total > 0 ? 1 : 0.4,
                        }}
                      />
                    </div>
                    <p className="mt-1 text-center text-xs text-muted-foreground">{d.rotulo}</p>
                  </div>
                ))}
              </div>
            </Painel>

            <Painel titulo={'Produ\u00e7\u00e3o de hoje'} to="/admin/agenda" rotuloLink="Ver agenda">
              {deHoje.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {'Nenhum pedido para retirada hoje.'}
                </p>
              ) : (
                <ul className="divide-y divide-[#f3d9d7]">
                  {deHoje.map((p) => (
                    <li key={p.order_id} className="py-2 text-sm first:pt-0">
                      {(p.items ?? []).map((i, k) => (
                        <p key={k} className="font-medium text-foreground">
                          {i.quantity}x {i.product_name}
                          {i.flavor_name ? ` (${i.flavor_name})` : ''}
                        </p>
                      ))}
                      <p className="text-xs text-muted-foreground">
                        {p.pickup_time.slice(0, 5)} {'\u00b7'} {p.customer_name}
                      </p>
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
                <ul className="divide-y divide-[#f3d9d7]">
                  {proximas.map((p) => (
                    <li key={p.order_id} className="flex items-center gap-3 py-2 text-sm first:pt-0">
                      <span className="rounded-lg bg-[#fdeeee] px-2 py-1 text-center text-xs font-semibold text-[#4b3027]">
                        {p.pickup_time.slice(0, 5)}
                        <span className="block font-normal">{dataBr(p.pickup_date)}</span>
                      </span>
                      <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                        {p.customer_name}
                      </span>
                      <Chip status={p.status} />
                    </li>
                  ))}
                </ul>
              )}
            </Painel>
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <Painel
              titulo="Pedidos recentes"
              to="/admin/pedidos"
              rotuloLink="Ver todos os pedidos"
              className="xl:col-span-2"
            >
              {recentes.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum pedido ainda.</p>
              ) : (
                <div>
                  <div
                    className={
                      'hidden gap-3 rounded-lg bg-[#fdeeee] px-3 py-2 text-xs font-medium text-foreground md:grid ' +
                      colunas
                    }
                  >
                    <span>Pedido</span>
                    <span>Cliente</span>
                    <span>Dia</span>
                    <span>Hora</span>
                    <span>Valor</span>
                    <span>Status</span>
                  </div>
                  {recentes.map((p) => (
                    <Link
                      key={p.order_id}
                      to={`/admin/pedidos?status=${p.status}`}
                      className={
                        'grid gap-1 border-b border-[#f3d9d7] px-3 py-3 text-sm last:border-0 md:items-center md:gap-3 ' +
                        colunas
                      }
                    >
                      <span className="text-muted-foreground">
                        #{p.short_code ?? p.order_id.slice(0, 6).toUpperCase()}
                      </span>
                      <span className="truncate font-medium text-foreground">
                        {p.customer_name}
                      </span>
                      <span>{dataBr(p.pickup_date)}</span>
                      <span>{p.pickup_time.slice(0, 5)}</span>
                      <span>{p.price_on_request ? 'a combinar' : brl(p.total_cents)}</span>
                      <span>
                        <Chip status={p.status} />
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </Painel>

            <section className="flex flex-col rounded-2xl border border-[#f3d9d7] bg-[#fdeeee] p-5">
              <h2
                className="mb-3 text-lg font-semibold text-[#4b3027]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Hoje na confeitaria
              </h2>
              <ul className="divide-y divide-[#f3d9d7] text-sm text-foreground">
                <li className="flex items-center gap-3 py-3">
                  <Cake className="size-4 text-[#bf5068]" />
                  {plural(itensHoje, 'item', 'itens') + ' para hoje'}
                </li>
                <li className="flex items-center gap-3 py-3">
                  <ShoppingBag className="size-4 text-[#bf5068]" />
                  {plural(deHoje.length, 'retirada programada', 'retiradas programadas')}
                </li>
                <li className="flex items-center gap-3 py-3">
                  <Clock className="size-4 text-[#bf5068]" />
                  {plural(faltaRetirar, 'ainda por retirar', 'ainda por retirar')}
                </li>
              </ul>
              <Link
                to="/admin/pedidos"
                className="mt-auto rounded-full bg-[#bf5068] px-4 py-2.5 text-center text-sm font-medium text-white"
              >
                Ver pedidos
              </Link>
            </section>
          </div>
        </div>
      )}
    </div>
  )
}