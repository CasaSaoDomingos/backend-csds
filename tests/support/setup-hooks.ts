import { afterAll } from "vitest"
import { prisma } from "../../src/lib/prisma"

// Carregado depois de setup-env.ts, quando as variáveis de ambiente já estão definidas.
afterAll(async () => {
  await prisma.$disconnect()
})
