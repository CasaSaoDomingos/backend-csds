import { Prisma, TipoFechamentoRanking } from "@prisma/client"
import { prisma } from "./prisma"

type Cliente = Prisma.TransactionClient | typeof prisma

// Há um ranking fechado (ativo, não reaberto) cobrindo esta data? Usado para bloquear a
// correção de estrelas de um período já fechado (mensal do mês ou anual do ano).
export const periodoRankingFechado = async (cliente: Cliente, data: Date): Promise<boolean> => {
  const ano = data.getUTCFullYear()
  const mes = data.getUTCMonth() + 1
  const fechamento = await cliente.fechamentoRanking.findFirst({
    where: {
      reabertoEm: null,
      OR: [
        { tipo: TipoFechamentoRanking.MENSAL, ano, mes },
        { tipo: TipoFechamentoRanking.ANUAL, ano },
      ],
    },
    select: { id: true },
  })
  return fechamento !== null
}
