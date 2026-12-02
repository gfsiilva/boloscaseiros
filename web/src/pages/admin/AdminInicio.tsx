import { Link } from 'react-router'

export default function AdminInicio() {
  return (
    <div className="mx-auto max-w-2xl">
      <h1
        className="mb-2 text-2xl font-semibold text-foreground"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        Painel da loja
      </h1>
      <p className="mb-6 text-sm text-muted-foreground">
        {'Aqui voc\u00ea acompanha os pedidos da loja. O resumo do dia e a produ\u00e7\u00e3o da semana v\u00eam nas pr\u00f3ximas etapas.'}
      </p>
      <Link
        to="/admin/pedidos"
        className="inline-block rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground"
      >
        Ver pedidos
      </Link>
    </div>
  )
}