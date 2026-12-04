import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'

type Resposta = { customers: number; cutoff: string }

function dataBr(iso: string) {
  const [ano, mes, dia] = iso.split('-')
  return `${dia}/${mes}/${ano}`
}

export default function LimpezaContatos() {
  const [previa, setPrevia] = useState<Resposta | null>(null)
  const [salvei, setSalvei] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    let ativo = true
    supabase.rpc('admin_cleanup_contacts', { p_apply: false }).then(({ data, error }) => {
      if (!ativo) return
      if (error) setErro(error.message)
      else setPrevia(data as unknown as Resposta)
    })
    return () => {
      ativo = false
    }
  }, [])

  async function apagar() {
    if (!window.confirm('Apagar os contatos antigos? Isso não pode ser desfeito.')) return
    setOcupado(true)
    setErro(null)
    const { error } = await supabase.rpc('admin_cleanup_contacts', { p_apply: true })
    if (error) {
      setErro(error.message)
      setOcupado(false)
      return
    }
    window.location.reload()
  }

  return (
    <section className="mt-8 rounded-xl border border-[#f3d9d7] bg-white p-4">
      <h2 className="text-lg font-semibold text-[#4b3027]">Limpeza de contatos</h2>
      <p className="text-sm text-muted-foreground">
        Apaga nome, telefone e observações de clientes sem pedido em aberto e com a última retirada
        há mais de 30 dias. Pedidos e valores continuam.
      </p>

      {erro && <p className="mt-2 text-sm text-destructive">{erro}</p>}

      {previa && (
        <>
          <p className="mt-3 text-sm font-medium text-[#4b3027]">
            {`Clientes que podem ser limpos: ${previa.customers} (última retirada antes de ${dataBr(previa.cutoff)})`}
          </p>
          {previa.customers > 0 && (
            <div className="mt-3 space-y-3">
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-1 accent-[#bf5068]"
                  checked={salvei}
                  onChange={(e) => setSalvei(e.target.checked)}
                />
                {`Já salvei e abri os PDFs com as retiradas anteriores a ${dataBr(previa.cutoff)}.`}
              </label>
              <Button disabled={!salvei || ocupado} onClick={apagar}>
                Apagar contatos antigos
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  )
}