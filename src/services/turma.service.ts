import { prisma } from "../lib/prisma"
import { AppError } from "../middlewares/error.middleware"
import { parseBooleanQuery, validateBoolean, validateText } from "../lib/validators"
import { alteracoesEntre, comAuditoria } from "../lib/auditoria"

export interface CreateTurmaData {
  nome: string
}

export interface UpdateTurmaData {
  nome?: string
  ativa?: boolean
}

const turmaSelect = {
  id: true,
  nome: true,
  ativa: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { criancas: true } },
}

export class TurmaService {
  public async getAllTurmas(query: { ativa?: unknown } = {}) {
    const ativa = parseBooleanQuery(query.ativa, "ativa")
    return prisma.turma.findMany({
      where: ativa === undefined ? undefined : { ativa },
      select: turmaSelect,
      orderBy: { nome: "asc" },
    })
  }

  public async getTurmaById(id: string) {
    const turma = await prisma.turma.findUnique({ where: { id }, select: turmaSelect })
    if (!turma) {
      throw new AppError("Turma não encontrada.", 404)
    }
    return turma
  }

  public async createTurma(data: CreateTurmaData) {
    const nome = validateText(data?.nome, "O nome da turma", 2, 100)

    if (await prisma.turma.findUnique({ where: { nome } })) {
      throw new AppError("Já existe uma turma com este nome.", 400)
    }

    return comAuditoria(
      (tx) => tx.turma.create({ data: { nome }, select: turmaSelect }),
      (turma) => ({ acao: "CRIAR", entidade: "turma", entidadeId: turma.id, descricao: `Turma "${nome}" criada.` }),
    )
  }

  public async updateTurma(id: string, data: UpdateTurmaData) {
    const turmaExists = await prisma.turma.findUnique({ where: { id } })
    if (!turmaExists) {
      throw new AppError("Turma não encontrada.", 404)
    }

    const payload: Record<string, unknown> = {}

    if (data?.nome !== undefined) {
      const nome = validateText(data.nome, "O nome da turma", 2, 100)
      if (nome !== turmaExists.nome) {
        if (await prisma.turma.findUnique({ where: { nome } })) {
          throw new AppError("Já existe uma turma com este nome.", 400)
        }
        payload.nome = nome
      }
    }

    if (data?.ativa !== undefined) {
      payload.ativa = validateBoolean(data.ativa, "ativa")
    }

    return comAuditoria(
      (tx) => tx.turma.update({ where: { id }, data: payload, select: turmaSelect }),
      () => ({ acao: "EDITAR", entidade: "turma", entidadeId: id, alteracoes: alteracoesEntre(turmaExists, payload) }),
    )
  }

  // Turmas guardam histórico (sessões, transferências): desativa em vez de apagar.
  public async deactivateTurma(id: string) {
    const turmaExists = await prisma.turma.findUnique({ where: { id } })
    if (!turmaExists) {
      throw new AppError("Turma não encontrada.", 404)
    }

    await comAuditoria(
      (tx) => tx.turma.update({ where: { id }, data: { ativa: false } }),
      () => ({
        acao: "DESATIVAR",
        entidade: "turma",
        entidadeId: id,
        descricao: `Turma "${turmaExists.nome}" desativada.`,
      }),
    )
    return { message: "Turma desativada com sucesso." }
  }
}
