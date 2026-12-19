import request from "supertest"
import { beforeEach, describe, expect, it } from "vitest"
import app from "../../src/app"
import { prisma } from "../../src/lib/prisma"
import { addDays, todayDateOnly } from "../../src/lib/datetime"
import { resetDatabase } from "../support/database"
import { criarCrianca, criarOficina, criarTurma, criarUsuario, dataUtc, matricular } from "../support/factories"

beforeEach(resetDatabase)

const criarHorario = (
  oficinaId: string,
  turmaId: string,
  professorId: string,
  extra: { ativo?: boolean; vigenteAte?: Date | null } = {},
) =>
  prisma.horarioRecorrente.create({
    data: {
      oficinaId,
      turmaId,
      diaSemana: 2,
      horaInicio: "08:00",
      horaFim: "09:00",
      vigenteDe: dataUtc("2025-01-01"),
      ...extra,
      professores: { create: { professorId } },
    },
  })

describe("Oficina.local", () => {
  it("cria, edita e apaga o local, normalizando os espaços", async () => {
    const coord = await criarUsuario("COORDENADOR")
    const criada = await request(app)
      .post("/oficinas")
      .set("Authorization", coord.auth)
      .send({ nome: "Judô", local: "  Quadra   coberta " })
    expect(criada.status).toBe(201)
    expect(criada.body.oficina.local).toBe("Quadra coberta")

    const id = criada.body.oficina.id
    const editada = await request(app).put(`/oficinas/${id}`).set("Authorization", coord.auth).send({ local: "Sala 2" })
    expect(editada.body.oficina.local).toBe("Sala 2")

    const apagada = await request(app).put(`/oficinas/${id}`).set("Authorization", coord.auth).send({ local: "" })
    expect(apagada.body.oficina.local).toBeNull()
  })

  it("rejeita local que não é texto ou passa de 150 caracteres", async () => {
    const coord = await criarUsuario("COORDENADOR")
    for (const local of [123, "x".repeat(151)]) {
      const res = await request(app).post("/oficinas").set("Authorization", coord.auth).send({ nome: "Judô", local })
      expect(res.status).toBe(400)
    }
  })

  it("oficinas antigas, sem local, continuam válidas", async () => {
    const coord = await criarUsuario("COORDENADOR")
    const oficina = await criarOficina("Xadrez")
    const res = await request(app).get(`/oficinas/${oficina.id}`).set("Authorization", coord.auth)
    expect(res.status).toBe(200)
    expect(res.body.local).toBeNull()
  })
})

describe("GET /oficinas/:id (detalhe)", () => {
  it("lista só professores ativos com horário ativo e vigente, sem repetir", async () => {
    const prof = await criarUsuario("PROFESSOR", { nome: "Ana Souza" })
    const [turma, turma2, oficina, outraOficina] = await Promise.all([
      criarTurma("Manhã"),
      criarTurma("Tarde"),
      criarOficina("Judô"),
      criarOficina("Xadrez"),
    ])
    const [vencido, inativo, desativado, deOutraOficina] = await Promise.all([
      criarUsuario("PROFESSOR", { nome: "Bruno Vencido" }),
      criarUsuario("PROFESSOR", { nome: "Carla Inativa" }),
      criarUsuario("PROFESSOR", { nome: "Davi Desativado", ativo: false }),
      criarUsuario("PROFESSOR", { nome: "Eva Xadrez" }),
    ])

    await criarHorario(oficina.id, turma.id, prof.usuario.id)
    await criarHorario(oficina.id, turma2.id, prof.usuario.id) // mesmo professor em duas turmas
    await criarHorario(oficina.id, turma.id, vencido.usuario.id, { vigenteAte: addDays(todayDateOnly(), -1) })
    await criarHorario(oficina.id, turma.id, inativo.usuario.id, { ativo: false })
    await criarHorario(oficina.id, turma.id, desativado.usuario.id)
    await criarHorario(outraOficina.id, turma.id, deOutraOficina.usuario.id)

    const res = await request(app).get(`/oficinas/${oficina.id}`).set("Authorization", prof.auth)
    expect(res.status).toBe(200)
    expect(res.body.professores).toEqual([{ id: prof.usuario.id, nome: "Ana Souza" }])
  })

  it("conta as matrículas por status", async () => {
    const prof = await criarUsuario("PROFESSOR")
    const oficina = await criarOficina("Judô")
    const [a, b, c, d] = await Promise.all([criarCrianca(), criarCrianca(), criarCrianca(), criarCrianca()])
    await Promise.all([a, b, c, d].map((crianca) => matricular(crianca.id, oficina.id)))
    await prisma.matriculaOficina.updateMany({ where: { criancaId: c.id }, data: { status: "PAUSADA" } })
    await prisma.matriculaOficina.updateMany({ where: { criancaId: d.id }, data: { status: "ENCERRADA" } })

    const res = await request(app).get(`/oficinas/${oficina.id}`).set("Authorization", prof.auth)
    expect(res.body.matriculas).toEqual({ ATIVA: 2, PAUSADA: 1, ENCERRADA: 1 })
    expect(res.body.professores).toEqual([])
  })
})

describe("Reativar oficina", () => {
  it("a matrícula só volta a ativa depois que a oficina é reativada", async () => {
    const coord = await criarUsuario("COORDENADOR")
    const oficina = await criarOficina("Judô")
    const crianca = await criarCrianca()
    const matricula = await matricular(crianca.id, oficina.id)
    await prisma.matriculaOficina.update({ where: { id: matricula.id }, data: { status: "PAUSADA" } })

    const desativar = await request(app).delete(`/oficinas/${oficina.id}`).set("Authorization", coord.auth)
    expect(desativar.status).toBe(200)

    const reativarMatricula = () =>
      request(app).put(`/matriculas/${matricula.id}`).set("Authorization", coord.auth).send({ status: "ATIVA" })
    const recusada = await reativarMatricula()
    expect(recusada.status).toBe(400)
    expect(recusada.body.message).toContain("Reative a oficina")

    const reativar = await request(app)
      .put(`/oficinas/${oficina.id}`)
      .set("Authorization", coord.auth)
      .send({ ativa: true })
    expect(reativar.status).toBe(200)
    expect(reativar.body.oficina.ativa).toBe(true)

    expect((await reativarMatricula()).status).toBe(200)
  })
})

describe("Usuario.telefone", () => {
  const novoUsuario = (telefone: unknown) => ({
    nome: "Joana Lima",
    email: "joana@teste.org",
    telefone,
    senha: "senha-forte-1",
    confirmarSenha: "senha-forte-1",
  })

  it("guarda só os dígitos no cadastro; contas antigas ficam sem telefone", async () => {
    const admin = await criarUsuario("ADMIN")
    const res = await request(app)
      .post("/usuarios")
      .set("Authorization", admin.auth)
      .send(novoUsuario("(83) 98888-7777"))
    expect(res.status).toBe(201)
    expect(res.body.usuario.telefone).toBe("83988887777")

    const me = await request(app).get("/auth/me").set("Authorization", admin.auth)
    expect(me.body.telefone).toBeNull()
  })

  it("rejeita telefone com quantidade errada de dígitos", async () => {
    const admin = await criarUsuario("ADMIN")
    const res = await request(app).post("/usuarios").set("Authorization", admin.auth).send(novoUsuario("12345"))
    expect(res.status).toBe(400)
  })

  it("o próprio usuário edita e apaga o telefone", async () => {
    const prof = await criarUsuario("PROFESSOR")
    const url = `/usuarios/${prof.usuario.id}`
    const editado = await request(app).put(url).set("Authorization", prof.auth).send({ telefone: "8333221100" })
    expect(editado.status).toBe(200)
    expect(editado.body.usuario.telefone).toBe("8333221100")

    const apagado = await request(app).put(url).set("Authorization", prof.auth).send({ telefone: null })
    expect(apagado.body.usuario.telefone).toBeNull()
  })
})

describe("GET /usuarios/professores", () => {
  it("coordenação lista professores ativos com contato, mas não a lista completa de usuários", async () => {
    const coord = await criarUsuario("COORDENADOR")
    await criarUsuario("PROFESSOR", { nome: "Beatriz Alves", telefone: "83911112222" })
    await criarUsuario("PROFESSOR", { nome: "Arthur Costa" })
    await criarUsuario("PROFESSOR", { nome: "Inativo Silva", ativo: false })
    await criarUsuario("ADMIN", { nome: "Admin Silva" })

    const res = await request(app).get("/usuarios/professores").set("Authorization", coord.auth)
    expect(res.status).toBe(200)
    expect(res.body.map((p: { nome: string }) => p.nome)).toEqual(["Arthur Costa", "Beatriz Alves"])
    expect(res.body[1]).toEqual({
      id: expect.any(String),
      nome: "Beatriz Alves",
      email: expect.any(String),
      telefone: "83911112222",
    })

    expect((await request(app).get("/usuarios").set("Authorization", coord.auth)).status).toBe(403)
  })

  it("ADMIN também lista; professor recebe 403", async () => {
    const [admin, prof] = await Promise.all([criarUsuario("ADMIN"), criarUsuario("PROFESSOR")])
    expect((await request(app).get("/usuarios/professores").set("Authorization", admin.auth)).status).toBe(200)
    expect((await request(app).get("/usuarios/professores").set("Authorization", prof.auth)).status).toBe(403)
  })
})
