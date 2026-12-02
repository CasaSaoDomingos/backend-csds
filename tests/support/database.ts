import { prisma } from "../../src/lib/prisma"
import { databaseName } from "./test-database"

// Apaga os dados de todas as tabelas, preservando o histórico de migrações.
export const resetDatabase = async (): Promise<void> => {
  const nome = databaseName(process.env.DATABASE_URL ?? "")
  if (!nome.endsWith("_test")) {
    throw new Error(`resetDatabase recusado fora do banco de testes ("${nome}").`)
  }

  const tabelas = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
  `
  if (tabelas.length === 0) return

  const lista = tabelas.map((t) => `"public"."${t.tablename}"`).join(", ")
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${lista} RESTART IDENTITY CASCADE`)
}
