import { prisma } from "../lib/prisma"
import { lerParametros } from "../lib/parametros"
import { AppError } from "../middlewares/error.middleware"
import { todayDateOnly } from "../lib/datetime"
import {
  parseBooleanQuery,
  slugify,
  validateBoolean,
  validateOptionalShortText,
  validateOptionalText,
  validateText,
} from "../lib/validators"
import { alteracoesEntre, comAuditoria } from "../lib/auditoria"

export interface CreateOficinaData {
  nome: string
  descricao?: string | null
  local?: string | null
  categoria?: string | null
}

export interface UpdateOficinaData {
  nome?: string
  descricao?: string | null
  local?: string | null
  categoria?: string | null
  ativa?: boolean
}

const oficinaSelect = {
  id: true,
  nome: true,
  slug: true,
  descricao: true,
  local: true,
  categoria: true,
  ativa: true,
  createdAt: true,
  updatedAt: true,
}

// Categoria opcional, sempre uma das cadastradas nas parametrizações do sistema.
const validarCategoria = async (valor: unknown): Promise<string | null> => {
  if (valor === undefined || valor === null || valor === "") return null
  if (typeof valor !== "string") throw new AppError("A categoria deve ser um texto.", 400)
  const { categoriasOficina } = await lerParametros()
  const categoria = categoriasOficina.find(
    (c) => c.toLocaleLowerCase("pt-BR") === valor.trim().toLocaleLowerCase("pt-BR"),
  )
  if (!categoria) {
    throw new AppError(
      categoriasOficina.length === 0
        ? "Nenhuma categoria de oficina foi cadastrada nas parametrizações."
        : `Categoria inválida. Use uma destas: ${categoriasOficina.join(", ")}.`,
      400,
    )
  }
  return categoria
}

export class OficinaService {
  public async getAllOficinas(query: { ativa?: unknown } = {}) {
    const ativa = parseBooleanQuery(query.ativa, "ativa")
    return prisma.oficina.findMany({
      where: ativa === undefined ? undefined : { ativa },
      select: oficinaSelect,
      orderBy: { nome: "asc" },
    })
  }

  // Detalhe: os professores saem dos horários recorrentes vigentes (não há outra tabela de
  // vínculo, para não haver duas fontes de verdade) e as matrículas vêm contadas por status.
  public async getOficinaById(id: string) {
    const oficina = await prisma.oficina.findUnique({ where: { id }, select: oficinaSelect })
    if (!oficina) {
      throw new AppError("Oficina não encontrada.", 404)
    }

    const hoje = todayDateOnly()
    const [professores, porStatus] = await Promise.all([
      prisma.usuario.findMany({
        where: {
          ativo: true,
          horariosProfessor: {
            some: {
              horario: { oficinaId: id, ativo: true, OR: [{ vigenteAte: null }, { vigenteAte: { gte: hoje } }] },
            },
          },
        },
        select: { id: true, nome: true },
        orderBy: { nome: "asc" },
      }),
      prisma.matriculaOficina.groupBy({ by: ["status"], where: { oficinaId: id }, _count: { _all: true } }),
    ])

    const matriculas = { ATIVA: 0, PAUSADA: 0, ENCERRADA: 0 }
    for (const grupo of porStatus) matriculas[grupo.status] = grupo._count._all

    return { ...oficina, professores, matriculas }
  }

  public async createOficina(data: CreateOficinaData) {
    const nome = validateText(data?.nome, "O nome da oficina", 2, 100)
    const descricao = validateOptionalText(data?.descricao, "A descrição")
    const local = validateOptionalShortText(data?.local, "O local", 150)
    const categoria = await validarCategoria(data?.categoria)
    const slug = slugify(nome)

    if (!slug) {
      throw new AppError("O nome da oficina deve conter letras ou números.", 400)
    }

    if (await prisma.oficina.findFirst({ where: { OR: [{ nome }, { slug }] } })) {
      throw new AppError("Já existe uma oficina com este nome.", 400)
    }

    return comAuditoria(
      (tx) => tx.oficina.create({ data: { nome, slug, descricao, local, categoria }, select: oficinaSelect }),
      (oficina) => ({
        acao: "CRIAR",
        entidade: "oficina",
        entidadeId: oficina.id,
        descricao: `Oficina "${nome}" criada.`,
      }),
    )
  }

  // O slug é identificador estável: não muda quando a oficina é renomeada.
  public async updateOficina(id: string, data: UpdateOficinaData) {
    const oficinaExists = await prisma.oficina.findUnique({ where: { id } })
    if (!oficinaExists) {
      throw new AppError("Oficina não encontrada.", 404)
    }

    const payload: Record<string, unknown> = {}

    if (data?.nome !== undefined) {
      const nome = validateText(data.nome, "O nome da oficina", 2, 100)
      if (nome !== oficinaExists.nome) {
        if (await prisma.oficina.findUnique({ where: { nome } })) {
          throw new AppError("Já existe uma oficina com este nome.", 400)
        }
        payload.nome = nome
      }
    }

    if (data?.descricao !== undefined) {
      payload.descricao = validateOptionalText(data.descricao, "A descrição")
    }

    if (data?.local !== undefined) {
      payload.local = validateOptionalShortText(data.local, "O local", 150)
    }

    if (data?.categoria !== undefined) {
      payload.categoria = await validarCategoria(data.categoria)
    }

    if (data?.ativa !== undefined) {
      payload.ativa = validateBoolean(data.ativa, "ativa")
    }

    return comAuditoria(
      (tx) => tx.oficina.update({ where: { id }, data: payload, select: oficinaSelect }),
      () => ({
        acao: "EDITAR",
        entidade: "oficina",
        entidadeId: id,
        alteracoes: alteracoesEntre(oficinaExists, payload),
      }),
    )
  }

  // O schema pede ativa = false para "remover" (preserva matrículas e histórico).
  public async deactivateOficina(id: string) {
    const oficinaExists = await prisma.oficina.findUnique({ where: { id } })
    if (!oficinaExists) {
      throw new AppError("Oficina não encontrada.", 404)
    }

    await comAuditoria(
      (tx) => tx.oficina.update({ where: { id }, data: { ativa: false } }),
      () => ({
        acao: "DESATIVAR",
        entidade: "oficina",
        entidadeId: id,
        descricao: `Oficina "${oficinaExists.nome}" desativada.`,
      }),
    )
    return { message: "Oficina desativada com sucesso." }
  }
}
