import type { CartaoDoCardapio, Produto } from '@/lib/tipos'
import { textoDoSelo } from '@/lib/selo'

// Campos que o cardapio e a Home leem de products
export const CAMPOS_PRODUTO =
  'id, category_id, name, description, price_cents, price_on_request, size_label, product_group, production_type, is_ready_made, preparation_lead_time_hours, lead_days, image_path'

// Junta os tamanhos do mesmo product_group num card so ("a partir de" = menor preco)
// Cards com valor a combinar (sem preco) vao para o fim da lista.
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
        valorACombinar: p.price_on_request,
        idDoLink: p.id,
        tamanhos: p.size_label ? [p.size_label] : [],
        encomenda: !p.is_ready_made,
        prontaEntrega: p.is_ready_made,
        imagePath: p.image_path,
        selo: textoDoSelo(p.preparation_lead_time_hours, p.lead_days),
      })
    }
  }

  for (const [grupo, lista] of porGrupo) {
    const ordenados = [...lista].sort((a, b) => a.price_cents - b.price_cents)
    const menor = ordenados[0]
    // o selo mostra o PIOR prazo do grupo, para nao prometer mais do que a loja cumpre
    const pior = ordenados.reduce((a, b) =>
      b.preparation_lead_time_hours > a.preparation_lead_time_hours ? b : a,
    )
    cartoes.push({
      chave: grupo,
      nome: menor.name.replace(menor.size_label ?? '', '').trim() || menor.name,
      descricao: menor.description,
      precoAPartirDe: menor.price_cents,
      valorACombinar: ordenados.every((p) => p.price_on_request),
      idDoLink: menor.id,
      tamanhos: ordenados.map((p) => p.size_label).filter((t): t is string => !!t),
      encomenda: ordenados.some((p) => !p.is_ready_made),
      prontaEntrega: ordenados.every((p) => p.is_ready_made),
      imagePath: menor.image_path,
      selo: textoDoSelo(pior.preparation_lead_time_hours, pior.lead_days),
    })
  }

  return cartoes.sort((a, b) => {
    if (a.valorACombinar !== b.valorACombinar) return a.valorACombinar ? 1 : -1
    return a.precoAPartirDe - b.precoAPartirDe
  })
}