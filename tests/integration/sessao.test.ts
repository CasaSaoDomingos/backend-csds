import request from "supertest"
import { beforeEach, describe, expect, it } from "vitest"
import app from "../../src/app"
import { prisma } from "../../src/lib/prisma"
import { emitirCredenciais } from "../../src/lib/sessao"
import { resetDatabase } from "../support/database"
import { criarUsuario, SENHA_PADRAO } from "../support/factories"

beforeEach(resetDatabase)

type Usuario = Awaited<ReturnType<typeof criarUsuario>>["usuario"]

// Login pela API: limitado a 10 por IP em 15 minutos, por isso só nos dois primeiros testes.
const loginHttp = async (usuario: Usuario) => {
  const res = await request(app).post("/auth/login").send({ email: usuario.email, senha: SENHA_PADRAO })
  expect(res.status).toBe(200)
  return res.body as { token: string; refreshToken: string; refreshTokenExpiraEm: string }
}

// Nos demais, a sessão é aberta pela mesma função que o login usa.
const login = (usuario: Usuario) => emitirCredenciais(prisma, usuario.id)

const renovar = (refreshToken: unknown) => request(app).post("/auth/refresh").send({ refreshToken })
const perfil = (token: string) => request(app).get("/auth/me").set("Authorization", `Bearer ${token}`)

describe("login com refresh token", () => {
  it("devolve token de acesso, refresh token e a validade", async () => {
    const { usuario } = await criarUsuario("PROFESSOR")
    const sessao = await loginHttp(usuario)

    expect(sessao.refreshToken).toEqual(expect.any(String))
    expect(new Date(sessao.refreshTokenExpiraEm).getTime()).toBeGreaterThan(Date.now())
    expect((await perfil(sessao.token)).status).toBe(200)
  })

  it("guarda só o hash do refresh token", async () => {
    const { usuario } = await criarUsuario("PROFESSOR")
    const { refreshToken } = await loginHttp(usuario)

    const linhas = await prisma.sessaoUsuario.findMany({ where: { usuarioId: usuario.id } })
    expect(linhas.length).toBeGreaterThan(0)
    for (const linha of linhas) expect(linha.tokenHash).toMatch(/^[0-9a-f]{64}$/)
    expect(JSON.stringify(linhas)).not.toContain(refreshToken)
  })
})

describe("POST /auth/refresh", () => {
  it("o token renovado funciona e o anterior é rejeitado", async () => {
    const { usuario } = await criarUsuario("PROFESSOR")
    const primeira = await login(usuario)

    const res = await renovar(primeira.refreshToken)
    expect(res.status).toBe(200)
    expect(res.body.refreshToken).not.toBe(primeira.refreshToken)
    expect((await perfil(res.body.token)).status).toBe(200)

    // O token de acesso anterior continua valendo até expirar: é a mesma sessão.
    expect((await perfil(primeira.token)).status).toBe(200)
  })

  it("reusar um token já rotacionado revoga toda a família daquele login", async () => {
    const { usuario } = await criarUsuario("PROFESSOR")
    const primeira = await login(usuario)
    const outroAparelho = await login(usuario)
    const segunda = (await renovar(primeira.refreshToken)).body

    expect((await renovar(primeira.refreshToken)).status).toBe(401)

    // O par legítimo da família também caiu...
    expect((await renovar(segunda.refreshToken)).status).toBe(401)
    expect((await perfil(segunda.token)).status).toBe(401)
    // ...mas o outro login continua.
    expect((await perfil(outroAparelho.token)).status).toBe(200)
    expect((await renovar(outroAparelho.refreshToken)).status).toBe(200)

    const auditoria = await prisma.auditoria.findMany({ where: { acao: "TOKEN_REUTILIZADO" } })
    expect(auditoria).toHaveLength(1)
    expect(auditoria[0].usuarioId).toBe(usuario.id)
  })

  it("rejeita refresh token expirado, desconhecido ou ausente", async () => {
    const { usuario } = await criarUsuario("PROFESSOR")
    const { refreshToken } = await login(usuario)
    await prisma.sessaoUsuario.updateMany({
      where: { usuarioId: usuario.id },
      data: { expiraEm: new Date(Date.now() - 1000) },
    })

    expect((await renovar(refreshToken)).status).toBe(401)
    expect((await renovar("token-que-nao-existe")).status).toBe(401)
    expect((await renovar(undefined)).status).toBe(400)
    expect((await renovar(123)).status).toBe(400)
  })

  it("não aceita o token de acesso no lugar do refresh token", async () => {
    const { usuario } = await criarUsuario("PROFESSOR")
    const { token } = await login(usuario)
    expect((await renovar(token)).status).toBe(401)
  })
})

describe("POST /auth/logout", () => {
  it("depois do logout, o refresh e o token de acesso retornam 401", async () => {
    const { usuario } = await criarUsuario("PROFESSOR")
    const sessao = await login(usuario)

    const res = await request(app).post("/auth/logout").send({ refreshToken: sessao.refreshToken })
    expect(res.status).toBe(200)

    expect((await renovar(sessao.refreshToken)).status).toBe(401)
    expect((await perfil(sessao.token)).status).toBe(401)
    expect(await prisma.auditoria.count({ where: { acao: "LOGOUT", usuarioId: usuario.id } })).toBe(1)
  })

  it("responde igual para token desconhecido e repetido", async () => {
    const { usuario } = await criarUsuario("PROFESSOR")
    const { refreshToken } = await login(usuario)

    expect((await request(app).post("/auth/logout").send({ refreshToken: "desconhecido" })).status).toBe(200)
    expect((await request(app).post("/auth/logout").send({ refreshToken })).status).toBe(200)
    expect((await request(app).post("/auth/logout").send({ refreshToken })).status).toBe(200)
    expect((await request(app).post("/auth/logout").send({})).status).toBe(400)
  })
})

describe("revogação de todas as sessões", () => {
  it("trocar a senha encerra todas as sessões do usuário", async () => {
    const { usuario } = await criarUsuario("PROFESSOR")
    const a = await login(usuario)
    const b = await login(usuario)

    const res = await request(app)
      .put(`/usuarios/${usuario.id}`)
      .set("Authorization", `Bearer ${a.token}`)
      .send({ senha: "nova-senha-123", confirmarSenha: "nova-senha-123", senhaAtual: SENHA_PADRAO })
    expect(res.status).toBe(200)

    for (const sessao of [a, b]) {
      expect((await perfil(sessao.token)).status).toBe(401)
      expect((await renovar(sessao.refreshToken)).status).toBe(401)
    }
  })

  it("usuário desativado perde o acesso imediatamente", async () => {
    const admin = await criarUsuario("ADMIN")
    const { usuario } = await criarUsuario("PROFESSOR")
    const sessao = await login(usuario)

    expect((await request(app).delete(`/usuarios/${usuario.id}`).set("Authorization", admin.auth)).status).toBe(200)

    expect((await perfil(sessao.token)).status).toBe(401)
    expect((await renovar(sessao.refreshToken)).status).toBe(401)
    const abertas = await prisma.sessaoUsuario.count({ where: { usuarioId: usuario.id, revogadaEm: null } })
    expect(abertas).toBe(0)
  })

  it("desativar pela edição (ativo: false) também encerra as sessões", async () => {
    const admin = await criarUsuario("ADMIN")
    const { usuario } = await criarUsuario("PROFESSOR")
    const sessao = await login(usuario)

    const res = await request(app)
      .put(`/usuarios/${usuario.id}`)
      .set("Authorization", admin.auth)
      .send({ ativo: false })
    expect(res.status).toBe(200)
    expect((await renovar(sessao.refreshToken)).status).toBe(401)
  })
})
