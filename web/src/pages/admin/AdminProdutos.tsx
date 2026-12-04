import { useEffect, useState } from 'react'
import {
  Cake,
  Crown,
  EyeOff,
  ImagePlus,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { urlDaImagem } from '@/lib/imagens'
import { Button } from '@/components/ui/button'

type Sabor = { flavor_id: string; name: string; price_cents: number; active: boolean }
type Produto = {
  product_id: string
  name: string
  description: string | null
  price_cents: number
  size_label: string | null
  active: boolean
  production_points: number
  max_per_order: number
  price_on_request: boolean
  exclusive_slot: boolean
  lead_days: number | null
  preparation_lead_time_hours: number
  daily_cutoff_time: string | null
  flavors: Sabor[]
  addon_ids: string[]
  image_path: string | null
  category_id: string | null
  is_ready_made: boolean
  product_group: string | null
  slot_weight: number
}
type Adicional = {
  addon_id: string
  name: string
  group_name: string
  price_cents: number
  active: boolean
}
type Categoria = { category_id: string; name: string }
type Extras = {
  products: { product_id: string; image_path: string | null; category_id: string | null }[]
  categories: Categoria[]
}
type CategoriaAdmin = {
  id: string
  name: string
  description: string | null
  active: boolean
  sort_order: number
  products: number
}
type Avancado = {
  product_id: string
  is_ready_made: boolean
  product_group: string | null
  slot_weight: number
}
type Filtro = 'todos' | 'simples' | 'especiais' | 'inativos'

const campo = 'w-full rounded-lg border border-[#f3d9d7] bg-white px-3 py-2 text-sm'
const rotulo = 'mb-1 block text-sm font-medium text-[#4b3027]'
const titulos = { fontFamily: 'var(--font-display)' }

function brl(centavos: number) {
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function reais(centavos: number) {
  return (centavos / 100).toFixed(2).replace('.', ',')
}

function centavos(txt: string) {
  const n = Number(txt.trim().replace(',', '.'))
  return txt.trim() === '' || Number.isNaN(n) || n < 0 ? null : Math.round(n * 100)
}

function inteiro(txt: string, min: number, max: number) {
  const n = Number(txt.trim())
  return txt.trim() !== '' && Number.isInteger(n) && n >= min && n <= max ? n : null
}

function prazo(p: Produto) {
  if (p.lead_days !== null) return `${p.lead_days} dia(s)`
  return `${p.preparation_lead_time_hours} hora(s)`
}

function useAcao(aoMudar: () => void) {
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  async function executar(nome: string, args: Record<string, unknown>) {
    setOcupado(true)
    setErro(null)
    setAviso(null)
    const { error } = await supabase.rpc(nome, args)
    setOcupado(false)
    if (error) setErro(error.message)
    else {
      setAviso('Salvo.')
      aoMudar()
    }
  }

  return { ocupado, erro, aviso, executar, setErro, setAviso }
}

async function reduzirFoto(arquivo: File): Promise<Blob> {
  const bmp = await createImageBitmap(arquivo)
  const escala = Math.min(1, 1200 / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * escala)
  const h = Math.round(bmp.height * escala)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('N\u00e3o foi poss\u00edvel preparar a imagem.')
  ctx.drawImage(bmp, 0, 0, w, h)
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('N\u00e3o foi poss\u00edvel reduzir a imagem.'))),
      'image/webp',
      0.85,
    )
  })
}

function nomeDoGrupo(txt: string) {
  return txt
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

function nomeDoArquivo(nome: string, tipo: string) {
  const base = nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  const ext = tipo === 'image/webp' ? 'webp' : 'png'
  return `${base || 'produto'}-${Date.now().toString(36)}.${ext}`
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
  const [txt, setTxt] = useState(reais(cents))

  function salvar() {
    const c = centavos(txt)
    if (c === null) {
      window.alert('Valor inv\u00e1lido.')
      return
    }
    aoSalvar(c)
  }

  return (
    <span className="inline-flex items-center gap-2">
      <span className="text-sm text-muted-foreground">R$</span>
      <input
        value={txt}
        onChange={(e) => setTxt(e.target.value)}
        inputMode="decimal"
        className="w-20 rounded-md border border-[#f3d9d7] bg-white px-2 py-1.5 text-sm"
      />
      <Button variant="outline" disabled={ocupado} onClick={salvar}>
        Salvar
      </Button>
    </span>
  )
}

function Selo({ especial }: { especial: boolean }) {
  return (
    <span
      className={
        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ' +
        (especial ? 'bg-[#bf5068] text-white' : 'bg-white text-[#4b3027]')
      }
    >
      {especial ? <Crown className="size-3" /> : <Cake className="size-3" />}
      {especial ? 'Especial' : 'Simples'}
    </span>
  )
}

function Resumo({
  titulo,
  valor,
  fundo,
  icone,
}: {
  titulo: string
  valor: number
  fundo: string
  icone: React.ReactNode
}) {
  return (
    <div className={'rounded-2xl border border-[#f3d9d7] p-4 shadow-sm ' + fundo}>
      <p className="flex items-center gap-2 text-sm font-medium text-[#4b3027]">
        <span className="text-[#bf5068]">{icone}</span>
        {titulo}
      </p>
      <p className="mt-1 text-3xl font-semibold text-[#4b3027]" style={titulos}>
        {valor}
      </p>
    </div>
  )
}

function CartaoProduto({ p, aoEditar }: { p: Produto; aoEditar: () => void }) {
  const foto = urlDaImagem(p.image_path)
  return (
    <article
      className={
        'flex flex-col overflow-hidden rounded-2xl border border-[#f3d9d7] bg-white shadow-sm ' +
        (p.active ? '' : 'opacity-70')
      }
    >
      <div className="relative flex h-32 items-center justify-center overflow-hidden bg-[#fdeeee]">
        {foto ? (
          <img src={foto} alt={p.name} className="absolute inset-0 size-full object-cover" />
        ) : (
          <Cake className="size-9 text-[#bf5068]/50" />
        )}
        <span className="absolute left-3 top-3">
          <Selo especial={p.exclusive_slot} />
        </span>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="font-semibold text-[#4b3027]" style={titulos}>
          {p.name}
        </h3>
        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{p.description}</p>
        <p className="mt-2 text-lg font-semibold text-[#4b3027]">
          {p.price_on_request ? 'Sob consulta' : brl(p.price_cents)}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {`Prazo: ${prazo(p)} \u00b7 Capacidade: ${p.production_points} ponto(s)`}
        </p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-3">
          <span
            className={
              'rounded-full px-2.5 py-1 text-xs font-medium ' +
              (p.active ? 'bg-[#e4ead9] text-[#5a6a4a]' : 'bg-muted text-muted-foreground')
            }
          >
            {p.active ? 'Ativo' : 'Inativo'}
          </span>
          <Button variant="outline" onClick={aoEditar}>
            <Pencil className="size-3.5" />
            Editar
          </Button>
        </div>
      </div>
    </article>
  )
}

function AbaInformacoes({
  p,
  aoMudar,
  aoFechar,
}: {
  p: Produto
  aoMudar: () => void
  aoFechar: () => void
}) {
  const [descricao, setDescricao] = useState(p.description ?? '')
  const [preco, setPreco] = useState(reais(p.price_cents))
  const [maximo, setMaximo] = useState(String(p.max_per_order))
  const { ocupado, erro, aviso, executar, setErro } = useAcao(aoMudar)

  async function excluir() {
    if (!window.confirm(`Excluir "${p.name}"?`)) return
    const { error } = await supabase.rpc('admin_delete_product', { p_product_id: p.product_id })
    if (error) {
      setErro(error.message)
      return
    }
    aoMudar()
    aoFechar()
  }

  function salvar() {
    const c = centavos(preco)
    const m = inteiro(maximo, 1, 100)
    if (!p.price_on_request && c === null) {
      setErro('Pre\u00e7o inv\u00e1lido.')
      return
    }
    if (m === null) {
      setErro('O m\u00e1ximo por pedido deve ficar entre 1 e 100.')
      return
    }
    executar('admin_update_product', {
      p_product_id: p.product_id,
      p_price_cents: p.price_on_request ? null : c,
      p_max_per_order: m,
      p_description: descricao,
    })
  }

  return (
    <div className="space-y-4">
      <label className="block">
        <span className={rotulo}>{'Descri\u00e7\u00e3o'}</span>
        <textarea
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          maxLength={1000}
          rows={4}
          className={campo}
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className={rotulo}>{'Pre\u00e7o (R$)'}</span>
          <input
            value={p.price_on_request ? 'Sob consulta' : preco}
            disabled={p.price_on_request}
            onChange={(e) => setPreco(e.target.value)}
            inputMode="decimal"
            className={campo}
          />
        </label>
        <label className="block">
          <span className={rotulo}>{'M\u00e1ximo por pedido'}</span>
          <input
            value={maximo}
            onChange={(e) => setMaximo(e.target.value)}
            inputMode="numeric"
            className={campo}
          />
        </label>
      </div>
      <Button className="w-full" disabled={ocupado} onClick={salvar}>
        {'Salvar altera\u00e7\u00f5es'}
      </Button>
      {erro && <p className="text-sm text-destructive">{erro}</p>}
      {aviso && <p className="text-sm text-[#5a6a4a]">{aviso}</p>}

      <div className="rounded-xl bg-[#fdeeee] p-3">
        <p className="mb-2 text-sm font-medium text-[#4b3027]">
          {p.active ? 'Vis\u00edvel no card\u00e1pio' : 'Escondido do card\u00e1pio'}
        </p>
        <Button
          variant="outline"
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

      <div className="rounded-xl border border-[#f3d9d7] p-3">
        <p className="mb-2 text-sm text-muted-foreground">
          {'Excluir tira o produto do card\u00e1pio e do painel. Pedidos antigos n\u00e3o s\u00e3o afetados.'}
        </p>
        <Button variant="outline" disabled={ocupado} onClick={excluir}>
          <Trash2 className="size-4" />
          Excluir produto
        </Button>
      </div>
    </div>
  )
}

function AbaDetalhes({
  p,
  categorias,
  aoMudar,
}: {
  p: Produto
  categorias: Categoria[]
  aoMudar: () => void
}) {
  const [nome, setNome] = useState(p.name)
  const [fatias, setFatias] = useState(p.size_label ?? '')
  const [categoria, setCategoria] = useState(p.category_id ?? '')
  const [especial, setEspecial] = useState(p.exclusive_slot)
  const [pontos, setPontos] = useState(String(p.production_points))
  const { ocupado, erro, aviso, executar, setErro } = useAcao(aoMudar)

  function salvar() {
    const n = nome.trim()
    const pt = inteiro(pontos, 1, 20)
    if (n === '') {
      setErro('O nome n\u00e3o pode ficar vazio.')
      return
    }
    if (!categoria) {
      setErro('Escolha a categoria.')
      return
    }
    if (pt === null) {
      setErro('A capacidade deve ficar entre 1 e 20 pontos.')
      return
    }
    executar('admin_update_product_details', {
      p_product_id: p.product_id,
      p_name: n,
      p_size_label: fatias.trim(),
      p_category_id: categoria,
      p_exclusive_slot: especial,
      p_production_points: pt,
      p_image_path: null,
    })
  }

  return (
    <div className="space-y-4">
      <label className="block">
        <span className={rotulo}>Nome</span>
        <input
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          maxLength={120}
          className={campo}
        />
      </label>
      <label className="block">
        <span className={rotulo}>Fatias / tamanho</span>
        <input
          value={fatias}
          onChange={(e) => setFatias(e.target.value)}
          maxLength={60}
          placeholder="Ex.: 12 a 15 fatias"
          className={campo}
        />
      </label>
      <label className="block">
        <span className={rotulo}>Categoria</span>
        <select value={categoria} onChange={(e) => setCategoria(e.target.value)} className={campo}>
          <option value="">Escolha...</option>
          {categorias.map((c) => (
            <option key={c.category_id} value={c.category_id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <div>
        <span className={rotulo}>Tipo do bolo</span>
        <div className="flex gap-2">
          <Button variant={especial ? 'outline' : 'default'} onClick={() => setEspecial(false)}>
            Simples
          </Button>
          <Button variant={especial ? 'default' : 'outline'} onClick={() => setEspecial(true)}>
            Especial
          </Button>
        </div>
      </div>
      <label className="block">
        <span className={rotulo}>{'Capacidade (pontos de produ\u00e7\u00e3o)'}</span>
        <input
          value={pontos}
          onChange={(e) => setPontos(e.target.value)}
          inputMode="numeric"
          className={campo}
        />
      </label>
      <Button className="w-full" disabled={ocupado} onClick={salvar}>
        Salvar detalhes
      </Button>
      {erro && <p className="text-sm text-destructive">{erro}</p>}
      {aviso && <p className="text-sm text-[#5a6a4a]">{aviso}</p>}
    </div>
  )
}

function AbaFoto({ p, aoMudar }: { p: Produto; aoMudar: () => void }) {
  const [enviando, setEnviando] = useState(false)
  const [erroEnvio, setErroEnvio] = useState<string | null>(null)
  const { ocupado, erro, aviso, executar, setAviso } = useAcao(aoMudar)
  const foto = urlDaImagem(p.image_path)

  async function escolher(e: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0]
    e.target.value = ''
    if (!arquivo) return
    if (!arquivo.type.startsWith('image/')) {
      setErroEnvio('Escolha um arquivo de imagem.')
      return
    }
    setEnviando(true)
    setErroEnvio(null)
    setAviso(null)
    try {
      const blob = await reduzirFoto(arquivo)
      const nome = nomeDoArquivo(p.name, blob.type)
      const { error } = await supabase.storage
        .from('product-images')
        .upload(nome, blob, { contentType: blob.type, cacheControl: '31536000' })
      if (error) throw new Error(error.message)
      await executar('admin_update_product_details', {
        p_product_id: p.product_id,
        p_name: null,
        p_size_label: null,
        p_category_id: null,
        p_exclusive_slot: null,
        p_production_points: null,
        p_image_path: nome,
      })
    } catch (err) {
      setErroEnvio(err instanceof Error ? err.message : 'Falha ao enviar a foto.')
    }
    setEnviando(false)
  }

  return (
    <div className="space-y-4">
      <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-2xl bg-[#fdeeee] text-sm text-muted-foreground">
        {foto ? (
          <img src={foto} alt={p.name} className="absolute inset-0 size-full object-cover" />
        ) : (
          'Sem foto'
        )}
      </div>
      <label className="block">
        <span className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#bf5068] px-4 py-2 text-sm font-medium text-white">
          <ImagePlus className="size-4" />
          {enviando ? 'Enviando...' : foto ? 'Trocar foto' : 'Enviar foto'}
        </span>
        <input
          type="file"
          accept="image/*"
          className="hidden"
          disabled={enviando || ocupado}
          onChange={escolher}
        />
      </label>
      {foto && (
        <Button
          variant="outline"
          className="w-full"
          disabled={enviando || ocupado}
          onClick={() => {
            if (!window.confirm('Remover a foto deste produto?')) return
            executar('admin_update_product_details', {
              p_product_id: p.product_id,
              p_name: null,
              p_size_label: null,
              p_category_id: null,
              p_exclusive_slot: null,
              p_production_points: null,
              p_image_path: '',
            })
          }}
        >
          <Trash2 className="size-4" />
          Remover foto
        </Button>
      )}
      <p className="text-xs text-muted-foreground">
        {'A foto \u00e9 reduzida automaticamente (at\u00e9 1200 px) antes de enviar.'}
      </p>
      {erroEnvio && <p className="text-sm text-destructive">{erroEnvio}</p>}
      {erro && <p className="text-sm text-destructive">{erro}</p>}
      {aviso && <p className="text-sm text-[#5a6a4a]">{aviso}</p>}
    </div>
  )
}

function AbaAvancado({
  p,
  grupos,
  aoMudar,
}: {
  p: Produto
  grupos: string[]
  aoMudar: () => void
}) {
  const [pronta, setPronta] = useState(p.is_ready_made)
  const [grupo, setGrupo] = useState(p.product_group ?? '')
  const [vaga, setVaga] = useState(String(p.slot_weight))
  const { ocupado, erro, aviso, executar, setErro } = useAcao(aoMudar)

  function salvar() {
    const v = inteiro(vaga, 0, 100)
    if (v === null) {
      setErro('O peso da vaga deve ficar entre 0 e 100.')
      return
    }
    executar('admin_update_product_advanced', {
      p_product_id: p.product_id,
      p_is_ready_made: pronta,
      p_product_group: nomeDoGrupo(grupo),
      p_slot_weight: v,
    })
  }

  return (
    <div className="space-y-4">
      <div>
        <span className={rotulo}>Pronta entrega</span>
        <div className="flex gap-2">
          <Button variant={pronta ? 'default' : 'outline'} onClick={() => setPronta(true)}>
            {'Sim'}
          </Button>
          <Button variant={pronta ? 'outline' : 'default'} onClick={() => setPronta(false)}>
            {'N\u00e3o, sob encomenda'}
          </Button>
        </div>
      </div>
      <label className="block">
        <span className={rotulo}>Grupo de tamanhos</span>
        <input
          value={grupo}
          onChange={(e) => setGrupo(e.target.value)}
          list="grupos-produto"
          maxLength={60}
          placeholder="Ex.: bolo-de-forma"
          className={campo}
        />
        <datalist id="grupos-produto">
          {grupos.map((g) => (
            <option key={g} value={g} />
          ))}
        </datalist>
        <span className="mt-1 block text-xs text-muted-foreground">
          {'Produtos com o mesmo grupo aparecem juntos, como tamanhos do mesmo bolo. Deixe vazio para ficar sozinho.'}
        </span>
      </label>
      <label className="block">
        <span className={rotulo}>Peso da vaga</span>
        <input
          value={vaga}
          onChange={(e) => setVaga(e.target.value)}
          inputMode="numeric"
          className={campo}
        />
        <span className="mt-1 block text-xs text-muted-foreground">
          {'Maior que 0: o produto ocupa vaga e segue a regra da manh\u00e3 (pedir at\u00e9 as 19h da v\u00e9spera). 0: n\u00e3o ocupa vaga.'}
        </span>
      </label>
      <Button className="w-full" disabled={ocupado} onClick={salvar}>
        {'Salvar avan\u00e7ado'}
      </Button>
      {erro && <p className="text-sm text-destructive">{erro}</p>}
      {aviso && <p className="text-sm text-[#5a6a4a]">{aviso}</p>}
    </div>
  )
}

function AbaProducao({ p, aoMudar }: { p: Produto; aoMudar: () => void }) {
  const [emDias, setEmDias] = useState(p.lead_days !== null)
  const [dias, setDias] = useState(String(p.lead_days ?? 1))
  const [horas, setHoras] = useState(String(p.preparation_lead_time_hours))
  const [corte, setCorte] = useState(p.daily_cutoff_time?.slice(0, 5) ?? '')
  const { ocupado, erro, aviso, executar, setErro } = useAcao(aoMudar)

  function salvar() {
    const d = inteiro(dias, 1, 60)
    const h = inteiro(horas, 0, 720)
    if (emDias && d === null) {
      setErro('Os dias devem ficar entre 1 e 60.')
      return
    }
    if (!emDias && h === null) {
      setErro('As horas devem ficar entre 0 e 720.')
      return
    }
    if (!corte) {
      setErro('Informe o hor\u00e1rio de corte.')
      return
    }
    executar('admin_update_product_schedule', {
      p_product_id: p.product_id,
      p_lead_days: emDias ? d : null,
      p_lead_hours: emDias ? null : h,
      p_cutoff: corte,
    })
  }

  return (
    <div className="space-y-4">
      <div>
        <span className={rotulo}>{'Prazo m\u00ednimo contado em'}</span>
        <div className="flex gap-2">
          <Button variant={emDias ? 'default' : 'outline'} onClick={() => setEmDias(true)}>
            Dias
          </Button>
          <Button variant={emDias ? 'outline' : 'default'} onClick={() => setEmDias(false)}>
            Horas
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className={rotulo}>{emDias ? 'Dias antes' : 'Horas de preparo'}</span>
          <input
            value={emDias ? dias : horas}
            onChange={(e) => (emDias ? setDias(e.target.value) : setHoras(e.target.value))}
            inputMode="numeric"
            className={campo}
          />
        </label>
        <label className="block">
          <span className={rotulo}>{'Hor\u00e1rio de corte'}</span>
          <input
            type="time"
            value={corte}
            onChange={(e) => setCorte(e.target.value)}
            className={campo}
          />
        </label>
      </div>
      <p className="text-xs text-muted-foreground">
        {'Pedido feito depois do hor\u00e1rio de corte conta a partir do dia seguinte.'}
      </p>
      <Button className="w-full" disabled={ocupado} onClick={salvar}>
        Salvar prazos
      </Button>
      {erro && <p className="text-sm text-destructive">{erro}</p>}
      {aviso && <p className="text-sm text-[#5a6a4a]">{aviso}</p>}
    </div>
  )
}

function AbaOpcoes({
  p,
  adicionais,
  aoMudar,
}: {
  p: Produto
  adicionais: Adicional[]
  aoMudar: () => void
}) {
  const { ocupado, erro, executar } = useAcao(aoMudar)

  return (
    <div className="space-y-5">
      {erro && <p className="text-sm text-destructive">{erro}</p>}
      {p.flavors.length > 0 && (
        <div>
          <p className={rotulo}>Sabores</p>
          <div className="space-y-2">
            {p.flavors.map((f) => (
              <div key={f.flavor_id} className="rounded-lg bg-[#fdeeee] p-2">
                <p className={'mb-1 text-sm ' + (f.active ? '' : 'line-through')}>{f.name}</p>
                <div className="flex flex-wrap items-center gap-2">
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
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      <div>
        <p className={rotulo}>{'Adicionais que esse bolo aceita'}</p>
        <div className="space-y-1">
          {adicionais.map((a) => (
            <label key={a.addon_id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="accent-[#bf5068]"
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
    </div>
  )
}

function NovoProduto({
  categorias,
  aoCriado,
  aoFechar,
}: {
  categorias: Categoria[]
  aoCriado: (id: string) => void
  aoFechar: () => void
}) {
  const [nome, setNome] = useState('')
  const [categoria, setCategoria] = useState('')
  const [preco, setPreco] = useState('')
  const [sobConsulta, setSobConsulta] = useState(false)
  const [especial, setEspecial] = useState(false)
  const [pontos, setPontos] = useState('1')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function criar() {
    const n = nome.trim()
    const c = sobConsulta ? 0 : centavos(preco)
    const pt = inteiro(pontos, 0, 100)
    if (n.length < 2) return setErro('Informe o nome do produto.')
    if (!categoria) return setErro('Escolha a categoria.')
    if (c === null) return setErro('Pre\u00e7o inv\u00e1lido.')
    if (pt === null) return setErro('A capacidade deve ficar entre 0 e 100 pontos.')
    setOcupado(true)
    setErro(null)
    const { data, error } = await supabase.rpc('admin_create_product', {
      p_name: n,
      p_category_id: categoria,
      p_price_cents: c,
      p_price_on_request: sobConsulta,
      p_exclusive_slot: especial,
      p_production_points: pt,
    })
    setOcupado(false)
    if (error) return setErro(error.message)
    aoCriado((data as unknown as { product_id: string }).product_id)
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30">
      <button type="button" aria-label="Fechar" className="flex-1" onClick={aoFechar} />
      <aside className="h-full w-full max-w-md overflow-y-auto bg-white p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-[#4b3027]" style={titulos}>
              Novo produto
            </h2>
            <p className="text-sm text-muted-foreground">
              {'Ele nasce inativo. Depois de criar, coloque foto e prazos e ent\u00e3o ative.'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Fechar"
            onClick={aoFechar}
            className="rounded-md p-2 hover:bg-[#fdeeee]"
          >
            <X className="size-5" />
          </button>
        </div>
        <div className="mt-5 space-y-4">
          <label className="block">
            <span className={rotulo}>Nome</span>
            <input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              maxLength={120}
              className={campo}
            />
          </label>
          <label className="block">
            <span className={rotulo}>Categoria</span>
            <select
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              className={campo}
            >
              <option value="">Escolha...</option>
              {categorias.map((c) => (
                <option key={c.category_id} value={c.category_id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={rotulo}>{'Pre\u00e7o (R$)'}</span>
            <input
              value={sobConsulta ? 'Sob consulta' : preco}
              disabled={sobConsulta}
              onChange={(e) => setPreco(e.target.value)}
              inputMode="decimal"
              className={campo}
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="accent-[#bf5068]"
              checked={sobConsulta}
              onChange={(e) => setSobConsulta(e.target.checked)}
            />
            {'Valor a combinar (sob consulta)'}
          </label>
          <div>
            <span className={rotulo}>Tipo do bolo</span>
            <div className="flex gap-2">
              <Button variant={especial ? 'outline' : 'default'} onClick={() => setEspecial(false)}>
                Simples
              </Button>
              <Button variant={especial ? 'default' : 'outline'} onClick={() => setEspecial(true)}>
                Especial
              </Button>
            </div>
          </div>
          <label className="block">
            <span className={rotulo}>{'Capacidade (pontos de produ\u00e7\u00e3o)'}</span>
            <input
              value={pontos}
              onChange={(e) => setPontos(e.target.value)}
              inputMode="numeric"
              className={campo}
            />
          </label>
          <Button className="w-full" disabled={ocupado} onClick={criar}>
            {ocupado ? 'Criando...' : 'Criar produto'}
          </Button>
          {erro && <p className="text-sm text-destructive">{erro}</p>}
        </div>
      </aside>
    </div>
  )
}

const abas = [
  { id: 'info', nome: 'Informa\u00e7\u00f5es' },
  { id: 'detalhes', nome: 'Detalhes' },
  { id: 'foto', nome: 'Foto' },
  { id: 'producao', nome: 'Produ\u00e7\u00e3o' },
  { id: 'avancado', nome: 'Avan\u00e7ado' },
  { id: 'opcoes', nome: 'Op\u00e7\u00f5es' },
] as const

function Editor({
  p,
  adicionais,
  categorias,
  grupos,
  aoMudar,
  aoFechar,
}: {
  p: Produto
  adicionais: Adicional[]
  categorias: Categoria[]
  grupos: string[]
  aoMudar: () => void
  aoFechar: () => void
}) {
  const [aba, setAba] = useState<(typeof abas)[number]['id']>('info')

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30">
      <button type="button" aria-label="Fechar" className="flex-1" onClick={aoFechar} />
      <aside className="h-full w-full max-w-md overflow-y-auto bg-white p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-[#4b3027]" style={titulos}>
              Editar produto
            </h2>
            <p className="text-sm text-muted-foreground">{p.name}</p>
          </div>
          <button
            type="button"
            aria-label="Fechar"
            onClick={aoFechar}
            className="rounded-md p-2 hover:bg-[#fdeeee]"
          >
            <X className="size-5" />
          </button>
        </div>
        <div className="my-4 grid grid-cols-3 gap-1 rounded-xl bg-[#fdeeee] p-1">
          {abas.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => setAba(a.id)}
              className={
                'rounded-lg px-2 py-2 text-sm font-medium ' +
                (aba === a.id ? 'bg-[#bf5068] text-white' : 'text-[#4b3027]')
              }
            >
              {a.nome}
            </button>
          ))}
        </div>
        <div className={aba === 'info' ? '' : 'hidden'}>
          <AbaInformacoes p={p} aoMudar={aoMudar} aoFechar={aoFechar} />
        </div>
        <div className={aba === 'detalhes' ? '' : 'hidden'}>
          <AbaDetalhes p={p} categorias={categorias} aoMudar={aoMudar} />
        </div>
        <div className={aba === 'foto' ? '' : 'hidden'}>
          <AbaFoto p={p} aoMudar={aoMudar} />
        </div>
        <div className={aba === 'producao' ? '' : 'hidden'}>
          <AbaProducao p={p} aoMudar={aoMudar} />
        </div>
        <div className={aba === 'avancado' ? '' : 'hidden'}>
          <AbaAvancado p={p} grupos={grupos} aoMudar={aoMudar} />
        </div>
        <div className={aba === 'opcoes' ? '' : 'hidden'}>
          <AbaOpcoes p={p} adicionais={adicionais} aoMudar={aoMudar} />
        </div>
      </aside>
    </div>
  )
}

function AdicionalLinha({ a, aoMudar }: { a: Adicional; aoMudar: () => void }) {
  const { ocupado, erro, executar } = useAcao(aoMudar)

  return (
    <div className="rounded-xl border border-[#f3d9d7] bg-white p-3">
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

function CategoriaLinha({ c, aoMudar }: { c: CategoriaAdmin; aoMudar: () => void }) {
  const [nome, setNome] = useState(c.name)
  const [desc, setDesc] = useState(c.description ?? '')
  const [ordem, setOrdem] = useState(String(c.sort_order))
  const { ocupado, erro, aviso, executar, setErro } = useAcao(aoMudar)

  function salvar() {
    const o = inteiro(ordem, 0, 1000)
    if (nome.trim().length < 2) {
      setErro('Informe o nome da categoria.')
      return
    }
    if (o === null) {
      setErro('A ordem deve ficar entre 0 e 1000.')
      return
    }
    executar('admin_save_category', {
      p_category_id: c.id,
      p_name: nome.trim(),
      p_description: desc.trim(),
      p_sort_order: o,
    })
  }

  return (
    <div className={'rounded-xl border border-[#f3d9d7] bg-white p-3 ' + (c.active ? '' : 'opacity-70')}>
      <div className="grid gap-2 sm:grid-cols-[1fr_1.5fr_5rem]">
        <input
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          maxLength={60}
          aria-label="Nome da categoria"
          className={campo}
        />
        <input
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          maxLength={300}
          placeholder={'Descri\u00e7\u00e3o (aparece no card\u00e1pio)'}
          aria-label={'Descri\u00e7\u00e3o'}
          className={campo}
        />
        <input
          value={ordem}
          onChange={(e) => setOrdem(e.target.value)}
          inputMode="numeric"
          aria-label="Ordem"
          className={campo}
        />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button disabled={ocupado} onClick={salvar}>
          Salvar
        </Button>
        <Button
          variant="outline"
          disabled={ocupado}
          onClick={() => executar('admin_save_category', { p_category_id: c.id, p_active: !c.active })}
        >
          {c.active ? 'Desligar' : 'Ligar'}
        </Button>
        <span className="text-xs text-muted-foreground">
          {`${c.products} produto(s) \u00b7 ${c.active ? 'vis\u00edvel' : 'escondida'}`}
        </span>
      </div>
      {erro && <p className="mt-2 text-sm text-destructive">{erro}</p>}
      {aviso && <p className="mt-2 text-sm text-[#5a6a4a]">{aviso}</p>}
    </div>
  )
}

function NovaCategoria({ aoMudar }: { aoMudar: () => void }) {
  const [nome, setNome] = useState('')
  const [desc, setDesc] = useState('')
  const { ocupado, erro, executar, setErro } = useAcao(() => {
    setNome('')
    setDesc('')
    aoMudar()
  })

  function criar() {
    if (nome.trim().length < 2) {
      setErro('Informe o nome da categoria.')
      return
    }
    executar('admin_save_category', { p_name: nome.trim(), p_description: desc.trim() })
  }

  return (
    <div className="rounded-xl border border-dashed border-[#bf5068]/50 bg-[#fdeeee] p-3">
      <p className="mb-2 text-sm font-medium text-[#4b3027]">Nova categoria</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <input
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          maxLength={60}
          placeholder="Nome"
          className={campo}
        />
        <input
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          maxLength={300}
          placeholder={'Descri\u00e7\u00e3o (opcional)'}
          className={campo}
        />
      </div>
      <Button className="mt-2" disabled={ocupado} onClick={criar}>
        <Plus className="size-4" />
        Criar categoria
      </Button>
      {erro && <p className="mt-2 text-sm text-destructive">{erro}</p>}
    </div>
  )
}

function SecaoCategorias({
  categorias,
  aoMudar,
}: {
  categorias: CategoriaAdmin[]
  aoMudar: () => void
}) {
  return (
    <>
      <h2 className="mb-1 mt-10 text-xl font-semibold text-[#4b3027]" style={titulos}>
        Categorias
      </h2>
      <p className="mb-3 text-xs text-muted-foreground">
        {'A ordem menor aparece primeiro no card\u00e1pio. Categoria desligada deixa de aparecer.'}
      </p>
      <div className="space-y-2">
        {categorias.map((c) => (
          <CategoriaLinha key={c.id + '-' + c.name + c.sort_order + c.active} c={c} aoMudar={aoMudar} />
        ))}
        <NovaCategoria aoMudar={aoMudar} />
      </div>
    </>
  )
}

export default function AdminProdutos() {
  const [recarga, setRecarga] = useState(0)
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [editando, setEditando] = useState<string | null>(null)
  const [criando, setCriando] = useState(false)
  const [resultado, setResultado] = useState<{
    pronto: boolean
    produtos: Produto[]
    adicionais: Adicional[]
    categorias: Categoria[]
    categoriasAdmin: CategoriaAdmin[]
    erro: string | null
  }>({ pronto: false, produtos: [], adicionais: [], categorias: [], categoriasAdmin: [], erro: null })

  useEffect(() => {
    let ativo = true
    Promise.all([
      supabase.rpc('admin_list_products'),
      supabase.rpc('admin_list_addons'),
      supabase.rpc('admin_get_product_extras'),
      supabase.rpc('admin_get_product_advanced'),
      supabase.rpc('admin_list_categories'),
    ]).then(([prod, add, ext, adv, cats]) => {
      if (!ativo) return
      const extras = (ext.data ?? { products: [], categories: [] }) as unknown as Extras
      const porId = new Map((extras.products ?? []).map((x) => [x.product_id, x]))
      const lista = Array.isArray(prod.data) ? (prod.data as unknown as Produto[]) : []
      const avancado = new Map(
        (Array.isArray(adv.data) ? (adv.data as unknown as Avancado[]) : []).map((x) => [
          x.product_id,
          x,
        ]),
      )
      setResultado({
        pronto: true,
        produtos: lista.map((p) => ({
          ...p,
          image_path: porId.get(p.product_id)?.image_path ?? null,
          category_id: porId.get(p.product_id)?.category_id ?? null,
          is_ready_made: avancado.get(p.product_id)?.is_ready_made ?? false,
          product_group: avancado.get(p.product_id)?.product_group ?? null,
          slot_weight: avancado.get(p.product_id)?.slot_weight ?? 0,
        })),
        adicionais: Array.isArray(add.data) ? (add.data as unknown as Adicional[]) : [],
        categorias: extras.categories ?? [],
        categoriasAdmin: Array.isArray(cats.data) ? (cats.data as unknown as CategoriaAdmin[]) : [],
        erro:
          prod.error?.message ??
          add.error?.message ??
          ext.error?.message ??
          adv.error?.message ??
          cats.error?.message ??
          null,
      })
    })
    return () => {
      ativo = false
    }
  }, [recarga])

  const mudou = () => setRecarga((n) => n + 1)
  const todos = resultado.produtos
  const grupos: Record<Filtro, Produto[]> = {
    todos,
    simples: todos.filter((p) => !p.exclusive_slot),
    especiais: todos.filter((p) => p.exclusive_slot),
    inativos: todos.filter((p) => !p.active),
  }
  const filtros: { id: Filtro; nome: string }[] = [
    { id: 'todos', nome: 'Todos' },
    { id: 'simples', nome: 'Simples' },
    { id: 'especiais', nome: 'Especiais' },
    { id: 'inativos', nome: 'Inativos' },
  ]
  const termo = busca.trim().toLocaleLowerCase('pt-BR')
  const visiveis = grupos[filtro].filter((p) =>
    p.name.toLocaleLowerCase('pt-BR').includes(termo),
  )
  const selecionado = todos.find((p) => p.product_id === editando)
  const gruposProduto = [
    ...new Set(todos.map((p) => p.product_group).filter((g): g is string => !!g)),
  ].sort()

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold text-[#4b3027]" style={titulos}>
            Produtos
          </h1>
          <p className="text-sm text-muted-foreground">
            {'Gerencie o card\u00e1pio da confeitaria.'}
          </p>
        </div>
        {resultado.pronto && !resultado.erro && (
          <Button onClick={() => setCriando(true)}>
            <Plus className="size-4" />
            Novo produto
          </Button>
        )}
      </div>

      {!resultado.pronto && <p className="text-sm text-muted-foreground">Carregando...</p>}
      {resultado.erro && (
        <p className="text-sm text-destructive">
          {'N\u00e3o foi poss\u00edvel carregar os produtos: '}
          {resultado.erro}
        </p>
      )}

      {resultado.pronto && !resultado.erro && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Resumo
              titulo="Total de produtos"
              valor={grupos.todos.length}
              fundo="bg-white"
              icone={<Package className="size-4" />}
            />
            <Resumo
              titulo="Simples"
              valor={grupos.simples.length}
              fundo="bg-[#f1f4ec]"
              icone={<Cake className="size-4" />}
            />
            <Resumo
              titulo="Especiais"
              valor={grupos.especiais.length}
              fundo="bg-[#fdeeee]"
              icone={<Crown className="size-4" />}
            />
            <Resumo
              titulo="Inativos"
              valor={grupos.inativos.length}
              fundo="bg-[#fdeeee]"
              icone={<EyeOff className="size-4" />}
            />
          </div>

          <div className="relative mt-5">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar produto por nome..."
              className={campo + ' pl-9'}
            />
          </div>
          <div className="my-3 flex flex-wrap gap-2">
            {filtros.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFiltro(f.id)}
                className={
                  'rounded-full border border-[#f3d9d7] px-4 py-1.5 text-sm font-medium ' +
                  (filtro === f.id ? 'bg-[#bf5068] text-white' : 'bg-white text-[#4b3027]')
                }
              >
                {`${f.nome} (${grupos[f.id].length})`}
              </button>
            ))}
          </div>

          {visiveis.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum produto encontrado.</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {visiveis.map((p) => (
                <CartaoProduto
                  key={p.product_id}
                  p={p}
                  aoEditar={() => setEditando(p.product_id)}
                />
              ))}
            </div>
          )}

          <SecaoCategorias categorias={resultado.categoriasAdmin} aoMudar={mudou} />

          <h2 className="mb-3 mt-10 text-xl font-semibold text-[#4b3027]" style={titulos}>
            Adicionais
          </h2>
          <div className="space-y-2">
            {resultado.adicionais.map((a) => (
              <AdicionalLinha key={a.addon_id} a={a} aoMudar={mudou} />
            ))}
          </div>
        </>
      )}

      {selecionado && (
        <Editor
          key={selecionado.product_id}
          p={selecionado}
          adicionais={resultado.adicionais}
          categorias={resultado.categorias}
          grupos={gruposProduto}
          aoMudar={mudou}
          aoFechar={() => setEditando(null)}
        />
      )}

      {criando && (
        <NovoProduto
          categorias={resultado.categorias}
          aoFechar={() => setCriando(false)}
          aoCriado={(id) => {
            setCriando(false)
            mudou()
            setEditando(id)
          }}
        />
      )}
    </div>
  )
}