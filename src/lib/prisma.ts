import { PrismaClient } from "@prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"

const databaseUrl = process.env.DATABASE_URL

if (!databaseUrl) {
  throw new Error("DATABASE_URL não configurada no .env")
}

type Adaptador = Awaited<ReturnType<PrismaPg["connect"]>>
type Transacao = Awaited<ReturnType<Adaptador["startTransaction"]>>

// Uma transação usa uma única conexão com o Postgres. Quando uma consulta dentro dela traz
// relações (ex.: `select: { crianca: ..., professor: ... }`), o Prisma faz uma consulta por
// relação, todas ao mesmo tempo, na mesma conexão. O pg aceita e enfileira, mas avisa que isso
// deixa de funcionar no pg@9 ("Calling client.query() when the client is already executing a query").
// Aqui as consultas de cada transação entram numa fila e rodam uma depois da outra, na ordem em
// que foram pedidas: o mesmo que o pg já fazia por dentro, sem o aviso.
const consultasEmSequencia = (transacao: Transacao): Transacao => {
  let anterior: Promise<unknown> = Promise.resolve()
  const naFila = <T>(executar: () => Promise<T>): Promise<T> => {
    const atual = anterior.then(executar)
    // Uma consulta com erro não trava as seguintes: quem a pediu recebe o erro normalmente.
    anterior = atual.catch(() => undefined)
    return atual
  }

  const queryRaw = transacao.queryRaw.bind(transacao)
  const executeRaw = transacao.executeRaw.bind(transacao)
  transacao.queryRaw = (consulta) => naFila(() => queryRaw(consulta))
  transacao.executeRaw = (consulta) => naFila(() => executeRaw(consulta))
  return transacao
}

class PrismaPgSequencial extends PrismaPg {
  async connect() {
    const adaptador = await super.connect()
    const iniciarTransacao = adaptador.startTransaction.bind(adaptador)
    adaptador.startTransaction = async (isolamento) => consultasEmSequencia(await iniciarTransacao(isolamento))
    return adaptador
  }
}

// Postgres (local ou Render): a connection string já traz host, porta, usuário, senha e banco.
const adapter = new PrismaPgSequencial({ connectionString: databaseUrl, max: 5 })

export const prisma = new PrismaClient({ adapter })
