import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'

export type EstadoAdmin =
  | 'carregando'
  | 'sem-sessao'
  | 'nao-admin'
  | 'erro'
  | 'admin'

type Verificacao = {
  userId: string
  resultado: 'admin' | 'nao-admin' | 'erro'
}

export function useAdminSessao() {
  const [session, setSession] = useState<Session | null>(null)
  const [sessaoPronta, setSessaoPronta] = useState(false)
  const [verificacao, setVerificacao] = useState<Verificacao | null>(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setSessaoPronta(true)
    })
    const { data } = supabase.auth.onAuthStateChange((_evento, nova) => {
      setSession(nova)
      setSessaoPronta(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id ?? null

  useEffect(() => {
    if (!userId) return
    let cancelado = false
    supabase.rpc('is_admin').then(({ data, error }) => {
      if (cancelado) return
      const resultado = error ? 'erro' : data === true ? 'admin' : 'nao-admin'
      setVerificacao({ userId, resultado })
    })
    return () => {
      cancelado = true
    }
  }, [userId])

  let estado: EstadoAdmin
  if (!sessaoPronta) estado = 'carregando'
  else if (!userId) estado = 'sem-sessao'
  else if (verificacao?.userId !== userId) estado = 'carregando'
  else estado = verificacao.resultado

  return { estado, email: session?.user.email ?? null }
}