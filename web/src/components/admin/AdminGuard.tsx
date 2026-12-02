import { Navigate, Outlet } from 'react-router'
import { supabase } from '@/lib/supabase'
import { useAdminSessao } from '@/lib/useAdminSessao'
import { Button } from '@/components/ui/button'

export default function AdminGuard() {
  const { estado } = useAdminSessao()

  if (estado === 'carregando') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-sm text-muted-foreground">Carregando...</p>
      </div>
    )
  }

  if (estado === 'sem-sessao') {
    return <Navigate to="/admin/login" replace />
  }

  if (estado === 'nao-admin' || estado === 'erro') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="w-full max-w-sm rounded-xl border border-border bg-card p-6 text-center">
          <p className="mb-4 text-sm text-foreground">
            {estado === 'nao-admin'
              ? 'Esta conta nÃ£o tem acesso ao painel.'
              : 'NÃ£o foi possÃ­vel conferir o acesso. Tente de novo.'}
          </p>
          <Button onClick={() => supabase.auth.signOut()}>Sair</Button>
        </div>
      </div>
    )
  }

  return <Outlet />
}