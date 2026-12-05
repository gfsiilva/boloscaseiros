import { Link, NavLink, Outlet } from 'react-router'
import { Cake, House, ShoppingBag } from 'lucide-react'
import { quantidadeTotal } from '@/lib/carrinho'
import { useCarrinho } from '@/lib/useCarrinho'

const classeDoLink = ({ isActive }: { isActive: boolean }) =>
  isActive
    ? 'font-semibold text-primary'
    : 'text-marrom-suave hover:text-marrom'

// Cada aba da barra inferior: icone em cima, texto embaixo, ocupa 1/3 da largura
const classeDaAba = ({ isActive }: { isActive: boolean }) =>
  `flex flex-1 flex-col items-center justify-center gap-0.5 text-xs ${
    isActive ? 'font-semibold text-primary' : 'text-marrom-suave'
  }`

export default function SiteLayout() {
  const { itens } = useCarrinho()
  const quantidade = quantidadeTotal(itens)
  const descricaoCarrinho =
    quantidade > 0 ? `Carrinho, ${quantidade} item(ns)` : 'Carrinho'

  return (
    // pb: no celular deixa um espaco do tamanho da barra fixa para ela nao cobrir o fim da pagina
    <div className="flex min-h-screen flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">
      <div className="bg-rose px-4 py-1.5 text-center text-xs text-white">
        Retirada na SQN 211 · Sem entrega · Encomende com antecedência
      </div>
            <header className="border-b border-rosa-borda bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-2">
          <Link
            to="/"
            aria-label="Juliete Bolos Caseiros, página inicial"
            className="flex items-center"
          >
            <img
              src="/logo.png"
              alt="Juliete Bolos Caseiros"
              height={64}
              className="h-14 w-auto md:h-20"
            />
          </Link>

          <nav aria-label="Menu do topo" className="flex items-center gap-3 text-sm">
            <NavLink
              to="/cardapio"
              className={(estado) =>
                `hidden min-h-11 items-center px-2 md:flex ${classeDoLink(estado)}`
              }
            >
              Cardápio
            </NavLink>
            <NavLink
              to="/carrinho"
              aria-label={descricaoCarrinho}
              className={(estado) =>
                `relative flex size-11 items-center justify-center ${classeDoLink(estado)}`
              }
            >
              <ShoppingBag className="size-5" />
              {quantidade > 0 && (
                <span className="absolute right-0.5 top-0.5 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[0.65rem] leading-4 text-primary-foreground">
                  {quantidade}
                </span>
              )}
            </NavLink>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        <Outlet />
      </main>

      <footer className="bg-rosa-claro py-6 text-center text-sm text-marrom-suave">
        Bolos que transformam momentos em memórias
      </footer>

      {/* Barra fixa so no celular (some a partir de md) */}
      <nav
        aria-label="Navegação principal"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-rosa-borda bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <div className="mx-auto flex h-16 max-w-5xl">
          <NavLink to="/" end className={classeDaAba}>
            <House className="size-5" aria-hidden="true" />
            Início
          </NavLink>
          <NavLink to="/cardapio" className={classeDaAba}>
            <Cake className="size-5" aria-hidden="true" />
            Cardápio
          </NavLink>
          <NavLink to="/carrinho" aria-label={descricaoCarrinho} className={classeDaAba}>
            <span className="relative">
              <ShoppingBag className="size-5" aria-hidden="true" />
              {quantidade > 0 && (
                <span className="absolute -right-2.5 -top-1.5 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[0.65rem] leading-4 text-primary-foreground">
                  {quantidade}
                </span>
              )}
            </span>
            Carrinho
          </NavLink>
        </div>
      </nav>
    </div>
  )
}