import { execSync } from "node:child_process"
import { Client } from "pg"
import { databaseName, resolveTestDatabaseUrl } from "./test-database"

// Roda uma vez antes de todos os testes: cria o banco de testes, se ainda não
// existir, e aplica as migrações.
export default async function globalSetup(): Promise<void> {
  const url = resolveTestDatabaseUrl()
  const nome = databaseName(url)

  const adminUrl = new URL(url)
  adminUrl.pathname = "/postgres"
  const admin = new Client({ connectionString: adminUrl.toString() })
  await admin.connect()
  try {
    const existe = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [nome])
    if (existe.rowCount === 0) {
      await admin.query(`CREATE DATABASE "${nome.replace(/"/g, '""')}"`)
    }
  } finally {
    await admin.end()
  }

  execSync("npx prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  })
}
