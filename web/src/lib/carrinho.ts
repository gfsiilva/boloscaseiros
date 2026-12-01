export type Adicional = {
  id: string
  nome: string
  precoCentavos: number
}

export type ItemCarrinho = {
  id: string
  produtoId: string
  saborId: string | null
  nomeProduto: string
  tamanho: string | null
  nomeSabor: string | null
  adicionais: Adicional[]
  precoUnitarioCentavos: number
  // true = valor a combinar pelo WhatsApp (bolo personalizado): sem preco no site
  precoSobConsulta: boolean
  quantidade: number
  maxPorPedido: number
  observacoes: string
}

export type NovoItem = Omit<ItemCarrinho, 'id'>

export type Acao =
  | { tipo: 'adicionar'; id: string; item: NovoItem }
  | { tipo: 'quantidade'; id: string; quantidade: number }
  | { tipo: 'remover'; id: string }
  | { tipo: 'limpar' }

// Identifica o CONJUNTO de adicionais (a ordem da escolha nao importa)
export function chaveAdicionais(adicionais: Adicional[]): string {
  return adicionais
    .map((a) => a.id)
    .sort()
    .join(',')
}

export function reduzir(itens: ItemCarrinho[], acao: Acao): ItemCarrinho[] {
  switch (acao.tipo) {
    case 'adicionar': {
      const chaveNova = chaveAdicionais(acao.item.adicionais)
      const igual = itens.find(
        (i) =>
          i.produtoId === acao.item.produtoId &&
          i.saborId === acao.item.saborId &&
          i.observacoes === acao.item.observacoes &&
          chaveAdicionais(i.adicionais) === chaveNova,
      )
      if (igual) {
        return itens.map((i) =>
          i.id === igual.id
            ? {
                ...i,
                quantidade: Math.min(i.quantidade + acao.item.quantidade, i.maxPorPedido),
              }
            : i,
        )
      }
      return [...itens, { ...acao.item, id: acao.id }]
    }
    case 'quantidade':
      return itens.map((i) =>
        i.id === acao.id
          ? { ...i, quantidade: Math.max(1, Math.min(acao.quantidade, i.maxPorPedido)) }
          : i,
      )
    case 'remover':
      return itens.filter((i) => i.id !== acao.id)
    case 'limpar':
      return []
  }
}

export function totalCentavos(itens: ItemCarrinho[]): number {
  return itens.reduce((soma, i) => soma + i.precoUnitarioCentavos * i.quantidade, 0)
}

export function quantidadeTotal(itens: ItemCarrinho[]): number {
  return itens.reduce((soma, i) => soma + i.quantidade, 0)
}

// Mesma regra do banco: 50% do total, arredondado para cima
export function entradaCentavos(total: number): number {
  return Math.ceil(total / 2)
}

// Algum item do carrinho tem valor a combinar (bolo personalizado)?
export function temPrecoSobConsulta(itens: ItemCarrinho[]): boolean {
  return itens.some((i) => i.precoSobConsulta)
}

// O personalizado so vai sozinho: verdadeiro se ele esta junto de outro produto
export function personalizadoMisturado(itens: ItemCarrinho[]): boolean {
  return temPrecoSobConsulta(itens) && itens.some((i) => !i.precoSobConsulta)
}

const CHAVE = 'juliete:carrinho:v1'

// Como o item pode estar salvo: carrinhos antigos nao tinham "adicionais" nem "precoSobConsulta"
type ItemSalvo = Omit<ItemCarrinho, 'adicionais' | 'precoSobConsulta'> & {
  adicionais?: Adicional[]
  precoSobConsulta?: boolean
}

function adicionalValido(x: unknown): x is Adicional {
  if (typeof x !== 'object' || x === null) return false
  const a = x as Record<string, unknown>
  return (
    typeof a.id === 'string' &&
    typeof a.nome === 'string' &&
    typeof a.precoCentavos === 'number'
  )
}

function itemValido(x: unknown): x is ItemSalvo {
  if (typeof x !== 'object' || x === null) return false
  const i = x as Record<string, unknown>
  return (
    typeof i.id === 'string' &&
    typeof i.produtoId === 'string' &&
    (i.saborId === null || typeof i.saborId === 'string') &&
    typeof i.nomeProduto === 'string' &&
    typeof i.precoUnitarioCentavos === 'number' &&
    typeof i.quantidade === 'number' &&
    typeof i.maxPorPedido === 'number' &&
    typeof i.observacoes === 'string' &&
    (i.precoSobConsulta === undefined || typeof i.precoSobConsulta === 'boolean') &&
    (i.adicionais === undefined ||
      (Array.isArray(i.adicionais) && i.adicionais.every(adicionalValido)))
  )
}

export function lerSalvo(): ItemCarrinho[] {
  try {
    const bruto = window.localStorage.getItem(CHAVE)
    if (!bruto) return []
    const dados: unknown = JSON.parse(bruto)
    if (!Array.isArray(dados)) return []
    return dados.filter(itemValido).map((i) => ({
      ...i,
      adicionais: i.adicionais ?? [],
      precoSobConsulta: i.precoSobConsulta ?? false,
    }))
  } catch {
    return []
  }
}

export function salvar(itens: ItemCarrinho[]): void {
  try {
    window.localStorage.setItem(CHAVE, JSON.stringify(itens))
  } catch {
    // navegador sem armazenamento: o carrinho segue valendo so enquanto a aba estiver aberta
  }
}

export type Retirada = {
  slotId: string
  data: string
  hora: string
  assinatura: string
}

export type NovaRetirada = Omit<Retirada, 'assinatura'>

// Identifica o conteudo do carrinho: se mudar, o horario escolhido deixa de valer.
// Adicionais NAO entram: nao mudam pontos nem prazo, entao nao invalidam o horario.
export function assinaturaCarrinho(itens: ItemCarrinho[]): string {
  return itens
    .map((i) => `${i.produtoId}|${i.saborId ?? ''}|${i.quantidade}`)
    .sort()
    .join(';')
}

const CHAVE_RETIRADA = 'juliete:retirada:v1'

export function lerRetirada(): Retirada | null {
  try {
    const bruto = window.localStorage.getItem(CHAVE_RETIRADA)
    if (!bruto) return null
    const r: unknown = JSON.parse(bruto)
    if (typeof r !== 'object' || r === null) return null
    const x = r as Record<string, unknown>
    if (
      typeof x.slotId === 'string' &&
      typeof x.data === 'string' &&
      typeof x.hora === 'string' &&
      typeof x.assinatura === 'string'
    ) {
      return { slotId: x.slotId, data: x.data, hora: x.hora, assinatura: x.assinatura }
    }
    return null
  } catch {
    return null
  }
}

export function salvarRetirada(retirada: Retirada | null): void {
  try {
    if (retirada) window.localStorage.setItem(CHAVE_RETIRADA, JSON.stringify(retirada))
    else window.localStorage.removeItem(CHAVE_RETIRADA)
  } catch {
    // sem armazenamento: vale so enquanto a aba estiver aberta
  }
}