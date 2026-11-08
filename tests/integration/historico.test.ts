import request from "supertest"
import { beforeEach, describe, expect, it } from "vitest"
import app from "../../src/app"
import { prisma } from "../../src/lib/prisma"
import { resetDatabase } from "../support/database"
import { criarCrianca, criarUsuario, dataUtc } from "../support/factories"

beforeEach(resetDatabase)

describe("histórico do aluno", () => {
  it("qualquer perfil registra; aluno e autor são definidos pelo sistema", async () => {
    const { usuario, auth } = await criarUsuario("PROFESSOR")
    const crianca = await criarCrianca()
    const outra = await criarCrianca()

    const res = await request(app).post(`/criancas/${crianca.id}/historico`).set("Authorization", auth).send({
      tipo: "Observação de professor",
      descricao: "Participou bem da atividade.",
      dataEvento: "2026-03-10",
      criancaId: outra.id,
      registradoPorId: "outro-usuario",
    })

    expect(res.status).toBe(201)
    const registro = await prisma.historicoAluno.findUniqueOrThrow({ where: { id: res.body.registro.id } })
    expect(registro.criancaId).toBe(crianca.id)
    expect(registro.registradoPorId).toBe(usuario.id)
    expect(registro.automatico).toBe(false)
  })

  it("lista do evento mais recente para o mais antigo", async () => {
    const { auth } = await criarUsuario("COORDENADOR")
    const crianca = await criarCrianca()
    await prisma.historicoAluno.createMany({
      data: [
        { criancaId: crianca.id, tipo: "A", descricao: "antigo", dataEvento: dataUtc("2025-01-10") },
        { criancaId: crianca.id, tipo: "B", descricao: "recente", dataEvento: dataUtc("2026-02-10") },
      ],
    })

    const res = await request(app).get(`/criancas/${crianca.id}/historico`).set("Authorization", auth)
    const descricoes = (res.body.data ?? res.body).map((r: { descricao: string }) => r.descricao)

    expect(descricoes).toEqual(["recente", "antigo"])
  })

  it("não aceita data de evento no futuro", async () => {
    const { auth } = await criarUsuario("COORDENADOR")
    const crianca = await criarCrianca()

    const res = await request(app)
      .post(`/criancas/${crianca.id}/historico`)
      .set("Authorization", auth)
      .send({ tipo: "Teste", descricao: "Evento futuro", dataEvento: "2999-01-01" })

    expect(res.status).toBe(400)
  })

  it("não existem rotas de edição nem de exclusão", async () => {
    const { auth } = await criarUsuario("ADMIN")
    const crianca = await criarCrianca()
    const registro = await prisma.historicoAluno.create({
      data: { criancaId: crianca.id, tipo: "A", descricao: "x", dataEvento: dataUtc("2026-01-10") },
    })

    const rota = `/criancas/${crianca.id}/historico/${registro.id}`
    expect((await request(app).put(rota).set("Authorization", auth).send({ descricao: "y" })).status).toBe(404)
    expect((await request(app).delete(rota).set("Authorization", auth)).status).toBe(404)
  })

  it("o banco impede apagar uma criança que tem histórico", async () => {
    const crianca = await criarCrianca()
    await prisma.historicoAluno.create({
      data: { criancaId: crianca.id, tipo: "A", descricao: "x", dataEvento: dataUtc("2026-01-10") },
    })

    await expect(prisma.crianca.delete({ where: { id: crianca.id } })).rejects.toThrow()
  })
})
