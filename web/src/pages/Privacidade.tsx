import { NUMERO_WHATSAPP } from '@/lib/loja'

const secoes = [
  {
    titulo: 'O que coletamos',
    texto:
      'Seu nome, telefone, os itens do pedido, a data e o horário de retirada e as observações que você escrever.',
  },
  {
    titulo: 'Para que usamos',
    texto:
      'Para registrar e produzir sua encomenda, falar com você sobre ela e controlar as finanças da loja. Não vendemos seus dados nem enviamos propaganda sem você pedir.',
  },
  {
    titulo: 'Onde ficam e quem acessa',
    texto:
      'Os dados ficam em serviços de hospedagem e banco de dados contratados para o site. No painel, só os administradores autorizados têm acesso. A conversa e o pagamento por Pix acontecem fora do site, pelo WhatsApp e pelo seu banco.',
  },
  {
    titulo: 'Por quanto tempo guardamos',
    texto:
      'Nome, telefone e observações são apagados do sistema do site depois de 30 dias da última retirada, quando a loja faz a limpeza periódica. Antes disso, a loja salva um relatório dos pedidos, com nome e telefone, para consultar o histórico se houver algum problema.',
  },
  {
    titulo: 'Seus direitos',
    texto:
      'Você pode pedir para ver, corrigir ou apagar seus dados chamando a loja no WhatsApp. Algumas informações podem precisar ser mantidas por obrigação legal.',
  },
]

const mensagem = 'Oi! Quero falar sobre os meus dados pessoais.'

export default function Privacidade() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-3xl">Privacidade</h1>
      <p className="mt-2 text-marrom-suave">Como a Juliete Bolos Caseiros cuida dos seus dados.</p>

      {secoes.map((s) => (
        <section key={s.titulo} className="mt-6">
          <h2 className="text-xl">{s.titulo}</h2>
          <p className="mt-1 text-marrom">{s.texto}</p>
        </section>
      ))}

      <a
        href={`https://wa.me/${NUMERO_WHATSAPP}?text=${encodeURIComponent(mensagem)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-8 inline-flex min-h-12 items-center justify-center rounded-full bg-primary px-8 font-semibold text-white hover:opacity-90"
      >
        Falar com a loja
      </a>
    </main>
  )
}