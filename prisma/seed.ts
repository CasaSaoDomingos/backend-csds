// prisma/seed.ts
// Roda os seeds em sequência (o Prisma executa o comando de seed sem shell,
// então `a && b` no prisma.config.ts não funciona).
import { execSync } from "node:child_process"

execSync("npx tsx prisma/seed-dominios.ts", { stdio: "inherit" })
execSync("npx tsx prisma/seed-admin.ts", { stdio: "inherit" })
