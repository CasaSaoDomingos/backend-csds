import { Prisma } from "@prisma/client"
import { prisma } from "../lib/prisma"
import { AppError } from "../middlewares/error.middleware"
import {
  assertOficinaAtiva,
  assertProfessoresLivresNoHorario,
  assertProfessoresValidos,
  assertTurmaAtiva,
} from "../lib/calendario"
import {
  assertIntervaloHoras,
  parseDiaSemanaQuery,
  todayDateOnly,
  validateDiaSemana,
  validateHora,
} from "../lib/datetime"
import {
  parseBooleanQuery,
  parseStringQuery,
  validateBoolean,
  validateDateOnly,
  validateIdList,
  validateRequiredId,
} from "../lib/validators"
import { removerSessoesFuturas } from "./sessao.service"
import { alteracoesEntre, comAuditoria, registrarAuditoria } from "../lib/auditoria"

export interface CreateHorarioData {
  oficinaId: string
  turmaId: string
  diaSemana: number
  horaInicio: string
  horaFim: string
  vigenteDe?: string
  vigenteAte?: string | null
  professorIds?: string[]
}

export interface UpdateHorarioData {
  oficinaId?: string
  turmaId?: string
  diaSemana?: number
  horaInicio?: string
  horaFim?: string
  vigenteDe?: string
  vigenteAte?: string | null
  ativo?: boolean
}

export interface SetHorarioProfessoresData {
  professorIds: string[]
}

export interface HorarioListQuery {
  turmaId?: unknown
  oficinaId?: unknown
  professorId?: unknown
  diaSemana?: unknown
  ativo?: unknown
}

const horarioSelect = {
  id: true,
  diaSemana: true,
  horaInicio: true,
  horaFim: true,
  vigenteDe: true,
  vigenteAte: true,
  ativo: true,
  createdAt: true,
  updatedAt: true,
  oficina: { select: { id: true, nome: true } },
  turma: { select: { id: true, nome: true } },
  professores: { select: { professor: { select: { id: true, nome: true } } } },
} satisfies Prisma.HorarioRecorrenteSelect

type HorarioComProfessores = { professores: { professor: { id: string; nome: string } }[] }

const formatHorario = <T extends HorarioComProfessores>(horario: T) => ({
  ...horario,
  professores: horario.professores.map((item) => item.professor),
})

const getHorarioOrFail = async (id: string) => {
  const horario = await prisma.horarioRecorrente.findUnique({
    where: { id },
    include: { professores: { select: { professorId: true } } },
  })
  if (!horario) {
    throw new AppError("Horário não encontrado.", 404)
  }
  return horario
}

// Datas de vigência: 'de' obrigatório (padrão = hoje) e 'ate' opcional (sem fim).
const parseVigencia = (de: unknown, ate: unknown, fallbackDe: Date) => {
  const vigenteDe = de === undefined ? fallbackDe : validateDateOnly(de, "O início da vigência")
  const vigenteAte = ate === undefined || ate === null ? null : validateDateOnly(ate, "O fim da vigência")
  if (vigenteAte && vigenteAte.getTime() < vigenteDe.getTime()) {
    throw new AppError("O fim da vigência não pode ser anterior ao início.", 400)
  }
  return { vigenteDe, vigenteAte }
}

export class HorarioService {
  public async getAllHorarios(query: HorarioListQuery = {}) {
    const turmaId = parseStringQuery(query.turmaId, "turmaId", 36)
    const oficinaId = parseStringQuery(query.oficinaId, "oficinaId", 36)
    const professorId = parseStringQuery(query.professorId, "professorId", 36)
    const diaSemana = parseDiaSemanaQuery(query.diaSemana)
    const ativo = parseBooleanQuery(query.ativo, "ativo")

    const where: Prisma.HorarioRecorrenteWhereInput = {}
    if (turmaId) where.turmaId = turmaId
    if (oficinaId) where.oficinaId = oficinaId
    if (professorId) where.professores = { some: { professorId } }
    if (diaSemana !== undefined) where.diaSemana = diaSemana
    if (ativo !== undefined) where.ativo = ativo

    const horarios = await prisma.horarioRecorrente.findMany({
      where,
      select: horarioSelect,
      orderBy: [{ diaSemana: "asc" }, { horaInicio: "asc" }],
    })

    return horarios.map(formatHorario)
  }

  public async getHorarioById(id: string) {
    const horario = await prisma.horarioRecorrente.findUnique({ where: { id }, select: horarioSelect })
    if (!horario) {
      throw new AppError("Horário não encontrado.", 404)
    }
    return formatHorario(horario)
  }

  public async createHorario(data: CreateHorarioData) {
    const oficinaId = validateRequiredId(data?.oficinaId, "oficinaId")
    const turmaId = validateRequiredId(data?.turmaId, "turmaId")
    const diaSemana = validateDiaSemana(data?.diaSemana)
    const horaInicio = validateHora(data?.horaInicio, "O horário inicial")
    const horaFim = validateHora(data?.horaFim, "O horário final")
    assertIntervaloHoras(horaInicio, horaFim)
    const { vigenteDe, vigenteAte } = parseVigencia(data?.vigenteDe, data?.vigenteAte, todayDateOnly())
    const professorIds = data?.professorIds === undefined ? [] : validateIdList(data.professorIds, "professorIds")

    await assertOficinaAtiva(oficinaId)
    await assertTurmaAtiva(turmaId)
    await assertProfessoresValidos(professorIds)
    await assertProfessoresLivresNoHorario(professorIds, diaSemana, horaInicio, horaFim, vigenteDe, vigenteAte)

    const horario = await comAuditoria(
      (tx) =>
        tx.horarioRecorrente.create({
          data: {
            oficinaId,
            turmaId,
            diaSemana,
            horaInicio,
            horaFim,
            vigenteDe,
            vigenteAte,
            professores: { create: professorIds.map((professorId) => ({ professorId })) },
          },
          select: horarioSelect,
        }),
      (criado) => ({
        acao: "CRIAR",
        entidade: "horario",
        entidadeId: criado.id,
        descricao: `Horário semanal: dia ${diaSemana}, ${horaInicio} às ${horaFim}.`,
      }),
    )

    return formatHorario(horario)
  }

  // Alterar o modelo só reescreve sessões futuras ainda AGENDADAS e sem chamada registrada.
  // Aulas que já aconteceram (ou já têm presença marcada) nunca são tocadas.
  public async updateHorario(id: string, data: UpdateHorarioData) {
    const atual = await getHorarioOrFail(id)

    const oficinaId = data?.oficinaId !== undefined ? validateRequiredId(data.oficinaId, "oficinaId") : atual.oficinaId
    const turmaId = data?.turmaId !== undefined ? validateRequiredId(data.turmaId, "turmaId") : atual.turmaId
    const diaSemana = data?.diaSemana !== undefined ? validateDiaSemana(data.diaSemana) : atual.diaSemana
    const horaInicio =
      data?.horaInicio !== undefined ? validateHora(data.horaInicio, "O horário inicial") : atual.horaInicio
    const horaFim = data?.horaFim !== undefined ? validateHora(data.horaFim, "O horário final") : atual.horaFim
    assertIntervaloHoras(horaInicio, horaFim)

    const vigenteDe =
      data?.vigenteDe !== undefined ? validateDateOnly(data.vigenteDe, "O início da vigência") : atual.vigenteDe
    let vigenteAte: Date | null = atual.vigenteAte
    if (data?.vigenteAte !== undefined) {
      vigenteAte = data.vigenteAte === null ? null : validateDateOnly(data.vigenteAte, "O fim da vigência")
    }
    if (vigenteAte && vigenteAte.getTime() < vigenteDe.getTime()) {
      throw new AppError("O fim da vigência não pode ser anterior ao início.", 400)
    }
    const ativo = data?.ativo !== undefined ? validateBoolean(data.ativo, "ativo") : atual.ativo

    if (oficinaId !== atual.oficinaId) await assertOficinaAtiva(oficinaId)
    if (turmaId !== atual.turmaId) await assertTurmaAtiva(turmaId)

    const mudouEstrutura =
      oficinaId !== atual.oficinaId ||
      turmaId !== atual.turmaId ||
      diaSemana !== atual.diaSemana ||
      vigenteDe.getTime() !== atual.vigenteDe.getTime() ||
      (vigenteAte?.getTime() ?? null) !== (atual.vigenteAte?.getTime() ?? null) ||
      (atual.ativo && !ativo)
    const mudouHorario = horaInicio !== atual.horaInicio || horaFim !== atual.horaFim

    if (ativo && (mudouEstrutura || mudouHorario || !atual.ativo)) {
      await assertProfessoresLivresNoHorario(
        atual.professores.map((item) => item.professorId),
        diaSemana,
        horaInicio,
        horaFim,
        vigenteDe,
        vigenteAte,
        id,
      )
    }

    const hoje = todayDateOnly()

    const { horario, sessoesRemovidas } = await prisma.$transaction(async (tx) => {
      let removidas = 0

      // Dia/oficina/turma/vigência mudaram: as sessões futuras do modelo antigo perdem o sentido.
      // Elas são removidas e podem ser geradas de novo em POST /sessoes/gerar.
      if (mudouEstrutura) {
        removidas = await removerSessoesFuturas(tx, { horarioRecorrenteId: id, data: { gte: hoje } })
      } else if (mudouHorario) {
        await tx.sessaoOficina.updateMany({
          where: { horarioRecorrenteId: id, data: { gte: hoje }, status: "AGENDADA" },
          data: { horaInicio, horaFim },
        })
      }

      const atualizado = await tx.horarioRecorrente.update({
        where: { id },
        data: { oficinaId, turmaId, diaSemana, horaInicio, horaFim, vigenteDe, vigenteAte, ativo },
        select: horarioSelect,
      })

      await registrarAuditoria(tx, {
        acao: "EDITAR",
        entidade: "horario",
        entidadeId: id,
        descricao: removidas > 0 ? `Sessões futuras removidas: ${removidas}.` : null,
        alteracoes: alteracoesEntre(atual, {
          oficinaId,
          turmaId,
          diaSemana,
          horaInicio,
          horaFim,
          vigenteDe,
          vigenteAte,
          ativo,
        }),
      })
      return { horario: atualizado, sessoesRemovidas: removidas }
    })

    return { horario: formatHorario(horario), sessoesRemovidas }
  }

  // Troca os professores do horário e das sessões futuras AGENDADAS geradas por ele.
  public async setProfessores(id: string, data: SetHorarioProfessoresData) {
    const atual = await getHorarioOrFail(id)
    const professorIds = validateIdList(data?.professorIds, "professorIds")

    await assertProfessoresValidos(professorIds)
    if (atual.ativo) {
      await assertProfessoresLivresNoHorario(
        professorIds,
        atual.diaSemana,
        atual.horaInicio,
        atual.horaFim,
        atual.vigenteDe,
        atual.vigenteAte,
        id,
      )
    }

    const hoje = todayDateOnly()

    const horario = await prisma.$transaction(async (tx) => {
      await tx.horarioProfessor.deleteMany({ where: { horarioId: id } })
      if (professorIds.length > 0) {
        await tx.horarioProfessor.createMany({
          data: professorIds.map((professorId) => ({ horarioId: id, professorId })),
        })
      }

      const futuras = await tx.sessaoOficina.findMany({
        where: { horarioRecorrenteId: id, data: { gte: hoje }, status: "AGENDADA" },
        select: { id: true },
      })
      const sessaoIds = futuras.map((sessao) => sessao.id)

      if (sessaoIds.length > 0) {
        await tx.sessaoProfessor.deleteMany({ where: { sessaoId: { in: sessaoIds } } })
        if (professorIds.length > 0) {
          await tx.sessaoProfessor.createMany({
            data: sessaoIds.flatMap((sessaoId) => professorIds.map((professorId) => ({ sessaoId, professorId }))),
          })
        }
      }

      await registrarAuditoria(tx, {
        acao: "EDITAR",
        entidade: "horario",
        entidadeId: id,
        descricao: `Professores do horário e de ${sessaoIds.length} sessão(ões) futura(s) atualizados.`,
        alteracoes: {
          professorIds: {
            de: atual.professores.map((item) => item.professorId).join(","),
            para: professorIds.join(","),
          },
        },
      })
      return tx.horarioRecorrente.findUniqueOrThrow({ where: { id }, select: horarioSelect })
    })

    return formatHorario(horario)
  }

  // Desativa (preserva o histórico) e remove as sessões futuras que ainda não aconteceram.
  public async deactivateHorario(id: string) {
    await getHorarioOrFail(id)
    const hoje = todayDateOnly()

    const removidas = await prisma.$transaction(async (tx) => {
      await tx.horarioRecorrente.update({ where: { id }, data: { ativo: false } })
      const total = await removerSessoesFuturas(tx, { horarioRecorrenteId: id, data: { gte: hoje } })
      await registrarAuditoria(tx, {
        acao: "DESATIVAR",
        entidade: "horario",
        entidadeId: id,
        descricao: `Sessões futuras removidas: ${total}.`,
      })
      return total
    })

    return { message: "Horário desativado com sucesso.", sessoesRemovidas: removidas }
  }
}
