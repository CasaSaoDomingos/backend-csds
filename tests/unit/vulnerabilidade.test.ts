import { describe, expect, it } from "vitest"
import { calcularVulnerabilidade, DadosVulnerabilidade, nivelPorPontos } from "../../src/lib/vulnerabilidade"

const BAIXA = { baixa: true }
const NAO_BAIXA = { baixa: false }

const semCriterios: DadosVulnerabilidade = {
  recebeBolsaFamilia: false,
  totalPessoasCasa: null,
  precisaTransporteEscolar: false,
  escolaridadeMae: null,
  escolaridadePai: null,
  tipoMoradia: null,
}

describe("calcularVulnerabilidade", () => {
  it("não pontua quando nenhum critério é atendido", () => {
    expect(calcularVulnerabilidade(semCriterios)).toEqual({
      pontos: 0,
      nivel: "BAIXA",
      criterios: {
        bolsaFamilia: false,
        maisDeCincoPessoas: false,
        baixaEscolaridadePais: false,
        moradiaPrecaria: false,
        transporteEscolar: false,
      },
    })
  })

  it("soma um ponto por critério e chega a 5 com todos", () => {
    const resultado = calcularVulnerabilidade({
      recebeBolsaFamilia: true,
      totalPessoasCasa: 7,
      precisaTransporteEscolar: true,
      escolaridadeMae: BAIXA,
      escolaridadePai: BAIXA,
      tipoMoradia: { precaria: true },
    })
    expect(resultado.pontos).toBe(5)
    expect(resultado.nivel).toBe("ALTA")
  })

  it("considera 'mais de 5 pessoas' a partir de 6", () => {
    expect(calcularVulnerabilidade({ ...semCriterios, totalPessoasCasa: 5 }).criterios.maisDeCincoPessoas).toBe(false)
    expect(calcularVulnerabilidade({ ...semCriterios, totalPessoasCasa: 6 }).criterios.maisDeCincoPessoas).toBe(true)
  })

  it("não pontua moradia sem tipo informado ou não precária", () => {
    expect(
      calcularVulnerabilidade({ ...semCriterios, tipoMoradia: { precaria: false } }).criterios.moradiaPrecaria,
    ).toBe(false)
  })

  describe("baixa escolaridade dos pais (regra da minuta)", () => {
    const criterio = (mae: { baixa: boolean } | null, pai: { baixa: boolean } | null) =>
      calcularVulnerabilidade({ ...semCriterios, escolaridadeMae: mae, escolaridadePai: pai }).criterios
        .baixaEscolaridadePais

    it("pontua quando os dois pais têm escolaridade baixa", () => {
      expect(criterio(BAIXA, BAIXA)).toBe(true)
    })

    it("NÃO pontua quando só um dos pais tem escolaridade baixa", () => {
      expect(criterio(BAIXA, NAO_BAIXA)).toBe(false)
      expect(criterio(NAO_BAIXA, BAIXA)).toBe(false)
    })

    it("pontua quando só um dos pais está informado e a escolaridade dele é baixa", () => {
      expect(criterio(BAIXA, null)).toBe(true)
      expect(criterio(null, BAIXA)).toBe(true)
    })

    it("não pontua sem nenhuma escolaridade informada", () => {
      expect(criterio(null, null)).toBe(false)
    })
  })
})

describe("nivelPorPontos", () => {
  it.each([
    [0, "BAIXA"],
    [1, "BAIXA"],
    [2, "MEDIA"],
    [3, "MEDIA"],
    [4, "ALTA"],
    [5, "ALTA"],
  ])("%i ponto(s) = %s", (pontos, nivel) => {
    expect(nivelPorPontos(pontos)).toBe(nivel)
  })
})
