import { describe, expect, it } from "vitest"
import { calcularIdade, faixaEtaria } from "../../src/lib/idade"

const d = (texto: string) => new Date(`${texto}T00:00:00.000Z`)

describe("calcularIdade", () => {
  it("conta o ano só depois do aniversário", () => {
    expect(calcularIdade(d("2015-06-15"), d("2026-06-14"))).toBe(10)
    expect(calcularIdade(d("2015-06-15"), d("2026-06-15"))).toBe(11)
  })

  it("considera o mês antes do dia", () => {
    expect(calcularIdade(d("2015-06-15"), d("2026-05-30"))).toBe(10)
    expect(calcularIdade(d("2015-06-15"), d("2026-07-01"))).toBe(11)
  })

  it("trata nascidos em 29/02 em anos não bissextos", () => {
    expect(calcularIdade(d("2016-02-29"), d("2026-02-28"))).toBe(9)
    expect(calcularIdade(d("2016-02-29"), d("2026-03-01"))).toBe(10)
  })

  it("nunca devolve idade negativa", () => {
    expect(calcularIdade(d("2030-01-01"), d("2026-01-01"))).toBe(0)
  })

  it("usa a data atual quando a referência não é informada", () => {
    expect(calcularIdade(d("2000-01-01"))).toBeGreaterThanOrEqual(26)
  })
})

describe("faixaEtaria", () => {
  it.each([
    [3, "Menos de 5 anos"],
    [5, "5 a 7 anos"],
    [7, "5 a 7 anos"],
    [8, "8 a 10 anos"],
    [10, "8 a 10 anos"],
    [11, "11 a 13 anos"],
    [13, "11 a 13 anos"],
    [14, "14 anos ou mais"],
    [40, "14 anos ou mais"],
  ])("%i anos = %s", (idade, faixa) => {
    expect(faixaEtaria(idade)).toBe(faixa)
  })
})
