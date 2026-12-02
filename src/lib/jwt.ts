import jwt, { SignOptions } from "jsonwebtoken"
import { env } from "./env"

const ISSUER = "backend-csds"
const AUDIENCE = "frontend-csds"

export interface TokenAcesso {
  usuarioId: string
  sessaoId: string
}

// O token leva o id do usuário (claim "sub") e o da sessão de login ("sid"). Role, "ativo"
// e a revogação da sessão são lidos do banco a cada requisição: mudar permissão, desativar
// o usuário ou sair do sistema vale na hora.
export function signToken(usuarioId: string, sessaoId: string): string {
  return jwt.sign({ sid: sessaoId }, env.jwtSecret, {
    subject: usuarioId,
    algorithm: "HS256",
    issuer: ISSUER,
    audience: AUDIENCE,
    expiresIn: env.jwtExpiresIn as SignOptions["expiresIn"],
  })
}

export function verifyToken(token: string): TokenAcesso {
  const decoded = jwt.verify(token, env.jwtSecret, {
    algorithms: ["HS256"], // bloqueia "alg: none" e troca de algoritmo
    issuer: ISSUER,
    audience: AUDIENCE,
  })

  if (typeof decoded === "string" || !decoded.sub) {
    throw new Error("Token sem subject.")
  }
  if (typeof decoded.sid !== "string" || !decoded.sid) {
    throw new Error("Token sem sessão.")
  }

  return { usuarioId: decoded.sub, sessaoId: decoded.sid }
}
