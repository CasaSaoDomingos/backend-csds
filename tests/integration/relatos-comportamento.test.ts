import request from "supertest"
import { beforeEach, describe, expect, it } from "vitest"
import app from "../../src/app"
import { prisma } from "../../src/lib/prisma"
import { todayDateOnly } from "../../src/lib/datetime"
import { resetDatabase } from "../support/database"
import { criarCrianca, criarOficina, criarSessao, criarTurma, criarUsuario } from "../support/factories"

beforeEach(resetDatabase)

const TEXTO = "Brigou com um colega durante a atividade e saiu da sala."

// Sessão de hoje com a criança na lista (chamada aberta) e o professor escalado.
const cenario = async () => {
  const professor = await criarUsuario("PROFESSOR")
  const coordenador = await criarUsuario("COORDENADOR")
  const [turma, oficina, crianca] = await Promise.all([criarTurma(), criarOficina(), criarCrianca()])
  const sessao = await criarSessao({
    oficinaId: oficina.id,
    turmaId: turma.id,
    data: todayDateOnly(),
    professorIds: [professor.usuario.id],
  })
  await prisma.presenca.create({ data: { sessaoId: sessao.id, criancaId: crianca.id, status: "PRESENTE" } })
  return { professor, coordenador, crianca, sessao, oficina }
}

const criarRelato = async (c: Awaited<ReturnType<typeof cenario>>, texto = TEXTO) =>
  request(app)
    .post("/relatorios-comportamento")
    .set("Authorization", c.professor.auth)
    .send({ criancaId: c.crianca.id, sessaoId: c.sessao.id, texto })

describe("relatos de comportamento: registro", () => {
  it("o professor escalado registra; autor e status são definidos pelo sistema", async () => {
    const c = await cenario()
    const res = await request(app)
      .post("/relatorios-comportamento")
      .set("Authorization", c.professor.auth)
      .send({ criancaId: c.crianca.id, sessaoId: c.sessao.id, texto: TEXTO, status: "LIDO", professorId: "x" })

    expect(res.status).toBe(201)
    expect(res.body.relato.status).toBe("NOVO")
    expect(res.body.relato.professor.id).toBe(c.professor.usuario.id)
    expect(res.body.relato).not.toHaveProperty("observacaoCoordenacao")
  })

  it("exige texto com no mínimo 10 caracteres", async () => {
    const c = await cenario()
    expect((await criarRelato(c, "curto")).status).toBe(400)
  })

  it("exige a criança na lista da sessão", async () => {
    const c = await cenario()
    const outra = await criarCrianca()
    const res = await request(app)
      .post("/relatorios-comportamento")
      .set("Authorization", c.professor.auth)
      .send({ criancaId: outra.id, sessaoId: c.sessao.id, texto: TEXTO })
    expect(res.status).toBe(400)
  })

  it("professor não escalado recebe 403", async () => {
    const c = await cenario()
    const intruso = await criarUsuario("PROFESSOR")
    const res = await request(app)
      .post("/relatorios-comportamento")
      .set("Authorization", intruso.auth)
      .send({ criancaId: c.crianca.id, sessaoId: c.sessao.id, texto: TEXTO })
    expect(res.status).toBe(403)
  })

  it("não aceita relato em sessão cancelada", async () => {
    const c = await cenario()
    await prisma.sessaoOficina.update({ where: { id: c.sessao.id }, data: { status: "CANCELADA" } })
    expect((await criarRelato(c)).status).toBe(400)
  })

  it("não existem rotas de edição nem de exclusão", async () => {
    const c = await cenario()
    const id = (await criarRelato(c)).body.relato.id
    const rota = `/relatorios-comportamento/${id}`
    expect((await request(app).put(rota).set("Authorization", c.coordenador.auth).send({ texto: "x" })).status).toBe(
      404,
    )
    expect((await request(app).delete(rota).set("Authorization", c.coordenador.auth)).status).toBe(404)
  })
})

describe("relatos de comportamento: imutabilidade no banco", () => {
  it("UPDATE direto no texto e DELETE são rejeitados pelo trigger", async () => {
    const c = await cenario()
    const id = (await criarRelato(c)).body.relato.id

    await expect(
      prisma.relatorioComportamento.update({ where: { id }, data: { texto: "Texto trocado depois" } }),
    ).rejects.toThrow()
    await expect(prisma.relatorioComportamento.delete({ where: { id } })).rejects.toThrow()

    // O andamento pode mudar.
    await prisma.relatorioComportamento.update({ where: { id }, data: { status: "LIDO" } })
    const relato = await prisma.relatorioComportamento.findUniqueOrThrow({ where: { id } })
    expect(relato.texto).toBe(TEXTO)
    expect(relato.status).toBe("LIDO")
  })
})

describe("relatos de comportamento: acesso", () => {
  it("o professor vê só os próprios relatos e recebe 403 nos de outro", async () => {
    const c = await cenario()
    const id = (await criarRelato(c)).body.relato.id
    const outro = await criarUsuario("PROFESSOR")

    const lista = await request(app).get("/relatorios-comportamento").set("Authorization", outro.auth)
    expect(lista.status).toBe(200)
    expect(lista.body.meta.total).toBe(0)

    const detalhe = await request(app).get(`/relatorios-comportamento/${id}`).set("Authorization", outro.auth)
    expect(detalhe.status).toBe(403)
  })

  it("os telefones dos responsáveis vão só para a coordenação", async () => {
    const c = await cenario()
    const responsavel = await prisma.responsavel.create({ data: { nome: "Ana Souza", celular: "83999990000" } })
    await prisma.criancaResponsavel.create({
      data: { criancaId: c.crianca.id, responsavelId: responsavel.id, parentesco: "MAE", principal: true },
    })
    const id = (await criarRelato(c)).body.relato.id

    const doProfessor = await request(app).get(`/relatorios-comportamento/${id}`).set("Authorization", c.professor.auth)
    expect(doProfessor.status).toBe(200)
    expect(JSON.stringify(doProfessor.body)).not.toContain("83999990000")
    expect(doProfessor.body).not.toHaveProperty("contatosResponsaveis")

    const daCoordenacao = await request(app)
      .get(`/relatorios-comportamento/${id}`)
      .set("Authorization", c.coordenador.auth)
    expect(daCoordenacao.body.contatosResponsaveis).toEqual([
      expect.objectContaining({ nome: "Ana Souza", celular: "83999990000", principal: true }),
    ])
  })

  it("o professor não muda o andamento", async () => {
    const c = await cenario()
    const id = (await criarRelato(c)).body.relato.id
    const leitura = await request(app)
      .post(`/relatorios-comportamento/${id}/leitura`)
      .set("Authorization", c.professor.auth)
    expect(leitura.status).toBe(403)
  })
})

describe("relatos de comportamento: leitura e contato", () => {
  it("abrir o detalhe não marca como lido; a rota de leitura marca", async () => {
    const c = await cenario()
    const id = (await criarRelato(c)).body.relato.id

    await request(app).get(`/relatorios-comportamento/${id}`).set("Authorization", c.coordenador.auth)
    expect((await prisma.relatorioComportamento.findUniqueOrThrow({ where: { id } })).status).toBe("NOVO")

    const res = await request(app)
      .post(`/relatorios-comportamento/${id}/leitura`)
      .set("Authorization", c.coordenador.auth)
    expect(res.status).toBe(200)
    expect(res.body.relato.status).toBe("LIDO")
    expect(res.body.relato.lidoPor.id).toBe(c.coordenador.usuario.id)
  })

  it("registrar o contato muda o status e cria o item no histórico", async () => {
    const c = await cenario()
    const id = (await criarRelato(c)).body.relato.id

    const res = await request(app)
      .post(`/relatorios-comportamento/${id}/contato`)
      .set("Authorization", c.coordenador.auth)
      .send({ observacao: "Liguei para a mãe, que vai conversar com ele." })

    expect(res.status).toBe(200)
    expect(res.body.relato.status).toBe("CONTATO_REALIZADO")
    expect(res.body.relato.lidoPor.id).toBe(c.coordenador.usuario.id)
    expect(res.body.relato.observacaoCoordenacao).toContain("Liguei para a mãe")

    const historico = await prisma.historicoAluno.findMany({ where: { criancaId: c.crianca.id } })
    expect(historico).toHaveLength(1)
    expect(historico[0]).toMatchObject({ tipo: "Acompanhamento social", automatico: true })
    expect(historico[0].descricao).toContain("Liguei para a mãe")

    const repetido = await request(app)
      .post(`/relatorios-comportamento/${id}/contato`)
      .set("Authorization", c.coordenador.auth)
      .send({ observacao: "Outra ligação." })
    expect(repetido.status).toBe(409)
  })

  it("a observação do contato tem no mínimo 5 caracteres", async () => {
    const c = await cenario()
    const id = (await criarRelato(c)).body.relato.id
    const res = await request(app)
      .post(`/relatorios-comportamento/${id}/contato`)
      .set("Authorization", c.coordenador.auth)
      .send({ observacao: "ok" })
    expect(res.status).toBe(400)
    expect(await prisma.historicoAluno.count()).toBe(0)
  })

  it("o professor vê o andamento, mas não a observação da coordenação", async () => {
    const c = await cenario()
    const id = (await criarRelato(c)).body.relato.id
    await request(app)
      .post(`/relatorios-comportamento/${id}/contato`)
      .set("Authorization", c.coordenador.auth)
      .send({ observacao: "Conversa reservada com a família." })

    const res = await request(app).get("/relatorios-comportamento").set("Authorization", c.professor.auth)
    expect(res.body.data[0].status).toBe("CONTATO_REALIZADO")
    expect(JSON.stringify(res.body)).not.toContain("Conversa reservada")
  })

  it("o painel e o acompanhamento individual mostram os relatos", async () => {
    const c = await cenario()
    await criarRelato(c)

    const painel = await request(app).get("/relatorios/dashboard").set("Authorization", c.coordenador.auth)
    expect(painel.body.pendencias.relatosComportamentoNovos).toBe(1)

    const ficha = await request(app)
      .get(`/relatorios/criancas/${c.crianca.id}`)
      .set("Authorization", c.coordenador.auth)
    expect(ficha.body.relatoriosComportamento).toHaveLength(1)
    expect(ficha.body.relatoriosComportamento[0].texto).toBe(TEXTO)
  })

  it("filtra por status", async () => {
    const c = await cenario()
    const id = (await criarRelato(c)).body.relato.id
    await criarRelato(c, "Outro relato com texto suficiente.")
    await request(app).post(`/relatorios-comportamento/${id}/leitura`).set("Authorization", c.coordenador.auth)

    const novos = await request(app)
      .get("/relatorios-comportamento?status=NOVO")
      .set("Authorization", c.coordenador.auth)
    expect(novos.body.meta.total).toBe(1)
    expect(
      (await request(app).get("/relatorios-comportamento?status=X").set("Authorization", c.coordenador.auth)).status,
    ).toBe(400)
  })
})
