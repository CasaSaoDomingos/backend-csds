import bcrypt from "bcrypt"
import { prisma } from "../lib/prisma"
import { signToken } from "../lib/jwt"
import { AppError } from "../middlewares/error.middleware"
import { comAuditoria, registrarAuditoria } from "../lib/auditoria"

export interface LoginDTO {
  email: string
  senha: string
}

export const BCRYPT_COST = 12

// Hash falso para gastar o mesmo tempo quando o e-mail não existe
// (evita descobrir e-mails cadastrados medindo o tempo de resposta).
const DUMMY_HASH = bcrypt.hashSync("senha-falsa-para-timing", BCRYPT_COST)

const userSelect = {
  id: true,
  nome: true,
  email: true,
  telefone: true,
  role: true,
  ativo: true,
  ultimoLoginEm: true,
  createdAt: true,
  updatedAt: true,
}

export class AuthService {
  public async login(data: LoginDTO) {
    if (typeof data?.email !== "string" || typeof data?.senha !== "string" || !data.email || !data.senha) {
      throw new AppError("E-mail e senha são obrigatórios.", 400)
    }

    const email = data.email.trim().toLowerCase()
    const user = await prisma.usuario.findUnique({ where: { email } })

    const senhaValida = await bcrypt.compare(data.senha, user?.senhaHash ?? DUMMY_HASH)

    // Tentativas falhas também ficam na auditoria. O e-mail digitado não é guardado
    // quando não pertence a ninguém (pode ser a senha digitada no campo errado).
    if (!user || !senhaValida) {
      await registrarAuditoria(prisma, {
        acao: "LOGIN_FALHOU",
        entidade: "usuario",
        entidadeId: user?.id ?? null,
        usuarioId: user?.id ?? null,
        descricao: user ? "Senha incorreta." : "E-mail não cadastrado.",
      })
      throw new AppError("E-mail ou senha inválidos.", 401)
    }

    if (!user.ativo) {
      await registrarAuditoria(prisma, {
        acao: "LOGIN_FALHOU",
        entidade: "usuario",
        entidadeId: user.id,
        usuarioId: user.id,
        descricao: "Conta desativada.",
      })
      throw new AppError("Usuário desativado.", 403)
    }

    // Registra o último acesso e o login na auditoria.
    await comAuditoria(
      (tx) => tx.usuario.update({ where: { id: user.id }, data: { ultimoLoginEm: new Date() } }),
      () => ({ acao: "LOGIN", entidade: "usuario", entidadeId: user.id, usuarioId: user.id }),
    )

    const { senhaHash, ...userSemSenha } = user
    return { user: userSemSenha, token: signToken(user.id) }
  }

  public async getProfile(userId: string) {
    const user = await prisma.usuario.findUnique({ where: { id: userId }, select: userSelect })
    if (!user) {
      throw new AppError("Perfil de usuário não encontrado.", 404)
    }
    return user
  }
}
