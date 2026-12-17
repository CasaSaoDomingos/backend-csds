import request from "supertest"
import { beforeEach, describe, expect, it } from "vitest"
import app from "../../src/app"
import { prisma } from "../../src/lib/prisma"
import { emailsDeTeste } from "../../src/lib/email"
import { AuthService } from "../../src/services/auth.service"
import { resetDatabase } from "../support/database"
import { criarUsuario, SENHA_PADRAO } from "../support/factories"

beforeEach(async () => {
  await resetDatabase()
  emailsDeTeste.length = 0
})

const NOVA_SENHA = "nova-senha-de-teste-456"
const MENSAGEM = "Se o e-mail estiver cadastrado, enviaremos as instruções para redefinir a senha."

// Pede o link pelo serviço (sem passar pelo limite por IP) e devolve o token do e-mail.
const pedirLink = async (email: string): Promise<string> => {
  await new AuthService().esqueciSenha({ email })
  const token = /token=([\w-]+)/.exec(emailsDeTeste.at(-1)?.texto ?? "")?.[1]
  if (!token) throw new Error("E-mail de recuperação não enviado.")
  return token
}

const redefinir = (body: object) => request(app).post("/auth/redefinir-senha").send(body)
const entrar = (email: string, senha: string) => request(app).post("/auth/login").send({ email, senha })

describe("POST /auth/esqueci-senha", () => {
  it("envia o link para uma conta ativa e registra o pedido na auditoria", async () => {
    const { usuario } = await criarUsuario("PROFESSOR")

    const res = await request(app)
      .post("/auth/esqueci-senha")
      .send({ email: `  ${usuario.email.toUpperCase()} ` })

    expect(res.status).toBe(200)
    expect(res.body.message).toBe(MENSAGEM)
    expect(emailsDeTeste).toHaveLength(1)
    expect(emailsDeTeste[0].para).toBe(usuario.email)
    expect(emailsDeTeste[0].texto).toMatch(/http:\/\/localhost:3000\/redefinir-senha\?token=[\w-]{40,}/)
    // O banco guarda só o hash: o token do e-mail não aparece em lugar nenhum.
    const [registro] = await prisma.tokenRecuperacaoSenha.findMany({ where: { usuarioId: usuario.id } })
    expect(emailsDeTeste[0].texto).not.toContain(registro.tokenHash)
    expect(await prisma.auditoria.count({ where: { acao: "SOLICITAR_RECUPERACAO", entidadeId: usuario.id } })).toBe(1)
  })

  it("responde igual para e-mail inexistente e conta desativada, sem enviar nada", async () => {
    const { usuario } = await criarUsuario("PROFESSOR", { ativo: false })

    for (const email of ["ninguem@teste.org", usuario.email]) {
      const res = await request(app).post("/auth/esqueci-senha").send({ email })
      expect(res.status).toBe(200)
      expect(res.body.message).toBe(MENSAGEM)
    }
    expect(emailsDeTeste).toHaveLength(0)
    expect(await prisma.tokenRecuperacaoSenha.count()).toBe(0)
  })

  it("exige o e-mail", async () => {
    expect((await request(app).post("/auth/esqueci-senha").send({})).status).toBe(400)
  })
})

describe("POST /auth/redefinir-senha", () => {
  it("troca a senha, encerra as sessões abertas e só vale uma vez", async () => {
    const { usuario, refreshToken } = await criarUsuario("COORDENADOR")
    const token = await pedirLink(usuario.email)

    const res = await redefinir({ tokenRecuperacao: token, novaSenha: NOVA_SENHA, confirmarSenha: NOVA_SENHA })
    expect(res.status).toBe(200)
    expect(res.body.message).toBe("Senha redefinida. Entre com a nova senha.")

    expect((await entrar(usuario.email, NOVA_SENHA)).status).toBe(200)
    expect((await entrar(usuario.email, SENHA_PADRAO)).status).toBe(401)
    // A sessão aberta antes da troca caiu.
    expect((await request(app).post("/auth/refresh").send({ refreshToken })).status).toBe(401)
    expect(await prisma.auditoria.count({ where: { acao: "REDEFINIR_SENHA", entidadeId: usuario.id } })).toBe(1)

    const reuso = await redefinir({
      tokenRecuperacao: token,
      novaSenha: "outra-senha-789",
      confirmarSenha: "outra-senha-789",
    })
    expect(reuso.status).toBe(400)
    expect(reuso.body.message).toBe("Link de recuperação inválido ou expirado. Peça um novo.")
  })

  it("recusa link expirado, link substituído por um pedido novo e conta desativada", async () => {
    const { usuario } = await criarUsuario("PROFESSOR")
    const corpo = (tokenRecuperacao: string) => ({
      tokenRecuperacao,
      novaSenha: NOVA_SENHA,
      confirmarSenha: NOVA_SENHA,
    })

    const antigo = await pedirLink(usuario.email)
    const novo = await pedirLink(usuario.email)
    expect((await redefinir(corpo(antigo))).status).toBe(400)

    await prisma.tokenRecuperacaoSenha.updateMany({
      where: { usadoEm: null },
      data: { expiraEm: new Date(Date.now() - 1000) },
    })
    expect((await redefinir(corpo(novo))).status).toBe(400)

    const ativo = await pedirLink(usuario.email)
    await prisma.usuario.update({ where: { id: usuario.id }, data: { ativo: false } })
    expect((await redefinir(corpo(ativo))).status).toBe(400)

    expect((await redefinir(corpo("token-que-nao-existe"))).status).toBe(400)
    expect(await prisma.auditoria.count({ where: { acao: "REDEFINIR_SENHA" } })).toBe(0)
  })

  it("valida a nova senha sem gastar o link", async () => {
    const { usuario } = await criarUsuario("PROFESSOR")
    const token = await pedirLink(usuario.email)

    expect((await redefinir({ novaSenha: NOVA_SENHA, confirmarSenha: NOVA_SENHA })).status).toBe(400)
    expect((await redefinir({ tokenRecuperacao: token, novaSenha: "curta", confirmarSenha: "curta" })).status).toBe(400)
    const diferente = await redefinir({
      tokenRecuperacao: token,
      novaSenha: NOVA_SENHA,
      confirmarSenha: "outra-coisa-123",
    })
    expect(diferente.status).toBe(400)
    expect(diferente.body.message).toBe("A senha e a confirmação de senha devem ser iguais.")

    expect(
      (await redefinir({ tokenRecuperacao: token, novaSenha: NOVA_SENHA, confirmarSenha: NOVA_SENHA })).status,
    ).toBe(200)
  })
})
