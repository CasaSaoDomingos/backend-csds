import request from "supertest"
import { afterEach, describe, expect, it, vi } from "vitest"
import type appTipo from "../../src/app"

// O app lê NODE_ENV ao ser carregado: cada teste importa uma instância nova.
const carregarApp = async (nodeEnv: string) => {
  vi.resetModules()
  process.env.NODE_ENV = nodeEnv
  // Em produção, a API não inicia sem o envio de e-mail da recuperação de senha.
  if (nodeEnv === "production") {
    process.env.SMTP_HOST = "smtp.exemplo.org"
    process.env.FRONTEND_URL = "https://app.exemplo.org"
  }
  const modulo = (await import("../../src/app.js")) as unknown as { default: typeof appTipo }
  return modulo.default
}

afterEach(() => {
  process.env.NODE_ENV = "test"
  delete process.env.SMTP_HOST
  delete process.env.FRONTEND_URL
})

describe("documentação interativa da API", () => {
  it("serve o Swagger UI e o contrato fora de produção", async () => {
    const app = await carregarApp("development")

    const pagina = await request(app).get("/docs/")
    expect(pagina.status).toBe(200)
    expect(pagina.text).toContain("swagger-ui")

    const contrato = await request(app).get("/docs/openapi.json")
    expect(contrato.status).toBe(200)
    expect(contrato.body.openapi).toBe("3.1.0")
    expect(Object.keys(contrato.body.paths).length).toBeGreaterThan(0)
  })

  it("não expõe /docs em produção", async () => {
    const app = await carregarApp("production")

    expect((await request(app).get("/docs/")).status).toBe(404)
    expect((await request(app).get("/docs/openapi.json")).status).toBe(404)
  })
})
