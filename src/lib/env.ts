const jwtSecret = process.env.JWT_SECRET

if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error(
    "JWT_SECRET ausente ou curto (mínimo 32 caracteres). Gere um com: " +
      "node -e \"console.log(require('crypto').randomBytes(48).toString('hex'))\"",
  )
}

export const env = {
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "1h",
  // Ex.: CORS_ORIGIN=https://meu-front.com,http://localhost:5173
  corsOrigins: (process.env.CORS_ORIGIN ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean),
}
