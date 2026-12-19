import { Prisma, StatusParticipacao } from "@prisma/client"
import { prisma } from "../lib/prisma"
import { AppError } from "../middlewares/error.middleware"
import { AuthUser } from "../middlewares/auth.middleware"
import { buildPage, parsePagination } from "../lib/pagination"
import { todayDateOnly } from "../lib/datetime"
import { parseStringQuery, validateEnum, validateRequiredId } from "../lib/validators"
import { alteracoesEntre, comAuditoria } from "../lib/auditoria"
import { lerParametros } from "../lib/parametros"
import { calcularIdade } from "../lib/idade"

const STATUS = Object.values(StatusParticipacao)

export interface CreateMatriculaData {
  criancaId: string
  oficinaId: string
}

export interface UpdateMatriculaData {
  status: string
}

export interface MatriculaListQuery {
  criancaId?: unknown
  oficinaId?: unknown
  status?: unknown
  page?: unknown
  limit?: unknown
}

const matriculaSelect = {
  id: true,
  status: true,
  inicioEm: true,
  encerradaEm: true,
  createdAt: true,
  updatedAt: true,
  crianca: { select: { id: true, nome: true, turmaId: true, ativo: true } },
  oficina: { select: { id: true, nome: true, ativa: true } },
  alteradoPor: { select: { id: true, nome: true } },
} satisfies Prisma.MatriculaOficinaSelect

// Regras das parametrizações, conferidas quando a matrícula passa a ficar ATIVA
// (nova, reaberta ou retomada). Sem regra configurada, nada é barrado.
const conferirRegrasMatricula = async (
  crianca: { id: string; nome: string; dataNascimento: Date | null },
  ignorarMatriculaId?: string,
): Promise<void> => {
  const { idadeMinimaMatricula: minima, idadeMaximaMatricula: maxima, maxOficinasPorCrianca } = await lerParametros()

  if ((minima !== null || maxima !== null) && crianca.dataNascimento) {
    const idade = calcularIdade(crianca.dataNascimento)
    if ((minima !== null && idade < minima) || (maxima !== null && idade > maxima)) {
      const faixa =
        minima !== null && maxima !== null
          ? `de ${minima} a ${maxima} anos`
          : minima !== null
            ? `a partir de ${minima} anos`
            : `até ${maxima} anos`
      throw new AppError(`${crianca.nome} tem ${idade} anos, fora da faixa de matrícula (${faixa}).`, 400)
    }
  }

  if (maxOficinasPorCrianca !== null) {
    const ativas = await prisma.matriculaOficina.count({
      where: {
        criancaId: crianca.id,
        status: "ATIVA",
        ...(ignorarMatriculaId ? { id: { not: ignorarMatriculaId } } : {}),
      },
    })
    if (ativas >= maxOficinasPorCrianca) {
      throw new AppError(
        `${crianca.nome} já está em ${ativas} oficina(s) ativa(s), o máximo permitido nas parametrizações.`,
        409,
      )
    }
  }
}

export class MatriculaService {
  public async getAllMatriculas(query: MatriculaListQuery = {}) {
    const { page, limit, skip, take } = parsePagination(query)
    const criancaId = parseStringQuery(query.criancaId, "criancaId", 36)
    const oficinaId = parseStringQuery(query.oficinaId, "oficinaId", 36)
    const status = parseStringQuery(query.status, "status")

    const where: Prisma.MatriculaOficinaWhereInput = {}
    if (criancaId) where.criancaId = criancaId
    if (oficinaId) where.oficinaId = oficinaId
    if (status) where.status = validateEnum(status, STATUS, "status")

    const [data, total] = await Promise.all([
      prisma.matriculaOficina.findMany({
        where,
        select: matriculaSelect,
        orderBy: [{ crianca: { nome: "asc" } }, { oficina: { nome: "asc" } }],
        skip,
        take,
      }),
      prisma.matriculaOficina.count({ where }),
    ])

    return buildPage(data, total, page, limit)
  }

  public async getMatriculaById(id: string) {
    const matricula = await prisma.matriculaOficina.findUnique({ where: { id }, select: matriculaSelect })
    if (!matricula) {
      throw new AppError("Matrícula não encontrada.", 404)
    }
    return matricula
  }

  public async createMatricula(actor: AuthUser, data: CreateMatriculaData) {
    const criancaId = validateRequiredId(data?.criancaId, "criancaId")
    const oficinaId = validateRequiredId(data?.oficinaId, "oficinaId")

    const [crianca, oficina] = await Promise.all([
      prisma.crianca.findUnique({ where: { id: criancaId } }),
      prisma.oficina.findUnique({ where: { id: oficinaId } }),
    ])

    if (!crianca) throw new AppError("Criança não encontrada.", 404)
    if (!crianca.ativo) throw new AppError("A criança está desativada.", 400)
    if (!oficina) throw new AppError("Oficina não encontrada.", 404)
    if (!oficina.ativa) throw new AppError("A oficina está desativada.", 400)

    const existente = await prisma.matriculaOficina.findUnique({
      where: { criancaId_oficinaId: { criancaId, oficinaId } },
    })

    if (existente) {
      if (existente.status === "ATIVA") {
        throw new AppError("A criança já está matriculada nesta oficina.", 400)
      }
      if (existente.status === "PAUSADA") {
        throw new AppError("A matrícula está pausada. Altere o status para ATIVA para retomá-la.", 400)
      }
      await conferirRegrasMatricula(crianca)

      // Matrícula encerrada: reaproveita o registro (a dupla criança+oficina é única).
      return comAuditoria(
        (tx) =>
          tx.matriculaOficina.update({
            where: { id: existente.id },
            data: { status: "ATIVA", inicioEm: todayDateOnly(), encerradaEm: null, alteradoPorId: actor.id },
            select: matriculaSelect,
          }),
        (matricula) => ({
          acao: "EDITAR",
          entidade: "matricula",
          entidadeId: matricula.id,
          descricao: `${crianca.nome} rematriculado(a) em ${oficina.nome}.`,
          alteracoes: { status: { de: existente.status, para: "ATIVA" } },
        }),
      )
    }

    await conferirRegrasMatricula(crianca)
    return comAuditoria(
      (tx) =>
        tx.matriculaOficina.create({
          data: { criancaId, oficinaId, inicioEm: todayDateOnly(), alteradoPorId: actor.id },
          select: matriculaSelect,
        }),
      (matricula) => ({
        acao: "CRIAR",
        entidade: "matricula",
        entidadeId: matricula.id,
        descricao: `${crianca.nome} matriculado(a) em ${oficina.nome}.`,
      }),
    )
  }

  public async updateMatricula(actor: AuthUser, id: string, data: UpdateMatriculaData) {
    const matricula = await prisma.matriculaOficina.findUnique({
      where: { id },
      include: { crianca: true, oficina: true },
    })
    if (!matricula) {
      throw new AppError("Matrícula não encontrada.", 404)
    }

    const status = validateEnum(data?.status, STATUS, "status")
    if (status === matricula.status) {
      throw new AppError("A matrícula já está com este status.", 400)
    }

    const payload: Prisma.MatriculaOficinaUncheckedUpdateInput = {
      status,
      alteradoPorId: actor.id,
      encerradaEm: status === "ENCERRADA" ? todayDateOnly() : null,
    }

    if (status === "ATIVA") {
      if (!matricula.crianca.ativo) throw new AppError("A criança está desativada.", 400)
      if (!matricula.oficina.ativa) {
        throw new AppError(
          `A oficina ${matricula.oficina.nome} está desativada. Reative a oficina em Oficinas (Editar → Ativa) antes de reativar a matrícula.`,
          400,
        )
      }
      await conferirRegrasMatricula(matricula.crianca, matricula.id)
      if (matricula.status === "ENCERRADA") payload.inicioEm = todayDateOnly()
    }

    return comAuditoria(
      (tx) => tx.matriculaOficina.update({ where: { id }, data: payload, select: matriculaSelect }),
      () => ({
        acao: "EDITAR",
        entidade: "matricula",
        entidadeId: id,
        descricao: `Matrícula de ${matricula.crianca.nome} em ${matricula.oficina.nome}.`,
        alteracoes: alteracoesEntre(matricula, payload),
      }),
    )
  }
}
