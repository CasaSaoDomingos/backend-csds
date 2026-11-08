import "dotenv/config"
import bcrypt from "bcrypt"
import { prisma } from "../lib/prisma"
import { BCRYPT_COST } from "../services/auth.service"

// Cria o primeiro ADMIN (não há cadastro público). Uso:
// npx tsx src/scripts/create-admin.ts
async function main() {
  const nome = process.env.ADMIN_NOME ?? "Administrador do Sistema"
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  const senha = process.env.ADMIN_SENHA

  if (!email || !senha || senha.length < 8 || senha.length > 72) {
    throw new Error("Informe ADMIN_EMAIL e ADMIN_SENHA (8 a 72 caracteres).")
  }

  if (await prisma.usuario.findUnique({ where: { email } })) {
    console.log("Já existe um usuário com este e-mail. Nada a fazer.")
    return
  }

  const senhaHash = await bcrypt.hash(senha, BCRYPT_COST)
  await prisma.usuario.create({ data: { nome, email, senhaHash, role: "ADMIN" } })
  console.log(`ADMIN criado: ${email}`)
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
