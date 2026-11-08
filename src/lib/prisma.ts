import { PrismaClient } from "@prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"

const databaseUrl = process.env.DATABASE_URL

if (!databaseUrl) {
  throw new Error("DATABASE_URL não configurada no .env")
}

// Postgres (local ou Render): a connection string já traz host, porta, usuário, senha e banco.
const adapter = new PrismaPg({ connectionString: databaseUrl, max: 5 })

export const prisma = new PrismaClient({ adapter })
