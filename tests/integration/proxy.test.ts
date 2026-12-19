import type { Express } from "express"
import request from "supertest"
import { afterAll, describe, expect, it, vi } from "vitest"
import app from "../../src/app"
import type { prisma as prismaTipo } from "../../src/lib/prisma"

// env.ts lê as variáveis ao ser importado: para testar outro TRUST_PROXY, a API é carregada de novo.
const desconectar: Array<() => Promise<void>> = []

const carregarApi = async (trustProxy: string): Promise<Express> => {
  vi.resetModules()
  process.env.TRUST_PROXY = trustProxy
  try {
    const { default: api } = (await import("../../src/app.js")) as unknown as { default: Express }
    const { prisma } = (await import("../../src/lib/prisma.js")) as unknown as { prisma: typeof prismaTipo }
    desconectar.push(() => prisma.$disconnect())
    return api
  } finally {
    delete process.env.TRUST_PROXY
  }
}

afterAll(async () => {
  await Promise.all(desconectar.map((fn) => fn()))
})

const ipVisto = async (api: Express, xForwardedFor: string) =>
  (await request(api).get("/health/ip").set("X-Forwarded-For", xForwardedFor)).body.ip

describe("API atrás de proxy (TRUST_PROXY)", () => {
  it("sem TRUST_PROXY, ignora o X-Forwarded-For", async () => {
    const resposta = await request(app).get("/health/ip").set("X-Forwarded-For", "203.0.113.7")

    expect(resposta.status).toBe(200)
    expect(resposta.body.ip).toBeTruthy()
    expect(resposta.body.ip).not.toBe("203.0.113.7")
  })

  it("com TRUST_PROXY=1, usa o IP que o proxy acrescentou e ignora o que foi inventado antes dele", async () => {
    const api = await carregarApi("1")

    expect(await ipVisto(api, "203.0.113.7")).toBe("203.0.113.7")
    expect(await ipVisto(api, "198.51.100.9, 203.0.113.7")).toBe("203.0.113.7")
  })

  it("com TRUST_PROXY=2, pula os dois últimos proxies", async () => {
    const api = await carregarApi("2")

    expect(await ipVisto(api, "198.51.100.9, 203.0.113.7, 192.0.2.1")).toBe("203.0.113.7")
  })

  it("com TRUST_PROXY=1, cada pessoa tem o próprio limite de tentativas de login", async () => {
    const api = await carregarApi("1")
    const tentar = (ip: string) =>
      request(api)
        .post("/auth/login")
        .set("X-Forwarded-For", ip)
        .send({ email: "ninguem@teste.org", senha: "errada-123" })

    for (let i = 0; i < 10; i++) {
      expect((await tentar("203.0.113.7")).status).toBe(401)
    }
    expect((await tentar("203.0.113.7")).status).toBe(429)

    // Outra pessoa, atrás do mesmo proxy, continua podendo entrar.
    expect((await tentar("203.0.113.8")).status).toBe(401)
  })

  it.each(["abc", "-1", "11", "1.5"])("recusa TRUST_PROXY=%s", async (valor) => {
    await expect(carregarApi(valor)).rejects.toThrow("TRUST_PROXY deve ser um número inteiro de 0 a 10")
  })
})
