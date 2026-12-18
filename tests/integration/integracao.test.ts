import request from "supertest"
import { beforeEach, describe, expect, it } from "vitest"
import app from "../../src/app"
import { prisma } from "../../src/lib/prisma"
import { gerarApiKey } from "../../src/lib/integracao"
import { todayDateOnly } from "../../src/lib/datetime"
import { resetDatabase } from "../support/database"
import { criarCrianca, criarOficina, criarSessao, criarTurma, criarUsuario, matricular } from "../support/factories"

beforeEach(resetDatabase)

const MODULO = "nutricao-externa"

const criarChave = async (moduloOrigem = MODULO, ativo = true) => {
  const { chave, hash, prefixo } = gerarApiKey()
  await prisma.chaveIntegracao.create({ data: { moduloOrigem, apiKeyHash: hash, prefixo, ativo } })
  return chave
}

describe("integração: API Key", () => {
  it("exige uma chave ativa em todas as rotas /integracao", async () => {
    const desativada = await criarChave("modulo-antigo", false)

    expect((await request(app).get("/integracao/health")).status).toBe(401)
    expect((await request(app).get("/integracao/health").set("X-API-Key", "csds_inexistente")).status).toBe(401)
    expect((await request(app).get("/integracao/health").set("X-API-Key", desativada)).status).toBe(401)
    // O token de um usuário não substitui a API Key.
    const { auth } = await criarUsuario("ADMIN")
    expect((await request(app).get("/integracao/alunos").set("Authorization", auth)).status).toBe(401)
  })

  it("health responde com status, versão e horário, e registra o último uso da chave", async () => {
    const chave = await criarChave()
    const res = await request(app).get("/integracao/health").set("X-API-Key", chave)

    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ status: "ok", versao: expect.any(String), timestamp: expect.any(String) })
    const registro = await prisma.chaveIntegracao.findUniqueOrThrow({ where: { moduloOrigem: MODULO } })
    expect(registro.ultimoUsoEm).not.toBeNull()
    // O banco nunca guarda a chave em si.
    expect(registro.apiKeyHash).not.toContain(chave.slice(5))
  })

  it("valida o token de um usuário e devolve o perfil e as permissões", async () => {
    const chave = await criarChave()
    const professor = await criarUsuario("PROFESSOR")
    const validar = (authorization: string | null, moduloOrigem = MODULO) => {
      const req = request(app).post("/integracao/auth/validar-token").set("X-API-Key", chave)
      return (authorization ? req.set("Authorization", authorization) : req).send({ moduloOrigem })
    }

    const ok = await validar(professor.auth)
    expect(ok.status).toBe(200)
    expect(ok.body).toEqual({
      valido: true,
      usuarioId: professor.usuario.id,
      perfil: "PROFESSOR",
      permissoes: expect.arrayContaining(["chamada", "relatos"]),
    })
    expect(ok.body.permissoes).not.toContain("usuarios")

    const invalido = { valido: false, usuarioId: null, perfil: null, permissoes: [] }
    expect((await validar("Bearer token-falso")).body).toEqual(invalido)
    expect((await validar(null)).body).toEqual(invalido)
    // Sessão encerrada (logout) invalida o token na hora.
    await prisma.sessaoUsuario.updateMany({
      where: { usuarioId: professor.usuario.id },
      data: { revogadaEm: new Date() },
    })
    expect((await validar(professor.auth)).body).toEqual(invalido)

    expect((await validar(professor.auth, "outro-modulo")).status).toBe(403)
  })
})

describe("integração: consulta de dados", () => {
  const montar = async () => {
    const chave = await criarChave()
    const [manha, tarde] = await Promise.all([criarTurma("Manhã"), criarTurma("Tarde")])
    const [judo, xadrez] = await Promise.all([criarOficina("Judô"), criarOficina("Xadrez")])
    const ana = await criarCrianca({ nome: "Ana Teste", turmaId: manha.id, cpf: "52998224725" })
    const bia = await criarCrianca({ nome: "Bia Teste", turmaId: tarde.id, ativo: false })
    await matricular(ana.id, judo.id)
    const get = (url: string) => request(app).get(url).set("X-API-Key", chave)
    return { chave, manha, tarde, judo, xadrez, ana, bia, get }
  }

  it("lista alunos só com os campos do contrato, com filtros de turma e status", async () => {
    const { manha, ana, get } = await montar()

    const todos = await get("/integracao/alunos")
    expect(todos.status).toBe(200)
    expect(todos.body.meta.total).toBe(2)
    expect(Object.keys(todos.body.data[0]).sort()).toEqual(
      ["ativo", "dataIngresso", "dataNascimento", "id", "nome", "turma"].sort(),
    )
    expect(JSON.stringify(todos.body)).not.toContain("52998224725")

    const daManha = await get(`/integracao/alunos?turmaId=${manha.id}&status=ativo`)
    expect(daManha.body.data.map((a: { id: string }) => a.id)).toEqual([ana.id])
    expect((await get("/integracao/alunos?status=inativo")).body.data).toHaveLength(1)
    expect((await get("/integracao/alunos?status=talvez")).status).toBe(400)
  })

  it("detalha o aluno com as oficinas ativas", async () => {
    const { ana, judo, get } = await montar()
    const res = await get(`/integracao/alunos/${ana.id}`)

    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ id: ana.id, nome: "Ana Teste", oficinas: [{ id: judo.id, nome: "Judô" }] })
    expect(res.body).not.toHaveProperty("cpf")
    expect((await get("/integracao/alunos/00000000-0000-0000-0000-000000000000")).status).toBe(404)
  })

  it("lista as turmas ativas com as oficinas e os professores dos horários vigentes", async () => {
    const { manha, judo, xadrez, get } = await montar()
    const professor = await criarUsuario("PROFESSOR", { nome: "Paulo Professor" })
    const hoje = todayDateOnly()
    await prisma.horarioRecorrente.create({
      data: {
        diaSemana: 1,
        horaInicio: "08:00",
        horaFim: "09:00",
        vigenteDe: hoje,
        oficinaId: judo.id,
        turmaId: manha.id,
        professores: { create: { professorId: professor.usuario.id } },
      },
    })
    // Horário inativo não entra.
    await prisma.horarioRecorrente.create({
      data: {
        diaSemana: 2,
        horaInicio: "08:00",
        horaFim: "09:00",
        vigenteDe: hoje,
        ativo: false,
        oficinaId: xadrez.id,
        turmaId: manha.id,
      },
    })

    const res = await get("/integracao/turmas")
    expect(res.status).toBe(200)
    const turmaManha = res.body.find((t: { id: string }) => t.id === manha.id)
    expect(turmaManha.oficinas).toEqual([
      { id: judo.id, nome: "Judô", professores: [{ id: professor.usuario.id, nome: "Paulo Professor" }] },
    ])
  })

  it("consolida a frequência do aluno, total e por oficina", async () => {
    const { manha, judo, ana, get } = await montar()
    for (const status of ["PRESENTE", "PRESENTE", "PRESENTE", "FALTOU"] as const) {
      const sessao = await criarSessao({ oficinaId: judo.id, turmaId: manha.id, data: todayDateOnly() })
      await prisma.presenca.create({ data: { criancaId: ana.id, sessaoId: sessao.id, status } })
    }

    const res = await get(`/integracao/alunos/${ana.id}/frequencia`)
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({
      aluno: { id: ana.id, nome: "Ana Teste" },
      limitePresenca: 75,
      total: { presentes: 3, faltas: 1, faltasJustificadas: 0, taxaPresenca: 75, frequenciaBaixa: false },
      porOficina: [{ oficina: { id: judo.id, nome: "Judô" }, presentes: 3, faltas: 1 }],
    })
    expect((await get(`/integracao/alunos/${ana.id}/frequencia?de=2026-12-10&ate=2026-01-01`)).status).toBe(400)
  })
})

describe("integração: eventos", () => {
  const registrar = (chave: string, body: object) =>
    request(app).post("/integracao/eventos/registrar").set("X-API-Key", chave).send(body)

  it("registra o evento e devolve o protocolo", async () => {
    const chave = await criarChave()
    const turma = await criarTurma()
    const aluno = await criarCrianca({ turmaId: turma.id })

    const res = await registrar(chave, {
      moduloOrigem: MODULO,
      tipoEvento: "avaliacao.registrada",
      alunoId: aluno.id,
      payload: { imc: 17.2 },
      dataHora: "2026-12-17T10:30:00-03:00",
    })

    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({
      protocolo: expect.any(String),
      status: "RECEBIDO",
      recebidoEm: expect.any(String),
    })
    const evento = await prisma.eventoIntegracao.findUniqueOrThrow({ where: { id: res.body.protocolo } })
    expect(evento).toMatchObject({
      moduloOrigem: MODULO,
      tipoEvento: "avaliacao.registrada",
      criancaId: aluno.id,
      payload: { imc: 17.2 },
    })
    expect(evento.dataHora.toISOString()).toBe("2026-12-17T13:30:00.000Z")
  })

  it("valida o corpo e confere o módulo da chave", async () => {
    const chave = await criarChave()
    const valido = { moduloOrigem: MODULO, tipoEvento: "teste", payload: {}, dataHora: "2026-12-17T10:30:00Z" }

    expect((await registrar(chave, valido)).status).toBe(201)
    expect((await registrar(chave, { ...valido, moduloOrigem: "outro" })).status).toBe(403)
    expect((await registrar(chave, { ...valido, tipoEvento: "com espaço" })).status).toBe(400)
    expect((await registrar(chave, { ...valido, payload: [1, 2] })).status).toBe(400)
    expect((await registrar(chave, { ...valido, payload: { texto: "x".repeat(10_001) } })).status).toBe(400)
    expect((await registrar(chave, { ...valido, dataHora: "17/12/2026" })).status).toBe(400)
    expect((await registrar(chave, { ...valido, alunoId: "00000000-0000-0000-0000-000000000000" })).status).toBe(404)
    expect(await prisma.eventoIntegracao.count()).toBe(1)
  })
})
