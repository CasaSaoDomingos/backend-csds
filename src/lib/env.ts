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

const producao = process.env.NODE_ENV === "production"

// Validade do link de "esqueci minha senha", em minutos.
const recuperacaoSenhaMinutos = Number(process.env.RECUPERACAO_SENHA_MINUTOS ?? "30")
if (!Number.isInteger(recuperacaoSenhaMinutos) || recuperacaoSenhaMinutos < 5 || recuperacaoSenhaMinutos > 1440) {
  throw new Error("RECUPERACAO_SENHA_MINUTOS deve ser um número inteiro de 5 a 1440.")
}

// Endereço do frontend, usado no link de recuperação de senha enviado por e-mail.
const frontendUrl = (process.env.FRONTEND_URL?.trim() || (producao ? "" : "http://localhost:3000")).replace(/\/+$/, "")
if (!frontendUrl) {
  throw new Error("FRONTEND_URL é obrigatório em produção (endereço do frontend, para o link de recuperação de senha).")
}

// Envio de e-mail. Em produção é obrigatório: sem ele, ninguém recupera a senha.
const smtpHost = process.env.SMTP_HOST?.trim()
if (producao && !smtpHost) {
  throw new Error("SMTP_HOST é obrigatório em produção (envio do e-mail de recuperação de senha).")
}
const smtpPorta = Number(process.env.SMTP_PORTA ?? "587")
if (!Number.isInteger(smtpPorta) || smtpPorta < 1 || smtpPorta > 65535) {
  throw new Error("SMTP_PORTA deve ser um número de porta válido.")
}
const smtp = smtpHost
  ? {
      host: smtpHost,
      porta: smtpPorta,
      seguro: process.env.SMTP_SEGURO === "true",
      usuario: process.env.SMTP_USUARIO?.trim() || null,
      senha: process.env.SMTP_SENHA ?? "",
      remetente: process.env.SMTP_REMETENTE?.trim() || "Casa São Domingos Sávio <nao-responda@localhost>",
    }
  : null

// Quantos proxies ficam entre a internet e a API (o do Render, por exemplo). Com 0, o padrão,
// o IP de quem chama é o da conexão. Atrás de um proxy, sem isso, todas as requisições parecem
// vir do proxy e dividem o mesmo limite de tentativas (10 logins a cada 15 minutos para todos).
const trustProxy = Number(process.env.TRUST_PROXY?.trim() || "0")
if (!Number.isInteger(trustProxy) || trustProxy < 0 || trustProxy > 10) {
  throw new Error("TRUST_PROXY deve ser um número inteiro de 0 a 10 (quantos proxies ficam na frente da API).")
}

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
  recuperacaoSenhaMinutos,
  frontendUrl,
  trustProxy,
  smtp,
  contato: {
    email: textoOpcional(process.env.CONTATO_EMAIL),
    telefone: textoOpcional(process.env.CONTATO_TELEFONE),
    endereco: textoOpcional(process.env.CONTATO_ENDERECO),
    instagram: textoOpcional(process.env.CONTATO_INSTAGRAM),
  },
}
