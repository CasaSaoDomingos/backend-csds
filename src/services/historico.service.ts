import { Prisma } from "@prisma/client"
import { prisma } from "../lib/prisma"
import { AppError } from "../middlewares/error.middleware"
import { AuthUser } from "../middlewares/auth.middleware"
import { buildPage, parsePagination } from "../lib/pagination"
import { todayDateOnly } from "../lib/datetime"
import { normalizeSpaces, validateDateOnly, validateText } from "../lib/validators"
import { comAuditoria } from "../lib/auditoria"

export interface CreateHistoricoData {
  tipo?: unknown
  descricao?: unknown
  dataEvento?: unknown
}

const historicoSelect = {
  id: true,
  tipo: true,
  descricao: true,
  dataEvento: true,
  automatico: true,
  createdAt: true,
  registradoPor: { select: { id: true, nome: true } },
} satisfies Prisma.HistoricoAlunoSelect

// Histórico do aluno (minuta): só existe criação e leitura. Não há edição nem
// exclusão — uma correção entra como um novo registro, preservando a rastreabilidade.
export class HistoricoService {
  // Mais recente primeiro: data do evento e, no empate, o registro mais novo.
  public async listar(criancaId: string, query: { page?: unknown; limit?: unknown } = {}) {
    await this.assertCrianca(criancaId)
    const { page, limit, skip, take } = parsePagination(query)
    const where = { criancaId }

    const [items, total] = await prisma.$transaction([
      prisma.historicoAluno.findMany({
        where,
        select: historicoSelect,
        orderBy: [{ dataEvento: "desc" }, { createdAt: "desc" }],
        skip,
        take,
      }),
      prisma.historicoAluno.count({ where }),
    ])
    return buildPage(items, total, page, limit)
  }

  public async criar(actor: AuthUser, criancaId: string, data: CreateHistoricoData) {
    const nomeAluno = await this.assertCrianca(criancaId)

    const tipo = normalizeSpaces(validateText(data?.tipo, "O tipo de registro", 2, 80))
    const descricao = validateText(data?.descricao, "A descrição", 3, 2000)
    const dataEvento = validateDateOnly(data?.dataEvento, "A data do evento")

    if (dataEvento.getTime() > todayDateOnly().getTime()) {
      throw new AppError("A data do evento não pode ser no futuro.", 400)
    }

    // Aluno e usuário responsável são definidos pelo sistema, nunca pelo corpo da requisição.
    return comAuditoria(
      (tx) =>
        tx.historicoAluno.create({
          data: { criancaId, tipo, descricao, dataEvento, registradoPorId: actor.id },
          select: historicoSelect,
        }),
      (item) => ({
        acao: "CRIAR",
        entidade: "historico",
        entidadeId: item.id,
        descricao: `Registro "${tipo}" no histórico de ${nomeAluno}.`,
      }),
    )
  }

  private async assertCrianca(id: string): Promise<string> {
    const crianca = await prisma.crianca.findUnique({ where: { id }, select: { nome: true } })
    if (!crianca) {
      throw new AppError("Aluno não encontrado.", 404)
    }
    return crianca.nome
  }
}
