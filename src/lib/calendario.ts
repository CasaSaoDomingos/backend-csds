import { prisma } from "./prisma"
import { AppError } from "../middlewares/error.middleware"

export const assertOficinaAtiva = async (id: string) => {
  const oficina = await prisma.oficina.findUnique({ where: { id } })
  if (!oficina) {
    throw new AppError("Oficina não encontrada.", 404)
  }
  if (!oficina.ativa) {
    throw new AppError("A oficina está desativada.", 400)
  }
  return oficina
}

export const assertTurmaAtiva = async (id: string) => {
  const turma = await prisma.turma.findUnique({ where: { id } })
  if (!turma) {
    throw new AppError("Turma não encontrada.", 404)
  }
  if (!turma.ativa) {
    throw new AppError("A turma está desativada.", 400)
  }
  return turma
}

// Só usuários com role PROFESSOR (e ativos) podem ser escalados.
export const assertProfessoresValidos = async (ids: string[]): Promise<void> => {
  if (ids.length === 0) return

  const professores = await prisma.usuario.findMany({
    where: { id: { in: ids } },
    select: { id: true, nome: true, role: true, ativo: true },
  })

  if (professores.length !== ids.length) {
    throw new AppError("Algum professor informado não foi encontrado.", 404)
  }

  const invalido = professores.find((p) => p.role !== "PROFESSOR" || !p.ativo)
  if (invalido) {
    throw new AppError(`${invalido.nome} não é um professor ativo.`, 400)
  }
}

// Um professor não pode estar em duas sessões no mesmo horário.
export const assertProfessoresLivres = async (
  professorIds: string[],
  data: Date,
  horaInicio: string,
  horaFim: string,
  ignorarSessaoId?: string,
): Promise<void> => {
  if (professorIds.length === 0) return

  const conflito = await prisma.sessaoProfessor.findFirst({
    where: {
      professorId: { in: professorIds },
      sessao: {
        data,
        status: { not: "CANCELADA" },
        horaInicio: { lt: horaFim },
        horaFim: { gt: horaInicio },
        ...(ignorarSessaoId ? { id: { not: ignorarSessaoId } } : {}),
      },
    },
    select: {
      professor: { select: { nome: true } },
      sessao: { select: { horaInicio: true, horaFim: true, oficina: { select: { nome: true } } } },
    },
  })

  if (conflito) {
    throw new AppError(
      `${conflito.professor.nome} já está escalado(a) em ${conflito.sessao.oficina.nome} ` +
        `das ${conflito.sessao.horaInicio} às ${conflito.sessao.horaFim} nesta data.`,
      409,
    )
  }
}

// Mesma regra, para o modelo semanal: considera horários ativos com vigência sobreposta.
export const assertProfessoresLivresNoHorario = async (
  professorIds: string[],
  diaSemana: number,
  horaInicio: string,
  horaFim: string,
  vigenteDe: Date,
  vigenteAte: Date | null,
  ignorarHorarioId?: string,
): Promise<void> => {
  if (professorIds.length === 0) return

  const conflito = await prisma.horarioProfessor.findFirst({
    where: {
      professorId: { in: professorIds },
      horario: {
        ativo: true,
        diaSemana,
        horaInicio: { lt: horaFim },
        horaFim: { gt: horaInicio },
        ...(vigenteAte ? { vigenteDe: { lte: vigenteAte } } : {}),
        OR: [{ vigenteAte: null }, { vigenteAte: { gte: vigenteDe } }],
        ...(ignorarHorarioId ? { id: { not: ignorarHorarioId } } : {}),
      },
    },
    select: {
      professor: { select: { nome: true } },
      horario: { select: { horaInicio: true, horaFim: true, oficina: { select: { nome: true } } } },
    },
  })

  if (conflito) {
    throw new AppError(
      `${conflito.professor.nome} já tem horário fixo em ${conflito.horario.oficina.nome} ` +
        `das ${conflito.horario.horaInicio} às ${conflito.horario.horaFim} neste dia da semana.`,
      409,
    )
  }
}
