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

export const env = {
  jwtSecret,
  // Token de acesso curto: a sessão continua com o refresh token (POST /auth/refresh).
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "15m",
  refreshTokenDias,
  // Ex.: CORS_ORIGIN=https://meu-front.com,http://localhost:5173
  corsOrigins: (process.env.CORS_ORIGIN ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean),
}
