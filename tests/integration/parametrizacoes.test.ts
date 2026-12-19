import request from "supertest"
import { beforeEach, describe, expect, it } from "vitest"
import app from "../../src/app"
import { prisma } from "../../src/lib/prisma"
import { todayDateOnly } from "../../src/lib/datetime"
import { calcularIdade } from "../../src/lib/idade"
import { resetDatabase } from "../support/database"
import { criarCrianca, criarOficina, criarSessao, criarTurma, criarUsuario } from "../support/factories"

beforeEach(resetDatabase)

const ROTA = "/configuracoes/parametrizacoes"

const salvar = async (auth: string, body: object, status = 200) => {
  const res = await request(app).put(ROTA).set("Authorization", auth).send(body)
  expect(res.status, JSON.stringify(res.body)).toBe(status)
  return res.body
}

describe("parametrizações do sistema", () => {
  it("começa com os padrões: 25% de faltas (presença mínima de 75%) e sem regras de matrícula", async () => {
    const { auth } = await criarUsuario("COORDENADOR")
    const res = await request(app).get(ROTA).set("Authorization", auth)

    expect(res.status).toBe(200)
    expect(res.body.parametros).toEqual({
      anoLetivo: { inicio: null, fim: null },
      limiteFaltas: 25,
      limitePresenca: 75,
      categoriasOficina: [],
      regrasMatricula: { idadeMinima: null, idadeMaxima: null, maxOficinasPorCrianca: null },
      atualizadoEm: null,
      atualizadoPor: null,
    })
  })

  it("salva só o que foi enviado, registra quem alterou e grava a auditoria", async () => {
    const { auth, usuario } = await criarUsuario("ADMIN")

    await salvar(auth, {
      anoLetivo: { inicio: "2026-02-02", fim: "2026-12-11" },
      categoriasOficina: [" Esporte ", "Arte"],
    })
    const body = await salvar(auth, { limiteFaltas: 30, regrasMatricula: { idadeMinima: 6 } })

    expect(body.message).toBe("Parametrizações atualizadas com sucesso.")
    expect(body.parametros).toMatchObject({
      anoLetivo: { inicio: "2026-02-02", fim: "2026-12-11" },
      limiteFaltas: 30,
      limitePresenca: 70,
      categoriasOficina: ["Esporte", "Arte"],
      regrasMatricula: { idadeMinima: 6, idadeMaxima: null, maxOficinasPorCrianca: null },
      atualizadoPor: { id: usuario.id, nome: usuario.nome },
    })

    const auditorias = await prisma.auditoria.findMany({
      where: { entidade: "parametros" },
      orderBy: { createdAt: "asc" },
    })
    expect(auditorias).toHaveLength(2)
    expect(auditorias[1]).toMatchObject({
      acao: "EDITAR",
      usuarioId: usuario.id,
      alteracoes: { limiteFaltasPercentual: { de: 25, para: 30 }, idadeMinimaMatricula: { de: null, para: 6 } },
    })

    // Salvar os mesmos valores não gera auditoria.
    await salvar(auth, { limiteFaltas: 30 })
    expect(await prisma.auditoria.count({ where: { entidade: "parametros" } })).toBe(2)
  })

  it("valida os valores", async () => {
    const { auth } = await criarUsuario("COORDENADOR")

    await salvar(auth, { anoLetivo: { inicio: "2026-12-11", fim: "2026-02-02" } }, 400)
    await salvar(auth, { anoLetivo: { inicio: "11/12/2026" } }, 400)
    await salvar(auth, { limiteFaltas: 101 }, 400)
    await salvar(auth, { limiteFaltas: null }, 400)
    await salvar(auth, { categoriasOficina: ["Esporte", "esporte"] }, 400)
    await salvar(auth, { categoriasOficina: "Esporte" }, 400)
    await salvar(auth, { regrasMatricula: { idadeMinima: 12, idadeMaxima: 8 } }, 400)
    await salvar(auth, { regrasMatricula: { maxOficinasPorCrianca: 0 } }, 400)
    await salvar(auth, { regrasMatricula: [] }, 400)
    expect(await prisma.parametrosSistema.count()).toBe(0)
  })

  it("é exclusiva da coordenação e da administração", async () => {
    const { auth } = await criarUsuario("PROFESSOR")
    expect((await request(app).get(ROTA).set("Authorization", auth)).status).toBe(403)
    expect((await request(app).put(ROTA).set("Authorization", auth).send({ limiteFaltas: 10 })).status).toBe(403)
    expect((await request(app).get(ROTA)).status).toBe(401)
  })

  it("o limite de faltas muda o alerta de frequência baixa", async () => {
    const { auth } = await criarUsuario("COORDENADOR")
    const [turma, oficina] = await Promise.all([criarTurma(), criarOficina()])
    const crianca = await criarCrianca({ turmaId: turma.id })
    // 3 presenças e 1 falta = 75%.
    for (const status of ["PRESENTE", "PRESENTE", "PRESENTE", "FALTOU"] as const) {
      const sessao = await criarSessao({ oficinaId: oficina.id, turmaId: turma.id, data: todayDateOnly() })
      await prisma.presenca.create({ data: { criancaId: crianca.id, sessaoId: sessao.id, status } })
    }
    const frequencia = async () =>
      (await request(app).get(`/relatorios/criancas/${crianca.id}`).set("Authorization", auth)).body.frequenciaTotal

    expect(await frequencia()).toMatchObject({ taxaPresenca: 75, frequenciaBaixa: false })
    await salvar(auth, { limiteFaltas: 20 }) // presença mínima de 80%
    expect(await frequencia()).toMatchObject({ taxaPresenca: 75, frequenciaBaixa: true })
  })

  it("a categoria da oficina vem da lista, e uma categoria em uso não sai dela", async () => {
    const { auth } = await criarUsuario("COORDENADOR")
    const criar = (categoria: string) =>
      request(app)
        .post("/oficinas")
        .set("Authorization", auth)
        .send({ nome: `Oficina ${categoria}`, categoria })

    expect((await criar("Esporte")).status).toBe(400)
    await salvar(auth, { categoriasOficina: ["Esporte", "Arte"] })

    const criada = await criar("esporte")
    expect(criada.status).toBe(201)
    expect(criada.body.oficina.categoria).toBe("Esporte")
    expect((await criar("Culinária")).status).toBe(400)

    const emUso = await salvar(auth, { categoriasOficina: ["Arte"] }, 409)
    expect(emUso.message).toContain('"Esporte" está em uso')
    await salvar(auth, { categoriasOficina: ["Esporte"] })
  })

  it("as opções das listas não repetem nome, nem com maiúsculas diferentes", async () => {
    const { auth } = await criarUsuario("COORDENADOR")
    const criar = (rota: string, body: object) => request(app).post(rota).set("Authorization", auth).send(body)
    const editar = (rota: string, body: object) => request(app).put(rota).set("Authorization", auth).send(body)

    const alugada = await criar("/dominios/tipos-moradia", { nome: "Casa de parentes" })
    expect(alugada.status).toBe(201)
    const repetida = await criar("/dominios/tipos-moradia", { nome: "  casa DE  parentes " })
    expect(repetida.status).toBe(409)
    expect(repetida.body.message).toBe('Já existe a opção "Casa de parentes" nesta lista.')
    const cedida = await criar("/dominios/tipos-moradia", { nome: "Ocupação" })
    expect(
      (await editar(`/dominios/tipos-moradia/${cedida.body.tipoMoradia.id}`, { nome: "CASA DE PARENTES" })).status,
    ).toBe(409)
    // Mudar só a caixa do próprio nome é permitido.
    expect(
      (await editar(`/dominios/tipos-moradia/${alugada.body.tipoMoradia.id}`, { nome: "casa de parentes" })).status,
    ).toBe(200)

    const medio = await criar("/dominios/escolaridades", { nome: "Técnico", ordem: 4 })
    expect(medio.status).toBe(201)
    expect((await criar("/dominios/escolaridades", { nome: "TÉCNICO", ordem: 5 })).status).toBe(409)
    const superior = await criar("/dominios/escolaridades", { nome: "Mestrado", ordem: 6 })
    expect((await editar(`/dominios/escolaridades/${superior.body.escolaridade.id}`, { nome: "técnico" })).status).toBe(
      409,
    )
    expect((await editar(`/dominios/escolaridades/${medio.body.escolaridade.id}`, { ordem: 3 })).status).toBe(200)
  })

  it("aplica a faixa de idade e o máximo de oficinas ativas na matrícula", async () => {
    const { auth } = await criarUsuario("COORDENADOR")
    const turma = await criarTurma()
    const [judo, xadrez, arte] = await Promise.all([criarOficina("Judô"), criarOficina("Xadrez"), criarOficina("Arte")])
    const crianca = await criarCrianca({ turmaId: turma.id })
    const idade = calcularIdade(crianca.dataNascimento)
    const matricular = (oficinaId: string) =>
      request(app).post("/matriculas").set("Authorization", auth).send({ criancaId: crianca.id, oficinaId })

    await salvar(auth, { regrasMatricula: { idadeMinima: idade + 1 } })
    const foraDaFaixa = await matricular(judo.id)
    expect(foraDaFaixa.status).toBe(400)
    expect(foraDaFaixa.body.message).toContain(`tem ${idade} anos`)

    await salvar(auth, { regrasMatricula: { idadeMinima: idade, idadeMaxima: idade, maxOficinasPorCrianca: 2 } })
    expect((await matricular(judo.id)).status).toBe(201)
    const segunda = await matricular(xadrez.id)
    expect(segunda.status).toBe(201)
    expect((await matricular(arte.id)).status).toBe(409)

    // Pausar libera a vaga; retomar com o limite cheio é barrado.
    await request(app)
      .put(`/matriculas/${segunda.body.matricula.id}`)
      .set("Authorization", auth)
      .send({ status: "PAUSADA" })
    expect((await matricular(arte.id)).status).toBe(201)
    const retomar = await request(app)
      .put(`/matriculas/${segunda.body.matricula.id}`)
      .set("Authorization", auth)
      .send({ status: "ATIVA" })
    expect(retomar.status).toBe(409)
  })
})
