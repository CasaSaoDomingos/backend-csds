const jwtSecret = process.env.JWT_SECRET

if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error(
    "JWT_SECRET ausente ou curto (mínimo 32 caracteres). Gere um com: " +
      "node -e \"console.log(require('crypto').randomBytes(48).toString('hex'))\"",
  )
}

const refreshTokenDias = Number(process.env.REFRESH_TOKEN_DIAS ?? "30")
if (!Number.isInteger(refreshTokenDias) || refreshTokenDias < 1 || refreshTokenDias > 365) {
  throw new Error("REFRESH_TOKEN_DIAS deve ser um número inteiro de 1 a 365.")
}

// Mínimo de avaliações para a criança entrar no ranking de comportamento, para que uma
// única aula com 5 estrelas não leve ninguém ao topo.
const parseMinAvaliacoes = (raw: string | undefined, padrao: number, nome: string): number => {
  if (raw === undefined || raw.trim() === "") return padrao
  const n = Number(raw)
  if (!Number.isInteger(n) || n < 1) {
    throw new Error(`${nome} deve ser um número inteiro maior ou igual a 1.`)
  }
  return n
}
const rankingMinAvaliacoesMes = parseMinAvaliacoes(
  process.env.RANKING_MIN_AVALIACOES_MES,
  4,
  "RANKING_MIN_AVALIACOES_MES",
)
const rankingMinAvaliacoesAno = parseMinAvaliacoes(
  process.env.RANKING_MIN_AVALIACOES_ANO,
  20,
  "RANKING_MIN_AVALIACOES_ANO",
)

// Contato exibido na página pública. Opcional: o que não estiver configurado vai como null.
const textoOpcional = (raw: string | undefined): string | null => raw?.trim() || null

export const env = {
  jwtSecret,
  // Token de acesso curto: a sessão continua com o refresh token (POST /auth/refresh).
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "15m",
  refreshTokenDias,
  rankingMinAvaliacoesMes,
  rankingMinAvaliacoesAno,
  // Ex.: CORS_ORIGIN=https://meu-front.com,http://localhost:5173
  corsOrigins: (process.env.CORS_ORIGIN ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean),
  contato: {
    email: textoOpcional(process.env.CONTATO_EMAIL),
    telefone: textoOpcional(process.env.CONTATO_TELEFONE),
    endereco: textoOpcional(process.env.CONTATO_ENDERECO),
    instagram: textoOpcional(process.env.CONTATO_INSTAGRAM),
  },
}
