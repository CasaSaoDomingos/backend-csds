import { prisma } from "./prisma"
import { AppError } from "../middlewares/error.middleware"
import { AuthUser, Role } from "../middlewares/auth.middleware"

export const isCoordenacao = (role: Role): boolean => role === "COORDENADOR" || role === "ADMIN"

export const isProfessorEscalado = async (professorId: string, sessaoId: string): Promise<boolean> => {
  const escalado = await prisma.sessaoProfessor.findUnique({
    where: { sessaoId_professorId: { sessaoId, professorId } },
    select: { id: true },
  })
  return escalado !== null
}

// Coordenação opera qualquer sessão; professor só as sessões em que está escalado.
// Chame depois de confirmar que a sessão existe (404).
export const assertPodeOperarSessao = async (actor: AuthUser, sessaoId: string): Promise<void> => {
  if (isCoordenacao(actor.role)) return
  if (!(await isProfessorEscalado(actor.id, sessaoId))) {
    throw new AppError("Você não está escalado nesta sessão.", 403)
  }
}
