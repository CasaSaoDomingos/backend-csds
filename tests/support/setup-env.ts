import { resolveTestDatabaseUrl } from "./test-database"

// Primeiro arquivo de setup, executado antes de qualquer import da aplicação:
// src/lib/prisma.ts e src/lib/env.ts leem estas variáveis ao serem carregados.
process.env.NODE_ENV = "test"
process.env.DATABASE_URL = resolveTestDatabaseUrl()
process.env.JWT_SECRET = "segredo-de-teste-com-mais-de-trinta-e-dois-caracteres"
process.env.JWT_EXPIRES_IN = "1h"
