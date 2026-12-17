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

describe("ficha cadastral completa", () => {
  const fichaCompleta = {
    ...fichaMinima,
    nomeSocialMae: "Jo Souza",
    localTrabalhoMae: "Mercado Central",
    nomePai: "Paulo Souza",
    localTrabalhoPai: "Oficina do Bairro",
    responsavelNome: "Maria Souza",
    nomeSocialResponsavel: "Mari Souza",
    resideCom: "Mãe e avó",
    rua: "Rua das Flores",
    numero: "120A",
    zonaRural: true,
    telefoneFixo: "(83) 3333-4444",
    autorizaUsoImagem: true,
    autorizaDeslocamento: false,
    emergenciaNome: "Tia Carla",
    emergenciaParentesco: "Tia",
    emergenciaTelefones: "(83) 99999-0000 / (83) 3333-0000",
    tratamentoMedico: "Fisioterapia",
    providenciasTratamento: "Evitar esforço físico intenso",
    usoMedicamentosControlados: true,
    medicamentoControlado: "Medicamento X",
    medicamentoDosagem: "5 mg",
    medicamentoHorario: "8h e 20h",
  }

  it("guarda todos os campos da ficha em papel", async () => {
    const { auth } = await criarUsuario("COORDENADOR")

    const res = await request(app).post("/criancas").set("Authorization", auth).send(fichaCompleta)

    expect(res.status).toBe(201)
    expect(res.body.crianca).toMatchObject({
      nomeSocialMae: "Jo Souza",
      localTrabalhoMae: "Mercado Central",
      localTrabalhoPai: "Oficina do Bairro",
      nomeSocialResponsavel: "Mari Souza",
      resideCom: "Mãe e avó",
      numero: "120A",
      zonaRural: true,
      telefoneFixo: "8333334444",
      autorizaUsoImagem: true,
      autorizaDeslocamento: false,
      emergenciaNome: "Tia Carla",
      emergenciaTelefones: "(83) 99999-0000 / (83) 3333-0000",
      providenciasTratamento: "Evitar esforço físico intenso",
      medicamentoControlado: "Medicamento X",
      medicamentoDosagem: "5 mg",
      medicamentoHorario: "8h e 20h",
    })
  })

  it("a criança não tem nome social", async () => {
    const { auth } = await criarUsuario("COORDENADOR")

    const res = await request(app)
      .post("/criancas")
      .set("Authorization", auth)
      .send({ ...fichaMinima, nomeSocial: "Outro nome" })

    expect(res.status).toBe(201)
    expect(res.body.crianca).not.toHaveProperty("nomeSocial")
    expect(JSON.stringify(res.body)).not.toContain("Outro nome")
  })

  it("rejeita telefone fixo sem 10 dígitos e aceita vazio para limpar", async () => {
    const { auth } = await criarUsuario("COORDENADOR")

    const invalido = await request(app)
      .post("/criancas")
      .set("Authorization", auth)
      .send({ ...fichaMinima, telefoneFixo: "3333-4444" })
    expect(invalido.status).toBe(400)

    const criada = await request(app)
      .post("/criancas")
      .set("Authorization", auth)
      .send({ ...fichaMinima, telefoneFixo: "8333334444" })
    const limpa = await request(app)
      .put(`/criancas/${criada.body.crianca.id}`)
      .set("Authorization", auth)
      .send({ telefoneFixo: "" })
    expect(limpa.status).toBe(200)
    expect(limpa.body.crianca.telefoneFixo).toBeNull()
  })

  it("as autorizações de imagem e deslocamento começam desligadas", async () => {
    const { auth } = await criarUsuario("COORDENADOR")

    const res = await request(app).post("/criancas").set("Authorization", auth).send(fichaMinima)

    expect(res.body.crianca.autorizaUsoImagem).toBe(false)
    expect(res.body.crianca.autorizaDeslocamento).toBe(false)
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
