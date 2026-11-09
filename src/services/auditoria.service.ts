import { Prisma } from "@prisma/client"
import { prisma } from "../lib/prisma"
import { ACOES_AUDITORIA, ENTIDADES_AUDITORIA } from "../lib/auditoria"
import { buildPage, parsePagination } from "../lib/pagination"
import { addDays, inicioDoDiaLocal, parseDateQuery } from "../lib/datetime"
import { AppError } from "../middlewares/error.middleware"
import { parseStringQuery, validateEnum } from "../lib/validators"

export interface AuditoriaListQuery {
  page?: unknown
  limit?: unknown
  usuarioId?: unknown
  entidade?: unknown
  entidadeId?: unknown
  acao?: unknown
  de?: unknown
  ate?: unknown
}

const auditoriaSelect = {
  id: true,
  acao: true,
  entidade: true,
  entidadeId: true,
  descricao: true,
  alteracoes: true,
  createdAt: true,
  usuario: { select: { id: true, nome: true } },
} satisfies Prisma.AuditoriaSelect

// Somente leitura: não existe rota para editar ou apagar a auditoria (e o banco também impede).
export class AuditoriaService {
  public async listar(query: AuditoriaListQuery = {}) {
    const { page, limit, skip, take } = parsePagination(query)
    const usuarioId = parseStringQuery(query.usuarioId, "usuarioId", 36)
    const entidadeId = parseStringQuery(query.entidadeId, "entidadeId", 36)
    const entidade = parseStringQuery(query.entidade, "entidade", 40)
    const acao = parseStringQuery(query.acao, "acao", 30)
    const de = parseDateQuery(query.de, "de")
    const ate = parseDateQuery(query.ate, "ate")
    if (de && ate && ate.getTime() < de.getTime()) {
      throw new AppError("A data final não pode ser anterior à data inicial.", 400)
    }

    const where: Prisma.AuditoriaWhereInput = {}
    if (usuarioId) where.usuarioId = usuarioId
    if (entidadeId) where.entidadeId = entidadeId
    if (entidade) where.entidade = validateEnum(entidade, ENTIDADES_AUDITORIA, "entidade")
    if (acao) where.acao = validateEnum(acao, ACOES_AUDITORIA, "acao")
    // Dias no fuso de Fortaleza; `ate` inclui o dia inteiro.
    if (de || ate) {
      where.createdAt = {
        ...(de ? { gte: inicioDoDiaLocal(de) } : {}),
        ...(ate ? { lt: inicioDoDiaLocal(addDays(ate, 1)) } : {}),
      }
    }

    const [data, total] = await Promise.all([
      prisma.auditoria.findMany({ where, select: auditoriaSelect, orderBy: { createdAt: "desc" }, skip, take }),
      prisma.auditoria.count({ where }),
    ])
    return buildPage(data, total, page, limit)
  }
}
