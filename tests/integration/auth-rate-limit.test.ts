import request from "supertest"
import { beforeAll, describe, expect, it } from "vitest"
import app from "../../src/app"
import { resetDatabase } from "../support/database"

// Arquivo separado: o limitador guarda as tentativas em memória durante todo o arquivo.
beforeAll(resetDatabase)

describe("limite de tentativas de login", () => {
  it("bloqueia a partir da 11ª tentativa em 15 minutos", async () => {
    const tentar = () => request(app).post("/auth/login").send({ email: "alguem@teste.org", senha: "errada-123" })

    for (let i = 0; i < 10; i++) {
      expect((await tentar()).status).toBe(401)
    }

    const bloqueada = await tentar()
    expect(bloqueada.status).toBe(429)
    expect(bloqueada.body.message).toBe("Muitas tentativas. Tente novamente mais tarde.")
  })

  it("renovação e logout: bloqueia a partir do 31º pedido em 15 minutos", async () => {
    const renovar = () => request(app).post("/auth/refresh").send({ refreshToken: "token-inexistente" })

    for (let i = 0; i < 29; i++) {
      expect((await renovar()).status).toBe(401)
    }
    // Logout conta no mesmo limite.
    expect((await request(app).post("/auth/logout").send({ refreshToken: "token-inexistente" })).status).toBe(200)

    expect((await renovar()).status).toBe(429)
  })
})
