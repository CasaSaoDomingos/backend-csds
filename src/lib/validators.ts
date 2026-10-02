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

// converte texto pra lowercase e remove acentos, espaços e caracteres especiais, pra usar em URLs
export const slugify = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")