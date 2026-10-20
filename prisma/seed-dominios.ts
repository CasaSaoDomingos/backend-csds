// prisma/seed-dominios.ts
// Popula as tabelas de domínio usadas pela ficha cadastral e pelo índice de
// vulnerabilidade social. É idempotente: pode rodar quantas vezes quiser; só cria
// o que ainda não existe e NÃO sobrescreve ajustes feitos depois pela coordenação.
//
// Uso: npm run db:seed  (roda este arquivo e depois o seed-admin)

import "dotenv/config"
import { PrismaClient } from "@prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  throw new Error("DATABASE_URL não configurada no .env")
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl, max: 1 }),
})

// baixa = conta como "baixa escolaridade" no índice de vulnerabilidade.
// Ajustável depois em PUT /dominios/escolaridades/:id.
const ESCOLARIDADES = [
  { nome: "Não estudou", ordem: 1, baixa: true },
  { nome: "Fundamental incompleto", ordem: 2, baixa: true },
  { nome: "Fundamental completo", ordem: 3, baixa: false },
  { nome: "Ensino médio", ordem: 4, baixa: false },
  { nome: "Ensino superior", ordem: 5, baixa: false },
]

// precaria = conta como "moradia precária" no índice. Ajustável em PUT /dominios/tipos-moradia/:id.
const TIPOS_MORADIA = [
  { nome: "Própria", precaria: false },
  { nome: "Alugada", precaria: false },
  { nome: "Cedida", precaria: false },
  { nome: "Financiada", precaria: false },
  { nome: "Improvisada ou precária", precaria: true },
]

const RESTRICOES_ALIMENTARES = ["Intolerância à lactose", "Alergia ao glúten", "Outras alergias alimentares"]

async function main() {
  for (const e of ESCOLARIDADES) {
    await prisma.escolaridade.upsert({ where: { nome: e.nome }, update: {}, create: e })
  }
  for (const m of TIPOS_MORADIA) {
    await prisma.tipoMoradia.upsert({ where: { nome: m.nome }, update: {}, create: m })
  }
  for (const nome of RESTRICOES_ALIMENTARES) {
    await prisma.restricaoAlimentar.upsert({ where: { nome }, update: {}, create: { nome } })
  }
  console.log("Tabelas de domínio prontas (escolaridades, tipos de moradia, restrições alimentares).")
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
