import request from "supertest"
import { beforeEach, describe, expect, it } from "vitest"
import app from "../../src/app"
import { prisma } from "../../src/lib/prisma"
import { addDays, toDateString, todayDateOnly } from "../../src/lib/datetime"
import { resetDatabase } from "../support/database"
import {
  criarCrianca,
  criarOficina,
  criarSessao,
  criarTurma,
  criarUsuario,
  dataUtc,
  matricular,
} from "../support/factories"

beforeEach(resetDatabase)

const JUSTIFICATIVA = "Quadra interditada para reforma"

// Coordenador, professor escalado, turma, oficina e uma aula futura de 08:00 às 09:00.
const montar = async (data = dataUtc("2030-03-04")) => {
  const [coord, professor] = await Promise.all([criarUsuario("COORDENADOR"), criarUsuario("PROFESSOR")])
  const [turma, oficina] = await Promise.all([criarTurma("Manhã"), criarOficina("Judô")])
  const sessao = await criarSessao({
    oficinaId: oficina.id,
    turmaId: turma.id,
    data,
    professorIds: [professor.usuario.id],
  })
  return { coord, professor, turma, oficina, sessao }
}

const remarcar = (auth: string, id: string, body: Record<string, unknown>) =>
  request(app).post(`/sessoes/${id}/remarcacao`).set("Authorization", auth).send(body)

const cancelar = (auth: string, id: string, justificativa?: unknown) =>
  request(app).post(`/sessoes/${id}/cancelamento`).set("Authorization", auth).send({ justificativa })

// Abre a chamada de uma aula de hoje e marca a criança como presente.
const registrarChamada = async (auth: string, sessaoId: string, criancaId: string) => {
  await request(app).post(`/sessoes/${sessaoId}/chamada`).set("Authorization", auth).expect(200)
  await request(app)
    .put(`/sessoes/${sessaoId}/presencas`)
    .set("Authorization", auth)
    .send({ presencas: [{ criancaId, status: "PRESENTE" }] })
    .expect(200)
}

describe("POST /sessoes/:id/remarcacao", () => {
  it("guarda a data original na primeira remarcação e não a muda nas seguintes", async () => {
    const { coord, sessao } = await montar()

    const primeira = await remarcar(coord.auth, sessao.id, {
      data: "2030-03-05",
      horaInicio: "09:00",
      horaFim: "10:00",
      justificativa: JUSTIFICATIVA,
    })
    expect(primeira.status).toBe(200)
    expect(primeira.body.sessao).toMatchObject({
      data: "2030-03-05T00:00:00.000Z",
      horaInicio: "09:00",
      dataOriginal: "2030-03-04T00:00:00.000Z",
      horaInicioOriginal: "08:00",
      horaFimOriginal: "09:00",
      justificativaAlteracao: JUSTIFICATIVA,
      alteradaPor: { id: coord.usuario.id, nome: coord.usuario.nome },
    })

    const segunda = await remarcar(coord.auth, sessao.id, {
      data: "2030-03-06",
      horaInicio: "08:00",
      horaFim: "09:00",
      justificativa: "Mudança de agenda da turma",
    })
    expect(segunda.status).toBe(200)
    expect(segunda.body.sessao.dataOriginal).toBe("2030-03-04T00:00:00.000Z")
    expect(segunda.body.sessao.horaInicioOriginal).toBe("08:00")
    expect(segunda.body.sessao.justificativaAlteracao).toBe("Mudança de agenda da turma")
  })

  it("exige justificativa com pelo menos 10 caracteres", async () => {
    const { coord, sessao } = await montar()
    const base = { data: "2030-03-05", horaInicio: "08:00", horaFim: "09:00" }
    for (const justificativa of [undefined, "", "   curta  ", 42]) {
      expect((await remarcar(coord.auth, sessao.id, { ...base, justificativa })).status).toBe(400)
    }
  })

  it("recusa remarcar para o mesmo dia e horário", async () => {
    const { coord, sessao } = await montar()
    const res = await remarcar(coord.auth, sessao.id, {
      data: "2030-03-04",
      horaInicio: "08:00",
      horaFim: "09:00",
      justificativa: JUSTIFICATIVA,
    })
    expect(res.status).toBe(400)
  })

  it("retorna 409 para aula com chamada registrada ou cancelada", async () => {
    const hoje = todayDateOnly()
    const { coord, turma, oficina, sessao } = await montar(hoje)
    const crianca = await criarCrianca({ turmaId: turma.id })
    await matricular(crianca.id, oficina.id)
    await registrarChamada(coord.auth, sessao.id, crianca.id)

    const body = { data: "2030-03-05", horaInicio: "08:00", horaFim: "09:00", justificativa: JUSTIFICATIVA }
    expect((await remarcar(coord.auth, sessao.id, body)).status).toBe(409)
    expect((await cancelar(coord.auth, sessao.id, JUSTIFICATIVA)).status).toBe(409)

    const outra = await criarSessao({ oficinaId: oficina.id, turmaId: turma.id, data: dataUtc("2030-04-01") })
    await cancelar(coord.auth, outra.id, JUSTIFICATIVA).expect(200)
    expect((await remarcar(coord.auth, outra.id, body)).status).toBe(409)
  })

  it("retorna 409 se a nova data é dia não letivo ou o professor está ocupado", async () => {
    const { coord, professor, turma, oficina, sessao } = await montar()
    await prisma.diaNaoLetivo.create({ data: { data: dataUtc("2030-03-05"), descricao: "Feriado municipal" } })
    const feriado = await remarcar(coord.auth, sessao.id, {
      data: "2030-03-05",
      horaInicio: "08:00",
      horaFim: "09:00",
      justificativa: JUSTIFICATIVA,
    })
    expect(feriado.status).toBe(409)
    expect(feriado.body.error ?? feriado.body.message).toContain("Feriado municipal")

    await criarSessao({
      oficinaId: oficina.id,
      turmaId: turma.id,
      data: dataUtc("2030-03-06"),
      professorIds: [professor.usuario.id],
    })
    const ocupado = await remarcar(coord.auth, sessao.id, {
      data: "2030-03-06",
      horaInicio: "08:30",
      horaFim: "09:30",
      justificativa: JUSTIFICATIVA,
    })
    expect(ocupado.status).toBe(409)
  })

  it("descarta a lista pendente para ser montada de novo na nova data", async () => {
    const hoje = todayDateOnly()
    const { coord, turma, oficina, sessao } = await montar(hoje)
    const crianca = await criarCrianca({ turmaId: turma.id })
    await matricular(crianca.id, oficina.id)
    await request(app).post(`/sessoes/${sessao.id}/chamada`).set("Authorization", coord.auth).expect(200)
    expect(await prisma.presenca.count({ where: { sessaoId: sessao.id } })).toBe(1)

    await remarcar(coord.auth, sessao.id, {
      data: toDateString(addDays(hoje, 7)),
      horaInicio: "08:00",
      horaFim: "09:00",
      justificativa: JUSTIFICATIVA,
    }).expect(200)
    expect(await prisma.presenca.count({ where: { sessaoId: sessao.id } })).toBe(0)
  })

  it("a geração não recria a aula na data original", async () => {
    const coord = await criarUsuario("COORDENADOR")
    const [turma, oficina] = await Promise.all([criarTurma("Manhã"), criarOficina("Judô")])
    await prisma.horarioRecorrente.create({
      data: {
        oficinaId: oficina.id,
        turmaId: turma.id,
        diaSemana: 1, // segunda
        horaInicio: "08:00",
        horaFim: "09:00",
        vigenteDe: dataUtc("2030-03-01"),
      },
    })
    const periodo = { de: "2030-03-01", ate: "2030-03-10" } // segundas: 04/03
    await request(app).post("/sessoes/gerar").set("Authorization", coord.auth).send(periodo).expect(200)
    const sessao = await prisma.sessaoOficina.findFirstOrThrow()

    await remarcar(coord.auth, sessao.id, {
      data: "2030-03-07",
      horaInicio: "08:00",
      horaFim: "09:00",
      justificativa: JUSTIFICATIVA,
    }).expect(200)

    const regerar = await request(app).post("/sessoes/gerar").set("Authorization", coord.auth).send(periodo)
    expect(regerar.body.criadas).toBe(0)
    expect(await prisma.sessaoOficina.count()).toBe(1)
  })

  it("só a coordenação remarca e cancela", async () => {
    const { professor, sessao } = await montar()
    const body = { data: "2030-03-05", horaInicio: "08:00", horaFim: "09:00", justificativa: JUSTIFICATIVA }
    expect((await remarcar(professor.auth, sessao.id, body)).status).toBe(403)
    expect((await cancelar(professor.auth, sessao.id, JUSTIFICATIVA)).status).toBe(403)
  })
})

describe("POST /sessoes/:id/cancelamento", () => {
  it("cancela com justificativa, que o professor escalado vê no calendário", async () => {
    const { coord, professor, sessao } = await montar()
    expect((await cancelar(coord.auth, sessao.id)).status).toBe(400)

    const res = await cancelar(coord.auth, sessao.id, JUSTIFICATIVA)
    expect(res.status).toBe(200)
    expect(res.body.sessao.status).toBe("CANCELADA")

    const calendario = await request(app)
      .get("/sessoes?de=2030-03-01&ate=2030-03-31")
      .set("Authorization", professor.auth)
    expect(calendario.body).toHaveLength(1)
    expect(calendario.body[0]).toMatchObject({ status: "CANCELADA", justificativaAlteracao: JUSTIFICATIVA })

    expect((await cancelar(coord.auth, sessao.id, JUSTIFICATIVA)).status).toBe(409)
  })
})

describe("PUT e DELETE /sessoes/:id", () => {
  it("PUT não altera data, horário nem status", async () => {
    const { coord, sessao } = await montar()
    for (const body of [
      { data: "2030-03-05" },
      { horaInicio: "10:00" },
      { horaFim: "10:00" },
      { status: "CANCELADA" },
    ]) {
      const res = await request(app).put(`/sessoes/${sessao.id}`).set("Authorization", coord.auth).send(body)
      expect(res.status).toBe(400)
    }
    const ok = await request(app)
      .put(`/sessoes/${sessao.id}`)
      .set("Authorization", coord.auth)
      .send({ observacao: "Trazer quimono" })
    expect(ok.status).toBe(200)
  })

  it("DELETE apaga só sessão sem lista de chamada", async () => {
    const hoje = todayDateOnly()
    const { coord, turma, oficina, sessao } = await montar(hoje)
    const crianca = await criarCrianca({ turmaId: turma.id })
    await matricular(crianca.id, oficina.id)
    await request(app).post(`/sessoes/${sessao.id}/chamada`).set("Authorization", coord.auth).expect(200)

    expect((await request(app).delete(`/sessoes/${sessao.id}`).set("Authorization", coord.auth)).status).toBe(409)
    expect(await prisma.sessaoOficina.count()).toBe(1)

    const vazia = await criarSessao({ oficinaId: oficina.id, turmaId: turma.id, data: dataUtc("2030-05-01") })
    expect((await request(app).delete(`/sessoes/${vazia.id}`).set("Authorization", coord.auth)).status).toBe(200)
  })
})

describe("filtro de aulas remarcadas", () => {
  it("GET /sessoes?remarcadas=true|false", async () => {
    const { coord, turma, oficina, sessao } = await montar()
    await criarSessao({ oficinaId: oficina.id, turmaId: turma.id, data: dataUtc("2030-03-11") })
    await remarcar(coord.auth, sessao.id, {
      data: "2030-03-05",
      horaInicio: "08:00",
      horaFim: "09:00",
      justificativa: JUSTIFICATIVA,
    }).expect(200)

    const url = "/sessoes?de=2030-03-01&ate=2030-03-31"
    const sim = await request(app).get(`${url}&remarcadas=true`).set("Authorization", coord.auth)
    const nao = await request(app).get(`${url}&remarcadas=false`).set("Authorization", coord.auth)
    expect(sim.body.map((s: { id: string }) => s.id)).toEqual([sessao.id])
    expect(nao.body).toHaveLength(1)
    expect(nao.body[0].id).not.toBe(sessao.id)
  })
})

describe("chamada de aula futura", () => {
  it("nenhum perfil abre chamada nem registra presença antes do dia da aula", async () => {
    const amanha = addDays(todayDateOnly(), 1)
    const { coord, professor, turma, oficina, sessao } = await montar(amanha)
    const admin = await criarUsuario("ADMIN")
    const crianca = await criarCrianca({ turmaId: turma.id })
    await matricular(crianca.id, oficina.id)

    for (const auth of [coord.auth, professor.auth, admin.auth]) {
      expect((await request(app).post(`/sessoes/${sessao.id}/chamada`).set("Authorization", auth)).status).toBe(400)
      const marcar = await request(app)
        .put(`/sessoes/${sessao.id}/presencas`)
        .set("Authorization", auth)
        .send({ presencas: [{ criancaId: crianca.id, status: "PRESENTE" }] })
      expect(marcar.status).toBe(400)
    }
    expect(await prisma.presenca.count()).toBe(0)
  })
})
