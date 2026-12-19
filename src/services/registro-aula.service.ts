import { Prisma } from "@prisma/client"
import { prisma } from "../lib/prisma"
import { AppError } from "../middlewares/error.middleware"
import { AuthUser } from "../middlewares/auth.middleware"
import { assertPodeOperarSessao, isCoordenacao } from "../lib/access"
import { parseDateQuery } from "../lib/datetime"
import { buildPage, parsePagination } from "../lib/pagination"
import {
  parseStringQuery,
  validateDateOnly,
  validateNumber,
  validateOptionalText,
  validateRequiredId,
} from "../lib/validators"
import { alteracoesEntre, comAuditoria, dataBr, nomeDaCrianca } from "../lib/auditoria"

export interface CreateRegistroAulaData {
  criancaId: string
  sessaoId?: string | null // professor: obrigatório. Coordenação pode registrar sem sessão.
  oficinaId?: string // só sem sessão
  data?: string // só sem sessão (AAAA-MM-DD)
  nota?: number | null // 0 a 10
  observacao?: string | null
}

export interface UpdateRegistroAulaData {
  nota?: number | null
  observacao?: string | null
}

export interface RegistroAulaListQuery {
  criancaId?: unknown
  oficinaId?: unknown
  sessaoId?: unknown
  professorId?: unknown
  de?: unknown
  ate?: unknown
  page?: unknown
  limit?: unknown
}

const registroSelect = {
  id: true,
  data: true,
  nota: true,
  observacao: true,
  sessaoId: true,
  createdAt: true,
  updatedAt: true,
  crianca: { select: { id: true, nome: true } },
  oficina: { select: { id: true, nome: true } },
  professor: { select: { id: true, nome: true } },
} satisfies Prisma.RegistroAulaSelect

type RegistroComNota = { nota: Prisma.Decimal | null }

// Decimal do Prisma vira number no JSON.
const formatRegistro = <T extends RegistroComNota>(registro: T) => ({
  ...registro,
  nota: registro.nota === null ? null : Number(registro.nota),
})

const parseNota = (value: unknown): number | null =>
  value === undefined || value === null ? null : validateNumber(value, "A nota", 0, 10, 1)

export class RegistroAulaService {
  public async getAllRegistros(actor: AuthUser, query: RegistroAulaListQuery = {}) {
    const { page, limit, skip, take } = parsePagination(query)
    const criancaId = parseStringQuery(query.criancaId, "criancaId", 36)
    const oficinaId = parseStringQuery(query.oficinaId, "oficinaId", 36)
    const sessaoId = parseStringQuery(query.sessaoId, "sessaoId", 36)
    const professorId = parseStringQuery(query.professorId, "professorId", 36)
    const de = parseDateQuery(query.de, "de")
    const ate = parseDateQuery(query.ate, "ate")

    const where: Prisma.RegistroAulaWhereInput = {}
    if (criancaId) where.criancaId = criancaId
    if (oficinaId) where.oficinaId = oficinaId
    if (sessaoId) where.sessaoId = sessaoId
    if (de || ate) where.data = { ...(de ? { gte: de } : {}), ...(ate ? { lte: ate } : {}) }

    // Professor só vê o que ele mesmo registrou.
    if (actor.role === "PROFESSOR") where.professorId = actor.id
    else if (professorId) where.professorId = professorId

    const [data, total] = await Promise.all([
      prisma.registroAula.findMany({
        where,
        select: registroSelect,
        orderBy: [{ data: "desc" }, { createdAt: "desc" }],
        skip,
        take,
      }),
      prisma.registroAula.count({ where }),
    ])

    return buildPage(data.map(formatRegistro), total, page, limit)
  }

  public async getRegistroById(actor: AuthUser, id: string) {
    const registro = await this.getRegistroOrFail(actor, id)
    return formatRegistro(registro)
  }

  public async createRegistro(actor: AuthUser, data: CreateRegistroAulaData) {
    const criancaId = validateRequiredId(data?.criancaId, "criancaId")
    const nota = parseNota(data?.nota)
    const observacao = validateOptionalText(data?.observacao, "A observação")

    if (nota === null && observacao === null) {
      throw new AppError("Informe a nota ou a observação.", 400)
    }

    const sessaoId =
      data?.sessaoId === undefined || data.sessaoId === null ? null : validateRequiredId(data.sessaoId, "sessaoId")

    let oficinaId: string
    let dia: Date

    if (sessaoId) {
      const sessao = await prisma.sessaoOficina.findUnique({ where: { id: sessaoId } })
      if (!sessao) throw new AppError("Sessão não encontrada.", 404)
      await assertPodeOperarSessao(actor, sessaoId)
      if (sessao.status === "CANCELADA") throw new AppError("A sessão está cancelada.", 400)

      const naLista = await prisma.presenca.findUnique({
        where: { criancaId_sessaoId: { criancaId, sessaoId } },
        select: { id: true },
      })
      if (!naLista) {
        throw new AppError("A criança não está na lista desta sessão. Abra a chamada primeiro.", 400)
      }

      if (await prisma.registroAula.findFirst({ where: { criancaId, sessaoId }, select: { id: true } })) {
        throw new AppError("Já existe um registro desta criança nesta sessão. Edite o registro existente.", 409)
      }

      oficinaId = sessao.oficinaId
      dia = sessao.data
    } else {
      if (!isCoordenacao(actor.role)) {
        throw new AppError("Professores registram a aula a partir de uma sessão (informe 'sessaoId').", 403)
      }

      oficinaId = validateRequiredId(data?.oficinaId, "oficinaId")
      dia = validateDateOnly(data?.data, "A data")

      const [crianca, oficina] = await Promise.all([
        prisma.crianca.findUnique({ where: { id: criancaId } }),
        prisma.oficina.findUnique({ where: { id: oficinaId } }),
      ])
      if (!crianca) throw new AppError("Criança não encontrada.", 404)
      if (!oficina) throw new AppError("Oficina não encontrada.", 404)
    }

    const [nomeAluno, oficina] = await Promise.all([
      nomeDaCrianca(criancaId),
      prisma.oficina.findUnique({ where: { id: oficinaId }, select: { nome: true } }),
    ])
    const registro = await comAuditoria(
      (tx) =>
        tx.registroAula.create({
          data: { criancaId, oficinaId, sessaoId, data: dia, nota, observacao, professorId: actor.id },
          select: registroSelect,
        }),
      (criado) => ({
        acao: "CRIAR",
        entidade: "registro_aula",
        entidadeId: criado.id,
        descricao: `Nota ou observação de ${nomeAluno} em ${oficina?.nome ?? "oficina removida"} (${dataBr(dia)}).`,
      }),
    )

    return formatRegistro(registro)
  }

  public async updateRegistro(actor: AuthUser, id: string, data: UpdateRegistroAulaData) {
    const atual = await this.getRegistroOrFail(actor, id)
    const novaNota = data?.nota !== undefined ? parseNota(data.nota) : undefined
    const novaObservacao =
      data?.observacao !== undefined ? validateOptionalText(data.observacao, "A observação") : undefined

    const notaFinal = novaNota !== undefined ? novaNota : atual.nota
    const observacaoFinal = novaObservacao !== undefined ? novaObservacao : atual.observacao
    if (notaFinal === null && observacaoFinal === null) {
      throw new AppError("O registro precisa ter a nota ou a observação.", 400)
    }

    const payload: Prisma.RegistroAulaUncheckedUpdateInput = {}
    if (novaNota !== undefined) payload.nota = novaNota
    if (novaObservacao !== undefined) payload.observacao = novaObservacao

    const registro = await comAuditoria(
      (tx) => tx.registroAula.update({ where: { id }, data: payload, select: registroSelect }),
      () => ({
        acao: "EDITAR",
        entidade: "registro_aula",
        entidadeId: id,
        alteracoes: alteracoesEntre(atual, payload),
      }),
    )
    return formatRegistro(registro)
  }

  public async deleteRegistro(actor: AuthUser, id: string) {
    await this.getRegistroOrFail(actor, id)
    await comAuditoria(
      (tx) => tx.registroAula.delete({ where: { id } }),
      () => ({ acao: "EXCLUIR", entidade: "registro_aula", entidadeId: id }),
    )
    return { message: "Registro removido com sucesso." }
  }

  // Professor só mexe nos próprios registros; coordenação em todos.
  private async getRegistroOrFail(actor: AuthUser, id: string) {
    const registro = await prisma.registroAula.findUnique({
      where: { id },
      select: { ...registroSelect, professor: { select: { id: true, nome: true } } },
    })
    if (!registro) {
      throw new AppError("Registro não encontrado.", 404)
    }
    if (!isCoordenacao(actor.role) && registro.professor?.id !== actor.id) {
      throw new AppError("Você não possui permissão para acessar este registro.", 403)
    }
    return registro
  }
}
