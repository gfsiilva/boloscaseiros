import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'

type Serie = { month: string; received_cents: number; expenses_cents: number }
type PorCategoria = { key: string; name: string; cents: number }
type Visao = {
  month: string
  received_cents: number
  expenses_cents: number
  result_cents: number
  orders: number
  cancelled_cents: number
  cancelled_orders: number
  by_category: PorCategoria[]
  series: Serie[]
}
type Lancamento = {
  kind: 'entrada' | 'despesa' | 'cancelado'
  date: string
  description: string | null
  category: string
  amount_cents: number
  expense_id: string | null
}
type Categoria = { key: string; name: string; active: boolean; used: number }
type Aba = 'visao' | 'receitas' | 'despesas' | 'cancelados' | 'categorias'

const PALETA = ['#8a5a44', '#e08a2c', '#f3d56b', '#c9a46a', '#788668', '#bf5068', '#8b7cb0', '#5f8fa8']
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

function pad(n: number) {
  return String(n).padStart(2, '0')
}
function hojeISO() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
}
function brl(cents: number) {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
function dataBr(iso: string) {
  const [a, m, d] = iso.split('-')
  return `${d}/${m}/${a}`
}
function somaMes(mes: string, delta: number) {
  const [a, m] = mes.split('-').map(Number)
  const d = new Date(a, m - 1 + delta, 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}
function mesRotulo(mes: string) {
  const [a, m] = mes.split('-').map(Number)
  const t = new Date(a, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
  return t.charAt(0).toUpperCase() + t.slice(1)
}
function mesCurto(iso: string) {
  return `${MESES[Number(iso.slice(5, 7)) - 1]}/${iso.slice(2, 4)}`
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

function exportarCsv(lancs: Lancamento[], mes: string) {
  const esc = (s: string) => '"' + s.replace(/"/g, '""') + '"'
  const linhas = [['Data', 'Tipo', 'Descri\u00e7\u00e3o', 'Categoria', 'Valor'].map(esc).join(';')]
  for (const l of [...lancs].reverse()) {
    const valor = (((l.kind === 'entrada' ? 1 : -1) * l.amount_cents) / 100).toFixed(2).replace('.', ',')
    linhas.push(
      [dataBr(l.date), l.kind === 'entrada' ? 'Entrada' : 'Despesa', l.description ?? '', l.category, valor]
        .map(esc)
        .join(';'),
    )
  }
  const blob = new Blob(['\uFEFF' + linhas.join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `financeiro-${mes}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

function Cartao({ titulo, valor, cls }: { titulo: string; valor: string; cls?: string }) {
  return (
    <div className="rounded-xl border border-[#f3d9d7] bg-white p-4">
      <p className="text-sm font-semibold text-[#4b3027]">{titulo}</p>
      <p className={'mt-1 text-2xl font-semibold ' + (cls ?? 'text-[#4b3027]')}>{valor}</p>
    </div>
  )
}

function Secao({
  titulo,
  sub,
  acao,
  children,
}: {
  titulo: string
  sub?: string
  acao?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section className="rounded-xl border border-[#f3d9d7] bg-white p-4">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h3 className="text-lg font-semibold text-[#4b3027]" style={{ fontFamily: 'var(--font-display)' }}>
            {titulo}
          </h3>
          {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
        </div>
        {acao}
      </div>
      {children}
    </section>
  )
}

function Linha({
  l,
  aoApagar,
  desabilitar,
}: {
  l: Lancamento
  aoApagar?: (l: Lancamento) => void
  desabilitar?: boolean
}) {
  const entrada = l.kind === 'entrada'
  const cancelado = l.kind === 'cancelado'
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#f3d9d7] p-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-[#4b3027]">
          {l.description || l.category}
          <span className="font-normal text-muted-foreground">{' \u00b7 ' + dataBr(l.date)}</span>
        </p>
        <span
          className={
            'mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ' +
            (cancelado
              ? 'bg-[#ebe8e6] text-[#6b605b]'
              : entrada
                ? 'bg-[#e6ebdd] text-[#4f5d40]'
                : 'bg-[#f6d5d8] text-[#9a2f45]')
          }
        >
          {cancelado ? 'Cancelado' : entrada ? 'Entrada' : l.category}
        </span>
      </div>
      <div className="flex items-center gap-3">
        <span
          className={
            'font-semibold ' +
            (cancelado ? 'text-muted-foreground' : entrada ? 'text-[#4f5d40]' : 'text-[#9a2f45]')
          }
        >
          {cancelado ? '' : entrada ? '+ ' : '- '}
          {brl(l.amount_cents)}
        </span>
        {aoApagar && l.expense_id && (
          <Button variant="outline" disabled={desabilitar} onClick={() => aoApagar(l)}>
            Apagar
          </Button>
        )}
      </div>
    </li>
  )
}

function Barras({ series }: { series: Serie[] }) {
  const max = Math.max(
    1,
    ...series.flatMap((s) => [s.received_cents, s.expenses_cents, Math.max(s.received_cents - s.expenses_cents, 0)]),
  )
  const h = (v: number) => (v > 0 ? Math.max((v / max) * 100, 2) : 0) + '%'
  return (
    <div>
      <div className="mb-2 flex gap-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          <i className="inline-block h-3 w-3 rounded-full bg-[#788668]" />
          Entradas
        </span>
        <span className="flex items-center gap-1">
          <i className="inline-block h-3 w-3 rounded-full bg-[#eaa9b3]" />
          Despesas
        </span>
        <span className="flex items-center gap-1">
          <i className="inline-block h-3 w-3 rounded-full bg-[#8a5a44]" />
          Lucro
        </span>
      </div>
      <div className="grid grid-cols-6 gap-2">
        {series.map((s) => (
          <div key={s.month} className="text-center">
            <div className="flex h-40 items-end justify-center gap-1 border-b border-[#f3d9d7]">
              <div className="w-3 rounded-t bg-[#788668]" style={{ height: h(s.received_cents) }} />
              <div className="w-3 rounded-t bg-[#eaa9b3]" style={{ height: h(s.expenses_cents) }} />
              <div
                className="w-3 rounded-t bg-[#8a5a44]"
                style={{ height: h(Math.max(s.received_cents - s.expenses_cents, 0)) }}
              />
            </div>
            <p className="mt-1 text-xs text-[#4b3027]">{mesCurto(s.month)}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

function Rosca({ itens, total }: { itens: PorCategoria[]; total: number }) {
  if (total <= 0) {
    return <p className="text-sm text-muted-foreground">Nenhuma despesa neste m&ecirc;s.</p>
  }
  const partes = itens.map((it, i) => {
    const antes = itens.slice(0, i).reduce((s, x) => s + x.cents, 0)
    const ini = (antes / total) * 100
    const fim = ((antes + it.cents) / total) * 100
    return `${PALETA[i % PALETA.length]} ${ini}% ${fim}%`
  })
  return (
    <div className="flex flex-wrap items-center gap-4">
      <div
        className="relative h-40 w-40 shrink-0 rounded-full"
        style={{ background: `conic-gradient(${partes.join(', ')})` }}
      >
        <div className="absolute inset-[22%] flex items-center justify-center rounded-full bg-white text-center text-sm font-semibold text-[#4b3027]">
          {brl(total)}
        </div>
      </div>
      <ul className="min-w-0 flex-1 space-y-1 text-sm">
        {itens.map((it, i) => (
          <li key={it.key} className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-2 text-[#4b3027]">
              <i
                className="inline-block h-3 w-3 shrink-0 rounded-full"
                style={{ background: PALETA[i % PALETA.length] }}
              />
              <span className="truncate">{it.name}</span>
            </span>
            <span className="shrink-0 text-muted-foreground">
              {Math.round((it.cents / total) * 100)}% {'\u00b7'} {brl(it.cents)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function NovaDespesa({
  hoje,
  categorias,
  aoCriar,
}: {
  hoje: string
  categorias: Categoria[]
  aoCriar: () => void
}) {
  const [data, setData] = useState(hoje)
  const [categoria, setCategoria] = useState('')
  const [valor, setValor] = useState('')
  const [descricao, setDescricao] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const ativas = categorias.filter((c) => c.active)
  const cat = categoria || ativas[0]?.key || ''
  const campo = 'rounded-md border border-[#f3d9d7] bg-white px-3 py-2 text-sm'

  async function salvar() {
    setErro(null)
    const n = parseFloat(valor.replace(',', '.'))
    if (Number.isNaN(n) || n <= 0) {
      setErro('Informe um valor maior que zero.')
      return
    }
    if (!data || !cat) {
      setErro('Escolha a data e a categoria.')
      return
    }
    setSalvando(true)
    const { error } = await supabase.rpc('admin_add_expense', {
      p_spent_on: data,
      p_category: cat,
      p_amount_cents: Math.round(n * 100),
      p_description: descricao.trim() === '' ? null : descricao.trim(),
    })
    setSalvando(false)
    if (error) {
      setErro(error.message)
      return
    }
    setValor('')
    setDescricao('')
    aoCriar()
  }

  return (
    <div className="mb-4 rounded-xl border border-[#bf5068] bg-[#fdeeee] p-4">
      <p className="mb-3 font-semibold text-[#4b3027]">Nova despesa</p>
      <div className="flex flex-wrap items-center gap-2">
        <input type="date" value={data} max={hoje} onChange={(e) => setData(e.target.value)} className={campo} />
        <select value={cat} onChange={(e) => setCategoria(e.target.value)} className={campo}>
          {ativas.map((c) => (
            <option key={c.key} value={c.key}>
              {c.name}
            </option>
          ))}
        </select>
        <input
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          inputMode="decimal"
          placeholder={'Valor em R$'}
          className={campo + ' w-32'}
        />
        <input
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          maxLength={200}
          placeholder={'Descri\u00e7\u00e3o (opcional)'}
          className={campo + ' w-full max-w-sm'}
        />
        <Button onClick={salvar} disabled={salvando}>
          {salvando ? 'Salvando...' : 'Lan\u00e7ar'}
        </Button>
      </div>
      {erro && <p className="mt-3 text-sm text-destructive">{erro}</p>}
    </div>
  )
}

function CategoriasTab({ lista, aoMudar }: { lista: Categoria[]; aoMudar: () => void }) {
  const [novo, setNovo] = useState('')
  const [editKey, setEditKey] = useState<string | null>(null)
  const [editNome, setEditNome] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const campo = 'rounded-md border border-[#f3d9d7] bg-white px-3 py-2 text-sm'

  async function salvar(key: string | null, nome: string, ativo: boolean) {
    setOcupado(true)
    setErro(null)
    const { error } = await supabase.rpc('admin_save_expense_category', {
      p_key: key,
      p_name: nome,
      p_active: ativo,
    })
    setOcupado(false)
    if (error) {
      setErro(error.message)
      return false
    }
    aoMudar()
    return true
  }

  return (
    <Secao
      titulo="Categorias de despesa"
      sub={'Categoria desativada some da lista de novas despesas, mas os lan\u00e7amentos antigos continuam.'}
    >
      <div className="mb-4 flex flex-wrap gap-2">
        <input
          value={novo}
          onChange={(e) => setNovo(e.target.value)}
          maxLength={40}
          placeholder="Nome da nova categoria"
          className={campo + ' w-full max-w-xs'}
        />
        <Button
          disabled={ocupado || novo.trim().length < 2}
          onClick={async () => {
            if (await salvar(null, novo, true)) setNovo('')
          }}
        >
          Adicionar
        </Button>
      </div>

      <ul className="space-y-2">
        {lista.map((c) => (
          <li
            key={c.key}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#f3d9d7] p-3"
          >
            {editKey === c.key ? (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={editNome}
                  onChange={(e) => setEditNome(e.target.value)}
                  maxLength={40}
                  className={campo}
                />
                <Button
                  disabled={ocupado}
                  onClick={async () => {
                    if (await salvar(c.key, editNome, c.active)) setEditKey(null)
                  }}
                >
                  Salvar
                </Button>
                <Button variant="outline" onClick={() => setEditKey(null)}>
                  Cancelar
                </Button>
              </div>
            ) : (
              <p className={'text-sm font-medium ' + (c.active ? 'text-[#4b3027]' : 'text-muted-foreground line-through')}>
                {c.name}
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  {c.used} {c.used === 1 ? 'lan\u00e7amento' : 'lan\u00e7amentos'}
                </span>
              </p>
            )}
            {editKey !== c.key && (
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  disabled={ocupado}
                  onClick={() => {
                    setEditKey(c.key)
                    setEditNome(c.name)
                  }}
                >
                  Renomear
                </Button>
                <Button variant="outline" disabled={ocupado} onClick={() => salvar(c.key, c.name, !c.active)}>
                  {c.active ? 'Desativar' : 'Ativar'}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {erro && <p className="mt-3 text-sm text-destructive">{erro}</p>}
    </Secao>
  )
}

export default function AdminFinanceiro() {
  const hoje = hojeISO()
  const [mes, setMes] = useState(() => hoje.slice(0, 7))
  const [aba, setAba] = useState<Aba>('visao')
  const [recarga, setRecarga] = useState(0)
  const [verTodos, setVerTodos] = useState(false)
  const [apagando, setApagando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const visao = useRpc<Visao>('admin_finance_overview', { p_month: mes + '-01' }, recarga)
  const extrato = useRpc<Lancamento[]>('admin_finance_entries', { p_month: mes + '-01' }, recarga)
  const cats = useRpc<Categoria[]>('admin_list_expense_categories', {}, recarga)

  const v = visao.dados
  const lancs = extrato.dados ?? []
  const listaCats = cats.dados ?? []
  const entradas = lancs.filter((l) => l.kind === 'entrada')
  const despesas = lancs.filter((l) => l.kind === 'despesa')
  const cancelados = lancs.filter((l) => l.kind === 'cancelado')
  const lancsConta = lancs.filter((l) => l.kind !== 'cancelado')
  const mudou = () => setRecarga((n) => n + 1)

  const resultado = v?.result_cents ?? 0
  const margem =
    v && v.received_cents > 0
      ? (resultado / v.received_cents * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%'
      : '\u2014'
  const ticket = v && v.orders > 0 ? brl(Math.round(v.received_cents / v.orders)) : '\u2014'

  async function apagar(l: Lancamento) {
    if (!l.expense_id) return
    if (!window.confirm(`Apagar a despesa de ${brl(l.amount_cents)}?`)) return
    setApagando(true)
    setErro(null)
    const { error } = await supabase.rpc('admin_delete_expense', { p_expense_id: l.expense_id })
    setApagando(false)
    if (error) setErro(error.message)
    else mudou()
  }

  const abas: { k: Aba; rot: string }[] = [
    { k: 'visao', rot: 'Vis\u00e3o geral' },
    { k: 'receitas', rot: 'Receitas (entradas)' },
    { k: 'despesas', rot: 'Despesas (sa\u00eddas)' },
    { k: 'cancelados', rot: 'Cancelados' },
    { k: 'categorias', rot: 'Categorias' },
  ]

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-[#4b3027]" style={{ fontFamily: 'var(--font-display)' }}>
            Financeiro
          </h1>
          <p className="text-sm text-muted-foreground">
            {'Controle receitas e despesas e acompanhe o resultado da confeitaria.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setMes(somaMes(mes, -1))} aria-label={'M\u00eas anterior'}>
            {'<'}
          </Button>
          <span className="min-w-36 rounded-full bg-[#fdeeee] px-3 py-1.5 text-center text-sm font-medium text-[#4b3027]">
            {mesRotulo(mes)}
          </span>
          <Button variant="outline" onClick={() => setMes(somaMes(mes, 1))} aria-label={'Pr\u00f3ximo m\u00eas'}>
            {'>'}
          </Button>
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-[#f6f3f1] p-1 text-sm sm:grid-cols-5">
        {abas.map((a) => (
          <button
            key={a.k}
            type="button"
            onClick={() => setAba(a.k)}
            className={
              'rounded-md px-2 py-2 font-medium ' +
              (aba === a.k ? 'bg-[#bf5068] text-white' : 'text-[#4b3027] hover:bg-[#fdeeee]')
            }
          >
            {a.rot}
          </button>
        ))}
      </div>

      {(visao.erro || extrato.erro) && (
        <p className="mb-3 text-sm text-destructive">{visao.erro ?? extrato.erro}</p>
      )}
      {(visao.carregando || extrato.carregando) && (
        <p className="mb-3 text-sm text-muted-foreground">Atualizando...</p>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cartao titulo="Entradas (receitas)" valor={v ? brl(v.received_cents) : '\u2014'} cls="text-[#4f5d40]" />
        <Cartao titulo="Despesas (custos)" valor={v ? brl(v.expenses_cents) : '\u2014'} cls="text-[#9a2f45]" />
        <Cartao
          titulo="Resultado (lucro)"
          valor={v ? brl(resultado) : '\u2014'}
          cls={resultado < 0 ? 'text-[#9a2f45]' : 'text-[#4b3027]'}
        />
        <Cartao titulo="Margem de lucro" valor={margem} />
      </div>

      {aba === 'visao' && (
        <>
          <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <Secao titulo={'Evolu\u00e7\u00e3o do resultado'} sub={'Entradas, despesas e lucro dos \u00faltimos 6 meses.'}>
              <Barras series={v?.series ?? []} />
            </Secao>
            <Secao titulo={'Despesas por categoria'} sub={mesRotulo(mes)}>
              <Rosca itens={v?.by_category ?? []} total={v?.expenses_cents ?? 0} />
            </Secao>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-[1.5fr_1fr]">
            <Secao
              titulo={'Lan\u00e7amentos recentes'}
              acao={
                lancsConta.length > 6 && (
                  <button
                    type="button"
                    className="text-xs font-medium text-[#bf5068] underline"
                    onClick={() => setVerTodos((x) => !x)}
                  >
                    {verTodos ? 'Ver menos' : 'Ver extrato completo'}
                  </button>
                )
              }
            >
              {lancsConta.length === 0 ? (
                <p className="text-sm text-muted-foreground">{'Nenhum lan\u00e7amento neste m\u00eas.'}</p>
              ) : (
                <ul className="space-y-2">
                  {(verTodos ? lancsConta : lancsConta.slice(0, 6)).map((l, i) => (
                    <Linha key={i} l={l} />
                  ))}
                </ul>
              )}
            </Secao>

            <div className="space-y-4">
              <Secao titulo={'Resumo do m\u00eas'}>
                <dl className="space-y-2 text-sm text-[#4b3027]">
                  <div className="flex justify-between">
                    <dt>Pedidos faturados</dt>
                    <dd className="font-semibold">{v?.orders ?? 0}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>{'Ticket m\u00e9dio'}</dt>
                    <dd className="font-semibold">{ticket}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Total de receitas</dt>
                    <dd className="font-semibold">{v ? brl(v.received_cents) : '\u2014'}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Total de despesas</dt>
                    <dd className="font-semibold">{v ? brl(v.expenses_cents) : '\u2014'}</dd>
                  </div>
                  <div className="flex justify-between rounded-lg bg-[#e6ebdd] px-2 py-1.5">
                    <dt>Resultado (lucro)</dt>
                    <dd className="font-semibold">{v ? brl(resultado) : '\u2014'}</dd>
                  </div>
                  {v && v.cancelled_orders > 0 && (
                    <div className="flex justify-between border-t border-[#f3d9d7] pt-2 text-muted-foreground">
                      <dt>{'Pedidos cancelados (fora da conta)'}</dt>
                      <dd className="font-semibold">{v.cancelled_orders}</dd>
                    </div>
                  )}
                </dl>
              </Secao>

              <Secao titulo={'A\u00e7\u00f5es r\u00e1pidas'}>
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => setAba('despesas')}>Nova despesa</Button>
                  <Button
                    variant="outline"
                    disabled={lancsConta.length === 0}
                    onClick={() => exportarCsv(lancsConta, mes)}
                  >
                    Exportar lan&ccedil;amentos (CSV)
                  </Button>
                </div>
              </Secao>
            </div>
          </div>
        </>
      )}

      {aba === 'receitas' && (
        <Secao
          titulo="Receitas (entradas)"
          sub={'Pagamentos confirmados, pela data em que foram confirmados. Encaixes entram sozinhos. Pedidos cancelados ficam fora.'}
          acao={<span className="text-sm font-semibold text-[#4f5d40]">{v ? brl(v.received_cents) : ''}</span>}
        >
          {entradas.length === 0 ? (
            <p className="text-sm text-muted-foreground">{'Nenhuma entrada neste m\u00eas.'}</p>
          ) : (
            <ul className="space-y-2">
              {entradas.map((l, i) => (
                <Linha key={i} l={l} />
              ))}
            </ul>
          )}
        </Secao>
      )}

      {aba === 'despesas' && (
        <>
          <NovaDespesa hoje={hoje} categorias={listaCats} aoCriar={mudou} />
          <Secao
            titulo={'Despesas (sa\u00eddas)'}
            acao={<span className="text-sm font-semibold text-[#9a2f45]">{v ? brl(v.expenses_cents) : ''}</span>}
          >
            {despesas.length === 0 ? (
              <p className="text-sm text-muted-foreground">{'Nenhuma despesa neste m\u00eas.'}</p>
            ) : (
              <ul className="space-y-2">
                {despesas.map((l) => (
                  <Linha key={l.expense_id} l={l} aoApagar={apagar} desabilitar={apagando} />
                ))}
              </ul>
            )}
            {erro && <p className="mt-3 text-sm text-destructive">{erro}</p>}
          </Secao>
        </>
      )}

      {aba === 'cancelados' && (
        <Secao
          titulo="Pedidos cancelados"
          sub={'S\u00f3 para consulta: o valor do sinal pago nesses pedidos n\u00e3o entra nas entradas, nas despesas nem no resultado.'}
          acao={
            <span className="text-sm font-semibold text-muted-foreground">
              {v ? brl(v.cancelled_cents) : ''}
            </span>
          }
        >
          {cancelados.length === 0 ? (
            <p className="text-sm text-muted-foreground">{'Nenhum pedido cancelado com Pix pago neste m\u00eas.'}</p>
          ) : (
            <ul className="space-y-2">
              {cancelados.map((l, i) => (
                <Linha key={i} l={l} />
              ))}
            </ul>
          )}
        </Secao>
      )}

      {aba === 'categorias' && <CategoriasTab lista={listaCats} aoMudar={mudou} />}
    </div>
  )
}