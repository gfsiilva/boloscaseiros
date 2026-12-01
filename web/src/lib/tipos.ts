export type Categoria = {
  id: string
  name: string
  sort_order: number
  description: string | null
}

export type Produto = {
  id: string
  category_id: string
  name: string
  description: string | null
  price_cents: number
  size_label: string | null
  product_group: string | null
  production_type: 'simple' | 'special'
  is_ready_made: boolean
  preparation_lead_time_hours: number
  lead_days: number | null
  image_path: string | null
}

export type CartaoDoCardapio = {
  chave: string
  nome: string
  descricao: string | null
  precoAPartirDe: number
  idDoLink: string
  tamanhos: string[]
  encomenda: boolean
  prontaEntrega: boolean
  imagePath: string | null
  selo: string | null
}