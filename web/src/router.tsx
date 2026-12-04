import { createBrowserRouter, Navigate } from 'react-router'
import SiteLayout from '@/components/layout/SiteLayout'
import Home from '@/pages/Home'
import Cardapio from '@/pages/Cardapio'
import Produto from '@/pages/Produto'
import Carrinho from '@/pages/Carrinho'
import Agendamento from '@/pages/Agendamento'
import Dados from '@/pages/Dados'
import Revisao from '@/pages/Revisao'
import Confirmacao from '@/pages/Confirmacao'
import NaoEncontrada from '@/pages/NaoEncontrada'
import AdminGuard from '@/components/admin/AdminGuard'
import AdminLayout from '@/components/admin/AdminLayout'
import AdminLogin from '@/pages/admin/AdminLogin'
import AdminInicio from '@/pages/admin/AdminInicio'
import AdminPedidos from '@/pages/admin/AdminPedidos'
import AdminAgenda from '@/pages/admin/AdminAgenda'
import AdminProdutos from '@/pages/admin/AdminProdutos'
import AdminFinanceiro from '@/pages/admin/AdminFinanceiro'
import Privacidade from '@/pages/Privacidade'
import AdminRelatorio from '@/pages/admin/AdminRelatorio'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <SiteLayout />,
    children: [
      { index: true, element: <Home /> },
      { path: 'privacidade', element: <Privacidade /> },
      { path: 'cardapio', element: <Cardapio /> },
      { path: 'produto/:id', element: <Produto /> },
      { path: 'carrinho', element: <Carrinho /> },
      { path: 'agendamento', element: <Agendamento /> },
      { path: 'dados', element: <Dados /> },
      { path: 'revisao', element: <Revisao /> },
      { path: 'confirmacao', element: <Confirmacao /> },
      { path: '*', element: <NaoEncontrada /> },      
    ],
  },
  { path: '/admin/login', element: <AdminLogin /> },
  {
    path: '/admin',
    element: <AdminGuard />,
    children: [
      {
        element: <AdminLayout />,
        children: [
          { index: true, element: <AdminInicio /> },
          { path: 'pedidos', element: <AdminPedidos /> },
          { path: 'agenda', element: <AdminAgenda /> },
          { path: 'produtos', element: <AdminProdutos /> },
          { path: 'relatorio', element: <AdminRelatorio /> },
          { path: 'financeiro', element: <AdminFinanceiro /> },
          { path: 'despesas', element: <Navigate to="/admin/financeiro" replace /> },
        ],
      },
    ],
  },
])