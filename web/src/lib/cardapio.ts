import type { CartaoDoCardapio, Produto } from '@/lib/tipos'

// Campos que o cardapio e a Home leem de products
export const CAMPOS_PRODUTO =
  'id, category_id, name, description, price_cents, size_label, product_group, production_type, is_ready_made, image_path'

// Junta os tamanhos do mesmo product_group num card so ("a partir de" = menor preco)
export function montarCartoes(produtos: Produto[]): CartaoDoCardapio[] {
  const cartoes: CartaoDoCardapio[] = []
  const porGrupo = new Map<string, Produto[]>()

  for (const p of produtos) {
    if (p.product_group) {
      const lista = porGrupo.get(p.product_group) ?? []
      lista.push(p)
      porGrupo.set(p.product_group, lista)
    } else {
      cartoes.push({
        chave: p.id,
        nome: p.name,
        descricao: p.description,
        precoAPartirDe: p.price_cents,
        idDoLink: p.id,
        tamanhos: p.size_label ? [p.size_label] : [],
        encomenda: !p.is_ready_made,
        prontaEntrega: p.is_ready_made,
        imagePath: p.image_path,
      })
    }
  }

  for (const [grupo, lista] of porGrupo) {
    const ordenados = [...lista].sort((a, b) => a.price_cents - b.price_cents)
    const menor = ordenados[0]
    cartoes.push({
      chave: grupo,
      nome: menor.name.replace(menor.size_label ?? '', '').trim() || menor.name,
      descricao: menor.description,
      precoAPartirDe: menor.price_cents,
      idDoLink: menor.id,
      tamanhos: ordenados.map((p) => p.size_label).filter((t): t is string => !!t),
      encomenda: ordenados.some((p) => !p.is_ready_made),
      prontaEntrega: ordenados.every((p) => p.is_ready_made),
      imagePath: menor.image_path,
    })
  }

  return cartoes.sort((a, b) => a.precoAPartirDe - b.precoAPartirDe)
}