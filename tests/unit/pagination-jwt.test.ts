import jwt from "jsonwebtoken"
import { describe, expect, it } from "vitest"
import { signToken, verifyToken } from "../../src/lib/jwt"
import { buildPage, parsePagination } from "../../src/lib/pagination"
import { AppError } from "../../src/middlewares/error.middleware"

describe("parsePagination", () => {
  it("usa página 1 e limite 20 por padrão", () => {
    expect(parsePagination({})).toEqual({ page: 1, limit: 20, skip: 0, take: 20 })
  })

  it("calcula o deslocamento e limita o tamanho da página a 100", () => {
    expect(parsePagination({ page: "3", limit: "10" })).toEqual({ page: 3, limit: 10, skip: 20, take: 10 })
    expect(parsePagination({ limit: "500" }).limit).toBe(100)
  })

  it("rejeita valores que não são inteiros positivos", () => {
    expect(() => parsePagination({ page: "0" })).toThrow(AppError)
    expect(() => parsePagination({ limit: "-1" })).toThrow(AppError)
    expect(() => parsePagination({ page: "abc" })).toThrow(AppError)
  })

  it("buildPage informa o total de páginas", () => {
    expect(buildPage(["a"], 41, 1, 20)).toEqual({ data: ["a"], meta: { page: 1, limit: 20, total: 41, totalPages: 3 } })
  })
})

describe("JWT", () => {
  it("assina e lê o id do usuário e da sessão", () => {
    expect(verifyToken(signToken("usuario-1", "sessao-1"))).toEqual({ usuarioId: "usuario-1", sessaoId: "sessao-1" })
  })

  it("rejeita token sem sessão", () => {
    const semSessao = jwt.sign({}, process.env.JWT_SECRET as string, {
      subject: "usuario-1",
      issuer: "backend-csds",
      audience: "frontend-csds",
    })
    expect(() => verifyToken(semSessao)).toThrow()
  })

  it("rejeita token de outro emissor", () => {
    const outro = jwt.sign({}, process.env.JWT_SECRET as string, {
      subject: "usuario-1",
      issuer: "outro-sistema",
      audience: "frontend-csds",
    })
    expect(() => verifyToken(outro)).toThrow()
  })

  it("rejeita token assinado com outro segredo", () => {
    const falso = jwt.sign({}, "outro-segredo-com-mais-de-trinta-e-dois-caracteres", {
      subject: "usuario-1",
      issuer: "backend-csds",
      audience: "frontend-csds",
    })
    expect(() => verifyToken(falso)).toThrow()
  })

  it("rejeita token sem subject", () => {
    const semSub = jwt.sign({}, process.env.JWT_SECRET as string, { issuer: "backend-csds", audience: "frontend-csds" })
    expect(() => verifyToken(semSub)).toThrow()
  })
})
