import request from "supertest"
import { beforeEach, describe, expect, it } from "vitest"
import app from "../../src/app"
import { prisma } from "../../src/lib/prisma"
import { addDays, todayDateOnly } from "../../src/lib/datetime"
import { resetDatabase } from "../support/database"
import { criarCrianca, criarOficina, criarTurma } from "../support/factories"

beforeEach(resetDatabase)

const horario = (oficinaId: string, turmaId: string, diaSemana: number, extra: object = {}) =>
  prisma.horarioRecorrente.create({
    data: {
      oficinaId,
      turmaId,
      diaSemana,
      horaInicio: "08:00",
      horaFim: "09:00",
      vigenteDe: addDays(todayDateOnly(), -30),
      ...extra,
    },
  })

describe("GET /publico/institucional", () => {
  it("responde sem login, com textos fixos e cache de 5 minutos", async () => {
    const res = await request(app).get("/publico/institucional")

    expect(res.status).toBe(200)
    expect(res.headers["cache-control"]).toBe("public, max-age=300")
    expect(res.body.sobre.nome).toBe("Casa São Domingos Sávio")
    expect(res.body.pilares.length).toBeGreaterThan(0)
    expect(res.body.estatisticasGerais).toEqual({
      criancasAtendidas: 0,
      oficinasAtivas: 0,
      turmasAtivas: 0,
      diasDeAtividadePorSemana: 0,
    })
  })

  it("conta só o que está ativo e vigente", async () => {
    const [ativa, inativa] = await Promise.all([criarOficina("Música"), criarOficina("Teatro")])
    await prisma.oficina.update({ where: { id: inativa.id }, data: { ativa: false } })
    const [manha, desativada] = await Promise.all([criarTurma("Manhã"), criarTurma("Antiga")])
    await prisma.turma.update({ where: { id: desativada.id }, data: { ativa: false } })
    await Promise.all([criarCrianca(), criarCrianca(), criarCrianca({ ativo: false })])

    await Promise.all([
      horario(ativa.id, manha.id, 1),
      horario(ativa.id, manha.id, 1, { horaInicio: "10:00", horaFim: "11:00" }), // mesmo dia: conta uma vez
      horario(ativa.id, manha.id, 3),
      horario(ativa.id, manha.id, 5, { ativo: false }),
      horario(ativa.id, manha.id, 2, { vigenteAte: addDays(todayDateOnly(), -1) }), // vigência acabou
      horario(ativa.id, manha.id, 4, { vigenteDe: addDays(todayDateOnly(), 7) }), // ainda não começou
      horario(inativa.id, manha.id, 6),
      horario(ativa.id, desativada.id, 0),
    ])

    const res = await request(app).get("/publico/institucional")

    expect(res.status).toBe(200)
    expect(res.body.estatisticasGerais).toEqual({
      criancasAtendidas: 2,
      oficinasAtivas: 1,
      turmasAtivas: 1,
      diasDeAtividadePorSemana: 2,
    })
    expect(res.body.atividades).toEqual([{ nome: "Música", slug: ativa.slug, descricao: null }])
  })

  it("não expõe nenhum dado pessoal", async () => {
    const crianca = await criarCrianca({ nome: "Nome Sigiloso da Silva", nomeMae: "Mãe Sigilosa" })

    const res = await request(app).get("/publico/institucional")
    const texto = JSON.stringify(res.body)

    expect(texto).not.toContain("Sigilos")
    expect(texto).not.toContain(crianca.id)
    expect(texto).not.toContain(crianca.bairro as string)
  })

  it("contato vazio vai como null", async () => {
    const res = await request(app).get("/publico/institucional")
    expect(res.body.contato).toEqual({ email: null, telefone: null, endereco: null, instagram: null })
  })
})
