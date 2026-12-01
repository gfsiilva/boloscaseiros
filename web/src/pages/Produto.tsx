import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Check, ChevronDown, Minus, Plus } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { formatarReais } from '@/lib/dinheiro'
import { urlDaImagem } from '@/lib/imagens'
import { useCarrinho } from '@/lib/useCarrinho'
import { textoDoSelo } from '@/lib/selo'

type ProdutoDetalhe = {
  id: string
  name: string
  description: string | null
  price_cents: number
  price_on_request: boolean
  size_label: string | null
  product_group: string | null
  is_ready_made: boolean
  max_per_order: number
  preparation_lead_time_hours: number
  lead_days: number | null
  daily_cutoff_time: string | null
  image_path: string | null
}

type Sabor = {
  id: string
  product_id: string
  name: string
  price_cents: number
  sort_order: number
}

type AdicionalDoBanco = {
  id: string
  name: string
  group_name: string
  weight_grams: number | null
  price_cents: number
}

type Cracha = {
  product_id: string
  addon_id: string
}

type RegrasDeRetirada = {
  morning_end_time: string
  eve_cutoff_time: string
}

const CAMPOS =
  'id, name, description, price_cents, price_on_request, size_label, product_group, is_ready_made, max_per_order, preparation_lead_time_hours, lead_days, daily_cutoff_time, image_path'

// Uma linha de lista: sem caixa, so uma linha fina embaixo. Altura de toque mantida (44 px).
const LINHA =
  'flex min-h-11 w-full items-center gap-3 border-b border-border py-2 text-left text-sm transition hover:bg-muted/40'

// "14:00:00" ou "13:00" viram "14h" / "13h" (ou "14h30")
function horaCurta(texto: string): string {
  const [h, m] = texto.split(':')
  return m && m !== '00' ? `${Number(h)}h${m}` : `${Number(h)}h`
}

function textoDoPrazo(horas: number): string {
  if (horas % 24 === 0) {
    const dias = horas / 24
    return dias === 1 ? '1 dia' : `${dias} dias`
  }
  return `${horas} horas`
}

export default function Produto() {
  const { id } = useParams()
  const { adicionar } = useCarrinho()
  const [adicionado, setAdicionado] = useState(false)

  const [produtos, setProdutos] = useState<ProdutoDetalhe[] | null>(null)
  const [sabores, setSabores] = useState<Sabor[]>([])
  const [todosAdicionais, setTodosAdicionais] = useState<AdicionalDoBanco[]>([])
  const [crachas, setCrachas] = useState<Cracha[]>([])
  const [naoEncontrado, setNaoEncontrado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const [produtoId, setProdutoId] = useState<string>('')
  const [saborId, setSaborId] = useState<string>('')
  const [escolhidos, setEscolhidos] = useState<string[]>([])
  const [adicionaisAbertos, setAdicionaisAbertos] = useState(false)
  const [quantidade, setQuantidade] = useState(1)
  const [observacoes, setObservacoes] = useState('')
  const [regras, setRegras] = useState<RegrasDeRetirada | null>(null)
  const [avisoObs, setAvisoObs] = useState(false)

  useEffect(() => {
    let cancelado = false

    async function carregar() {
      const { data: atual, error: erroAtual } = await supabase
        .from('products')
        .select(CAMPOS)
        .eq('id', id ?? '')
        .eq('active', true)
        .is('deleted_at', null)
        .maybeSingle()

      if (cancelado) return
      if (erroAtual || !atual) return setNaoEncontrado(true)

      const escolhido = atual as ProdutoDetalhe
      let lista: ProdutoDetalhe[] = [escolhido]

      if (escolhido.product_group) {
        const { data: irmaos, error: erroIrmaos } = await supabase
          .from('products')
          .select(CAMPOS)
          .eq('product_group', escolhido.product_group)
          .eq('active', true)
          .is('deleted_at', null)
        if (cancelado) return
        if (erroIrmaos) return setErro(erroIrmaos.message)
        lista = (irmaos as ProdutoDetalhe[]).sort((a, b) => a.price_cents - b.price_cents)
      }

      const idsDaLista = lista.map((p) => p.id)

      const { data: dadosSabores, error: erroSabores } = await supabase
        .from('product_flavors')
        .select('id, product_id, name, price_cents, sort_order')
        .in('product_id', idsDaLista)
        .eq('active', true)
        .order('sort_order')
      if (cancelado) return
      if (erroSabores) return setErro(erroSabores.message)

      // Adicionais sao um EXTRA: se a busca falhar, o bolo segue a venda sem eles
      let listaAdicionais: AdicionalDoBanco[] = []
      let listaCrachas: Cracha[] = []
      const { data: dadosCrachas, error: erroCrachas } = await supabase
        .from('product_addons')
        .select('product_id, addon_id')
        .in('product_id', idsDaLista)
      if (cancelado) return
      if (erroCrachas) {
        console.error('Nao foi possivel carregar os adicionais:', erroCrachas)
      } else {
        listaCrachas = (dadosCrachas ?? []) as Cracha[]
        const idsAdicionais = [...new Set(listaCrachas.map((c) => c.addon_id))]
        if (idsAdicionais.length > 0) {
          const { data: dadosAdicionais, error: erroAdicionais } = await supabase
            .from('addons')
            .select('id, name, group_name, weight_grams, price_cents')
            .in('id', idsAdicionais)
            .eq('active', true)
            .order('group_name')
            .order('sort_order')
          if (cancelado) return
          if (erroAdicionais) {
            console.error('Nao foi possivel carregar os adicionais:', erroAdicionais)
            listaCrachas = []
          } else {
            listaAdicionais = (dadosAdicionais ?? []) as AdicionalDoBanco[]
          }
        }
      }

      const todosSabores = dadosSabores as Sabor[]
      const primeiro = todosSabores.find((s) => s.product_id === escolhido.id)

      setSabores(todosSabores)
      setTodosAdicionais(listaAdicionais)
      setCrachas(listaCrachas)
      setProdutos(lista)
      setProdutoId(escolhido.id)
      setSaborId(primeiro?.id ?? '')
      setEscolhidos([])
    }

    // Regras de horario sao um EXTRA: se falhar, o texto da manha so nao aparece
    async function carregarRegras() {
      const { data, error: erroRegras } = await supabase.rpc('store_pickup_rules')
      if (cancelado) return
      if (erroRegras) {
        console.error('Nao foi possivel carregar as regras de retirada:', erroRegras)
        return
      }
      setRegras(data as RegrasDeRetirada)
    }

    carregar()
    carregarRegras()

    return () => {
      cancelado = true
    }
  }, [id])

  if (naoEncontrado) {
    return (
      <section>
        <h1 className="text-3xl">Bolo não encontrado</h1>
        <p className="mt-2 text-muted-foreground">
          Esse bolo não existe ou não está mais à venda.{' '}
          <Link to="/cardapio" className="font-semibold text-primary underline">
            Ver o cardápio
          </Link>
        </p>
      </section>
    )
  }

  if (erro) {
    return <p className="text-destructive">Não foi possível carregar o bolo: {erro}</p>
  }

  if (produtos === null) {
    return <p className="text-muted-foreground">Carregando...</p>
  }

  const produto = produtos.find((p) => p.id === produtoId) ?? produtos[0]
  const sobConsulta = produto.price_on_request
  const saboresDoProduto = sabores.filter((s) => s.product_id === produto.id)
  const sabor = saboresDoProduto.find((s) => s.id === saborId) ?? null
  const precoBase = sabor ? sabor.price_cents : produto.price_cents
  const nomeDoBolo =
    produto.name.replace(produto.size_label ?? '', '').trim() || produto.name

  const urlFoto = urlDaImagem(produto.image_path)

  // Adicionais que ESTE tamanho aceita (o cracha) e os que o cliente marcou entre eles
  const idsAceitos = new Set(
    crachas.filter((c) => c.product_id === produto.id).map((c) => c.addon_id),
  )
  const adicionaisDoProduto = sobConsulta
    ? []
    : todosAdicionais.filter((a) => idsAceitos.has(a.id))
  const selecionados = adicionaisDoProduto.filter((a) => escolhidos.includes(a.id))
  const somaAdicionais = selecionados.reduce((soma, a) => soma + a.price_cents, 0)
  const precoUnitario = precoBase + somaAdicionais

  const grupos = adicionaisDoProduto.reduce<{ nome: string; itens: AdicionalDoBanco[] }[]>(
    (acc, a) => {
      const grupo = acc.find((g) => g.nome === a.group_name)
      if (grupo) grupo.itens.push(a)
      else acc.push({ nome: a.group_name, itens: [a] })
      return acc
    },
    [],
  )

  function alternarAdicional(adicionalId: string) {
    setEscolhidos((atuais) =>
      atuais.includes(adicionalId)
        ? atuais.filter((x) => x !== adicionalId)
        : [...atuais, adicionalId],
    )
  }

  function trocarTamanho(novoId: string) {
    const nomeAtual = sabor?.name
    const novos = sabores.filter((s) => s.product_id === novoId)
    const mesmoSabor = novos.find((s) => s.name === nomeAtual)
    const novoProduto = produtos?.find((p) => p.id === novoId)
    setProdutoId(novoId)
    setSaborId((mesmoSabor ?? novos[0])?.id ?? '')
    if (novoProduto) setQuantidade((q) => Math.min(q, novoProduto.max_per_order))
  }

  function adicionarAoCarrinho() {
    if (sobConsulta && observacoes.trim() === '') {
      setAvisoObs(true)
      return
    }
    setAvisoObs(false)
    adicionar({
      produtoId: produto.id,
      saborId: sabor?.id ?? null,
      nomeProduto: nomeDoBolo,
      tamanho: produto.size_label,
      nomeSabor: sabor?.name ?? null,
      adicionais: selecionados.map((a) => ({
        id: a.id,
        nome: a.name,
        precoCentavos: a.price_cents,
      })),
      precoUnitarioCentavos: sobConsulta ? 0 : precoUnitario,
      precoSobConsulta: sobConsulta,
      quantidade: sobConsulta ? 1 : quantidade,
      maxPorPedido: produto.max_per_order,
      observacoes: observacoes.trim(),
    })
    setAdicionado(true)
    window.setTimeout(() => setAdicionado(false), 4000)
  }

  return (
    <section>
      <Link to="/cardapio" className="text-sm text-muted-foreground hover:text-foreground">
        ← Voltar ao cardápio
      </Link>

      <div className="mt-4 grid gap-6 md:grid-cols-2 md:gap-10">
        <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-2xl bg-muted text-sm text-muted-foreground">
          {urlFoto ? (
            <img
              src={urlFoto}
              alt={nomeDoBolo}
              className="absolute inset-0 size-full object-cover"
            />
          ) : (
            'Foto em breve'
          )}
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap gap-2">
            {produto.is_ready_made ? (
              <span className="rounded-full bg-sucesso px-2.5 py-0.5 text-xs text-white">
                Pronta entrega
              </span>
            ) : (
              <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs text-muted-foreground">
                Sob encomenda
              </span>
            )}
            {textoDoSelo(produto.preparation_lead_time_hours, produto.lead_days) && (
              <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-marrom">
                {textoDoSelo(produto.preparation_lead_time_hours, produto.lead_days)}
              </span>
            )}
          </div>

          <h1 className="mt-2 text-3xl">
            {produtos.length > 1 ? nomeDoBolo : produto.name}
          </h1>
          {produto.description && (
            <p className="mt-2 text-muted-foreground">{produto.description}</p>
          )}

          {produtos.length > 1 && (
            <div className="mt-6">
              <h2 className="text-sm font-semibold">Tamanho</h2>
              <div
                className="mt-2 grid gap-1 rounded-xl bg-muted p-1 sm:auto-cols-fr sm:grid-flow-col"
                role="group"
                aria-label="Tamanho"
              >
                {produtos.map((p) => {
                  const marcado = p.id === produto.id
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={marcado}
                      onClick={() => trocarTamanho(p.id)}
                      className={`min-h-11 rounded-lg px-3 py-1.5 text-center text-sm transition ${
                        marcado
                          ? 'bg-card font-semibold text-foreground shadow-sm'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {p.size_label ?? p.name}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {saboresDoProduto.length > 0 && (
            <div className="mt-6">
              <h2 className="text-sm font-semibold">Sabor</h2>
              <div
                className="mt-1 grid sm:grid-cols-2 sm:gap-x-8"
                role="group"
                aria-label="Sabor"
              >
                {saboresDoProduto.map((s) => {
                  const marcado = s.id === saborId
                  return (
                    <button
                      key={s.id}
                      type="button"
                      aria-pressed={marcado}
                      className={LINHA}
                      onClick={() => setSaborId(s.id)}
                    >
                      <span
                        aria-hidden="true"
                        className={`flex size-4 shrink-0 items-center justify-center rounded-full border ${
                          marcado ? 'border-primary' : 'border-muted-foreground/50'
                        }`}
                      >
                        {marcado && <span className="size-2 rounded-full bg-primary" />}
                      </span>
                      <span className={`min-w-0 flex-1 ${marcado ? 'font-semibold' : ''}`}>
                        {s.name}
                      </span>
                      <span className="shrink-0 text-muted-foreground">
                        {formatarReais(s.price_cents)}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {grupos.length > 0 && (
            <div className="mt-6">
              <button
                type="button"
                aria-expanded={adicionaisAbertos}
                onClick={() => setAdicionaisAbertos((aberto) => !aberto)}
                className="flex min-h-11 w-full items-center justify-between gap-3 border-b border-border py-2 text-left"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">Adicionais (opcional)</span>
                  {selecionados.length > 0 && (
                    <span className="block text-xs text-primary">
                      {selecionados.length === 1
                        ? '1 escolhido'
                        : `${selecionados.length} escolhidos`}{' '}
                      · + {formatarReais(somaAdicionais)}
                    </span>
                  )}
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={`size-5 shrink-0 text-muted-foreground transition-transform ${
                    adicionaisAbertos ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {adicionaisAbertos && (
                <>
                  <p className="mt-3 text-xs text-muted-foreground">
                    Escolha quantos quiser. O valor é somado a cada bolo.
                  </p>
                  {grupos.map((grupo) => (
                    <div key={grupo.nome} className="mt-4">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {grupo.nome}
                      </h3>
                      <div
                        className="mt-1 grid sm:grid-cols-2 sm:gap-x-8"
                        role="group"
                        aria-label={grupo.nome}
                      >
                        {grupo.itens.map((a) => {
                          const marcado = escolhidos.includes(a.id)
                          return (
                            <button
                              key={a.id}
                              type="button"
                              aria-pressed={marcado}
                              className={LINHA}
                              onClick={() => alternarAdicional(a.id)}
                            >
                              <span
                                aria-hidden="true"
                                className={`flex size-4 shrink-0 items-center justify-center rounded border ${
                                  marcado
                                    ? 'border-primary bg-primary text-primary-foreground'
                                    : 'border-muted-foreground/50'
                                }`}
                              >
                                {marcado && <Check className="size-3" />}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className={`block ${marcado ? 'font-semibold' : ''}`}>
                                  {a.name}
                                </span>
                                {a.weight_grams ? (
                                  <span className="block text-xs text-muted-foreground">
                                    {a.weight_grams} g
                                  </span>
                                ) : null}
                              </span>
                              <span className="shrink-0 text-muted-foreground">
                                + {formatarReais(a.price_cents)}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          )}

          <div className="mt-6">
            <label htmlFor="obs" className="text-sm font-semibold">
              {sobConsulta ? 'Conte como será o seu bolo' : 'Observações (opcional)'}
            </label>
            <textarea
              id="obs"
              rows={sobConsulta ? 5 : 3}
              maxLength={300}
              value={observacoes}
              onChange={(e) => {
                setObservacoes(e.target.value)
                if (e.target.value.trim() !== '') setAvisoObs(false)
              }}
              placeholder={
                sobConsulta
                  ? 'Tema, cores, recado no bolo...'
                  : 'Ex.: sem granulado, recado no bolo...'
              }
              className="mt-2 w-full rounded-xl border border-input bg-card p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
            />
            {avisoObs && (
              <p role="alert" className="mt-1 text-sm text-red-700">
                Descreva o bolo (tema, cores, recado) para continuar.
              </p>
            )}
            <p className="mt-1 text-xs text-muted-foreground">
              {sobConsulta
                ? 'Até 300 caracteres.'
                : 'Quer mudar algo? Siga com o pedido. Se o valor mudar, combinamos pelo WhatsApp.'}
            </p>
          </div>

          {!produto.is_ready_made && (
            <p className="mt-4 space-y-1 rounded-xl bg-muted p-3 text-sm text-muted-foreground">
              <span className="block">Este produto é feito sob encomenda.</span>
              {produto.lead_days !== null ? (
                <span className="block">
                  Peça com {textoDoPrazo(produto.preparation_lead_time_hours)} de antecedência.
                  {produto.daily_cutoff_time && !sobConsulta
                    ? `  Pedidos feitos até as ${horaCurta(produto.daily_cutoff_time)} liberam a retirada a partir do dia seguinte.`
                    : ''}
                </span>
              ) : (
                <>
                  <span className="block">
                    Prazo mínimo: {textoDoPrazo(produto.preparation_lead_time_hours)}.
                    {produto.daily_cutoff_time
                      ? `  Pedidos feitos até as ${horaCurta(produto.daily_cutoff_time)} podem sair no mesmo dia.`
                      : ''}
                  </span>
                  {regras ? (
                    <span className="block">
                      Retirada pela manhã (antes das {horaCurta(regras.morning_end_time)}): peça até as{' '}
                      {horaCurta(regras.eve_cutoff_time)} do dia anterior.
                    </span>
                  ) : null}
                </>
              )}
            </p>
          )}

          {sobConsulta ? (
            <div className="mt-6">
              <p className="text-2xl font-semibold text-primary">Valor a combinar</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Toda personalização, tamanho e valor são combinados pelo WhatsApp.
              </p>
            </div>
          ) : (
            <div className="mt-6 flex items-center justify-between gap-4">
              <div className="flex items-center gap-1 rounded-full border border-border bg-card">
                <button
                  type="button"
                  aria-label="Diminuir quantidade"
                  className="flex size-11 items-center justify-center disabled:opacity-40"
                  disabled={quantidade <= 1}
                  onClick={() => setQuantidade((q) => q - 1)}
                >
                  <Minus className="size-4" />
                </button>
                <span className="w-8 text-center" aria-live="polite">
                  {quantidade}
                </span>
                <button
                  type="button"
                  aria-label="Aumentar quantidade"
                  className="flex size-11 items-center justify-center disabled:opacity-40"
                  disabled={quantidade >= produto.max_per_order}
                  onClick={() => setQuantidade((q) => q + 1)}
                >
                  <Plus className="size-4" />
                </button>
              </div>

              <p className="text-2xl font-semibold text-primary">
                {formatarReais(precoUnitario * quantidade)}
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={adicionarAoCarrinho}
            className="mt-4 min-h-12 w-full rounded-full bg-primary px-6 text-primary-foreground transition hover:opacity-90"
          >
            Adicionar ao carrinho
          </button>
          <p className="mt-2 text-center text-xs text-muted-foreground">
            {adicionado ? (
              <>
                Adicionado!{' '}
                <Link to="/carrinho" className="font-semibold text-primary underline">
                  Ver carrinho
                </Link>
              </>
            ) : (
              'Você pode revisar tudo no carrinho antes de enviar.'
            )}
          </p>
        </div>
      </div>
    </section>
  )
}