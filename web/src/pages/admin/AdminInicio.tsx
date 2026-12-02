import { useNavigate } from 'react-router'
import { supabase } from '@/lib/supabase'
import { useAdminSessao } from '@/lib/useAdminSessao'
import { Button } from '@/components/ui/button'

// Pagina provisoria: a casca do painel (menu, cabecalho) vem no proximo passo.
export default function AdminInicio() {
  const { email } = useAdminSessao()
  const navigate = useNavigate()

  async function sair() {
    await supabase.auth.signOut()
    navigate('/admin/login', { replace: true })
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-sm rounded-xl border border-border bg-card p-6 text-center">
        <p className="mb-1 text-sm text-muted-foreground">VocÃª entrou como</p>
        <p className="mb-6 break-all text-base font-medium text-foreground">
          {email}
        </p>
        <Button onClick={sair}>Sair</Button>
      </div>
    </div>
  )
}