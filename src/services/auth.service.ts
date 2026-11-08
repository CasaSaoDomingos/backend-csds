import bcrypt from "bcrypt"
import { prisma } from "../lib/prisma"
import { signToken } from "../lib/jwt"
import { AppError } from "../middlewares/error.middleware"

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

    if (!user || !senhaValida) {
      throw new AppError("E-mail ou senha inválidos.", 401)
    }

    if (!user.ativo) {
      throw new AppError("Usuário desativado.", 403)
    }

    // Auditoria básica: registra o último acesso.
    await prisma.usuario.update({ where: { id: user.id }, data: { ultimoLoginEm: new Date() } })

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
