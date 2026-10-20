// prisma/seed-admin.ts
// Cria (ou atualiza) o usuário ADMIN inicial.
//
// Uso:
//   npm run db:seed
// Variáveis lidas do .env (todas opcionais, exceto ADMIN_SENHA):
//   ADMIN_NOME   (padrão: "Lucas Barbosa Graciano")
//   ADMIN_EMAIL  (padrão: "barbosa.devlucas07@gmail.com")
//   ADMIN_SENHA  (obrigatória, 6 a 72 caracteres)
//
// Rodar de novo é seguro: se o e-mail já existe, o usuário vira ADMIN ativo
// e a senha é redefinida para o valor atual de ADMIN_SENHA.

import "dotenv/config"
import bcrypt from "bcrypt"
import { PrismaClient } from "@prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  throw new Error("DATABASE_URL não configurada no .env")
}

// Prisma 7 exige o driver adapter (mesmo setup do src/lib/prisma.ts).
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl, max: 1 }),
})

// Mesmo custo do login (src/services/auth.service.ts).
const BCRYPT_COST = 12

async function main() {
  const nome = process.env.ADMIN_NOME?.trim() || "Lucas Barbosa Graciano"
  // O login faz trim().toLowerCase(), então o seed grava o e-mail normalizado.
  const email = (process.env.ADMIN_EMAIL?.trim() || "barbosa.devlucas07@gmail.com").toLowerCase()
  const senha = process.env.ADMIN_SENHA ?? process.env.ADMIN_PASSWORD

  if (!senha || senha.length < 8 || senha.length > 72) {
    throw new Error("Defina ADMIN_SENHA no .env (8 a 72 caracteres).")
  }

  const senhaHash = await bcrypt.hash(senha, BCRYPT_COST)

  const admin = await prisma.usuario.upsert({
    where: { email },
    update: { nome, senhaHash, role: "ADMIN", ativo: true },
    create: { nome, email, senhaHash, role: "ADMIN", ativo: true },
  })

  console.log(`Admin pronto: ${admin.email} (id ${admin.id})`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())