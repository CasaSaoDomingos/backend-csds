import { randomUUID } from "crypto"
import { Prisma, StatusSessao } from "@prisma/client"
import { prisma } from "../lib/prisma"
import { AppError } from "../middlewares/error.middleware"
import { AuthUser } from "../middlewares/auth.middleware"
import { assertPodeOperarSessao } from "../lib/access"
import {
  assertOficinaAtiva,
  assertProfessoresLivres,
  assertProfessoresValidos,
  assertTurmaAtiva,
} from "../lib/calendario"
import { addDays, assertIntervaloHoras, diffInDays, parseDateRange, toDateString, validateHora } from "../lib/datetime"
import {
  parseStringQuery,
  validateDateOnly,
  validateEnum,
  validateIdList,
  validateOptionalText,
  validateRequiredId,
} from "../lib/validators"

const STATUS_SESSAO = Object.values(StatusSessao)
const MAX_DIAS_GERACAO = 366

export interface CreateSessaoData {
  oficinaId: string
  turmaId: string
  data: string
  horaInicio: string
  horaFim: string
  professorIds?: string[]
  observacao?: string | null
}

export interface UpdateSessaoData {
  oficinaId?: string
  turmaId?: string
  data?: string
  horaInicio?: string
  horaFim?: string
  status?: string
  observacao?: string | null
}

export interface SetProfessoresData {
  professorIds: string[]
}

export interface GerarSessoesData {
  de: string
  ate: string
  turmaId?: string | null
  oficinaId?: string | null
  horarioIds?: string[]
}

export interface SessaoListQuery {
  de?: unknown
  ate?: unknown
  turmaId?: unknown
  oficinaId?: unknown
  professorId?: unknown
  status?: unknown
}

export const sessaoSelect = {
  id: true,
  data: true,
  horaInicio: true,
  horaFim: true,
  status: true,
  observacao: true,
  horarioRecorrenteId: true,
  createdAt: true,
  updatedAt: true,
  oficina: { select: { id: true, nome: true } },
  turma: { select: { id: true, nome: true } },
  professores: { select: { professor: { select: { id: true, nome: true } } } },
  _count: { select: { presencas: true } },
} satisfies Prisma.SessaoOficinaSelect

type SessaoComProfessores = { professores: { professor: { id: string; nome: string } }[] }

// Achata professores: [{ professor: {...} }] -> [{...}]
export const formatSessao = <T extends SessaoComProfessores>(sessao: T) => ({
  ...sessao,
  professores: sessao.professores.map((item) => item.professor),
})

// Apaga sessões futuras ainda AGENDADAS e sem chamada registrada (presenças só PENDENTES).
// Usado quando o modelo semanal muda ou um dia vira não letivo: nunca mexe em aula que já aconteceu.
export const removerSessoesFuturas = async (
  tx: Prisma.TransactionClient,
  where: Prisma.SessaoOficinaWhereInput,
): Promise<number> => {
  const sessoes = await tx.sessaoOficina.findMany({
    where: { ...where, status: "AGENDADA", presencas: { none: { status: { not: "PENDENTE" } } } },
    select: { id: true },
  })

  const ids = sessoes.map((sessao) => sessao.id)
  if (ids.length === 0) return 0

  await tx.presenca.deleteMany({ where: { sessaoId: { in: ids } } })
  await tx.sessaoOficina.deleteMany({ where: { id: { in: ids } } })
  return ids.length
}

const getSessaoOrFail = async (id: string) => {
  const sessao = await prisma.sessaoOficina.findUnique({
    where: { id },
    include: { professores: { select: { professorId: true } }, _count: { select: { presencas: true } } },
  })
  if (!sessao) {
    throw new AppError("Sessão não encontrada.", 404)
  }
  return sessao
}

export class SessaoService {
  public async getAllSessoes(actor: AuthUser, query: SessaoListQuery = {}) {
    const { de, ate } = parseDateRange(query, 400)
    const turmaId = parseStringQuery(query.turmaId, "turmaId", 36)
    const oficinaId = parseStringQuery(query.oficinaId, "oficinaId", 36)
    const professorId = parseStringQuery(query.professorId, "professorId", 36)
    const status = parseStringQuery(query.status, "status")

    const where: Prisma.SessaoOficinaWhereInput = { data: { gte: de, lte: ate } }
    if (turmaId) where.turmaId = turmaId
    if (oficinaId) where.oficinaId = oficinaId
    if (status) where.status = validateEnum(status, STATUS_SESSAO, "status")

    // Professor só enxerga as próprias sessões.
    if (actor.role === "PROFESSOR") {
      where.professores = { some: { professorId: actor.id } }
    } else if (professorId) {
      where.professores = { some: { professorId } }
    }

    const sessoes = await prisma.sessaoOficina.findMany({
      where,
      select: sessaoSelect,
      orderBy: [{ data: "asc" }, { horaInicio: "asc" }],
      take: 2000,
    })

    return sessoes.map(formatSessao)
  }

  public async getSessaoById(actor: AuthUser, id: string) {
    const sessao = await prisma.sessaoOficina.findUnique({ where: { id }, select: sessaoSelect })
    if (!sessao) {
      throw new AppError("Sessão não encontrada.", 404)
    }
    await assertPodeOperarSessao(actor, id)
    return formatSessao(sessao)
  }

  // Sessão avulsa (fora do modelo semanal): reposição, evento, aula extra.
  public async createSessao(actor: AuthUser, data: CreateSessaoData) {
    const oficinaId = validateRequiredId(data?.oficinaId, "oficinaId")
    const turmaId = validateRequiredId(data?.turmaId, "turmaId")
    const dia = validateDateOnly(data?.data, "A data")
    const horaInicio = validateHora(data?.horaInicio, "O horário inicial")
    const horaFim = validateHora(data?.horaFim, "O horário final")
    assertIntervaloHoras(horaInicio, horaFim)
    const observacao = validateOptionalText(data?.observacao, "A observação", 500)
    const professorIds = data?.professorIds === undefined ? [] : validateIdList(data.professorIds, "professorIds")

    await assertOficinaAtiva(oficinaId)
    await assertTurmaAtiva(turmaId)
    await assertProfessoresValidos(professorIds)
    await assertProfessoresLivres(professorIds, dia, horaInicio, horaFim)

    const sessao = await prisma.sessaoOficina.create({
      data: {
        oficinaId,
        turmaId,
        data: dia,
        horaInicio,
        horaFim,
        observacao,
        criadaPorId: actor.id,
        professores: { create: professorIds.map((professorId) => ({ professorId })) },
      },
      select: sessaoSelect,
    })

    return formatSessao(sessao)
  }

  // Gera as sessões do período a partir dos horários recorrentes, pulando dias não letivos.
  // Idempotente: sessões que já existem (mesmo horário + data) são ignoradas.
  public async gerarSessoes(actor: AuthUser, data: GerarSessoesData) {
    const de = validateDateOnly(data?.de, "A data inicial")
    const ate = validateDateOnly(data?.ate, "A data final")
    if (ate.getTime() < de.getTime()) {
      throw new AppError("A data final não pode ser anterior à data inicial.", 400)
    }
    if (diffInDays(de, ate) + 1 > MAX_DIAS_GERACAO) {
      throw new AppError(`O período máximo para geração é de ${MAX_DIAS_GERACAO} dias.`, 400)
    }

    const turmaId =
      data?.turmaId === undefined || data.turmaId === null ? undefined : validateRequiredId(data.turmaId, "turmaId")
    const oficinaId =
      data?.oficinaId === undefined || data.oficinaId === null
        ? undefined
        : validateRequiredId(data.oficinaId, "oficinaId")
    const horarioIds = data?.horarioIds === undefined ? undefined : validateIdList(data.horarioIds, "horarioIds", 100)

    const horarios = await prisma.horarioRecorrente.findMany({
      where: {
        ativo: true,
        vigenteDe: { lte: ate },
        OR: [{ vigenteAte: null }, { vigenteAte: { gte: de } }],
        oficina: { ativa: true },
        turma: { ativa: true },
        ...(turmaId ? { turmaId } : {}),
        ...(oficinaId ? { oficinaId } : {}),
        ...(horarioIds ? { id: { in: horarioIds } } : {}),
      },
      select: {
        id: true,
        diaSemana: true,
        horaInicio: true,
        horaFim: true,
        vigenteDe: true,
        vigenteAte: true,
        oficinaId: true,
        turmaId: true,
        professores: { select: { professorId: true } },
      },
    })

    if (horarios.length === 0) {
      return { message: "Nenhum horário recorrente ativo encontrado para o período.", criadas: 0, jaExistentes: 0 }
    }

    const naoLetivos = await prisma.diaNaoLetivo.findMany({
      where: { data: { gte: de, lte: ate } },
      select: { data: true, turmaId: true },
    })
    const bloqueios = new Set(naoLetivos.map((dia) => `${toDateString(dia.data)}|${dia.turmaId ?? "*"}`))

    const novas: {
      id: string
      horarioId: string
      data: Date
      horaInicio: string
      horaFim: string
      oficinaId: string
      turmaId: string
      professorIds: string[]
    }[] = []

    for (let dia = de; dia.getTime() <= ate.getTime(); dia = addDays(dia, 1)) {
      const dataTexto = toDateString(dia)
      const diaSemana = dia.getUTCDay()

      for (const horario of horarios) {
        if (horario.diaSemana !== diaSemana) continue
        if (dia.getTime() < horario.vigenteDe.getTime()) continue
        if (horario.vigenteAte && dia.getTime() > horario.vigenteAte.getTime()) continue
        if (bloqueios.has(`${dataTexto}|*`) || bloqueios.has(`${dataTexto}|${horario.turmaId}`)) continue

        novas.push({
          id: randomUUID(),
          horarioId: horario.id,
          data: dia,
          horaInicio: horario.horaInicio,
          horaFim: horario.horaFim,
          oficinaId: horario.oficinaId,
          turmaId: horario.turmaId,
          professorIds: horario.professores.map((item) => item.professorId),
        })
      }
    }

    if (novas.length === 0) {
      return { message: "Nenhuma sessão a gerar no período.", criadas: 0, jaExistentes: 0 }
    }

    const criadas = await prisma.$transaction(
      async (tx) => {
        await tx.sessaoOficina.createMany({
          data: novas.map((nova) => ({
            id: nova.id,
            data: nova.data,
            horaInicio: nova.horaInicio,
            horaFim: nova.horaFim,
            oficinaId: nova.oficinaId,
            turmaId: nova.turmaId,
            horarioRecorrenteId: nova.horarioId,
            criadaPorId: actor.id,
          })),
          skipDuplicates: true,
        })

        // As duplicadas foram ignoradas pelo banco: só as que existem com o id gerado são novas.
        const existentes = await tx.sessaoOficina.findMany({
          where: { id: { in: novas.map((nova) => nova.id) } },
          select: { id: true },
        })
        const idsCriados = new Set(existentes.map((sessao) => sessao.id))

        const vinculos = novas
          .filter((nova) => idsCriados.has(nova.id))
          .flatMap((nova) => nova.professorIds.map((professorId) => ({ sessaoId: nova.id, professorId })))

        if (vinculos.length > 0) {
          await tx.sessaoProfessor.createMany({ data: vinculos })
        }

        return idsCriados.size
      },
      { timeout: 30000 },
    )

    return {
      message: `${criadas} sessão(ões) gerada(s).`,
      criadas,
      jaExistentes: novas.length - criadas,
      diasNaoLetivosNoPeriodo: naoLetivos.length,
    }
  }

  public async updateSessao(id: string, data: UpdateSessaoData) {
    const sessao = await getSessaoOrFail(id)
    const payload: Prisma.SessaoOficinaUncheckedUpdateInput = {}

    const novaData = data?.data !== undefined ? validateDateOnly(data.data, "A data") : sessao.data
    const horaInicio =
      data?.horaInicio !== undefined ? validateHora(data.horaInicio, "O horário inicial") : sessao.horaInicio
    const horaFim = data?.horaFim !== undefined ? validateHora(data.horaFim, "O horário final") : sessao.horaFim
    assertIntervaloHoras(horaInicio, horaFim)

    const status = data?.status !== undefined ? validateEnum(data.status, STATUS_SESSAO, "status") : sessao.status

    payload.data = novaData
    payload.horaInicio = horaInicio
    payload.horaFim = horaFim
    payload.status = status

    if (data?.observacao !== undefined) {
      payload.observacao = validateOptionalText(data.observacao, "A observação", 500)
    }

    const oficinaId = data?.oficinaId !== undefined ? validateRequiredId(data.oficinaId, "oficinaId") : sessao.oficinaId
    const turmaId = data?.turmaId !== undefined ? validateRequiredId(data.turmaId, "turmaId") : sessao.turmaId
    const trocouTurmaOuOficina = oficinaId !== sessao.oficinaId || turmaId !== sessao.turmaId

    if (trocouTurmaOuOficina) {
      if (oficinaId !== sessao.oficinaId) await assertOficinaAtiva(oficinaId)
      if (turmaId !== sessao.turmaId) await assertTurmaAtiva(turmaId)

      const jaRegistradas = await prisma.presenca.count({ where: { sessaoId: id, status: { not: "PENDENTE" } } })
      if (jaRegistradas > 0) {
        throw new AppError(
          "Já existem presenças registradas. Cancele esta sessão e crie outra para a nova turma/oficina.",
          400,
        )
      }
      payload.oficinaId = oficinaId
      payload.turmaId = turmaId
    }

    // Mudou data/horário e a sessão segue ativa: confere se os professores continuam livres.
    const mudouQuando =
      novaData.getTime() !== sessao.data.getTime() ||
      horaInicio !== sessao.horaInicio ||
      horaFim !== sessao.horaFim ||
      (sessao.status === "CANCELADA" && status !== "CANCELADA")

    if (mudouQuando && status !== "CANCELADA") {
      await assertProfessoresLivres(
        sessao.professores.map((item) => item.professorId),
        novaData,
        horaInicio,
        horaFim,
        id,
      )
    }

    const atualizada = await prisma.$transaction(async (tx) => {
      // A lista de presença é montada de novo ao abrir a chamada da nova turma/oficina.
      if (trocouTurmaOuOficina) {
        await tx.presenca.deleteMany({ where: { sessaoId: id, status: "PENDENTE" } })
      }
      return tx.sessaoOficina.update({ where: { id }, data: payload, select: sessaoSelect })
    })

    return formatSessao(atualizada)
  }

  // Troca a equipe da sessão (ex.: professor substituto). Substitui a lista inteira.
  public async setProfessores(id: string, data: SetProfessoresData) {
    const sessao = await getSessaoOrFail(id)
    const professorIds = validateIdList(data?.professorIds, "professorIds")

    await assertProfessoresValidos(professorIds)
    if (sessao.status !== "CANCELADA") {
      await assertProfessoresLivres(professorIds, sessao.data, sessao.horaInicio, sessao.horaFim, id)
    }

    const atualizada = await prisma.$transaction(async (tx) => {
      await tx.sessaoProfessor.deleteMany({ where: { sessaoId: id } })
      if (professorIds.length > 0) {
        await tx.sessaoProfessor.createMany({
          data: professorIds.map((professorId) => ({ sessaoId: id, professorId })),
        })
      }
      return tx.sessaoOficina.findUniqueOrThrow({ where: { id }, select: sessaoSelect })
    })

    return formatSessao(atualizada)
  }

  // Sem presenças: apaga de vez. Com presenças: só cancela, para preservar o histórico.
  public async deleteSessao(id: string) {
    const sessao = await getSessaoOrFail(id)

    if (sessao._count.presencas === 0) {
      await prisma.sessaoOficina.delete({ where: { id } })
      return { message: "Sessão removida com sucesso." }
    }

    await prisma.sessaoOficina.update({ where: { id }, data: { status: "CANCELADA" } })
    return { message: "A sessão já tem lista de presença e foi cancelada (o histórico foi preservado)." }
  }
}
