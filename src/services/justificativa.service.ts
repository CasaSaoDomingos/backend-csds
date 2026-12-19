import { Prisma, StatusJustificativa } from "@prisma/client"
import { prisma } from "../lib/prisma"
import { AppError } from "../middlewares/error.middleware"
import { AuthUser } from "../middlewares/auth.middleware"
import { assertPodeOperarSessao, isCoordenacao } from "../lib/access"
import { parseDateQuery } from "../lib/datetime"
import { buildPage, parsePagination } from "../lib/pagination"
import { parseStringQuery, validateEnum, validateText } from "../lib/validators"
import { comAuditoria, rotuloDaAula, selectRotuloDaAula } from "../lib/auditoria"

const STATUS_JUSTIFICATIVA = Object.values(StatusJustificativa)
const STATUS_AVALIACAO = ["APROVADA", "REJEITADA"] as const

export interface JustificarFaltaData {
  motivo: string
}

export interface AvaliarJustificativaData {
  status: string
}

export interface JustificativaListQuery {
  status?: unknown
  criancaId?: unknown
  turmaId?: unknown
  de?: unknown
  ate?: unknown
  page?: unknown
  limit?: unknown
}

const justificativaSelect = {
  id: true,
  motivo: true,
  status: true,
  avaliadaEm: true,
  createdAt: true,
  updatedAt: true,
  registradaPor: { select: { id: true, nome: true } },
  avaliadaPor: { select: { id: true, nome: true } },
  presenca: {
    select: {
      id: true,
      status: true,
      crianca: { select: { id: true, nome: true } },
      sessao: {
        select: {
          id: true,
          data: true,
          oficina: { select: { id: true, nome: true } },
          turma: { select: { id: true, nome: true } },
        },
      },
    },
  },
} satisfies Prisma.JustificativaSelect

export class JustificativaService {
  public async getAllJustificativas(query: JustificativaListQuery = {}) {
    const { page, limit, skip, take } = parsePagination(query)
    const status = parseStringQuery(query.status, "status")
    const criancaId = parseStringQuery(query.criancaId, "criancaId", 36)
    const turmaId = parseStringQuery(query.turmaId, "turmaId", 36)
    const de = parseDateQuery(query.de, "de")
    const ate = parseDateQuery(query.ate, "ate")

    const where: Prisma.JustificativaWhereInput = {}
    if (status) where.status = validateEnum(status, STATUS_JUSTIFICATIVA, "status")

    const presenca: Prisma.PresencaWhereInput = {}
    if (criancaId) presenca.criancaId = criancaId
    if (turmaId || de || ate) {
      presenca.sessao = {
        ...(turmaId ? { turmaId } : {}),
        ...(de || ate ? { data: { ...(de ? { gte: de } : {}), ...(ate ? { lte: ate } : {}) } } : {}),
      }
    }
    if (Object.keys(presenca).length > 0) where.presenca = presenca

    const [data, total] = await Promise.all([
      prisma.justificativa.findMany({
        where,
        select: justificativaSelect,
        orderBy: { createdAt: "desc" },
        skip,
        take,
      }),
      prisma.justificativa.count({ where }),
    ])

    return buildPage(data, total, page, limit)
  }

  // Professor da sessão (ou coordenação) justifica uma falta. Reenviar substitui o motivo
  // e volta a justificativa para PENDENTE; depois de avaliada, só a coordenação pode alterar.
  public async justificarFalta(actor: AuthUser, presencaId: string, data: JustificarFaltaData) {
    const presenca = await prisma.presenca.findUnique({
      where: { id: presencaId },
      select: {
        id: true,
        status: true,
        sessaoId: true,
        justificativa: { select: { id: true, status: true } },
        crianca: { select: { nome: true } },
        sessao: { select: selectRotuloDaAula },
      },
    })
    if (!presenca) {
      throw new AppError("Presença não encontrada.", 404)
    }

    await assertPodeOperarSessao(actor, presenca.sessaoId)

    if (presenca.status !== "FALTOU") {
      throw new AppError("Só é possível justificar uma falta.", 400)
    }

    const motivo = validateText(data?.motivo, "O motivo", 3, 1000)

    if (presenca.justificativa) {
      if (presenca.justificativa.status !== "PENDENTE" && !isCoordenacao(actor.role)) {
        throw new AppError("A justificativa já foi avaliada pela coordenação.", 400)
      }

      const justificativaId = presenca.justificativa.id
      return comAuditoria(
        (tx) =>
          tx.justificativa.update({
            where: { id: justificativaId },
            data: { motivo, status: "PENDENTE", registradaPorId: actor.id, avaliadaPorId: null, avaliadaEm: null },
            select: justificativaSelect,
          }),
        () => ({
          acao: "EDITAR",
          entidade: "justificativa",
          entidadeId: justificativaId,
          descricao:
            `Motivo da falta de ${presenca.crianca.nome} reenviado; ` +
            "a justificativa voltou a aguardar a avaliação da coordenação.",
        }),
      )
    }

    return comAuditoria(
      (tx) =>
        tx.justificativa.create({
          data: { presencaId, motivo, registradaPorId: actor.id },
          select: justificativaSelect,
        }),
      (justificativa) => ({
        acao: "CRIAR",
        entidade: "justificativa",
        entidadeId: justificativa.id,
        descricao: `Falta de ${presenca.crianca.nome} justificada (${rotuloDaAula(presenca.sessao)}).`,
      }),
    )
  }

  public async avaliarJustificativa(actor: AuthUser, id: string, data: AvaliarJustificativaData) {
    const existe = await prisma.justificativa.findUnique({ where: { id } })
    if (!existe) {
      throw new AppError("Justificativa não encontrada.", 404)
    }

    const status = validateEnum(data?.status, STATUS_AVALIACAO, "status")

    return comAuditoria(
      (tx) =>
        tx.justificativa.update({
          where: { id },
          data: { status, avaliadaPorId: actor.id, avaliadaEm: new Date() },
          select: justificativaSelect,
        }),
      () => ({
        acao: "AVALIAR",
        entidade: "justificativa",
        entidadeId: id,
        alteracoes: { status: { de: existe.status, para: status } },
      }),
    )
  }
}
