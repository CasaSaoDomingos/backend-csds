import { AppError } from "../middlewares/error.middleware"

// Validadores compartilhados entre os módulos. Mesmo estilo dos de usuario.service:
// recebem `unknown`, lançam AppError(400) e devolvem o valor já normalizado.

export const validateText = (value: unknown, label: string, min = 2, max = 100): string => {
  if (typeof value !== "string" || value.trim().length < min) {
    throw new AppError(`${label} deve ter pelo menos ${min} caracteres.`, 400)
  }
  if (value.trim().length > max) {
    throw new AppError(`${label} deve ter no máximo ${max} caracteres.`, 400)
  }
  return value.trim()
}

// Campo opcional: undefined/null/"" viram null (limpa o campo).
export const validateOptionalText = (value: unknown, label: string, max = 2000): string | null => {
  if (value === undefined || value === null) return null
  if (typeof value !== "string") {
    throw new AppError(`${label} deve ser um texto.`, 400)
  }
  const text = value.trim()
  if (text.length === 0) return null
  if (text.length > max) {
    throw new AppError(`${label} deve ter no máximo ${max} caracteres.`, 400)
  }
  return text
}

export const validateBoolean = (value: unknown, label: string): boolean => {
  if (typeof value !== "boolean") {
    throw new AppError(`O campo '${label}' deve ser booleano.`, 400)
  }
  return value
}

// Para filtros vindos da query string (?ativa=true). Ausente = sem filtro.
export const parseBooleanQuery = (value: unknown, label: string): boolean | undefined => {
  if (value === undefined) return undefined
  if (value === "true") return true
  if (value === "false") return false
  throw new AppError(`O filtro '${label}' deve ser true ou false.`, 400)
}

// "Judô Infantil" -> "judo-infantil"
export const slugify = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")

// Id (uuid) vindo do corpo da requisição.
export const validateRequiredId = (value: unknown, label: string): string => {
  if (typeof value !== "string" || value.trim().length === 0 || value.trim().length > 36) {
    throw new AppError(`O campo '${label}' é obrigatório.`, 400)
  }
  return value.trim()
}

export const validateEnum = <T extends string>(value: unknown, allowed: readonly T[], label: string): T => {
  if (typeof value !== "string" || !allowed.includes(value as T)) {
    throw new AppError(`Valor inválido para '${label}'. Use: ${allowed.join(", ")}.`, 400)
  }
  return value as T
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Opcional: undefined/null/"" viram null (limpa o campo).
export const validateOptionalEmail = (value: unknown, label = "O e-mail"): string | null => {
  if (value === undefined || value === null) return null
  if (typeof value !== "string") {
    throw new AppError(`${label} deve ser um texto.`, 400)
  }
  const email = value.trim().toLowerCase()
  if (email.length === 0) return null
  if (email.length > 191 || !EMAIL_REGEX.test(email)) {
    throw new AppError(`${label} informado é inválido.`, 400)
  }
  return email
}

// Guarda só os dígitos (DDD + número): o front formata na exibição.
export const validateCelular = (value: unknown): string => {
  const digits = typeof value === "string" ? value.replace(/\D/g, "") : ""
  if (digits.length < 10 || digits.length > 11) {
    throw new AppError("O celular deve ter 10 ou 11 dígitos (com DDD).", 400)
  }
  return digits
}

// "2015-03-10" -> Date em UTC (coluna @db.Date, sem horário).
export const validateDateOnly = (value: unknown, label: string): Date => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new AppError(`${label} deve estar no formato AAAA-MM-DD.`, 400)
  }
  const date = new Date(`${value}T00:00:00.000Z`)
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new AppError(`${label} é uma data inválida.`, 400)
  }
  return date
}

// Filtro de texto vindo da query string (?q=ana). Ausente ou vazio = sem filtro.
export const parseStringQuery = (value: unknown, label: string, max = 100): string | undefined => {
  if (value === undefined) return undefined
  if (typeof value !== "string") {
    throw new AppError(`O filtro '${label}' deve ser um texto.`, 400)
  }
  const text = value.trim()
  if (text.length === 0) return undefined
  if (text.length > max) {
    throw new AppError(`O filtro '${label}' deve ter no máximo ${max} caracteres.`, 400)
  }
  return text
}

// Lista de ids vinda do corpo (sem repetidos).
export const validateIdList = (value: unknown, label: string, max = 20): string[] => {
  if (!Array.isArray(value)) {
    throw new AppError(`O campo '${label}' deve ser uma lista.`, 400)
  }
  if (value.length > max) {
    throw new AppError(`O campo '${label}' aceita no máximo ${max} itens.`, 400)
  }
  return Array.from(new Set(value.map((item) => validateRequiredId(item, label))))
}

// Número dentro de um intervalo, arredondado para `decimals` casas.
export const validateNumber = (value: unknown, label: string, min: number, max: number, decimals = 2): number => {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    throw new AppError(`${label} deve ser um número entre ${min} e ${max}.`, 400)
  }
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

// ---------------------------------------------------------------------------
// Validadores da ficha cadastral (minuta). Todos os "opcionais" aceitam
// undefined/null/"" e devolvem null, para que o PUT consiga limpar o campo.
// ---------------------------------------------------------------------------

// Remove espaços nas pontas e repetidos no meio ("  Vila   Nova " -> "Vila Nova").
export const normalizeSpaces = (text: string): string => text.trim().replace(/\s+/g, " ")

export const validateOptionalShortText = (value: unknown, label: string, max = 100): string | null => {
  const text = validateOptionalText(value, label, max)
  return text === null ? null : normalizeSpaces(text)
}

// CPF: só dígitos, 11 posições, com conferência dos dígitos verificadores.
export const validateOptionalCpf = (value: unknown): string | null => {
  if (value === undefined || value === null) return null
  if (typeof value !== "string") throw new AppError("O CPF deve ser um texto.", 400)
  const digits = value.replace(/\D/g, "")
  if (digits.length === 0) return null
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) {
    throw new AppError("O CPF informado é inválido.", 400)
  }
  const calc = (len: number): number => {
    let sum = 0
    for (let i = 0; i < len; i++) sum += Number(digits[i]) * (len + 1 - i)
    const rest = (sum * 10) % 11
    return rest === 10 ? 0 : rest
  }
  if (calc(9) !== Number(digits[9]) || calc(10) !== Number(digits[10])) {
    throw new AppError("O CPF informado é inválido.", 400)
  }
  return digits
}

export const validateOptionalCep = (value: unknown): string | null => {
  if (value === undefined || value === null) return null
  if (typeof value !== "string") throw new AppError("O CEP deve ser um texto.", 400)
  const digits = value.replace(/\D/g, "")
  if (digits.length === 0) return null
  if (digits.length !== 8) throw new AppError("O CEP deve ter 8 dígitos.", 400)
  return digits
}

const UFS = [
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO",
] as const

export const validateOptionalUf = (value: unknown, label = "A UF"): string | null => {
  if (value === undefined || value === null) return null
  if (typeof value !== "string") throw new AppError(`${label} deve ser um texto.`, 400)
  const uf = value.trim().toUpperCase()
  if (uf.length === 0) return null
  if (!(UFS as readonly string[]).includes(uf)) {
    throw new AppError(`${label} é inválida. Use a sigla do estado (ex.: PB).`, 400)
  }
  return uf
}

// Celular opcional: 10 ou 11 dígitos com DDD.
export const validateOptionalCelular = (value: unknown): string | null => {
  if (value === undefined || value === null) return null
  if (typeof value === "string" && value.replace(/\D/g, "").length === 0) return null
  return validateCelular(value)
}

// Telefone fixo: 10 dígitos (DDD + 8). Vazio limpa o campo.
export const validateOptionalTelefoneFixo = (value: unknown): string | null => {
  if (value === undefined || value === null) return null
  const digits = typeof value === "string" ? value.replace(/\D/g, "") : ""
  if (typeof value === "string" && digits.length === 0) return null
  if (digits.length !== 10) {
    throw new AppError("O telefone fixo deve ter 10 dígitos (com DDD).", 400)
  }
  return digits
}

export const validateOptionalInt = (value: unknown, label: string, min: number, max: number): number | null => {
  if (value === undefined || value === null || value === "") return null
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    throw new AppError(`${label} deve ser um número inteiro entre ${min} e ${max}.`, 400)
  }
  return value
}

// Inteiro vindo da query string (?ano=2026). Ausente = undefined.
// Também aceita um número já convertido: os filtros podem ser repassados entre services.
export const parseIntQuery = (value: unknown, label: string, min: number, max: number): number | undefined => {
  if (value === undefined || value === "") return undefined
  const n = typeof value === "number" ? value : typeof value === "string" && /^\d+$/.test(value) ? Number(value) : NaN
  if (!Number.isSafeInteger(n) || n < min || n > max) {
    throw new AppError(`O filtro '${label}' deve ser um inteiro entre ${min} e ${max}.`, 400)
  }
  return n
}

// Valor de uma lista fixa (ex.: sexo, cor/raça). Opcional: vazio vira null.
export const validateOptionalOneOf = <T extends string>(
  value: unknown,
  allowed: readonly T[],
  label: string,
): T | null => {
  if (value === undefined || value === null || value === "") return null
  return validateEnum(value, allowed, label)
}
