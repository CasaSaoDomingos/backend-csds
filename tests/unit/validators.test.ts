import { describe, expect, it } from "vitest"
import {
  normalizeSpaces,
  parseBooleanQuery,
  parseIntQuery,
  parseStringQuery,
  slugify,
  validateBoolean,
  validateCelular,
  validateDateOnly,
  validateEnum,
  validateIdList,
  validateNumber,
  validateOptionalCelular,
  validateOptionalCep,
  validateOptionalCpf,
  validateOptionalEmail,
  validateOptionalInt,
  validateOptionalOneOf,
  validateOptionalShortText,
  validateOptionalText,
  validateOptionalUf,
  validateRequiredId,
  validateText,
} from "../../src/lib/validators"
import { AppError } from "../../src/middlewares/error.middleware"

const erro400 = (fn: () => unknown) => {
  try {
    fn()
  } catch (error) {
    expect(error).toBeInstanceOf(AppError)
    expect((error as AppError).statusCode).toBe(400)
    return
  }
  throw new Error("Era esperado um AppError 400.")
}

describe("validateOptionalCpf", () => {
  it("aceita CPF válido com ou sem máscara e guarda só os dígitos", () => {
    expect(validateOptionalCpf("529.982.247-25")).toBe("52998224725")
    expect(validateOptionalCpf("52998224725")).toBe("52998224725")
  })

  it("rejeita dígito verificador errado, tamanho errado e dígitos repetidos", () => {
    erro400(() => validateOptionalCpf("529.982.247-26"))
    erro400(() => validateOptionalCpf("123"))
    erro400(() => validateOptionalCpf("111.111.111-11"))
    erro400(() => validateOptionalCpf(12345678901))
  })

  it("trata vazio como ausente", () => {
    expect(validateOptionalCpf(undefined)).toBeNull()
    expect(validateOptionalCpf(null)).toBeNull()
    expect(validateOptionalCpf("")).toBeNull()
  })
})

describe("validateOptionalCep", () => {
  it("guarda 8 dígitos e rejeita outros tamanhos", () => {
    expect(validateOptionalCep("58400-000")).toBe("58400000")
    expect(validateOptionalCep("")).toBeNull()
    expect(validateOptionalCep(null)).toBeNull()
    erro400(() => validateOptionalCep("5840"))
    erro400(() => validateOptionalCep(58400000))
  })
})

describe("validateOptionalUf", () => {
  it("normaliza para maiúsculas e rejeita siglas inexistentes", () => {
    expect(validateOptionalUf(" pb ")).toBe("PB")
    expect(validateOptionalUf("")).toBeNull()
    expect(validateOptionalUf(undefined)).toBeNull()
    erro400(() => validateOptionalUf("XX"))
    erro400(() => validateOptionalUf(1))
  })
})

describe("celular", () => {
  it("aceita 10 ou 11 dígitos com DDD", () => {
    expect(validateCelular("(83) 99999-0000")).toBe("83999990000")
    expect(validateCelular("8333330000")).toBe("8333330000")
    erro400(() => validateCelular("99999-0000"))
    erro400(() => validateCelular(83999990000))
  })

  it("no opcional, vazio vira null", () => {
    expect(validateOptionalCelular("")).toBeNull()
    expect(validateOptionalCelular(null)).toBeNull()
    expect(validateOptionalCelular("83 99999 0000")).toBe("83999990000")
  })
})

describe("validateDateOnly", () => {
  it("aceita AAAA-MM-DD e devolve meia-noite UTC", () => {
    expect(validateDateOnly("2026-03-10", "A data").toISOString()).toBe("2026-03-10T00:00:00.000Z")
  })

  it("rejeita formato errado e datas inexistentes", () => {
    erro400(() => validateDateOnly("10/03/2026", "A data"))
    erro400(() => validateDateOnly("2026-02-30", "A data"))
    erro400(() => validateDateOnly(20260310, "A data"))
  })
})

describe("textos", () => {
  it("validateText respeita mínimo e máximo e remove espaços nas pontas", () => {
    expect(validateText("  Ana  ", "O nome")).toBe("Ana")
    erro400(() => validateText("A", "O nome"))
    erro400(() => validateText("x".repeat(101), "O nome"))
    erro400(() => validateText(10, "O nome"))
  })

  it("validateOptionalText transforma vazio em null e limita o tamanho", () => {
    expect(validateOptionalText("   ", "Obs")).toBeNull()
    expect(validateOptionalText(undefined, "Obs")).toBeNull()
    expect(validateOptionalText(" ok ", "Obs")).toBe("ok")
    erro400(() => validateOptionalText("x".repeat(11), "Obs", 10))
    erro400(() => validateOptionalText(1, "Obs"))
  })

  it("normaliza espaços repetidos", () => {
    expect(normalizeSpaces("  Vila   Nova ")).toBe("Vila Nova")
    expect(validateOptionalShortText("  Alto   Branco ", "O bairro")).toBe("Alto Branco")
    expect(validateOptionalShortText("", "O bairro")).toBeNull()
  })

  it("slugify remove acentos e símbolos", () => {
    expect(slugify("Judô Infantil!")).toBe("judo-infantil")
    expect(slugify("  Reforço  Pedagógico ")).toBe("reforco-pedagogico")
  })
})

describe("e-mail", () => {
  it("normaliza e valida", () => {
    expect(validateOptionalEmail(" Ana@Exemplo.ORG ")).toBe("ana@exemplo.org")
    expect(validateOptionalEmail("")).toBeNull()
    expect(validateOptionalEmail(null)).toBeNull()
    erro400(() => validateOptionalEmail("ana@"))
    erro400(() => validateOptionalEmail(1))
  })
})

describe("valores e listas", () => {
  it("validateBoolean aceita só booleanos", () => {
    expect(validateBoolean(false, "ativo")).toBe(false)
    erro400(() => validateBoolean("true", "ativo"))
  })

  it("validateEnum e validateOptionalOneOf", () => {
    expect(validateEnum("M", ["M", "F"] as const, "sexo")).toBe("M")
    erro400(() => validateEnum("X", ["M", "F"] as const, "sexo"))
    expect(validateOptionalOneOf("", ["M", "F"] as const, "sexo")).toBeNull()
    expect(validateOptionalOneOf("F", ["M", "F"] as const, "sexo")).toBe("F")
  })

  it("validateRequiredId exige texto não vazio de até 36 caracteres", () => {
    expect(validateRequiredId(" abc ", "id")).toBe("abc")
    erro400(() => validateRequiredId("", "id"))
    erro400(() => validateRequiredId("x".repeat(37), "id"))
  })

  it("validateIdList remove repetidos e limita a quantidade", () => {
    expect(validateIdList(["a", "b", "a"], "ids")).toEqual(["a", "b"])
    erro400(() => validateIdList("a", "ids"))
    erro400(() => validateIdList(["a", "b", "c"], "ids", 2))
  })

  it("validateNumber valida o intervalo e arredonda", () => {
    expect(validateNumber(31.456, "Peso", 0, 200)).toBe(31.46)
    erro400(() => validateNumber(-1, "Peso", 0, 200))
    erro400(() => validateNumber(Number.NaN, "Peso", 0, 200))
    erro400(() => validateNumber("10", "Peso", 0, 200))
  })

  it("validateOptionalInt aceita inteiros no intervalo", () => {
    expect(validateOptionalInt(4, "Pessoas", 1, 30)).toBe(4)
    expect(validateOptionalInt("", "Pessoas", 1, 30)).toBeNull()
    erro400(() => validateOptionalInt(4.5, "Pessoas", 1, 30))
    erro400(() => validateOptionalInt(31, "Pessoas", 1, 30))
  })
})

describe("filtros de query string", () => {
  it("parseBooleanQuery", () => {
    expect(parseBooleanQuery(undefined, "ativo")).toBeUndefined()
    expect(parseBooleanQuery("true", "ativo")).toBe(true)
    expect(parseBooleanQuery("false", "ativo")).toBe(false)
    erro400(() => parseBooleanQuery("sim", "ativo"))
  })

  it("parseStringQuery", () => {
    expect(parseStringQuery("  ana ", "q")).toBe("ana")
    expect(parseStringQuery("   ", "q")).toBeUndefined()
    erro400(() => parseStringQuery(["a"], "q"))
    erro400(() => parseStringQuery("abc", "q", 2))
  })

  it("parseIntQuery", () => {
    expect(parseIntQuery("2026", "ano", 2000, 2100)).toBe(2026)
    expect(parseIntQuery("", "ano", 2000, 2100)).toBeUndefined()
    erro400(() => parseIntQuery("1999", "ano", 2000, 2100))
    erro400(() => parseIntQuery("20a6", "ano", 2000, 2100))
  })

  it("parseIntQuery aceita um número já convertido, como o ano repassado pela análise social", () => {
    expect(parseIntQuery(2025, "ano", 2000, 2100)).toBe(2025)
    erro400(() => parseIntQuery(2025.5, "ano", 2000, 2100))
    erro400(() => parseIntQuery(1999, "ano", 2000, 2100))
  })
})
