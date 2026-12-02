import { AppError } from "../middlewares/error.middleware"
import { parseStringQuery, validateDateOnly } from "./validators"

// A instituição fica na Paraíba (UTC-3, sem horário de verão). É o fuso que define "hoje".
const TIMEZONE = "America/Fortaleza"
const DAY_MS = 24 * 60 * 60 * 1000
const HORA_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/

export interface DateRange {
  de: Date
  ate: Date
}

// Hoje como Date em UTC à meia-noite (mesmo formato das colunas @db.Date).
export const todayDateOnly = (): Date => {
  const iso = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date())
  return new Date(`${iso}T00:00:00.000Z`)
}

// Instante em que um dia do calendário começa em Fortaleza (UTC-3 fixo): 2026-03-10 -> 2026-03-10T03:00Z.
// Serve para filtrar colunas de data e hora (ex.: createdAt) pelo dia local.
export const inicioDoDiaLocal = (dia: Date): Date => new Date(dia.getTime() + 3 * 60 * 60 * 1000)

export const addDays = (date: Date, days: number): Date => new Date(date.getTime() + days * DAY_MS)

export const diffInDays = (from: Date, to: Date): number => Math.round((to.getTime() - from.getTime()) / DAY_MS)

// "2026-03-10"
export const toDateString = (date: Date): string => date.toISOString().slice(0, 10)

// "2026-03"
export const toMonthString = (date: Date): string => date.toISOString().slice(0, 7)

export const currentMonthRange = (): DateRange => {
  const today = todayDateOnly()
  return {
    de: new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)),
    ate: new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0)),
  }
}

// "08:00" (24h). Strings nesse formato podem ser comparadas direto (<, >).
export const validateHora = (value: unknown, label: string): string => {
  if (typeof value !== "string" || !HORA_REGEX.test(value)) {
    throw new AppError(`${label} deve estar no formato HH:MM (24h).`, 400)
  }
  return value
}

export const assertIntervaloHoras = (horaInicio: string, horaFim: string): void => {
  if (horaFim <= horaInicio) {
    throw new AppError("O horário final deve ser depois do horário inicial.", 400)
  }
}

// 0 = domingo ... 6 = sábado
export const validateDiaSemana = (value: unknown): number => {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 6) {
    throw new AppError("O dia da semana deve ser um inteiro de 0 (domingo) a 6 (sábado).", 400)
  }
  return value
}

export const parseDiaSemanaQuery = (value: unknown): number | undefined => {
  const text = parseStringQuery(value, "diaSemana", 1)
  if (text === undefined) return undefined
  if (!/^[0-6]$/.test(text)) {
    throw new AppError("O filtro 'diaSemana' deve ser um inteiro de 0 (domingo) a 6 (sábado).", 400)
  }
  return Number(text)
}

// Filtro opcional de data vindo da query string (?de=2026-03-01).
export const parseDateQuery = (value: unknown, label: string): Date | undefined => {
  const text = parseStringQuery(value, label, 10)
  return text === undefined ? undefined : validateDateOnly(text, `O filtro '${label}'`)
}

// Período ?de=&ate=. Sem nada = mês atual; só 'de' = 30 dias a partir dele; só 'ate' = 30 dias até ele.
export const parseDateRange = (query: { de?: unknown; ate?: unknown }, maxDays = 366): DateRange => {
  const deQuery = parseDateQuery(query.de, "de")
  const ateQuery = parseDateQuery(query.ate, "ate")

  let range: DateRange
  if (deQuery && ateQuery) range = { de: deQuery, ate: ateQuery }
  else if (deQuery) range = { de: deQuery, ate: addDays(deQuery, 30) }
  else if (ateQuery) range = { de: addDays(ateQuery, -30), ate: ateQuery }
  else range = currentMonthRange()

  if (range.ate.getTime() < range.de.getTime()) {
    throw new AppError("A data final não pode ser anterior à data inicial.", 400)
  }
  if (diffInDays(range.de, range.ate) + 1 > maxDays) {
    throw new AppError(`O período máximo é de ${maxDays} dias.`, 400)
  }
  return range
}
