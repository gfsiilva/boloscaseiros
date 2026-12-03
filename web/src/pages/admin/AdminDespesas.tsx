import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'

type Categoria = 'ingredientes' | 'embalagem' | 'gas_energia' | 'outros'
type Despesa = {
  expense_id: string
  spent_on: string
  category: Categoria
  amount_cents: number
  description: string | null
}
type Resumo = { received_cents: number; expenses_cents: number; result_cents: number }
type Periodo = 'mes' | 'semana' | 'tudo'

const periodos: { valor: Periodo; rotulo: string }[] = [
  { valor: 'mes', rotulo: 'M\u00eas' },
  { valor: 'semana', rotulo: '7 dias' },
  { valor: 'tudo', rotulo: 'Tudo' },
]

const categorias: { valor: Categoria; rotulo: string }[] = [
  { valor: 'ingredientes', rotulo: 'Ingredientes' },
  { valor: 'embalagem', rotulo: 'Embalagem' },
  { valor: 'gas_energia', rotulo: 'G\u00e1s e energia' },
  { valor: 'outros', rotulo: 'Outros' },
]

function rotuloCategoria(c: Categoria) {
  return categorias.find((x) => x.valor === c)?.rotulo ?? c
}

function brl(centavos: number) {
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function dataBr(iso: string) {
  const [ano, mes, dia] = iso.split('-')
  return `${dia}/${mes}/${ano}`
}

function hojeSp() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
}

function somaDias(iso: string, n: number) {
  const d = new Date(iso + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

function faixa(periodo: Periodo, hoje: string): { de: string | null; ate: string | null } {
  if (periodo === 'mes') return { de: hoje.slice(0, 8) + '01', ate: hoje }
  if (periodo === 'semana') return { de: somaDias(hoje, -6), ate: hoje }
  return { de: null, ate: null }
}

function NovaDespesa({ hoje, aoCriar }: { hoje: string; aoCriar: () => void }) {
  const [data, setData] = useState(hoje)
  const [categoria, setCategoria] = useState<Categoria>('ingredientes')
  const [valor, setValor] = useState('')
  const [descricao, setDescricao] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function salvar() {
    setErro(null)
    const n = parseFloat(valor.replace(',', '.'))
    if (Number.isNaN(n) || n <= 0) {
      setErro('Informe um valor maior que zero.')
      return
    }
    if (!data) {
      setErro('Escolha a data.')
      return
    }
    setSalvando(true)
    const { error } = await supabase.rpc('admin_add_expense', {
      p_spent_on: data,
      p_category: categoria,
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
    <section className="mb-6 rounded-xl border border-border bg-card p-4">
      <p className="mb-3 font-medium text-foreground">{'Nova despesa'}</p>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="date"
          value={data}
          max={hoje}
          onChange={(e) => setData(e.target.value)}
          className="rounded-md border border-border bg-background px-3 py-2 text-sm"
        />
        <select
          value={categoria}
          onChange={(e) => setCategoria(e.target.value as Categoria)}
          className="rounded-md border border-border bg-background px-3 py-2 text-sm"
        >
          {categorias.map((c) => (
            <option key={c.valor} value={c.valor}>
              {c.rotulo}
            </option>
          ))}
        </select>
        <input
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          inputMode="decimal"
          placeholder={'Valor em R$'}
          className="w-32 rounded-md border border-border bg-background px-3 py-2 text-sm"
        />
        <input
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          maxLength={200}
          placeholder={'Descri\u00e7\u00e3o (opcional)'}
          className="w-full max-w-sm rounded-md border border-border bg-background px-3 py-2 text-sm"
        />
        <Button onClick={salvar} disabled={salvando}>
          {'Lan\u00e7ar'}
        </Button>
      </div>
      {erro && <p className="mt-3 text-sm text-destructive">{erro}</p>}
    </section>
  )
}

function Cartao({ titulo, valor, negativo }: { titulo: string; valor: string; negativo?: boolean }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-sm text-muted-foreground">{titulo}</p>
      <p
        className={
          'mt-1 text-2xl font-semibold ' + (negativo ? 'text-destructive' : 'text-foreground')
        }
        style={{ fontFamily: 'var(--font-display)' }}
      >
        {valor}
      </p>
    </div>
  )
}

export default function AdminDespesas() {
  const [hoje] = useState(hojeSp)
  const [periodo, setPeriodo] = useState<Periodo>('mes')
  const [recarga, setRecarga] = useState(0)
  const [apagando, setApagando] = useState(false)
  const [erroApagar, setErroApagar] = useState<string | null>(null)
  const [resultado, setResultado] = useState<{
    chave: string
    despesas: Despesa[]
    resumo: Resumo | null
    erro: string | null
  }>({ chave: '', despesas: [], resumo: null, erro: null })

  const chave = `${periodo}|${recarga}`

  useEffect(() => {
    let ativo = true
    const { de, ate } = faixa(periodo, hoje)
    Promise.all([
      supabase.rpc('admin_list_expenses', { p_from: de, p_to: ate }),
      supabase.rpc('admin_cash_summary', { p_from: de, p_to: ate }),
    ]).then(([lista, resumo]) => {
      if (!ativo) return
      const erro = lista.error?.message ?? resumo.error?.message ?? null
      setResultado({
        chave,
        despesas: Array.isArray(lista.data) ? (lista.data as unknown as Despesa[]) : [],
        resumo: resumo.data ? (resumo.data as unknown as Resumo) : null,
        erro,
      })
    })
    return () => {
      ativo = false
    }
  }, [periodo, hoje, chave])

  const carregando = resultado.chave !== chave
  const mudou = () => setRecarga((n) => n + 1)

  async function apagar(d: Despesa) {
    if (!window.confirm(`Apagar a despesa de ${brl(d.amount_cents)}?`)) return
    setApagando(true)
    setErroApagar(null)
    const { error } = await supabase.rpc('admin_delete_expense', { p_expense_id: d.expense_id })
    setApagando(false)
    if (error) setErroApagar(error.message)
    else mudou()
  }

  return (
    <div className="mx-auto max-w-3xl">
      <h1
        className="mb-4 text-2xl font-semibold text-foreground"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        Despesas
      </h1>

      <NovaDespesa hoje={hoje} aoCriar={mudou} />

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

      {carregando && <p className="text-sm text-muted-foreground">Carregando...</p>}
      {!carregando && resultado.erro && (
        <p className="text-sm text-destructive">
          {'N\u00e3o foi poss\u00edvel carregar as despesas: '}
          {resultado.erro}
        </p>
      )}

      {!carregando && !resultado.erro && (
        <>
          {resultado.resumo && (
            <div className="mb-5 grid gap-3 sm:grid-cols-3">
              <Cartao titulo="Recebido" valor={brl(resultado.resumo.received_cents)} />
              <Cartao titulo={'Sa\u00eddas'} valor={brl(resultado.resumo.expenses_cents)} />
              <Cartao
                titulo="Resultado"
                valor={brl(resultado.resumo.result_cents)}
                negativo={resultado.resumo.result_cents < 0}
              />
            </div>
          )}

          {resultado.despesas.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {'Nenhuma despesa lan\u00e7ada nesse per\u00edodo.'}
            </p>
          ) : (
            <ul className="space-y-2">
              {resultado.despesas.map((d) => (
                <li
                  key={d.expense_id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card p-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">
                      {rotuloCategoria(d.category)}
                      <span className="font-normal text-muted-foreground">
                        {' \u00b7 ' + dataBr(d.spent_on)}
                      </span>
                    </p>
                    {d.description && (
                      <p className="text-sm text-muted-foreground">{d.description}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold text-foreground">{brl(d.amount_cents)}</span>
                    <Button variant="outline" disabled={apagando} onClick={() => apagar(d)}>
                      Apagar
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {erroApagar && <p className="mt-3 text-sm text-destructive">{erroApagar}</p>}

          <p className="mt-5 text-xs text-muted-foreground">
            {'O "Recebido" conta os pagamentos confirmados pela data em que foram confirmados. Um pedido cancelado cujo pagamento continua confirmado ainda entra nessa conta.'}
          </p>
        </>
      )}
    </div>
  )
}