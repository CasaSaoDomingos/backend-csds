import request from "supertest"
import { beforeEach, describe, expect, it } from "vitest"
import app from "../../src/app"
import { prisma } from "../../src/lib/prisma"
import { resetDatabase } from "../support/database"
import { criarCrianca, criarUsuario, dataUtc } from "../support/factories"

beforeEach(resetDatabase)

const fichaMinima = {
  nome: "Ana Clara Souza",
  dataNascimento: "2016-04-12",
  nomeMae: "Joana Souza",
  bairro: "Centro",
  cidade: "Campina Grande",
  consentimentoLgpd: true,
}

describe("cadastro de crianças", () => {
  it("cadastra com os campos obrigatórios e registra a entrada no histórico", async () => {
    const { usuario, auth } = await criarUsuario("COORDENADOR")

    const res = await request(app).post("/criancas").set("Authorization", auth).send(fichaMinima)

    expect(res.status).toBe(201)
    expect(res.body.crianca.nome).toBe("Ana Clara Souza")

    const historico = await prisma.historicoAluno.findMany({ where: { criancaId: res.body.crianca.id } })
    expect(historico).toHaveLength(1)
    expect(historico[0]).toMatchObject({ tipo: "Entrada no projeto", automatico: true, registradoPorId: usuario.id })
  })

  it("exige o consentimento LGPD", async () => {
    const { auth } = await criarUsuario("COORDENADOR")
    const res = await request(app)
      .post("/criancas")
      .set("Authorization", auth)
      .send({ ...fichaMinima, consentimentoLgpd: false })
    expect(res.status).toBe(400)
  })

  it.each(["nome", "dataNascimento", "nomeMae", "bairro", "cidade"])("exige o campo %s", async (campo) => {
    const { auth } = await criarUsuario("COORDENADOR")
    const ficha: Record<string, unknown> = { ...fichaMinima }
    delete ficha[campo]

    const res = await request(app).post("/criancas").set("Authorization", auth).send(ficha)
    expect(res.status).toBe(400)
  })

  it("aceita apenas true ou false nos campos sim/não", async () => {
    const { auth } = await criarUsuario("COORDENADOR")
    const res = await request(app)
      .post("/criancas")
      .set("Authorization", auth)
      .send({ ...fichaMinima, recebeBolsaFamilia: "sim" })
    expect(res.status).toBe(400)
  })

  it("rejeita CPF inválido e data de nascimento no futuro", async () => {
    const { auth } = await criarUsuario("COORDENADOR")
    const cpf = await request(app)
      .post("/criancas")
      .set("Authorization", auth)
      .send({ ...fichaMinima, cpf: "111.111.111-11" })
    const futuro = await request(app)
      .post("/criancas")
      .set("Authorization", auth)
      .send({ ...fichaMinima, dataNascimento: "2999-01-01" })

    expect(cpf.status).toBe(400)
    expect(futuro.status).toBe(400)
  })

  it("impede duplicidade por nome, nascimento e nome da mãe, sem diferenciar maiúsculas", async () => {
    const { auth } = await criarUsuario("COORDENADOR")
    await criarCrianca({ nome: "Ana Clara Souza", dataNascimento: dataUtc("2016-04-12"), nomeMae: "Joana Souza" })

    const res = await request(app)
      .post("/criancas")
      .set("Authorization", auth)
      .send({ ...fichaMinima, nome: "ANA CLARA SOUZA", nomeMae: "joana souza" })

    expect(res.status).toBe(409)
  })

  it("impede duplicidade de CPF", async () => {
    const { auth } = await criarUsuario("COORDENADOR")
    await criarCrianca({ cpf: "52998224725" })

    const res = await request(app)
      .post("/criancas")
      .set("Authorization", auth)
      .send({ ...fichaMinima, cpf: "529.982.247-25" })

    expect(res.status).toBe(409)
  })
})

describe("listagem de crianças", () => {
  it("busca por nome sem diferenciar maiúsculas e pagina o resultado", async () => {
    const { auth } = await criarUsuario("COORDENADOR")
    await criarCrianca({ nome: "Bruno Lima" })
    await criarCrianca({ nome: "Bruna Alves" })
    await criarCrianca({ nome: "Carlos Dias" })

    const res = await request(app).get("/criancas?q=brun&limit=1").set("Authorization", auth)

    expect(res.status).toBe(200)
    expect(res.body.meta).toEqual({ page: 1, limit: 1, total: 2, totalPages: 2 })
    expect(res.body.data[0].nome).toBe("Bruna Alves")
  })

  it("filtra pelo ano de atendimento", async () => {
    const { auth } = await criarUsuario("COORDENADOR")
    await criarCrianca({
      nome: "Saiu em 2024",
      dataIngresso: dataUtc("2023-03-01"),
      dataDesligamento: dataUtc("2024-06-01"),
    })
    await criarCrianca({ nome: "Entrou em 2025", dataIngresso: dataUtc("2025-02-01") })

    const res2024 = await request(app).get("/criancas?ano=2024").set("Authorization", auth)
    const res2025 = await request(app).get("/criancas?ano=2025").set("Authorization", auth)

    expect(res2024.body.data.map((c: { nome: string }) => c.nome)).toEqual(["Saiu em 2024"])
    expect(res2025.body.data.map((c: { nome: string }) => c.nome)).toEqual(["Entrou em 2025"])
  })
})

describe("desligamento", () => {
  it("DELETE desativa a criança sem apagar o registro", async () => {
    const { auth } = await criarUsuario("COORDENADOR")
    const crianca = await criarCrianca()

    const res = await request(app).delete(`/criancas/${crianca.id}`).set("Authorization", auth)

    expect(res.status).toBe(200)
    const atual = await prisma.crianca.findUniqueOrThrow({ where: { id: crianca.id } })
    expect(atual.ativo).toBe(false)
    expect(atual.dataDesligamento).not.toBeNull()
  })
})
