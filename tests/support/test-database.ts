import "dotenv/config"

// Os testes de integração apagam todos os dados entre um teste e outro. Para nunca
// atingir o banco de desenvolvimento ou de produção, só aceitam bancos cujo nome
// termina em "_test".
//
// Ordem de escolha:
// 1. TEST_DATABASE_URL, quando definida (é o caso da CI).
// 2. DATABASE_URL do .env com o nome do banco trocado para "<nome>_test".
export const resolveTestDatabaseUrl = (): string => {
  const explicit = process.env.TEST_DATABASE_URL
  const base = explicit ?? process.env.DATABASE_URL
  if (!base) {
    throw new Error("Defina TEST_DATABASE_URL (ou DATABASE_URL no .env) para rodar os testes.")
  }

  const url = new URL(base)
  if (!explicit) {
    url.pathname = `${url.pathname.replace(/^\//, "")}_test`
  }

  const nome = databaseName(url.toString())
  if (!nome.endsWith("_test")) {
    throw new Error(`Banco de testes recusado: "${nome}" não termina em "_test".`)
  }
  return url.toString()
}

export const databaseName = (connectionString: string): string =>
  decodeURIComponent(new URL(connectionString).pathname.replace(/^\//, ""))
