import { supabase } from '@/lib/supabase'

// O banco guarda so o NOME da foto (ex.: "caseirinho.png").
// Esta funcao monta o endereco publico completo no Storage.
// Sem foto (null ou vazio), devolve null e a tela mostra "Foto em breve".
export function urlDaImagem(caminho: string | null | undefined): string | null {
  if (!caminho) return null
  return supabase.storage.from('product-images').getPublicUrl(caminho).data.publicUrl
}