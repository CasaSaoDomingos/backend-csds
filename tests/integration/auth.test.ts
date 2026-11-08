import request from "supertest"
import { beforeEach, describe, expect, it } from "vitest"
import app from "../../src/app"
import { prisma } from "../../src/lib/prisma"
import { resetDatabase } from "../support/database"
import { criarUsuario, SENHA_PADRAO } from "../support/factories"

beforeEach(resetDatabase)

describe("POST /auth/login", () => {
  it("devolve o token e o usuário sem o hash da senha", async () => {
    const { usuario } = await criarUsuario("COORDENADOR")

    const res = await request(app).post("/auth/login").send({ email: usuario.email.toUpperCase(), senha: SENHA_PADRAO })

    expect(res.status).toBe(200)
    expect(res.body.token).toEqual(expect.any(String))
    expect(res.body.user.id).toBe(usuario.id)
    expect(res.body.user).not.toHaveProperty("senhaHash")

    const atualizado = await prisma.usuario.findUniqueOrThrow({ where: { id: usuario.id } })
    expect(atualizado.ultimoLoginEm).not.toBeNull()
  })

  it("responde com mensagem genérica para e-mail inexistente e senha errada", async () => {
    const { usuario } = await criarUsuario()

    const semUsuario = await request(app).post("/auth/login").send({ email: "nao@existe.org", senha: SENHA_PADRAO })
    const senhaErrada = await request(app).post("/auth/login").send({ email: usuario.email, senha: "outra-senha" })

    expect(semUsuario.status).toBe(401)
    expect(senhaErrada.status).toBe(401)
    expect(semUsuario.body.message).toBe("E-mail ou senha inválidos.")
    expect(senhaErrada.body.message).toBe(semUsuario.body.message)
  })

  it("exige e-mail e senha", async () => {
    const res = await request(app).post("/auth/login").send({ email: "a@b.org" })
    expect(res.status).toBe(400)
  })

  it("devolve 400 para JSON malformado", async () => {
    const res = await request(app).post("/auth/login").set("Content-Type", "application/json").send("{ruim")
    expect(res.status).toBe(400)
    expect(res.body.message).toBe("JSON inválido no corpo da requisição.")
  })
})

describe("autenticação nas rotas protegidas", () => {
  it("recusa requisição sem token, com formato errado ou com token inválido", async () => {
    expect((await request(app).get("/auth/me")).status).toBe(401)
    expect((await request(app).get("/auth/me").set("Authorization", "Token abc")).status).toBe(401)
    expect((await request(app).get("/auth/me").set("Authorization", "Bearer abc")).status).toBe(401)
  })

  it("devolve o perfil do usuário autenticado", async () => {
    const { usuario, auth } = await criarUsuario("PROFESSOR")
    const res = await request(app).get("/auth/me").set("Authorization", auth)
    expect(res.status).toBe(200)
    expect(res.body.id).toBe(usuario.id)
  })

  it("usuário desativado perde o acesso imediatamente, mesmo com token válido", async () => {
    const { usuario, auth } = await criarUsuario("COORDENADOR")
    await prisma.usuario.update({ where: { id: usuario.id }, data: { ativo: false } })

    const res = await request(app).get("/auth/me").set("Authorization", auth)
    expect(res.status).toBe(401)
  })
})
