import express from "express"
import cors from "cors"
import helmet from "helmet"
import { env } from "./lib/env"
import { prisma } from "./lib/prisma"
import { contextoMiddleware } from "./lib/contexto"
import { apiDocsEnabled, createApiDocsRouter } from "./lib/api-docs"
import routes from "./routes/index"
import { errorHandler } from "./middlewares/error.middleware"

const app = express()

// Atrás de um proxy, o IP de quem chama vem no X-Forwarded-For. Confiar só nos últimos
// TRUST_PROXY endereços impede que alguém escape do limite de tentativas inventando o cabeçalho.
if (env.trustProxy > 0) {
  app.set("trust proxy", env.trustProxy)
}

// Contexto por requisição (quem está autenticado), usado pela auditoria.
app.use(contextoMiddleware)

// Documentação interativa (Swagger UI), só fora de produção. Fica antes do helmet porque
// a política de segurança de conteúdo padrão bloqueia os scripts da página.
if (apiDocsEnabled()) {
  app.use("/docs", createApiDocsRouter())
}

app.use(helmet())
app.use(cors({ origin: env.corsOrigins.length > 0 ? env.corsOrigins : false }))
app.use(express.json({ limit: "100kb" }))

app.get("/", (_req, res) => {
  res.status(200).json({ status: "Online", message: "API operacional" })
})

// Healthcheck: confirma que a API está no ar E que o banco responde (SELECT 1).
// 200 quando os dois estão ok; 503 quando o banco não responde.
app.get("/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`
    res.status(200).json({ status: "Online", banco: "conectado" })
  } catch {
    res.status(503).json({ status: "Offline", banco: "desconectado" })
  }
})

// O IP de quem chama, como a API o enxerga. Serve para acertar o TRUST_PROXY no deploy:
// o valor certo é o menor que faz aparecer o seu próprio IP.
app.get("/health/ip", (req, res) => {
  res.status(200).json({ ip: req.ip ?? null })
})

app.use(routes)

app.use(errorHandler) // sempre por último

export default app
