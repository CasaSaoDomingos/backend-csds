import { Prisma } from "@prisma/client"
import { prisma } from "./prisma"
import { toDateString } from "./datetime"

type Cliente = Prisma.TransactionClient | typeof prisma

// Valores usados enquanto a coordenação não salvar nada (a tabela começa vazia).
// 25% de faltas é a regra da minuta: presença abaixo de 75% entra em alerta.
export const PARAMETROS_PADRAO = {
  anoLetivoInicio: null as Date | null,
  anoLetivoFim: null as Date | null,
  limiteFaltasPercentual: 25,
  categoriasOficina: [] as string[],
  idadeMinimaMatricula: null as number | null,
  idadeMaximaMatricula: null as number | null,
  maxOficinasPorCrianca: null as number | null,
}

export type Parametros = typeof PARAMETROS_PADRAO

export const lerParametros = async (cliente: Cliente = prisma): Promise<Parametros> => {
  const linha = await cliente.parametrosSistema.findUnique({ where: { id: 1 } })
  if (!linha) return { ...PARAMETROS_PADRAO }
  const { id: _id, atualizadoPorId: _autor, updatedAt: _data, ...parametros } = linha
  return parametros
}

// Presença mínima, em %, a partir do limite de faltas (25% de faltas = 75% de presença).
export const limitePresenca = (parametros: Pick<Parametros, "limiteFaltasPercentual">): number =>
  100 - parametros.limiteFaltasPercentual

// Formato da API: datas como AAAA-MM-DD e as regras agrupadas, como no contrato das equipes.
export const formatarParametros = (
  parametros: Parametros,
  extra: { atualizadoEm: Date | null; atualizadoPor: { id: string; nome: string } | null },
) => ({
  anoLetivo: {
    inicio: parametros.anoLetivoInicio ? toDateString(parametros.anoLetivoInicio) : null,
    fim: parametros.anoLetivoFim ? toDateString(parametros.anoLetivoFim) : null,
  },
  limiteFaltas: parametros.limiteFaltasPercentual,
  limitePresenca: limitePresenca(parametros),
  categoriasOficina: parametros.categoriasOficina,
  regrasMatricula: {
    idadeMinima: parametros.idadeMinimaMatricula,
    idadeMaxima: parametros.idadeMaximaMatricula,
    maxOficinasPorCrianca: parametros.maxOficinasPorCrianca,
  },
  ...extra,
})
