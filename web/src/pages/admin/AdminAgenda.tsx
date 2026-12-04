import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'

type DiaResumo = {
  day_id: string
  production_date: string
  is_open: boolean
  capacity: number
  used: number
  orders: number
}
type Visao = { default_capacity: number; days: DiaResumo[] }
type ItemPedido = {
  product_name: string
  flavor_name: string | null
  quantity: number
  image_path: string | null
}
type PedidoDia = {
  order_id: string
  status: string
  production_stage: string
  is_manual: boolean
  slot_time: string
  customer_name: string
  customer_phone: string
  total_cents: number
  notes: string | null
  points: number
  items: ItemPedido[]
}
type Slot = { slot_id: string; slot_time: string; active: boolean; active_orders: number }
type DiaAgenda = {
  day_id: string
  production_date: string
  is_open: boolean
  notes: string | null
  capacity_points: number | null
  slots: Slot[]
}
type CatProduto = {
  product_id: string
  name: string
  size_label: string | null
  price_cents: number
  points: number
  is_ready_made: boolean
  flavors: { flavor_id: string; name: string; price_cents: number | null }[]
  addons: { addon_id: string; name: string; price_cents: number }[]
}

const HORARIOS_PADRAO = ['11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00']

function pad(n: number) {
  return String(n).padStart(2, '0')
}
function hojeISO() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
}
function addDias(iso: string, n: number) {
  const d = new Date(iso + 'T12:00:00')
  d.setDate(d.getDate() + n)
  return d.toLocaleDateString('en-CA')
}
function dataLonga(iso: string) {
  const t = new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })
  return t.charAt(0).toUpperCase() + t.slice(1)
}
function mesRotulo(ano: number, mes0: number) {
  const t = new Date(ano, mes0, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
  return t.charAt(0).toUpperCase() + t.slice(1)
}
function diaSemanaCurto(iso: string) {
  const t = new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short' })
  return (t.charAt(0).toUpperCase() + t.slice(1)).replace('.', '')
}
function dinheiro(cents: number) {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
function urlFoto(path: string | null) {
  if (!path) return null
  return supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl
}

function tom(d: DiaResumo | undefined) {
  if (!d) return 'bg-[#f1f0ef] text-[#9a8f8a]'
  if (!d.is_open) return 'bg-[#ebe8e6] text-[#8a7f7a]'
  const r = d.capacity > 0 ? d.used / d.capacity : 1
  if (r >= 1) return 'bg-[#f6d5d8] text-[#9a2f45]'
  if (r > 0.7) return 'bg-[#fbf0cf] text-[#8a6a14]'
  return 'bg-[#e6ebdd] text-[#4f5d40]'
}

function statusInfo(p: PedidoDia) {
  if (p.status === 'pending') return { txt: 'Aguardando PIX', cls: 'bg-[#fbf0cf] text-[#8a6a14]' }
  if (p.status === 'completed') return { txt: 'Entregue', cls: 'bg-[#ebe8e6] text-[#6b605b]' }
  if (p.production_stage === 'in_production')
    return { txt: 'Em produ\u00e7\u00e3o', cls: 'bg-[#fbe3c4] text-[#8a5a14]' }
  if (p.production_stage === 'ready') return { txt: 'Pronto', cls: 'bg-[#ece4f6] text-[#6b4a99]' }
  return { txt: 'Confirmado', cls: 'bg-[#e6ebdd] text-[#4f5d40]' }
}

function useRpc<T>(nome: string, args: Record<string, unknown> | null, recarga: number) {
  const chave = JSON.stringify([nome, args, recarga])
  const [res, setRes] = useState<{ chave: string; dados: T | null; erro: string | null }>({
    chave: '',
    dados: null,
    erro: null,
  })

  useEffect(() => {
    const [n, a] = JSON.parse(chave) as [string, Record<string, unknown> | null, number]
    if (!a) return
    let ativo = true
    supabase.rpc(n, a).then(({ data, error }) => {
      if (!ativo) return
      setRes({
        chave,
        dados: error ? null : (data as unknown as T),
        erro: error ? error.message : null,
      })
    })
    return () => {
      ativo = false
    }
  }, [chave])

  return {
    dados: res.dados,
    erro: res.chave === chave ? res.erro : null,
    carregando: args !== null && res.chave !== chave,
  }
}

function Cartao({
  titulo,
  children,
  acao,
}: {
  titulo: string
  children: React.ReactNode
  acao?: React.ReactNode
}) {
  return (
    <div className="rounded-xl border border-[#f3d9d7] bg-white p-4">
      <p className="text-sm font-semibold text-[#4b3027]">{titulo}</p>
      <div className="mt-1 flex items-end justify-between gap-2">{children}</div>
      {acao}
    </div>
  )
}

/* ---------------- Encaixe ---------------- */

type Linha = { key: number; productId: string; flavorId: string; addonIds: string[]; qty: number }

function EncaixeForm({
  dayId,
  hora0,
  catalogo,
  livre,
  aoSalvar,
  aoCancelar,
}: {
  dayId: string
  hora0: string
  catalogo: CatProduto[]
  livre: number
  aoSalvar: () => void
  aoCancelar: () => void
}) {
  const [nome, setNome] = useState('')
  const [telefone, setTelefone] = useState('')
  const [hora, setHora] = useState(hora0)
  const [linhas, setLinhas] = useState<Linha[]>([
    { key: 1, productId: '', flavorId: '', addonIds: [], qty: 1 },
  ])
  const [proxKey, setProxKey] = useState(2)
  const [notas, setNotas] = useState('')
  const [sinal, setSinal] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  const porId = useMemo(() => new Map(catalogo.map((p) => [p.product_id, p])), [catalogo])

  let total = 0
  let pontos = 0
  for (const l of linhas) {
    const p = porId.get(l.productId)
    if (!p) continue
    const fl = p.flavors.find((f) => f.flavor_id === l.flavorId)
    const extras = p.addons
      .filter((a) => l.addonIds.includes(a.addon_id))
      .reduce((s, a) => s + a.price_cents, 0)
    total += ((fl?.price_cents ?? p.price_cents) + extras) * l.qty
    if (!p.is_ready_made) pontos += p.points * l.qty
  }

  function mudar(key: number, patch: Partial<Linha>) {
    setLinhas((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)))
  }

  async function salvar() {
    setErro(null)
    if (nome.trim().length < 2) {
      setErro('Informe o nome do cliente.')
      return
    }
    const items = linhas
      .filter((l) => l.productId)
      .map((l) => ({
        product_id: l.productId,
        flavor_id: l.flavorId || null,
        addon_ids: l.addonIds,
        quantity: l.qty,
      }))
    if (items.length === 0) {
      setErro('Escolha pelo menos um produto.')
      return
    }
    let deposito: number | null = null
    if (sinal.trim() !== '') {
      const v = Number(sinal.replace(',', '.'))
      if (Number.isNaN(v) || v < 0) {
        setErro('Sinal inv\u00e1lido.')
        return
      }
      deposito = Math.round(v * 100)
    }
    const args = {
      p_day_id: dayId,
      p_time: hora,
      p_name: nome,
      p_phone: telefone,
      p_items: items,
      p_notes: notas.trim() || null,
      p_deposit_cents: deposito,
    }
    setSalvando(true)
    let r = await supabase.rpc('admin_create_manual_order', { ...args, p_force: false })
    if (
      r.error &&
      r.error.message.includes('Capacidade excedida') &&
      window.confirm(r.error.message + '\n\nEncaixar mesmo assim?')
    ) {
      r = await supabase.rpc('admin_create_manual_order', { ...args, p_force: true })
    }
    setSalvando(false)
    if (r.error) {
      setErro(r.error.message)
      return
    }
    aoSalvar()
  }

  const campo = 'rounded-md border border-[#f3d9d7] bg-white px-3 py-2 text-sm'

  return (
    <div className="mb-4 rounded-xl border border-[#bf5068] bg-[#fdeeee] p-4">
      <p className="mb-3 font-semibold text-[#4b3027]">{'Novo encaixe (pedido pelo WhatsApp)'}</p>

      <div className="grid gap-2 sm:grid-cols-3">
        <input
          className={campo}
          placeholder="Nome do cliente"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
        />
        <input
          className={campo}
          placeholder="Telefone com DDD"
          inputMode="tel"
          value={telefone}
          onChange={(e) => setTelefone(e.target.value)}
        />
        <input
          className={campo}
          type="time"
          value={hora}
          onChange={(e) => setHora(e.target.value)}
        />
      </div>

      <div className="mt-3 space-y-3">
        {linhas.map((l) => {
          const p = porId.get(l.productId)
          return (
            <div key={l.key} className="rounded-lg border border-[#f3d9d7] bg-white p-3">
              <div className="flex flex-wrap gap-2">
                <select
                  className={campo + ' min-w-0 flex-1'}
                  value={l.productId}
                  onChange={(e) =>
                    mudar(l.key, { productId: e.target.value, flavorId: '', addonIds: [] })
                  }
                >
                  <option value="">Escolha o produto...</option>
                  {catalogo.map((c) => (
                    <option key={c.product_id} value={c.product_id}>
                      {c.name}
                      {c.size_label ? ' - ' + c.size_label : ''} - {dinheiro(c.price_cents)}
                    </option>
                  ))}
                </select>
                <input
                  className={campo + ' w-20'}
                  type="number"
                  min={1}
                  max={100}
                  value={l.qty}
                  onChange={(e) => mudar(l.key, { qty: Math.max(1, Number(e.target.value) || 1) })}
                />
                {linhas.length > 1 && (
                  <Button
                    variant="outline"
                    onClick={() => setLinhas((ls) => ls.filter((x) => x.key !== l.key))}
                  >
                    Remover
                  </Button>
                )}
              </div>

              {p && p.flavors.length > 0 && (
                <select
                  className={campo + ' mt-2 w-full'}
                  value={l.flavorId}
                  onChange={(e) => mudar(l.key, { flavorId: e.target.value })}
                >
                  <option value="">Escolha o sabor...</option>
                  {p.flavors.map((f) => (
                    <option key={f.flavor_id} value={f.flavor_id}>
                      {f.name}
                      {f.price_cents != null ? ' - ' + dinheiro(f.price_cents) : ''}
                    </option>
                  ))}
                </select>
              )}

              {p && p.addons.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-3">
                  {p.addons.map((a) => (
                    <label key={a.addon_id} className="flex items-center gap-1 text-sm text-[#4b3027]">
                      <input
                        type="checkbox"
                        checked={l.addonIds.includes(a.addon_id)}
                        onChange={(e) =>
                          mudar(l.key, {
                            addonIds: e.target.checked
                              ? [...l.addonIds, a.addon_id]
                              : l.addonIds.filter((x) => x !== a.addon_id),
                          })
                        }
                      />
                      {a.name} (+{dinheiro(a.price_cents)})
                    </label>
                  ))}
                </div>
              )}
            </div>
          )
        })}
        <Button
          variant="outline"
          onClick={() => {
            setLinhas((ls) => [
              ...ls,
              { key: proxKey, productId: '', flavorId: '', addonIds: [], qty: 1 },
            ])
            setProxKey((k) => k + 1)
          }}
        >
          Adicionar outro produto
        </Button>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <input
          className={campo}
          placeholder={'Sinal em R$ (vazio = 50%, 0 = sem sinal)'}
          inputMode="decimal"
          value={sinal}
          onChange={(e) => setSinal(e.target.value)}
        />
        <input
          className={campo}
          placeholder={'Observa\u00e7\u00f5es'}
          value={notas}
          onChange={(e) => setNotas(e.target.value)}
        />
      </div>

      <p className="mt-3 text-sm text-[#4b3027]">
        Total: <strong>{dinheiro(total)}</strong>
        {' \u00b7 '}
        {pontos} {pontos === 1 ? 'ponto' : 'pontos'}
        {' \u00b7 '}
        {'Vagas livres no dia: '}
        {Math.max(livre, 0)}
      </p>
      {pontos > livre && (
        <p className="mt-1 text-sm font-medium text-[#9a2f45]">
          {'Esse encaixe passa '}
          {pontos - Math.max(livre, 0)}
          {' ponto(s) da capacidade do dia.'}
        </p>
      )}

      {erro && <p className="mt-2 text-sm text-destructive">{erro}</p>}

      <div className="mt-3 flex gap-2">
        <Button onClick={salvar} disabled={salvando}>
          {salvando ? 'Salvando...' : 'Salvar encaixe'}
        </Button>
        <Button variant="outline" onClick={aoCancelar} disabled={salvando}>
          Cancelar
        </Button>
      </div>
    </div>
  )
}

/* ---------------- Tela ---------------- */

export default function AdminAgenda() {
  const hoje = hojeISO()
  const [recarga, setRecarga] = useState(0)
  const [ano, setAno] = useState(() => Number(hoje.slice(0, 4)))
  const [mes0, setMes0] = useState(() => Number(hoje.slice(5, 7)) - 1)
  const [selecionado, setSelecionado] = useState(hoje)
  const [aba, setAba] = useState<'pedidos' | 'horarios' | 'obs'>('pedidos')
  const [encaixe, setEncaixe] = useState(false)
  const [editandoCap, setEditandoCap] = useState(false)
  const [capTxt, setCapTxt] = useState('')
  const [notasTxt, setNotasTxt] = useState<string | null>(null)
  const [novoHorario, setNovoHorario] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const ultimoDia = new Date(ano, mes0 + 1, 0).getDate()
  const mesDe = `${ano}-${pad(mes0 + 1)}-01`
  const mesAte = `${ano}-${pad(mes0 + 1)}-${pad(ultimoDia)}`

  const visaoMes = useRpc<Visao>('admin_agenda_overview', { p_from: mesDe, p_to: mesAte }, recarga)
  const proximos = useRpc<Visao>(
    'admin_agenda_overview',
    { p_from: hoje, p_to: addDias(hoje, 13) },
    recarga,
  )
  const sel = useRpc<Visao>('admin_agenda_overview', { p_from: selecionado, p_to: selecionado }, recarga)
  const diaSel = sel.carregando ? undefined : sel.dados?.days[0]
  const pedidos = useRpc<PedidoDia[]>(
    'admin_agenda_day_orders',
    diaSel ? { p_day_id: diaSel.day_id } : null,
    recarga,
  )
  const agendaDia = useRpc<DiaAgenda[]>(
    'admin_list_agenda',
    { p_from: selecionado, p_to: selecionado },
    recarga,
  )
  const catalogo = useRpc<CatProduto[]>('admin_agenda_catalog', encaixe ? {} : null, 0)

  const mapaMes = useMemo(() => {
    const m = new Map<string, DiaResumo>()
    for (const d of visaoMes.dados?.days ?? []) m.set(d.production_date, d)
    return m
  }, [visaoMes.dados])

  const mapaProx = useMemo(() => {
    const m = new Map<string, DiaResumo>()
    for (const d of proximos.dados?.days ?? []) m.set(d.production_date, d)
    return m
  }, [proximos.dados])

  async function executar(nome: string, args: Record<string, unknown>) {
    setOcupado(true)
    setErro(null)
    const primeira = await supabase.rpc(nome, args)
    let msg = primeira.error ? primeira.error.message : null
    if (
      msg &&
      msg.includes('em andamento') &&
      window.confirm(msg + '\n\nQuer continuar mesmo assim?')
    ) {
      const segunda = await supabase.rpc(nome, { ...args, p_force: true })
      msg = segunda.error ? segunda.error.message : null
    }
    setOcupado(false)
    if (msg) {
      setErro(msg)
      return false
    }
    setRecarga((n) => n + 1)
    return true
  }

  function irParaMes(delta: number) {
    const d = new Date(ano, mes0 + delta, 1)
    setAno(d.getFullYear())
    setMes0(d.getMonth())
  }

  function escolherDia(iso: string) {
    setSelecionado(iso)
    setEncaixe(false)
    setEditandoCap(false)
    setNotasTxt(null)
    setErro(null)
    setAno(Number(iso.slice(0, 4)))
    setMes0(Number(iso.slice(5, 7)) - 1)
  }

  // cartoes do topo
  const semana: DiaResumo[] = []
  for (let i = 0; i < 7; i++) {
    const d = mapaProx.get(addDias(hoje, i))
    if (d) semana.push(d)
  }
  const pedidosSemana = semana.reduce((s, d) => s + d.orders, 0)
  const abertos = semana.filter((d) => d.is_open && d.capacity > 0)
  const mediaOcup =
    abertos.length > 0
      ? Math.round(
          (abertos.reduce((s, d) => s + Math.min(d.used / d.capacity, 1), 0) / abertos.length) * 100,
        )
      : 0
  const diaHoje = mapaProx.get(hoje)

  const capPadrao = visaoMes.dados?.default_capacity ?? proximos.dados?.default_capacity ?? 0
  const restantes = diaSel ? diaSel.capacity - diaSel.used : 0
  const pct = diaSel && diaSel.capacity > 0 ? Math.min((diaSel.used / diaSel.capacity) * 100, 100) : 0
  const agenda = agendaDia.dados?.[0]
  const notasAtual = notasTxt ?? agenda?.notes ?? ''
  const listaPedidos = pedidos.dados ?? []
  const passado = selecionado < hoje

  // grade do calendario
  const primeiroDow = new Date(ano, mes0, 1).getDay()
  const celulas: (string | null)[] = []
  for (let i = 0; i < primeiroDow; i++) celulas.push(null)
  for (let d = 1; d <= ultimoDia; d++) celulas.push(`${ano}-${pad(mes0 + 1)}-${pad(d)}`)

  const botao = 'rounded-lg border border-[#f3d9d7] bg-white px-3 py-2 text-sm font-medium text-[#4b3027] hover:bg-[#fdeeee] disabled:opacity-50'

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-4">
        <h1
          className="text-2xl font-semibold text-[#4b3027]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {'Agenda de Produ\u00e7\u00e3o'}
        </h1>
        <p className="text-sm text-muted-foreground">
          {'Organize a produ\u00e7\u00e3o, acompanhe os pedidos e controle a capacidade di\u00e1ria.'}
        </p>
      </div>

      {/* cartoes */}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cartao titulo={'Produ\u00e7\u00e3o hoje'}>
          <p className="text-2xl font-semibold text-[#4b3027]">
            {diaHoje ? `${diaHoje.used}/${diaHoje.capacity}` : '\u2014'}{' '}
            <span className="text-sm font-normal">pontos</span>
          </p>
        </Cartao>
        <Cartao titulo="Pedidos na semana">
          <p className="text-2xl font-semibold text-[#4b3027]">{pedidosSemana}</p>
        </Cartao>
        <Cartao titulo={'M\u00e9dia de ocupa\u00e7\u00e3o'}>
          <p className="text-2xl font-semibold text-[#4b3027]">{mediaOcup}%</p>
        </Cartao>
        <Cartao
          titulo={'Capacidade padr\u00e3o'}
          acao={
            diaSel && (
              <button
                type="button"
                className="mt-2 text-xs font-medium text-[#bf5068] underline"
                onClick={() => {
                  setCapTxt(String(diaSel.capacity))
                  setEditandoCap(true)
                }}
              >
                {'Ajustar capacidade do dia selecionado'}
              </button>
            )
          }
        >
          <p className="text-2xl font-semibold text-[#4b3027]">
            {capPadrao} <span className="text-sm font-normal">pontos/dia</span>
          </p>
        </Cartao>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        {/* calendario */}
        <section className="rounded-xl border border-[#f3d9d7] bg-white p-4">
          <div className="mb-3 flex items-center justify-between">
            <Button variant="outline" onClick={() => irParaMes(-1)} aria-label={'M\u00eas anterior'}>
              {'<'}
            </Button>
            <p
              className="text-lg font-semibold text-[#4b3027]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {mesRotulo(ano, mes0)}
            </p>
            <Button variant="outline" onClick={() => irParaMes(1)} aria-label={'Pr\u00f3ximo m\u00eas'}>
              {'>'}
            </Button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-muted-foreground">
            {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'S\u00e1b'].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {celulas.map((iso, i) => {
              if (!iso) return <div key={'v' + i} />
              const d = mapaMes.get(iso)
              const ativo = iso === selecionado
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => escolherDia(iso)}
                  className={
                    'flex h-14 flex-col items-center justify-center rounded-lg text-sm ' +
                    tom(d) +
                    (ativo ? ' ring-2 ring-[#bf5068]' : '') +
                    (iso === hoje ? ' font-bold' : '')
                  }
                >
                  <span className="font-semibold">{Number(iso.slice(8, 10))}</span>
                  <span className="text-[11px]">
                    {!d ? '\u2014' : !d.is_open ? '\u2298' : `${d.used}/${d.capacity}`}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <i className="inline-block h-3 w-3 rounded-full bg-[#c9d6b8]" />
              {'Dispon\u00edvel (at\u00e9 70%)'}
            </span>
            <span className="flex items-center gap-1">
              <i className="inline-block h-3 w-3 rounded-full bg-[#f3de9a]" />
              {'Poucas vagas (71% a 99%)'}
            </span>
            <span className="flex items-center gap-1">
              <i className="inline-block h-3 w-3 rounded-full bg-[#eaa9b3]" />
              {'Lotado (100% ou mais)'}
            </span>
            <span className="flex items-center gap-1">
              <i className="inline-block h-3 w-3 rounded-full bg-[#d9d4d1]" />
              {'Bloqueado / sem produ\u00e7\u00e3o'}
            </span>
          </div>
          {visaoMes.erro && <p className="mt-2 text-sm text-destructive">{visaoMes.erro}</p>}
        </section>

        {/* producao do dia */}
        <section className="rounded-xl border border-[#f3d9d7] bg-white p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2
              className="text-xl font-semibold text-[#4b3027]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {'Produ\u00e7\u00e3o do dia'}
            </h2>
            <span className="rounded-full bg-[#fdeeee] px-3 py-1 text-sm text-[#4b3027]">
              {dataLonga(selecionado)}
            </span>
          </div>

          {sel.carregando && <p className="text-sm text-muted-foreground">Carregando...</p>}

          {!sel.carregando && !diaSel && (
            <div className="rounded-lg bg-[#f6f3f1] p-4 text-sm text-[#4b3027]">
              <p className="mb-3">{'Esse dia ainda n\u00e3o est\u00e1 na agenda (sem produ\u00e7\u00e3o).'}</p>
              <Button
                disabled={ocupado || passado}
                onClick={() =>
                  executar('admin_add_day', { p_date: selecionado, p_slot_times: HORARIOS_PADRAO })
                }
              >
                {'Abrir este dia (11h \u00e0s 18h)'}
              </Button>
              {passado && <p className="mt-2 text-xs text-muted-foreground">{'N\u00e3o d\u00e1 para abrir um dia que j\u00e1 passou.'}</p>}
            </div>
          )}

          {diaSel && (
            <>
              <div className="mb-3 grid gap-3 sm:grid-cols-[1fr_auto]">
                <div>
                  <p className="text-sm font-medium text-[#4b3027]">Capacidade utilizada</p>
                  <p className="text-xl font-semibold text-[#4b3027]">
                    {diaSel.used} de {diaSel.capacity} pontos
                    {!diaSel.is_open && (
                      <span className="ml-2 text-sm font-normal text-muted-foreground">(dia fechado)</span>
                    )}
                  </p>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#f1ece9]">
                    <div
                      className={'h-full ' + (diaSel.used > diaSel.capacity ? 'bg-[#bf5068]' : 'bg-[#788668]')}
                      style={{ width: pct + '%' }}
                    />
                  </div>
                </div>
                <div
                  className={
                    'rounded-lg px-4 py-2 text-center ' +
                    (restantes < 0 ? 'bg-[#f6d5d8] text-[#9a2f45]' : 'bg-[#e6ebdd] text-[#4f5d40]')
                  }
                >
                  <p className="text-xs">{restantes < 0 ? 'Acima da capacidade' : 'Vagas restantes'}</p>
                  <p className="text-xl font-semibold">
                    {Math.abs(restantes)} {Math.abs(restantes) === 1 ? 'ponto' : 'pontos'}
                  </p>
                </div>
              </div>

              {editandoCap && (
                <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg bg-[#fdeeee] p-3">
                  <span className="text-sm text-[#4b3027]">{'Capacidade deste dia (pontos):'}</span>
                  <input
                    type="number"
                    min={0}
                    max={200}
                    value={capTxt}
                    onChange={(e) => setCapTxt(e.target.value)}
                    className="w-24 rounded-md border border-[#f3d9d7] bg-white px-2 py-1 text-sm"
                  />
                  <Button
                    disabled={ocupado}
                    onClick={async () => {
                      const ok = await executar('admin_set_day_capacity', {
                        p_day_id: diaSel.day_id,
                        p_capacity: Number(capTxt),
                      })
                      if (ok) setEditandoCap(false)
                    }}
                  >
                    Salvar
                  </Button>
                  <Button
                    variant="outline"
                    disabled={ocupado}
                    onClick={async () => {
                      const ok = await executar('admin_set_day_capacity', {
                        p_day_id: diaSel.day_id,
                        p_capacity: null,
                      })
                      if (ok) setEditandoCap(false)
                    }}
                  >
                    {'Usar o padr\u00e3o'}
                  </Button>
                  <Button variant="outline" onClick={() => setEditandoCap(false)}>
                    Cancelar
                  </Button>
                </div>
              )}

              {encaixe && (
                <EncaixeForm
                  dayId={diaSel.day_id}
                  hora0={(agenda?.slots[0]?.slot_time ?? '11:00:00').slice(0, 5)}
                  catalogo={catalogo.dados ?? []}
                  livre={restantes}
                  aoSalvar={() => {
                    setEncaixe(false)
                    setRecarga((n) => n + 1)
                  }}
                  aoCancelar={() => setEncaixe(false)}
                />
              )}
              {encaixe && catalogo.carregando && (
                <p className="mb-2 text-sm text-muted-foreground">Carregando produtos...</p>
              )}

              {/* abas */}
              <div className="mb-3 grid grid-cols-3 gap-1 rounded-lg bg-[#f6f3f1] p-1 text-sm">
                {(
                  [
                    ['pedidos', `Pedidos do dia (${listaPedidos.length})`],
                    ['horarios', 'Hor\u00e1rios de retirada'],
                    ['obs', 'Observa\u00e7\u00f5es'],
                  ] as const
                ).map(([k, rot]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setAba(k)}
                    className={
                      'rounded-md px-2 py-2 font-medium ' +
                      (aba === k ? 'bg-[#bf5068] text-white' : 'text-[#4b3027] hover:bg-[#fdeeee]')
                    }
                  >
                    {rot}
                  </button>
                ))}
              </div>

              {aba === 'pedidos' && (
                <div className="space-y-2">
                  {pedidos.carregando && listaPedidos.length === 0 && (
                    <p className="text-sm text-muted-foreground">Carregando...</p>
                  )}
                  {!pedidos.carregando && listaPedidos.length === 0 && (
                    <p className="text-sm text-muted-foreground">Nenhum pedido neste dia.</p>
                  )}
                  {listaPedidos.map((p) => {
                    const st = statusInfo(p)
                    const foto = urlFoto(p.items.find((i) => i.image_path)?.image_path ?? null)
                    return (
                      <div
                        key={p.order_id}
                        className="flex flex-wrap items-center gap-3 rounded-lg border border-[#f3d9d7] p-3"
                      >
                        <div className="h-14 w-14 shrink-0 overflow-hidden rounded-md bg-[#fdeeee]">
                          {foto && <img src={foto} alt="" className="h-full w-full object-cover" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-[#4b3027]">
                            {p.customer_name}
                            {p.is_manual && (
                              <span className="ml-2 rounded-full bg-[#ece4f6] px-2 py-0.5 text-[11px] font-medium text-[#6b4a99]">
                                Encaixe
                              </span>
                            )}
                          </p>
                          {p.items.map((it, i) => (
                            <p key={i} className="truncate text-sm text-[#4b3027]">
                              {it.quantity}x {it.product_name}
                              {it.flavor_name ? ` (${it.flavor_name})` : ''}
                            </p>
                          ))}
                          <p className="text-xs text-muted-foreground">
                            {p.points} {p.points === 1 ? 'ponto' : 'pontos'} {'\u00b7'} {dinheiro(p.total_cents)}
                          </p>
                          {p.notes && <p className="text-xs italic text-muted-foreground">{p.notes}</p>}
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <span className="rounded-md border border-[#f3d9d7] px-2 py-0.5 text-sm">
                            {p.slot_time.slice(0, 5)}
                          </span>
                          {p.status === 'confirmed' ? (
                            <select
                              disabled={ocupado}
                              value={p.production_stage}
                              onChange={(e) =>
                                executar('admin_set_order_stage', {
                                  p_order_id: p.order_id,
                                  p_stage: e.target.value,
                                })
                              }
                              className={'rounded-full border-0 px-2 py-1 text-xs font-medium ' + st.cls}
                            >
                              <option value="none">Confirmado</option>
                              <option value="in_production">{'Em produ\u00e7\u00e3o'}</option>
                              <option value="ready">Pronto</option>
                            </select>
                          ) : (
                            <span className={'rounded-full px-2 py-1 text-xs font-medium ' + st.cls}>
                              {st.txt}
                            </span>
                          )}
                          <Link to="/admin/pedidos" className="text-xs text-[#bf5068] underline">
                            Abrir em Pedidos
                          </Link>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              {aba === 'horarios' && (
                <div>
                  <div className="flex flex-wrap gap-2">
                    {(agenda?.slots ?? []).length === 0 && (
                      <p className="text-sm text-muted-foreground">{'Nenhum hor\u00e1rio neste dia.'}</p>
                    )}
                    {(agenda?.slots ?? []).map((s) => (
                      <button
                        key={s.slot_id}
                        type="button"
                        disabled={ocupado}
                        title={s.active ? 'Clique para desligar' : 'Clique para ligar'}
                        onClick={() =>
                          executar('admin_set_slot_active', {
                            p_slot_id: s.slot_id,
                            p_active: !s.active,
                            p_force: false,
                          })
                        }
                        className={
                          'rounded-full border px-3 py-1 text-sm font-medium ' +
                          (s.active
                            ? 'border-transparent bg-[#e6ebdd] text-[#4f5d40]'
                            : 'border-border bg-muted text-muted-foreground line-through')
                        }
                      >
                        {s.slot_time.slice(0, 5)}
                        {s.active_orders > 0 ? ` \u00b7 ${s.active_orders} pedido(s)` : ''}
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {'Horário riscado = desligado para o site (encaixes podem usar mesmo assim).'}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <input
                      type="time"
                      value={novoHorario}
                      onChange={(e) => setNovoHorario(e.target.value)}
                      className="rounded-md border border-[#f3d9d7] bg-white px-3 py-1.5 text-sm"
                    />
                    <Button
                      variant="outline"
                      disabled={ocupado || !novoHorario}
                      onClick={async () => {
                        const ok = await executar('admin_add_slot', {
                          p_day_id: diaSel.day_id,
                          p_slot_time: novoHorario,
                        })
                        if (ok) setNovoHorario('')
                      }}
                    >
                      {'Adicionar hor\u00e1rio'}
                    </Button>
                  </div>
                </div>
              )}

              {aba === 'obs' && (
                <div>
                  <textarea
                    value={notasAtual}
                    onChange={(e) => setNotasTxt(e.target.value)}
                    rows={4}
                    maxLength={500}
                    placeholder={'Anota\u00e7\u00f5es do dia (ex.: entrega de insumos, folga...)'}
                    className="w-full rounded-md border border-[#f3d9d7] bg-white p-3 text-sm"
                  />
                  <Button
                    className="mt-2"
                    disabled={ocupado}
                    onClick={async () => {
                      const ok = await executar('admin_set_day_notes', {
                        p_day_id: diaSel.day_id,
                        p_notes: notasAtual,
                      })
                      if (ok) setNotasTxt(null)
                    }}
                  >
                    {'Salvar observa\u00e7\u00f5es'}
                  </Button>
                </div>
              )}

              <div className="mt-3 rounded-lg bg-[#fbf3e3] px-3 py-2 text-sm text-[#4b3027]">
                Total do dia: {diaSel.used} {diaSel.used === 1 ? 'ponto' : 'pontos'} {'\u00b7'} Capacidade:{' '}
                {diaSel.capacity} pontos {'\u00b7'} Vagas restantes: {Math.max(restantes, 0)} pontos
              </div>
            </>
          )}

          {erro && <p className="mt-3 text-sm text-destructive">{erro}</p>}
        </section>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        {/* proximos dias */}
        <section className="rounded-xl border border-[#f3d9d7] bg-white p-4">
          <h3
            className="mb-3 text-lg font-semibold text-[#4b3027]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {'Pr\u00f3ximos dias'}
          </h3>
          <div className="grid grid-cols-5 gap-2">
            {[1, 2, 3, 4, 5].map((n) => {
              const iso = addDias(hoje, n)
              const d = mapaProx.get(iso)
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => escolherDia(iso)}
                  className={'rounded-lg p-2 text-center text-sm ' + tom(d)}
                >
                  <p className="font-semibold">{diaSemanaCurto(iso)}</p>
                  <p className="text-xs">
                    {iso.slice(8, 10)}/{iso.slice(5, 7)}
                  </p>
                  <p className="font-semibold">
                    {!d ? '\u2014' : !d.is_open ? '\u2298' : `${d.used}/${d.capacity}`}
                  </p>
                </button>
              )
            })}
          </div>
        </section>

        {/* acoes rapidas */}
        <section className="rounded-xl border border-[#f3d9d7] bg-white p-4">
          <h3
            className="mb-3 text-lg font-semibold text-[#4b3027]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {'A\u00e7\u00f5es r\u00e1pidas'}
          </h3>
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={!diaSel || !diaSel.is_open || passado}
              onClick={() => {
                setAba('pedidos')
                setEncaixe(true)
              }}
            >
              Novo encaixe
            </Button>
            <button
              type="button"
              className={botao}
              disabled={!diaSel || ocupado}
              onClick={() =>
                diaSel &&
                executar('admin_set_day_open', {
                  p_day_id: diaSel.day_id,
                  p_is_open: !diaSel.is_open,
                  p_force: false,
                })
              }
            >
              {diaSel && !diaSel.is_open ? 'Reabrir data' : 'Bloquear data'}
            </button>
            <button
              type="button"
              className={botao}
              disabled={!diaSel}
              onClick={() => {
                if (!diaSel) return
                setCapTxt(String(diaSel.capacity))
                setEditandoCap(true)
              }}
            >
              Ajustar capacidade
            </button>
            <button type="button" className={botao} disabled={!diaSel} onClick={() => setAba('horarios')}>
              Ver agenda de retiradas
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}