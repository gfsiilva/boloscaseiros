import { useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate } from 'react-router'
import { supabase } from '@/lib/supabase'
import { useAdminSessao } from '@/lib/useAdminSessao'
import { Button } from '@/components/ui/button'

export default function AdminLogin() {
  const { estado } = useAdminSessao()
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  if (estado === 'admin') {
    return <Navigate to="/admin" replace />
  }

  async function entrar(e: FormEvent) {
    e.preventDefault()
    setErro(null)
    setEnviando(true)
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password: senha,
    })
    setEnviando(false)
    if (error) {
      setErro('E-mail ou senha incorretos.')
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <form
        onSubmit={entrar}
        className="w-full max-w-sm rounded-xl border border-border bg-card p-6"
      >
        <h1 className="mb-1 text-2xl font-semibold text-foreground">
          Painel da loja
        </h1>
        <p className="mb-6 text-sm text-muted-foreground">
          Entre com seu e-mail e senha.
        </p>

        <label className="mb-1 block text-sm font-medium text-foreground" htmlFor="email">
          E-mail
        </label>
        <input
          id="email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="mb-4 w-full rounded-md border border-border bg-background px-3 py-2 text-base"
        />

        <label className="mb-1 block text-sm font-medium text-foreground" htmlFor="senha">
          Senha
        </label>
        <input
          id="senha"
          type="password"
          autoComplete="current-password"
          required
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
          className="mb-4 w-full rounded-md border border-border bg-background px-3 py-2 text-base"
        />

        {erro && (
          <p role="alert" className="mb-4 text-sm text-destructive">
            {erro}
          </p>
        )}
        {estado === 'nao-admin' && (
          <p role="alert" className="mb-4 text-sm text-destructive">
            Esta conta nÃ£o tem acesso ao painel.
          </p>
        )}

        <Button type="submit" className="w-full" disabled={enviando}>
          {enviando ? 'Entrando...' : 'Entrar'}
        </Button>
      </form>
    </div>
  )
}