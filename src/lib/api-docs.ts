import fs from "node:fs"
import path from "node:path"
import { Router } from "express"
import swaggerUi from "swagger-ui-express"
import { parse } from "yaml"

// Contrato da API: fonte de verdade para o frontend (tipos gerados) e para os testes de contrato.
export const OPENAPI_PATH = path.resolve(__dirname, "../../docs/openapi.yaml")

export const loadOpenApi = (): Record<string, unknown> => parse(fs.readFileSync(OPENAPI_PATH, "utf8"))

// A documentação interativa fica fora do ar em produção.
export const apiDocsEnabled = (): boolean => process.env.NODE_ENV !== "production"

// GET /docs: Swagger UI. GET /docs/openapi.json: o contrato em JSON.
export const createApiDocsRouter = (): Router => {
  const spec = loadOpenApi()
  const router = Router()
  router.get("/openapi.json", (_req, res) => {
    res.json(spec)
  })
  router.use(
    "/",
    swaggerUi.serve,
    swaggerUi.setup(spec, {
      customSiteTitle: "API da Casa São Domingos Sávio",
      swaggerOptions: { persistAuthorization: true },
    }),
  )
  return router
}
