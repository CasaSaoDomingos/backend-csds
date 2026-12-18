import "dotenv/config"
import { prisma } from "../lib/prisma"
import { gerarApiKey } from "../lib/integracao"

// Cria, troca ou desativa a API Key de um módulo. Uso:
//   npm run integracao:chave -- <modulo>              cria a chave, ou troca a atual por uma nova
//   npm run integracao:chave -- <modulo> --desativar  desativa a chave do módulo
// A chave aparece só uma vez, no terminal: o banco guarda apenas o hash.
async function main() {
  const [modulo, opcao] = process.argv.slice(2)
  if (!modulo || !/^[a-z0-9-]{2,60}$/.test(modulo)) {
    throw new Error("Informe o nome do módulo em minúsculas, com letras, números e hífen (ex.: nutricao-externa).")
  }

  if (opcao === "--desativar") {
    const { count } = await prisma.chaveIntegracao.updateMany({
      where: { moduloOrigem: modulo },
      data: { ativo: false },
    })
    console.log(count ? `Chave do módulo "${modulo}" desativada.` : `O módulo "${modulo}" não tem chave.`)
    return
  }
  if (opcao !== undefined) throw new Error(`Opção desconhecida: ${opcao}`)

  const { chave, hash, prefixo } = gerarApiKey()
  await prisma.chaveIntegracao.upsert({
    where: { moduloOrigem: modulo },
    create: { moduloOrigem: modulo, apiKeyHash: hash, prefixo },
    update: { apiKeyHash: hash, prefixo, ativo: true },
  })
  console.log(`API Key do módulo "${modulo}" (guarde agora, ela não aparece de novo):\n\n${chave}\n`)
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
