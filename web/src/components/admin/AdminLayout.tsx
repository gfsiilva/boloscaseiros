import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router'
import {
  CalendarDays,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Wallet,
  X,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAdminSessao } from '@/lib/useAdminSessao'

const itens = [
  { to: '/admin', rotulo: 'In\u00edcio', icone: LayoutDashboard, fim: true },
  { to: '/admin/pedidos', rotulo: 'Pedidos', icone: ClipboardList, fim: false },
  { to: '/admin/agenda', rotulo: 'Agenda', icone: CalendarDays, fim: false },
  { to: '/admin/produtos', rotulo: 'Produtos', icone: Package, fim: false },
  { to: '/admin/despesas', rotulo: 'Despesas', icone: Wallet, fim: false },
]

function MenuLateral({ aoNavegar }: { aoNavegar: () => void }) {
  return (
    <nav className="flex flex-col gap-1 p-3">
      {itens.map((item) => {
        const Icone = item.icone
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.fim}
            onClick={aoNavegar}
            className={({ isActive }) =>
              'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ' +
              (isActive ? 'bg-[#b77a48] text-white' : 'text-white/80 hover:bg-white/10')
            }
          >
            <Icone className="size-4" />
            {item.rotulo}
          </NavLink>
        )
      })}
    </nav>
  )
}

function Marca() {
  return (
    <div className="px-5 py-5">
      <p
        className="text-xl font-semibold text-white"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        Juliete
      </p>
      <p className="text-[11px] uppercase tracking-widest text-white/60">Bolos Caseiros</p>
    </div>
  )
}

function Rodape() {
  return (
    <p
      className="mt-auto px-5 pb-6 text-center text-base italic text-white/70"
      style={{ fontFamily: 'var(--font-display)' }}
    >
      {'Bolos que tornam momentos mais especiais.'}
    </p>
  )
}

export default function AdminLayout() {
  const [aberto, setAberto] = useState(false)
  const { email } = useAdminSessao()
  const navigate = useNavigate()

  async function sair() {
    await supabase.auth.signOut()
    navigate('/admin/login', { replace: true })
  }

  return (
    <div className="flex min-h-screen bg-[#f8f3eb]">
      <aside className="hidden w-60 shrink-0 flex-col bg-[#4b3027] md:flex">
        <Marca />
        <MenuLateral aoNavegar={() => {}} />
        <Rodape />
      </aside>

      {aberto && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div className="flex w-64 flex-col bg-[#4b3027]">
            <div className="flex items-center justify-between pr-3">
              <Marca />
              <button
                type="button"
                aria-label="Fechar menu"
                onClick={() => setAberto(false)}
                className="rounded-md p-2 text-white/80 hover:bg-white/10"
              >
                <X className="size-5" />
              </button>
            </div>
            <MenuLateral aoNavegar={() => setAberto(false)} />
            <Rodape />
          </div>
          <button
            type="button"
            aria-label="Fechar menu"
            className="flex-1 bg-black/40"
            onClick={() => setAberto(false)}
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-[#eadfce] bg-[#f8f3eb] px-4 py-3">
          <button
            type="button"
            aria-label="Abrir menu"
            onClick={() => setAberto(true)}
            className="rounded-md p-2 text-foreground hover:bg-muted md:hidden"
          >
            <Menu className="size-5" />
          </button>
          <p className="flex-1 truncate text-sm text-muted-foreground">{email}</p>
          <button
            type="button"
            onClick={sair}
            className="flex items-center gap-2 rounded-full bg-[#b77a48] px-4 py-1.5 text-sm font-medium text-white"
          >
            <LogOut className="size-4" />
            Sair
          </button>
        </header>
        <main className="flex-1 p-4 md:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}