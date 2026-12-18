import request from "supertest"
import { beforeEach, describe, expect, it } from "vitest"
import app from "../../src/app"
import { prisma } from "../../src/lib/prisma"
import { addDays, toDateString, todayDateOnly } from "../../src/lib/datetime"
import { resetDatabase } from "../support/database"
import { criarCrianca, criarTurma, criarUsuario } from "../support/factories"

beforeEach(resetDatabase)

const montar = async () => {
  const coordenacao = await criarUsuario("COORDENADOR")
  const turma = await criarTurma()
  const crianca = await criarCrianca({ turmaId: turma.id })
  const enviar = (metodo: "get" | "post" | "put", url: string, body?: object) => {
    const req = request(app)[metodo](url).set("Authorization", coordenacao.auth)
    return body ? req.send(body) : req
  }
  const medir = (pesoKg: number, alturaM: number, diasAtras: number) =>
    prisma.registroNutricional.create({
      data: { criancaId: crianca.id, pesoKg, alturaM, data: addDays(todayDateOnly(), -diasAtras) },
    })
  return { coordenacao, crianca, enviar, medir }
}

const daqui = (dias: number) => toDateString(addDays(todayDateOnly(), dias))
const meiaNoite = (dias: number) => `${daqui(dias)}T00:00:00.000Z`

describe("planos alimentares", () => {
  it("cria o plano, e um plano novo encerra o anterior, que fica no histórico", async () => {
    const { crianca, enviar } = await montar()

    const primeiro = await enviar("post", "/nutricao/planos", {
      criancaId: crianca.id,
      orientacoes: "Cinco refeições por dia, com frutas no lanche.",
      restricoes: "Sem lactose",
      vigenteDe: daqui(0),
    })
    expect(primeiro.status).toBe(201)
    expect(primeiro.body.plano).toMatchObject({ ativo: true, restricoes: "Sem lactose", vigenteAte: null })

    const segundo = await enviar("post", "/nutricao/planos", {
      criancaId: crianca.id,
      orientacoes: "Reduzir açúcar e aumentar verduras no almoço.",
    })
    expect(segundo.status).toBe(201)

    const lista = await enviar("get", `/nutricao/planos?criancaId=${crianca.id}`)
    expect(lista.body).toHaveLength(2)
    expect(lista.body[0]).toMatchObject({ id: segundo.body.plano.id, ativo: true })
    expect(lista.body[1]).toMatchObject({
      id: primeiro.body.plano.id,
      ativo: false,
      encerradoPor: { id: expect.any(String) },
    })
    expect((await enviar("get", `/nutricao/planos?criancaId=${crianca.id}&ativo=true`)).body).toHaveLength(1)
    expect(await prisma.auditoria.count({ where: { entidade: "plano_alimentar", acao: "ENCERRAR" } })).toBe(1)
  })

  it("edita só o plano ativo, encerra e valida os dados", async () => {
    const { crianca, enviar } = await montar()
    const { body } = await enviar("post", "/nutricao/planos", {
      criancaId: crianca.id,
      orientacoes: "Orientação inicial do plano.",
    })
    const id = body.plano.id

    const editado = await enviar("put", `/nutricao/planos/${id}`, { vigenteAte: daqui(60), restricoes: "" })
    expect(editado.status).toBe(200)
    expect(editado.body.plano).toMatchObject({ vigenteAte: meiaNoite(60), restricoes: null })
    expect((await enviar("put", `/nutricao/planos/${id}`, { vigenteAte: daqui(-30) })).status).toBe(400)

    expect((await enviar("put", `/nutricao/planos/${id}/encerramento`)).status).toBe(200)
    expect((await enviar("put", `/nutricao/planos/${id}/encerramento`)).status).toBe(409)
    expect(
      (await enviar("put", `/nutricao/planos/${id}`, { orientacoes: "Mudança depois de encerrado." })).status,
    ).toBe(409)

    expect((await enviar("post", "/nutricao/planos", { criancaId: crianca.id, orientacoes: "curta" })).status).toBe(400)
    expect(
      (
        await enviar("post", "/nutricao/planos", {
          criancaId: "00000000-0000-0000-0000-000000000000",
          orientacoes: "Orientação válida.",
        })
      ).status,
    ).toBe(404)
  })
})

describe("metas nutricionais", () => {
  it("calcula o progresso a partir da última medição", async () => {
    const { crianca, enviar, medir } = await montar()
    await medir(30, 1.3, 30)

    const criada = await enviar("post", "/nutricao/metas", {
      criancaId: crianca.id,
      tipo: "PESO",
      valorAlvo: 34,
      prazo: daqui(90),
    })
    expect(criada.status).toBe(201)
    expect(criada.body.meta).toMatchObject({
      valorInicial: 30,
      valorAlvo: 34,
      valorAtual: 30,
      progresso: 0,
      alvoAlcancado: false,
    })

    await medir(32, 1.31, 0)
    const [meta] = (await enviar("get", `/nutricao/metas?criancaId=${crianca.id}`)).body
    expect(meta).toMatchObject({
      valorAtual: 32,
      progresso: 50,
      alvoAlcancado: false,
      situacao: "EM_ANDAMENTO",
      prazoVencido: false,
    })

    // Meta de reduzir o IMC: a direção é para baixo.
    const imc = await enviar("post", "/nutricao/metas", {
      criancaId: crianca.id,
      tipo: "IMC",
      valorAlvo: 18,
      prazo: daqui(30),
    })
    expect(imc.body.meta).toMatchObject({ valorInicial: 18.6, valorAtual: 18.6, progresso: 0 })
  })

  it("meta sem medição anterior não tem progresso", async () => {
    const { crianca, enviar } = await montar()
    const { body } = await enviar("post", "/nutricao/metas", {
      criancaId: crianca.id,
      tipo: "IMC",
      valorAlvo: 17.5,
      prazo: daqui(10),
    })
    expect(body.meta).toMatchObject({ valorInicial: null, valorAtual: null, progresso: null, medidoEm: null })
  })

  it("edita e encerra só metas em andamento, com a situação final", async () => {
    const { crianca, enviar } = await montar()
    const { body } = await enviar("post", "/nutricao/metas", {
      criancaId: crianca.id,
      tipo: "PESO",
      valorAlvo: 35,
      prazo: daqui(30),
    })
    const id = body.meta.id

    expect((await enviar("put", `/nutricao/metas/${id}`, { prazo: daqui(-1) })).status).toBe(400)
    expect(
      (await enviar("put", `/nutricao/metas/${id}`, { valorAlvo: 36, observacao: "Ajuste" })).body.meta,
    ).toMatchObject({
      valorAlvo: 36,
      observacao: "Ajuste",
    })
    expect((await enviar("put", `/nutricao/metas/${id}/encerramento`, { situacao: "EM_ANDAMENTO" })).status).toBe(400)

    const encerrada = await enviar("put", `/nutricao/metas/${id}/encerramento`, { situacao: "ATINGIDA" })
    expect(encerrada.status).toBe(200)
    expect(encerrada.body.meta).toMatchObject({ situacao: "ATINGIDA", encerradaPor: { id: expect.any(String) } })
    expect((await enviar("put", `/nutricao/metas/${id}/encerramento`, { situacao: "CANCELADA" })).status).toBe(409)
    expect((await enviar("put", `/nutricao/metas/${id}`, { valorAlvo: 40 })).status).toBe(409)
    expect((await enviar("get", "/nutricao/metas?situacao=ATINGIDA")).body).toHaveLength(1)
    expect(await prisma.auditoria.count({ where: { entidade: "meta_nutricional" } })).toBe(3)
  })

  it("valida tipo, faixa do alvo e prazo", async () => {
    const { crianca, enviar } = await montar()
    const base = { criancaId: crianca.id, tipo: "PESO", valorAlvo: 35, prazo: daqui(30) }
    expect((await enviar("post", "/nutricao/metas", { ...base, tipo: "ALTURA" })).status).toBe(400)
    expect((await enviar("post", "/nutricao/metas", { ...base, valorAlvo: 500 })).status).toBe(400)
    expect((await enviar("post", "/nutricao/metas", { ...base, tipo: "IMC", valorAlvo: 70 })).status).toBe(400)
    expect((await enviar("post", "/nutricao/metas", { ...base, prazo: daqui(-1) })).status).toBe(400)
  })

  it("é exclusivo da coordenação", async () => {
    const { auth } = await criarUsuario("PROFESSOR")
    expect((await request(app).get("/nutricao/planos").set("Authorization", auth)).status).toBe(403)
    expect((await request(app).get("/nutricao/metas").set("Authorization", auth)).status).toBe(403)
  })
})
