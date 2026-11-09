import express from "express"
import cors from "cors"
import helmet from "helmet"
import { env } from "./lib/env"
import { contextoMiddleware } from "./lib/contexto"
import { apiDocsEnabled, createApiDocsRouter } from "./lib/api-docs"
import routes from "./routes/index"
import { errorHandler } from "./middlewares/error.middleware"

const app = express()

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

app.use(routes)

app.use(errorHandler) // sempre por último

export default app
