import { afterEach, describe, expect, it, vi } from "vitest"
import {
  addDays,
  assertIntervaloHoras,
  currentMonthRange,
  diffInDays,
  parseDateQuery,
  parseDateRange,
  parseDiaSemanaQuery,
  todayDateOnly,
  toDateString,
  toMonthString,
  validateDiaSemana,
  validateHora,
} from "../../src/lib/datetime"
import { AppError } from "../../src/middlewares/error.middleware"

const d = (texto: string) => new Date(`${texto}T00:00:00.000Z`)

afterEach(() => {
  vi.useRealTimers()
})

describe("todayDateOnly", () => {
  it("usa o fuso America/Fortaleza para decidir o dia", () => {
    vi.useFakeTimers()
    // 02:00 UTC ainda é 23:00 do dia anterior em Fortaleza (UTC-3).
    vi.setSystemTime(new Date("2026-03-10T02:00:00.000Z"))
    expect(toDateString(todayDateOnly())).toBe("2026-03-09")

    vi.setSystemTime(new Date("2026-03-10T03:00:00.000Z"))
    expect(toDateString(todayDateOnly())).toBe("2026-03-10")
  })

  it("currentMonthRange vai do dia 1 ao último dia do mês", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2028-02-15T12:00:00.000Z"))
    const { de, ate } = currentMonthRange()
    expect(toDateString(de)).toBe("2028-02-01")
    expect(toDateString(ate)).toBe("2028-02-29")
  })
})

describe("aritmética de datas", () => {
  it("addDays, diffInDays e formatação", () => {
    expect(toDateString(addDays(d("2026-02-27"), 2))).toBe("2026-03-01")
    expect(diffInDays(d("2026-03-01"), d("2026-03-31"))).toBe(30)
    expect(toMonthString(d("2026-03-31"))).toBe("2026-03")
  })
})

describe("horários", () => {
  it("validateHora aceita HH:MM em 24h", () => {
    expect(validateHora("08:00", "Início")).toBe("08:00")
    expect(validateHora("23:59", "Início")).toBe("23:59")
    expect(() => validateHora("24:00", "Início")).toThrow(AppError)
    expect(() => validateHora("8:00", "Início")).toThrow(AppError)
    expect(() => validateHora(800, "Início")).toThrow(AppError)
  })

  it("assertIntervaloHoras exige fim depois do início", () => {
    expect(() => assertIntervaloHoras("08:00", "09:00")).not.toThrow()
    expect(() => assertIntervaloHoras("09:00", "09:00")).toThrow(AppError)
    expect(() => assertIntervaloHoras("10:00", "09:00")).toThrow(AppError)
  })

  it("dia da semana vai de 0 (domingo) a 6 (sábado)", () => {
    expect(validateDiaSemana(0)).toBe(0)
    expect(validateDiaSemana(6)).toBe(6)
    expect(() => validateDiaSemana(7)).toThrow(AppError)
    expect(() => validateDiaSemana("1")).toThrow(AppError)
    expect(parseDiaSemanaQuery("3")).toBe(3)
    expect(parseDiaSemanaQuery(undefined)).toBeUndefined()
    expect(() => parseDiaSemanaQuery("9")).toThrow(AppError)
  })
})

describe("parseDateRange", () => {
  it("usa o período informado", () => {
    const { de, ate } = parseDateRange({ de: "2026-03-01", ate: "2026-03-31" })
    expect(toDateString(de)).toBe("2026-03-01")
    expect(toDateString(ate)).toBe("2026-03-31")
  })

  it("completa 30 dias quando só uma das pontas é informada", () => {
    expect(toDateString(parseDateRange({ de: "2026-03-01" }).ate)).toBe("2026-03-31")
    expect(toDateString(parseDateRange({ ate: "2026-03-31" }).de)).toBe("2026-03-01")
  })

  it("sem período, usa o mês atual", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-04-20T12:00:00.000Z"))
    const { de, ate } = parseDateRange({})
    expect(toDateString(de)).toBe("2026-04-01")
    expect(toDateString(ate)).toBe("2026-04-30")
  })

  it("rejeita fim antes do início e períodos acima do máximo", () => {
    expect(() => parseDateRange({ de: "2026-03-10", ate: "2026-03-01" })).toThrow(AppError)
    expect(() => parseDateRange({ de: "2026-01-01", ate: "2026-12-31" }, 30)).toThrow(AppError)
  })

  it("parseDateQuery valida o formato", () => {
    expect(parseDateQuery(undefined, "de")).toBeUndefined()
    expect(() => parseDateQuery("01/03/2026", "de")).toThrow(AppError)
  })
})
