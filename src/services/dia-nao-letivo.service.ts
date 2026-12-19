import { Prisma } from "@prisma/client"
import { prisma } from "../lib/prisma"
import { AppError } from "../middlewares/error.middleware"
import { parseDateQuery, todayDateOnly } from "../lib/datetime"
import { parseStringQuery, validateDateOnly, validateRequiredId, validateText } from "../lib/validators"
import { removerSessoesFuturas } from "./sessao.service"
import { comAuditoria, dataBr, quantidade, registrarAuditoria } from "../lib/auditoria"

export interface CreateDiaNaoLetivoData {
  data: string
  descricao: string
  turmaId?: string | null // sem turma = vale para todas
}

export interface DiaNaoLetivoListQuery {
  de?: unknown
  ate?: unknown
  turmaId?: unknown
}

const diaNaoLetivoSelect = {
  id: true,
  data: true,
  descricao: true,
  createdAt: true,
  turma: { select: { id: true, nome: true } },
} satisfies Prisma.DiaNaoLetivoSelect

export class DiaNaoLetivoService {
  public async getAllDiasNaoLetivos(query: DiaNaoLetivoListQuery = {}) {
    const de = parseDateQuery(query.de, "de")
    const ate = parseDateQuery(query.ate, "ate")
    const turmaId = parseStringQuery(query.turmaId, "turmaId", 36)

    const where: Prisma.DiaNaoLetivoWhereInput = {}
    if (de || ate) where.data = { ...(de ? { gte: de } : {}), ...(ate ? { lte: ate } : {}) }
    if (turmaId) where.OR = [{ turmaId }, { turmaId: null }]

    return prisma.diaNaoLetivo.findMany({
      where,
      select: diaNaoLetivoSelect,
      orderBy: { data: "asc" },
      take: 500,
    })
  }

  // Ao criar, as sessões futuras geradas para o dia (e ainda sem chamada) são removidas.
  public async createDiaNaoLetivo(data: CreateDiaNaoLetivoData) {
    const dia = validateDateOnly(data?.data, "A data")
    const descricao = validateText(data?.descricao, "A descrição", 2, 150)
    const turmaId =
      data?.turmaId === undefined || data.turmaId === null ? null : validateRequiredId(data.turmaId, "turmaId")

    if (turmaId && !(await prisma.turma.findUnique({ where: { id: turmaId } }))) {
      throw new AppError("Turma não encontrada.", 404)
    }

    if (await prisma.diaNaoLetivo.findFirst({ where: { data: dia, turmaId } })) {
      throw new AppError("Este dia já está cadastrado como não letivo.", 400)
    }

    const aplicaSessoes = dia.getTime() >= todayDateOnly().getTime()

    const { diaNaoLetivo, sessoesRemovidas } = await prisma.$transaction(async (tx) => {
      const criado = await tx.diaNaoLetivo.create({
        data: { data: dia, descricao, turmaId },
        select: diaNaoLetivoSelect,
      })

      const removidas = aplicaSessoes
        ? await removerSessoesFuturas(tx, {
            data: dia,
            horarioRecorrenteId: { not: null },
            ...(turmaId ? { turmaId } : {}),
          })
        : 0

      await registrarAuditoria(tx, {
        acao: "CRIAR",
        entidade: "dia_nao_letivo",
        entidadeId: criado.id,
        descricao:
          `${descricao} (${dataBr(dia)}). ` +
          (removidas > 0 ? `${quantidade(removidas, "aula removida", "aulas removidas")}.` : "Nenhuma aula removida."),
      })
      return { diaNaoLetivo: criado, sessoesRemovidas: removidas }
    })

    return { diaNaoLetivo, sessoesRemovidas }
  }

  // As sessões removidas antes não voltam sozinhas: gere-as de novo em POST /sessoes/gerar.
  public async deleteDiaNaoLetivo(id: string) {
    const existe = await prisma.diaNaoLetivo.findUnique({ where: { id } })
    if (!existe) {
      throw new AppError("Dia não letivo não encontrado.", 404)
    }

    await comAuditoria(
      (tx) => tx.diaNaoLetivo.delete({ where: { id } }),
      () => ({
        acao: "EXCLUIR",
        entidade: "dia_nao_letivo",
        entidadeId: id,
        descricao: `${existe.descricao} (${dataBr(existe.data)}).`,
      }),
    )
    return { message: "Dia não letivo removido. Gere as sessões novamente se precisar recriar as aulas desse dia." }
  }
}
