import bcrypt from "bcrypt"
import { prisma } from "../lib/prisma"
import { revogarSessoesDoUsuario } from "../lib/sessao"
import { AppError } from "../middlewares/error.middleware"
import { AuthUser, Role } from "../middlewares/auth.middleware"
import { validateOptionalCelular } from "../lib/validators"
import { BCRYPT_COST } from "./auth.service"
import { alteracoesEntre, comAuditoria, PERFIL_LEGIVEL } from "../lib/auditoria"

const ROLES: Role[] = ["PROFESSOR", "COORDENADOR", "ADMIN"]
const MIN_SENHA = 8

export interface CreateUserData {
  nome: string
  email: string
  telefone?: string | null
  senha: string
  confirmarSenha: string
  role?: string
}

export interface UpdateUserData {
  nome?: string
  email?: string
  telefone?: string | null
  senha?: string
  confirmarSenha?: string
  senhaAtual?: string
  role?: string
  ativo?: boolean
}

const usuarioSelect = {
  id: true,
  nome: true,
  email: true,
  telefone: true,
  role: true,
  ativo: true,
  ultimoLoginEm: true,
  criadoPor: { select: { id: true, nome: true } },
  createdAt: true,
  updatedAt: true,
}

const normalizeEmail = (email: unknown): string => {
  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    throw new AppError("É necessário um endereço de e-mail válido.", 400)
  }
  return email.trim().toLowerCase()
}

// Minuta: "Nome completo" -> pelo menos nome e sobrenome.
const validateNome = (nome: unknown): string => {
  if (typeof nome !== "string") {
    throw new AppError("O nome completo é obrigatório.", 400)
  }
  const limpo = nome.trim().replace(/\s+/g, " ")
  if (limpo.length < 3 || limpo.split(" ").length < 2) {
    throw new AppError("Informe o nome completo (nome e sobrenome).", 400)
  }
  if (limpo.length > 150) {
    throw new AppError("O nome deve ter no máximo 150 caracteres.", 400)
  }
  return limpo
}

// Minuta: senha e confirmação devem ser iguais.
export const validateConfirmacao = (senha: string, confirmarSenha: unknown): void => {
  if (typeof confirmarSenha !== "string" || confirmarSenha.length === 0) {
    throw new AppError("Confirme a senha.", 400)
  }
  if (senha !== confirmarSenha) {
    throw new AppError("A senha e a confirmação de senha devem ser iguais.", 400)
  }
}

export const validateSenha = (senha: unknown): string => {
  if (typeof senha !== "string" || senha.length < MIN_SENHA) {
    throw new AppError(`A senha deve conter pelo menos ${MIN_SENHA} caracteres.`, 400)
  }
  if (senha.length > 72) {
    // bcrypt ignora tudo depois de 72 bytes
    throw new AppError("A senha deve ter no máximo 72 caracteres.", 400)
  }
  return senha
}

const validateRole = (role: unknown): Role => {
  if (typeof role !== "string" || !ROLES.includes(role as Role)) {
    throw new AppError(`Role inválida. Use: ${ROLES.join(", ")}.`, 400)
  }
  return role as Role
}

export class UserService {
  public async getAllUsers() {
    return prisma.usuario.findMany({ select: usuarioSelect, orderBy: { createdAt: "desc" } })
  }

  // Para formulários da coordenação (ex.: escolher o professor de um horário) sem expor
  // a lista completa de usuários, que é exclusiva de ADMIN.
  public async getProfessores() {
    return prisma.usuario.findMany({
      where: { role: "PROFESSOR", ativo: true },
      select: { id: true, nome: true, email: true, telefone: true },
      orderBy: { nome: "asc" },
    })
  }

  public async getUserById(id: string) {
    const user = await prisma.usuario.findUnique({ where: { id }, select: usuarioSelect })
    if (!user) {
      throw new AppError("Usuário não encontrado.", 404)
    }
    return user
  }

  // Cadastro de usuário: só ADMIN (garantido na rota). Guarda quem criou a conta.
  public async createUser(actor: AuthUser, data: CreateUserData) {
    const nome = validateNome(data?.nome)
    const email = normalizeEmail(data?.email)
    const telefone = validateOptionalCelular(data?.telefone)
    const senha = validateSenha(data?.senha)
    validateConfirmacao(senha, data?.confirmarSenha)
    const role = data.role === undefined ? "PROFESSOR" : validateRole(data.role)

    if (await prisma.usuario.findUnique({ where: { email } })) {
      throw new AppError("Já existe um usuário com este email.", 400)
    }

    const senhaHash = await bcrypt.hash(senha, BCRYPT_COST)

    return comAuditoria(
      (tx) =>
        tx.usuario.create({
          data: { nome, email, telefone, senhaHash, role, criadoPorId: actor.id },
          select: usuarioSelect,
        }),
      (usuario) => ({
        acao: "CRIAR",
        entidade: "usuario",
        entidadeId: usuario.id,
        descricao: `Conta de ${nome} (${PERFIL_LEGIVEL[role]}) criada.`,
      }),
    )
  }

  public async updateUser(actor: AuthUser, id: string, data: UpdateUserData) {
    const isAdmin = actor.role === "ADMIN"
    const isSelf = actor.id === id

    if (!isAdmin && !isSelf) {
      throw new AppError("Você não possui autorização para isto.", 403)
    }

    // Quem não é ADMIN nunca muda role nem ativo (nem o próprio!).
    if (!isAdmin && (data.role !== undefined || data.ativo !== undefined)) {
      throw new AppError("Você não possui autorização para alterar role ou status.", 403)
    }

    const userExists = await prisma.usuario.findUnique({ where: { id } })
    if (!userExists) {
      throw new AppError("Usuário não encontrado.", 404)
    }

    const payload: Record<string, unknown> = {}

    if (data.nome !== undefined) payload.nome = validateNome(data.nome)

    if (data.email !== undefined) {
      const email = normalizeEmail(data.email)
      if (email !== userExists.email) {
        if (await prisma.usuario.findUnique({ where: { email } })) {
          throw new AppError("Já existe um usuário com esse e-mail.", 400)
        }
        payload.email = email
      }
    }

    if (data.telefone !== undefined) payload.telefone = validateOptionalCelular(data.telefone)

    if (data.role !== undefined) {
      const role = validateRole(data.role)
      if (isSelf && role !== "ADMIN") {
        throw new AppError("Você não pode remover sua própria permissão de ADMIN.", 400)
      }
      payload.role = role
    }

    if (data.ativo !== undefined) {
      if (typeof data.ativo !== "boolean") {
        throw new AppError("O campo 'ativo' deve ser booleano.", 400)
      }
      if (isSelf && data.ativo === false) {
        throw new AppError("Você não pode desativar a própria conta.", 400)
      }
      payload.ativo = data.ativo
    }

    if (data.senha !== undefined) {
      // Trocar a própria senha exige a senha atual (token roubado não basta).
      if (isSelf) {
        if (typeof data.senhaAtual !== "string" || !(await bcrypt.compare(data.senhaAtual, userExists.senhaHash))) {
          throw new AppError("Senha atual incorreta.", 403)
        }
      }
      const novaSenha = validateSenha(data.senha)
      validateConfirmacao(novaSenha, data.confirmarSenha)
      payload.senhaHash = await bcrypt.hash(novaSenha, BCRYPT_COST)
    }

    // A troca de senha aparece só como fato, nunca com valor ou hash.
    // Senha nova ou conta desativada: todas as sessões abertas caem.
    const encerrarSessoes = payload.senhaHash !== undefined || payload.ativo === false
    return comAuditoria(
      async (tx) => {
        const atualizado = await tx.usuario.update({ where: { id }, data: payload, select: usuarioSelect })
        if (encerrarSessoes) await revogarSessoesDoUsuario(tx, id)
        return atualizado
      },
      () => ({
        acao: "EDITAR",
        entidade: "usuario",
        entidadeId: id,
        descricao: payload.senhaHash !== undefined ? "Senha alterada." : null,
        alteracoes: alteracoesEntre(userExists, payload),
      }),
    )
  }

  // O schema pede para não apagar usuários (histórico de aulas/presenças): desativa.
  public async deactivateUser(actor: AuthUser, id: string) {
    if (actor.id === id) {
      throw new AppError("Você não pode desativar a própria conta.", 400)
    }

    const userExists = await prisma.usuario.findUnique({ where: { id } })
    if (!userExists) {
      throw new AppError("Usuário não encontrado.", 404)
    }

    await comAuditoria(
      async (tx) => {
        await tx.usuario.update({ where: { id }, data: { ativo: false } })
        await revogarSessoesDoUsuario(tx, id)
      },
      () => ({ acao: "DESATIVAR", entidade: "usuario", entidadeId: id, descricao: `Conta de ${userExists.nome}.` }),
    )
    return { message: "Usuário desativado com sucesso." }
  }
}
