import { createHash, randomBytes } from "node:crypto"
import { Role } from "../middlewares/auth.middleware"

// API Key de um módulo: "csds_" + 32 bytes aleatórios. O banco guarda só o hash e o prefixo.
export const gerarApiKey = (): { chave: string; hash: string; prefixo: string } => {
  const chave = `csds_${randomBytes(32).toString("base64url")}`
  return { chave, hash: hashApiKey(chave), prefixo: chave.slice(0, 12) }
}

export const hashApiKey = (chave: string): string => createHash("sha256").update(chave).digest("hex")

// O que cada perfil pode fazer no Sistema Principal, para os outros módulos montarem
// as próprias telas. Espelha o menu do frontend e as permissões da API.
export const PERMISSOES_POR_PERFIL: Record<Role, string[]> = {
  ADMIN: [
    "painel",
    "alunos",
    "oficinas",
    "turmas",
    "matriculas",
    "calendario",
    "chamada",
    "relatos",
    "ranking",
    "analise-social",
    "nutricao",
    "parametrizacoes",
    "usuarios",
    "auditoria",
  ],
  COORDENADOR: [
    "painel",
    "alunos",
    "oficinas",
    "turmas",
    "matriculas",
    "calendario",
    "chamada",
    "relatos",
    "ranking",
    "analise-social",
    "nutricao",
    "parametrizacoes",
  ],
  PROFESSOR: ["painel", "alunos", "oficinas", "calendario", "chamada", "relatos", "ranking"],
}
