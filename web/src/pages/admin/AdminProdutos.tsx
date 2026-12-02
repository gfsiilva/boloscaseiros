import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'

type Sabor = { flavor_id: string; name: string; price_cents: number; active: boolean }
type Produto = {
  product_id: string
  name: string
  price_cents: number
  size_label: string | null
  active: boolean
  max_per_order: number
  price_on_request: boolean
  lead_days: number | null
  preparation_lead_time_hours: number
  daily_cutoff_time: string | null
  flavors: Sabor[]
  addon_ids: string[]
}
type Adicional = {
  addon_id: string
  name: string
  group_name: string
  price_cents: number
  active: boolean
}

function brl(centavos: number) {
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function useAcao(aoMudar: () => void) {
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function executar(nome: string, args: Record<string, unknown>) {
    setOcupado(true)
    setErro(null)
    const { error } = await supabase.rpc(nome, args)
    setOcupado(false)
    if (error) setErro(error.message)
    else aoMudar()
  }

  return { ocupado, erro, executar }
}

function PrecoEditor({
  cents,
  ocupado,
  aoSalvar,
}: {
  cents: number
  ocupado: boolean
  aoSalvar: (c: number) => void
}) {
  const [txt, setTxt] = useState((cents / 100).toFixed(2).replace('.', ','))

  function salvar() {
    const n = parseFloat(txt.replace(',', '.'))
    if (Number.isNaN(n) || n < 0) {
      window.alert('Valor inv\u00e1lido.')
      return
    }
    aoSalvar(Math.round(n * 100))
  }

  return (
    <span className="inline-flex items-center gap-2">
      <span className="text-sm text-muted-foreground">R$</span>
      <input
        value={txt}
        onChange={(e) => setTxt(e.target.value)}
        inputMode="decimal"
        className="w-24 rounded-md border border-border bg-background px-2 py-1.5 text-sm"
      />
      <Button variant="outline" disabled={ocupado} onClick={salvar}>
        Salvar
      </Button>
    </span>
  )
}

function ProdutoCard({
  p,
  adicionais,
  aoMudar,
}: {
  p: Produto
  adicionais: Adicional[]
  aoMudar: () => void
}) {
  const [aberto, setAberto] = useState(false)
  const [maximo, setMaximo] = useState(String(p.max_per_order))
  const { ocupado, erro, executar } = useAcao(aoMudar)

  function salvarMaximo() {
    const n = parseInt(maximo, 10)
    if (Number.isNaN(n) || n < 1 || n > 100) {
      window.alert('O m\u00e1ximo por pedido deve ficar entre 1 e 100.')
      return
    }
    executar('admin_update_product', { p_product_id: p.product_id, p_max_per_order: n })
  }

  return (
    <article
      className={
        'rounded-xl border border-border bg-card p-4 ' + (p.active ? '' : 'opacity-70')
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium text-foreground">{p.name}</p>
          <p className="text-sm text-muted-foreground">
            {p.price_on_request ? 'Valor sob consulta' : brl(p.price_cents)}
            {p.active ? '' : ' \u00b7 Desativado'}
          </p>
        </div>
        <Button variant="outline" onClick={() => setAberto(!aberto)}>
          {aberto ? 'Fechar' : 'Editar'}
        </Button>
      </div>

      {aberto && (
        <div className="mt-4 space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant={p.active ? 'outline' : 'default'}
              disabled={ocupado}
              onClick={() =>
                executar('admin_update_product', {
                  p_product_id: p.product_id,
                  p_active: !p.active,
                })
              }
            >
              {p.active ? 'Desativar produto' : 'Ativar produto'}
            </Button>
          </div>

          {!p.price_on_request && (
            <div>
              <p className="mb-1 text-sm font-medium text-foreground">{'Pre\u00e7o'}</p>
              <PrecoEditor
                key={p.product_id + '-' + p.price_cents}
                cents={p.price_cents}
                ocupado={ocupado}
                aoSalvar={(c) =>
                  executar('admin_update_product', {
                    p_product_id: p.product_id,
                    p_price_cents: c,
                  })
                }
              />
            </div>
          )}

          <div>
            <p className="mb-1 text-sm font-medium text-foreground">
              {'M\u00e1ximo por pedido'}
            </p>
            <span className="inline-flex items-center gap-2">
              <input
                value={maximo}
                onChange={(e) => setMaximo(e.target.value)}
                inputMode="numeric"
                className="w-20 rounded-md border border-border bg-background px-2 py-1.5 text-sm"
              />
              <Button variant="outline" disabled={ocupado} onClick={salvarMaximo}>
                Salvar
              </Button>
            </span>
          </div>

          {p.flavors.length > 0 && (
            <div>
              <p className="mb-2 text-sm font-medium text-foreground">Sabores</p>
              <div className="space-y-2">
                {p.flavors.map((f) => (
                  <div
                    key={f.flavor_id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted p-2"
                  >
                    <span className={'text-sm ' + (f.active ? '' : 'line-through')}>
                      {f.name}
                    </span>
                    <span className="flex flex-wrap items-center gap-2">
                      <PrecoEditor
                        key={f.flavor_id + '-' + f.price_cents}
                        cents={f.price_cents}
                        ocupado={ocupado}
                        aoSalvar={(c) =>
                          executar('admin_update_flavor', {
                            p_flavor_id: f.flavor_id,
                            p_price_cents: c,
                          })
                        }
                      />
                      <Button
                        variant={f.active ? 'outline' : 'default'}
                        disabled={ocupado}
                        onClick={() =>
                          executar('admin_update_flavor', {
                            p_flavor_id: f.flavor_id,
                            p_active: !f.active,
                          })
                        }
                      >
                        {f.active ? 'Desligar' : 'Ligar'}
                      </Button>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <p className="mb-2 text-sm font-medium text-foreground">
              {'Adicionais que esse bolo aceita'}
            </p>
            <div className="grid gap-1 sm:grid-cols-2">
              {adicionais.map((a) => (
                <label key={a.addon_id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    disabled={ocupado}
                    checked={p.addon_ids.includes(a.addon_id)}
                    onChange={(e) =>
                      executar('admin_set_product_addon', {
                        p_product_id: p.product_id,
                        p_addon_id: a.addon_id,
                        p_enabled: e.target.checked,
                      })
                    }
                  />
                  <span className={a.active ? '' : 'text-muted-foreground line-through'}>
                    {a.name}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            {'Prazos (s\u00f3 leitura): '}
            {p.lead_days !== null
              ? `${p.lead_days} dia(s) de anteced\u00eancia`
              : `${p.preparation_lead_time_hours} hora(s) de preparo`}
            {p.daily_cutoff_time ? ` \u00b7 corte \u00e0s ${p.daily_cutoff_time.slice(0, 5)}` : ''}
          </p>
        </div>
      )}

      {erro && <p className="mt-3 text-sm text-destructive">{erro}</p>}
    </article>
  )
}

function AdicionalLinha({ a, aoMudar }: { a: Adicional; aoMudar: () => void }) {
  const { ocupado, erro, executar } = useAcao(aoMudar)

  return (
    <div className="rounded-lg bg-muted p-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={'text-sm ' + (a.active ? '' : 'line-through')}>
          {a.name}
          <span className="text-muted-foreground">{' \u00b7 ' + a.group_name}</span>
        </span>
        <span className="flex flex-wrap items-center gap-2">
          <PrecoEditor
            key={a.addon_id + '-' + a.price_cents}
            cents={a.price_cents}
            ocupado={ocupado}
            aoSalvar={(c) =>
              executar('admin_update_addon', { p_addon_id: a.addon_id, p_price_cents: c })
            }
          />
          <Button
            variant={a.active ? 'outline' : 'default'}
            disabled={ocupado}
            onClick={() =>
              executar('admin_update_addon', { p_addon_id: a.addon_id, p_active: !a.active })
            }
          >
            {a.active ? 'Desligar' : 'Ligar'}
          </Button>
        </span>
      </div>
      {erro && <p className="mt-2 text-sm text-destructive">{erro}</p>}
    </div>
  )
}

export default function AdminProdutos() {
  const [recarga, setRecarga] = useState(0)
  const [resultado, setResultado] = useState<{
    chave: number
    produtos: Produto[]
    adicionais: Adicional[]
    erro: string | null
  }>({ chave: -1, produtos: [], adicionais: [], erro: null })

  useEffect(() => {
    let ativo = true
    Promise.all([supabase.rpc('admin_list_products'), supabase.rpc('admin_list_addons')]).then(
      ([prod, add]) => {
        if (!ativo) return
        const erro = prod.error?.message ?? add.error?.message ?? null
        setResultado({
          chave: recarga,
          produtos: Array.isArray(prod.data) ? (prod.data as unknown as Produto[]) : [],
          adicionais: Array.isArray(add.data) ? (add.data as unknown as Adicional[]) : [],
          erro,
        })
      },
    )
    return () => {
      ativo = false
    }
  }, [recarga])

  const carregando = resultado.chave !== recarga
  const mudou = () => setRecarga((n) => n + 1)

  return (
    <div className="mx-auto max-w-3xl">
      <h1
        className="mb-4 text-2xl font-semibold text-foreground"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        Produtos
      </h1>

      {carregando && <p className="text-sm text-muted-foreground">Carregando...</p>}
      {!carregando && resultado.erro && (
        <p className="text-sm text-destructive">
          {'N\u00e3o foi poss\u00edvel carregar os produtos: '}
          {resultado.erro}
        </p>
      )}

      {!carregando && !resultado.erro && (
        <>
          <div className="space-y-4">
            {resultado.produtos.map((p) => (
              <ProdutoCard
                key={p.product_id}
                p={p}
                adicionais={resultado.adicionais}
                aoMudar={mudou}
              />
            ))}
          </div>

          <h2
            className="mb-3 mt-10 text-xl font-semibold text-foreground"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Adicionais
          </h2>
          <div className="space-y-2">
            {resultado.adicionais.map((a) => (
              <AdicionalLinha key={a.addon_id} a={a} aoMudar={mudou} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}