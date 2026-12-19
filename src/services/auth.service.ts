import bcrypt from "bcrypt"
import { randomBytes } from "node:crypto"
import { prisma } from "../lib/prisma"
import { emitirCredenciais, hashRefreshToken, revogarFamilia, revogarSessoesDoUsuario } from "../lib/sessao"
import { env } from "../lib/env"
import { enviarEmail } from "../lib/email"
import { validateConfirmacao, validateSenha } from "./usuario.service"
import { AppError } from "../middlewares/error.middleware"
import { comAuditoria, registrarAuditoria } from "../lib/auditoria"

export interface LoginDTO {
  email: string
  senha: string
}

export interface RefreshDTO {
  refreshToken?: unknown
}

export interface EsqueciSenhaDTO {
  email?: unknown
}

export interface RedefinirSenhaDTO {
  tokenRecuperacao?: unknown
  novaSenha?: unknown
  confirmarSenha?: unknown
}

export const BCRYPT_COST = 12

const linkInvalido = () => new AppError("Link de recuperação inválido ou expirado. Peça um novo.", 400)

const sessaoInvalida = () => new AppError("Sessão inválida ou expirada. Entre novamente.", 401)

const lerRefreshToken = (data: RefreshDTO): string => {
  const token = data?.refreshToken
  if (typeof token !== "string" || token.length === 0 || token.length > 512) {
    throw new AppError("Informe o refreshToken.", 400)
  }
  return token
}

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

    // Registra o último acesso, abre a sessão e grava o login na auditoria.
    const credenciais = await comAuditoria(
      async (tx) => {
        await tx.usuario.update({ where: { id: user.id }, data: { ultimoLoginEm: new Date() } })
        return emitirCredenciais(tx, user.id)
      },
      () => ({ acao: "LOGIN", entidade: "usuario", entidadeId: user.id, usuarioId: user.id }),
    )

    const { senhaHash: _hash, ...userSemSenha } = user
    return { user: userSemSenha, ...credenciais }
  }

  // Troca um refresh token válido por um novo par (rotação). O token usado deixa de valer.
  // Reapresentar um token já usado indica roubo: a família inteira (aquele login) é revogada.
  public async refresh(data: RefreshDTO) {
    const sessao = await prisma.sessaoUsuario.findUnique({
      where: { tokenHash: hashRefreshToken(lerRefreshToken(data)) },
      select: {
        id: true,
        familiaId: true,
        usuarioId: true,
        expiraEm: true,
        usadaEm: true,
        revogadaEm: true,
        usuario: { select: { ativo: true } },
      },
    })
    if (!sessao || sessao.revogadaEm) throw sessaoInvalida()

    if (sessao.usadaEm) {
      await this.revogarPorReuso(sessao.familiaId, sessao.usuarioId)
      throw sessaoInvalida()
    }
    if (sessao.expiraEm.getTime() <= Date.now()) throw sessaoInvalida()
    if (!sessao.usuario.ativo) {
      await revogarFamilia(prisma, sessao.familiaId)
      throw sessaoInvalida()
    }

    const credenciais = await prisma.$transaction(async (tx) => {
      // Só um pedido consegue usar o token, mesmo com duas renovações simultâneas.
      const marcada = await tx.sessaoUsuario.updateMany({
        where: { id: sessao.id, usadaEm: null, revogadaEm: null },
        data: { usadaEm: new Date() },
      })
      if (marcada.count !== 1) return null
      return emitirCredenciais(tx, sessao.usuarioId, sessao.familiaId)
    })
    if (!credenciais) {
      await this.revogarPorReuso(sessao.familiaId, sessao.usuarioId)
      throw sessaoInvalida()
    }
    return credenciais
  }

  // Encerra a sessão (a família do token). Responde igual, exista o token ou não.
  public async logout(data: RefreshDTO): Promise<void> {
    const sessao = await prisma.sessaoUsuario.findUnique({
      where: { tokenHash: hashRefreshToken(lerRefreshToken(data)) },
      select: { familiaId: true, usuarioId: true, revogadaEm: true },
    })
    if (!sessao || sessao.revogadaEm) return

    await comAuditoria(
      (tx) => revogarFamilia(tx, sessao.familiaId),
      () => ({ acao: "LOGOUT", entidade: "usuario", entidadeId: sessao.usuarioId, usuarioId: sessao.usuarioId }),
    )
  }

  private async revogarPorReuso(familiaId: string, usuarioId: string): Promise<void> {
    await comAuditoria(
      (tx) => revogarFamilia(tx, familiaId),
      () => ({
        acao: "TOKEN_REUTILIZADO",
        entidade: "usuario",
        entidadeId: usuarioId,
        usuarioId,
        descricao:
          "Um acesso antigo deste login foi usado de novo. Por segurança, as sessões abertas foram encerradas.",
      }),
    )
  }

  // "Esqueci minha senha": responde igual exista o e-mail ou não, para não revelar quem tem conta.
  // Só contas ativas recebem o link. Um pedido novo invalida os links anteriores.
  public async esqueciSenha(data: EsqueciSenhaDTO): Promise<void> {
    if (typeof data?.email !== "string" || !data.email.trim() || data.email.length > 254) {
      throw new AppError("Informe o e-mail.", 400)
    }
    const email = data.email.trim().toLowerCase()
    const usuario = await prisma.usuario.findUnique({ where: { email }, select: { id: true, nome: true, ativo: true } })
    if (!usuario?.ativo) return

    const token = randomBytes(32).toString("base64url")
    await comAuditoria(
      async (tx) => {
        await tx.tokenRecuperacaoSenha.updateMany({
          where: { usuarioId: usuario.id, usadoEm: null },
          data: { usadoEm: new Date() },
        })
        await tx.tokenRecuperacaoSenha.create({
          data: {
            usuarioId: usuario.id,
            tokenHash: hashRefreshToken(token),
            expiraEm: new Date(Date.now() + env.recuperacaoSenhaMinutos * 60 * 1000),
          },
        })
      },
      () => ({ acao: "SOLICITAR_RECUPERACAO", entidade: "usuario", entidadeId: usuario.id, usuarioId: usuario.id }),
    )

    const link = `${env.frontendUrl}/redefinir-senha?token=${token}`
    // Sem await: o tempo de resposta não depende do envio, e uma falha do SMTP não vira erro para quem pediu.
    void enviarEmail({
      para: email,
      assunto: "Redefinição de senha — Casa São Domingos Sávio",
      texto:
        `Olá, ${usuario.nome.split(" ")[0]}.\n\n` +
        `Recebemos um pedido para redefinir a sua senha. Para criar uma nova, abra o link abaixo ` +
        `(ele vale por ${env.recuperacaoSenhaMinutos} minutos e só pode ser usado uma vez):\n\n${link}\n\n` +
        "Se você não pediu, ignore este e-mail: a sua senha continua a mesma.",
    }).catch((erro: unknown) => console.error("Falha ao enviar o e-mail de recuperação de senha:", erro))
  }

  // Troca a senha com o link do e-mail. O link vale uma vez, e todas as sessões abertas caem.
  public async redefinirSenha(data: RedefinirSenhaDTO): Promise<void> {
    const token = data?.tokenRecuperacao
    if (typeof token !== "string" || token.length === 0 || token.length > 512) {
      throw new AppError("Informe o tokenRecuperacao.", 400)
    }
    const senha = validateSenha(data.novaSenha)
    validateConfirmacao(senha, data.confirmarSenha)

    const registro = await prisma.tokenRecuperacaoSenha.findUnique({
      where: { tokenHash: hashRefreshToken(token) },
      select: { id: true, usuarioId: true, expiraEm: true, usadoEm: true, usuario: { select: { ativo: true } } },
    })
    if (!registro || registro.usadoEm || registro.expiraEm.getTime() <= Date.now() || !registro.usuario.ativo) {
      throw linkInvalido()
    }

    const senhaHash = await bcrypt.hash(senha, BCRYPT_COST)
    const ok = await comAuditoria(
      async (tx) => {
        // Só um pedido consegue usar o link, mesmo com dois envios simultâneos.
        const marcado = await tx.tokenRecuperacaoSenha.updateMany({
          where: { id: registro.id, usadoEm: null },
          data: { usadoEm: new Date() },
        })
        if (marcado.count !== 1) return false
        await tx.usuario.update({ where: { id: registro.usuarioId }, data: { senhaHash } })
        await revogarSessoesDoUsuario(tx, registro.usuarioId)
        return true
      },
      (redefinida) =>
        redefinida
          ? {
              acao: "REDEFINIR_SENHA",
              entidade: "usuario",
              entidadeId: registro.usuarioId,
              usuarioId: registro.usuarioId,
              descricao: "Senha redefinida pelo link de recuperação. As sessões abertas foram encerradas.",
            }
          : null,
    )
    if (!ok) throw linkInvalido()
  }

  public async getProfile(userId: string) {
    const user = await prisma.usuario.findUnique({ where: { id: userId }, select: userSelect })
    if (!user) {
      throw new AppError("Perfil de usuário não encontrado.", 404)
    }
    return user
  }
}
