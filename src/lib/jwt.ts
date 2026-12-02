import jwt, { SignOptions } from "jsonwebtoken"
import { env } from "./env"

const ISSUER = "backend-csds"
const AUDIENCE = "frontend-csds"

// O token leva só o id do usuário (claim "sub"). Role e "ativo" são lidos do
// banco a cada requisição, então mudar permissão ou desativar vale na hora.
export function signToken(userId: string): string {
  return jwt.sign({}, env.jwtSecret, {
    subject: userId,
    algorithm: "HS256",
    issuer: ISSUER,
    audience: AUDIENCE,
    expiresIn: env.jwtExpiresIn as SignOptions["expiresIn"],
  })
}

export function verifyToken(token: string): string {
  const decoded = jwt.verify(token, env.jwtSecret, {
    algorithms: ["HS256"], // bloqueia "alg: none" e troca de algoritmo
    issuer: ISSUER,
    audience: AUDIENCE,
  })

  if (typeof decoded === "string" || !decoded.sub) {
    throw new Error("Token sem subject.")
  }

  return decoded.sub
}
