import { Prisma } from "@prisma/client"
import { prisma } from "../lib/prisma"
import { AppError } from "../middlewares/error.middleware"
import { buildPage, parsePagination } from "../lib/pagination"
import {
  parseStringQuery,
  validateCelular,
  validateOptionalEmail,
  validateOptionalText,
  validateText,
} from "../lib/validators"
import { alteracoesEntre, comAuditoria } from "../lib/auditoria"

export interface CreateResponsavelData {
  nome: string
  celular: string
  email?: string | null
  endereco?: string | null
}

export interface UpdateResponsavelData {
  nome?: string
  celular?: string
  email?: string | null
  endereco?: string | null
}

export const responsavelSelect = {
  id: true,
  nome: true,
  celular: true,
  email: true,
  endereco: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ResponsavelSelect

export class ResponsavelService {
  public async getAllResponsaveis(query: { q?: unknown; page?: unknown; limit?: unknown } = {}) {
    const { page, limit, skip, take } = parsePagination(query)
    const q = parseStringQuery(query.q, "q")

    const where: Prisma.ResponsavelWhereInput = {}
    if (q) where.nome = { contains: q, mode: "insensitive" }

    const [items, total] = await prisma.$transaction([
      prisma.responsavel.findMany({ where, select: responsavelSelect, orderBy: { nome: "asc" }, skip, take }),
      prisma.responsavel.count({ where }),
    ])

    return buildPage(items, total, page, limit)
  }

  public async getResponsavelById(id: string) {
    const responsavel = await prisma.responsavel.findUnique({
      where: { id },
      select: {
        ...responsavelSelect,
        criancas: {
          select: {
            id: true,
            parentesco: true,
            principal: true,
            crianca: { select: { id: true, nome: true, ativo: true } },
          },
        },
      },
    })
    if (!responsavel) {
      throw new AppError("Responsável não encontrado.", 404)
    }
    return responsavel
  }

  public async createResponsavel(data: CreateResponsavelData) {
    const nome = validateText(data?.nome, "O nome", 2, 150)
    const celular = validateCelular(data?.celular)
    const email = validateOptionalEmail(data?.email)
    const endereco = validateOptionalText(data?.endereco, "O endereço", 255)

    return comAuditoria(
      (tx) => tx.responsavel.create({ data: { nome, celular, email, endereco }, select: responsavelSelect }),
      (responsavel) => ({
        acao: "CRIAR",
        entidade: "responsavel",
        entidadeId: responsavel.id,
        descricao: `Responsável "${nome}" cadastrado.`,
      }),
    )
  }

  public async updateResponsavel(id: string, data: UpdateResponsavelData) {
    const responsavelExists = await prisma.responsavel.findUnique({ where: { id } })
    if (!responsavelExists) {
      throw new AppError("Responsável não encontrado.", 404)
    }

    const payload: Prisma.ResponsavelUpdateInput = {}

    if (data?.nome !== undefined) payload.nome = validateText(data.nome, "O nome", 2, 150)
    if (data?.celular !== undefined) payload.celular = validateCelular(data.celular)
    if (data?.email !== undefined) payload.email = validateOptionalEmail(data.email)
    if (data?.endereco !== undefined) payload.endereco = validateOptionalText(data.endereco, "O endereço", 255)

    return comAuditoria(
      (tx) => tx.responsavel.update({ where: { id }, data: payload, select: responsavelSelect }),
      () => ({
        acao: "EDITAR",
        entidade: "responsavel",
        entidadeId: id,
        alteracoes: alteracoesEntre(responsavelExists, payload),
      }),
    )
  }

  // Responsável não tem campo "ativo": só pode ser apagado se não estiver vinculado a ninguém.
  public async deleteResponsavel(id: string) {
    const responsavelExists = await prisma.responsavel.findUnique({ where: { id } })
    if (!responsavelExists) {
      throw new AppError("Responsável não encontrado.", 404)
    }

    const vinculos = await prisma.criancaResponsavel.count({ where: { responsavelId: id } })
    if (vinculos > 0) {
      throw new AppError("Este responsável ainda está vinculado a crianças. Remova os vínculos antes de excluir.", 400)
    }

    await comAuditoria(
      (tx) => tx.responsavel.delete({ where: { id } }),
      () => ({
        acao: "EXCLUIR",
        entidade: "responsavel",
        entidadeId: id,
        descricao: `Responsável "${responsavelExists.nome}" excluído.`,
      }),
    )
    return { message: "Responsável excluído com sucesso." }
  }
}
