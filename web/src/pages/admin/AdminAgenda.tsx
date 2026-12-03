import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'

type Slot = {
  slot_id: string
  slot_time: string
  active: boolean
  active_orders: number
}
type Dia = {
  day_id: string
  production_date: string
  is_open: boolean
  notes: string | null
  slots: Slot[]
}

function rotuloDia(iso: string) {
  const d = new Date(iso + 'T12:00:00')
  const txt = d.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
  })
  return txt.charAt(0).toUpperCase() + txt.slice(1)
}

function DiaCard({ dia, aoMudar }: { dia: Dia; aoMudar: () => void }) {
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [novoHorario, setNovoHorario] = useState('')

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
    if (msg) setErro(msg)
    else aoMudar()
  }

  async function acrescentarHorario() {
    if (!novoHorario) {
      setErro('Escolha o hor\u00e1rio.')
      return
    }
    await executar('admin_add_slot', {
      p_day_id: dia.day_id,
      p_slot_time: novoHorario,
    })
    setNovoHorario('')
  }

  return (
    <article
      className={
        'rounded-xl border border-border bg-card p-4 ' +
        (dia.is_open ? '' : 'opacity-70')
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-medium text-foreground">{rotuloDia(dia.production_date)}</p>
          <p className="text-xs text-muted-foreground">
            {dia.is_open ? 'Aberto para retirada' : 'Fechado'}
          </p>
        </div>
        <Button
          variant={dia.is_open ? 'outline' : 'default'}
          disabled={ocupado}
          onClick={() =>
            executar('admin_set_day_open', {
              p_day_id: dia.day_id,
              p_is_open: !dia.is_open,
              p_force: false,
            })
          }
        >
          {dia.is_open ? 'Fechar dia' : 'Abrir dia'}
        </Button>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {dia.slots.length === 0 && (
          <p className="text-sm text-muted-foreground">{'Nenhum hor\u00e1rio neste dia.'}</p>
        )}
        {dia.slots.map((s) => (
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
                ? 'border-transparent bg-[#e4ead9] text-[#5a6a4a]'
                : 'border-border bg-muted text-muted-foreground line-through')
            }
          >
            {s.slot_time.slice(0, 5)}
            {s.active_orders > 0 ? ` \u00b7 ${s.active_orders} pedido(s)` : ''}
          </button>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          type="time"
          value={novoHorario}
          onChange={(e) => setNovoHorario(e.target.value)}
          className="rounded-md border border-border bg-background px-3 py-1.5 text-sm"
        />
        <Button variant="outline" disabled={ocupado} onClick={acrescentarHorario}>
          {'Adicionar hor\u00e1rio'}
        </Button>
      </div>

      {erro && <p className="mt-3 text-sm text-destructive">{erro}</p>}
    </article>
  )
}

export default function AdminAgenda() {
  const [recarga, setRecarga] = useState(0)
  const [resultado, setResultado] = useState<{
    chave: number
    dias: Dia[]
    erro: string | null
  }>({ chave: -1, dias: [], erro: null })

  const [data, setData] = useState('')
  const [horarios, setHorarios] = useState('11:00, 12:00, 13:00, 14:00, 15:00, 16:00, 17:00, 18:00')
  const [erroNovo, setErroNovo] = useState<string | null>(null)
  const [criando, setCriando] = useState(false)

  useEffect(() => {
    let ativo = true
    supabase
      .rpc('admin_list_agenda', { p_from: null, p_to: null })
      .then(({ data: lista, error }) => {
        if (!ativo) return
        if (error) {
          setResultado({ chave: recarga, dias: [], erro: error.message })
          return
        }
        setResultado({
          chave: recarga,
          dias: Array.isArray(lista) ? (lista as unknown as Dia[]) : [],
          erro: null,
        })
      })
    return () => {
      ativo = false
    }
  }, [recarga])

  const carregando = resultado.chave !== recarga

  async function criarDia() {
    setErroNovo(null)
    if (!data) {
      setErroNovo('Escolha a data.')
      return
    }
    const lista = horarios
      .split(/[,\s;]+/)
      .map((h) => h.trim())
      .filter((h) => /^\d{1,2}:\d{2}$/.test(h))
      .map((h) => (h.length === 4 ? '0' + h : h))
    setCriando(true)
    const { error } = await supabase.rpc('admin_add_day', {
      p_date: data,
      p_slot_times: lista,
    })
    setCriando(false)
    if (error) {
      setErroNovo(error.message)
      return
    }
    setData('')
    setRecarga((n) => n + 1)
  }

  return (
    <div className="mx-auto max-w-3xl">
      <h1
        className="mb-4 text-2xl font-semibold text-foreground"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        Agenda
      </h1>

      <section className="mb-6 rounded-xl border border-border bg-card p-4">
        <p className="mb-3 font-medium text-foreground">Novo dia</p>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={data}
            onChange={(e) => setData(e.target.value)}
            className="rounded-md border border-border bg-background px-3 py-2 text-sm"
          />
          <input
            value={horarios}
            onChange={(e) => setHorarios(e.target.value)}
            placeholder={'Hor\u00e1rios: 11:00, 12:00, 13:00, 14:00, 15:00, 16:00, 17:00, 18:00'}
            className="w-full max-w-md rounded-md border border-border bg-background px-3 py-2 text-sm"
          />
          <Button onClick={criarDia} disabled={criando}>
            Criar dia
          </Button>
        </div>
        {erroNovo && <p className="mt-3 text-sm text-destructive">{erroNovo}</p>}
      </section>

      {carregando && <p className="text-sm text-muted-foreground">Carregando...</p>}
      {!carregando && resultado.erro && (
        <p className="text-sm text-destructive">
          {'N\u00e3o foi poss\u00edvel carregar a agenda: '}
          {resultado.erro}
        </p>
      )}
      {!carregando && !resultado.erro && resultado.dias.length === 0 && (
        <p className="text-sm text-muted-foreground">Nenhum dia na agenda.</p>
      )}

      <div className="space-y-4">
        {!carregando &&
          resultado.dias.map((d) => (
            <DiaCard key={d.day_id} dia={d} aoMudar={() => setRecarga((n) => n + 1)} />
          ))}
      </div>
    </div>
  )
}