import { createHash, randomBytes, randomUUID } from "node:crypto"
import { Prisma } from "@prisma/client"
import { prisma } from "./prisma"
import { env } from "./env"
import { signToken } from "./jwt"

type Cliente = Prisma.TransactionClient | typeof prisma

const DIA_MS = 24 * 60 * 60 * 1000

// O refresh token é aleatório (48 bytes): basta um SHA-256 para guardá-lo, sem bcrypt.
export const hashRefreshToken = (token: string): string => createHash("sha256").update(token).digest("hex")

const novoRefreshToken = () => {
  const token = randomBytes(48).toString("base64url")
  return { token, tokenHash: hashRefreshToken(token), expiraEm: new Date(Date.now() + env.refreshTokenDias * DIA_MS) }
}

export interface Credenciais {
  token: string
  refreshToken: string
  refreshTokenExpiraEm: Date
}

// Cria um elo da família (um login). O token de acesso aponta para a família, que
// é o que a revogação desliga.
export const emitirCredenciais = async (
  cliente: Cliente,
  usuarioId: string,
  familiaId: string = randomUUID(),
): Promise<Credenciais> => {
  const { token, tokenHash, expiraEm } = novoRefreshToken()
  await cliente.sessaoUsuario.create({ data: { usuarioId, familiaId, tokenHash, expiraEm } })
  return { token: signToken(usuarioId, familiaId), refreshToken: token, refreshTokenExpiraEm: expiraEm }
}

export const revogarFamilia = (cliente: Cliente, familiaId: string) =>
  cliente.sessaoUsuario.updateMany({ where: { familiaId, revogadaEm: null }, data: { revogadaEm: new Date() } })

// Troca de senha e desativação: todas as sessões do usuário caem.
export const revogarSessoesDoUsuario = (cliente: Cliente, usuarioId: string) =>
  cliente.sessaoUsuario.updateMany({ where: { usuarioId, revogadaEm: null }, data: { revogadaEm: new Date() } })
