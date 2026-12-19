import request from "supertest"
import { beforeEach, describe, expect, it } from "vitest"
import app from "../../src/app"
import { prisma } from "../../src/lib/prisma"
import { resetDatabase } from "../support/database"
import { criarCrianca, criarUsuario } from "../support/factories"

beforeEach(resetDatabase)

const medir = (auth: string, corpo: Record<string, unknown>) =>
  request(app).post("/nutricao/registros").set("Authorization", auth).send(corpo)

describe("alerta automático por queda do IMC", () => {
  it("abre um alerta quando o IMC cai em relação à medição anterior", async () => {
    const coord = await criarUsuario("COORDENADOR")
    const crianca = await criarCrianca({ nome: "Ana" })

    const primeira = await medir(coord.auth, { criancaId: crianca.id, pesoKg: 40, alturaM: 1.4, data: "2026-03-02" })
    expect(primeira.status).toBe(201)
    expect(primeira.body.registro.imc).toBe(20.4)
    expect(primeira.body.alerta).toBeNull()

    // 40 kg -> 39 kg com a mesma altura: IMC de 20,4 para 19,9.
    const segunda = await medir(coord.auth, { criancaId: crianca.id, pesoKg: 39, alturaM: 1.4, data: "2026-06-01" })

    expect(segunda.status).toBe(201)
    expect(segunda.body.registro.imc).toBe(19.9)
    expect(segunda.body.message).toContain("O IMC caiu")
    expect(segunda.body.alerta).toMatchObject({ resolvido: false, crianca: { id: crianca.id } })
    expect(segunda.body.alerta.descricao).toBe(
      "Queda do IMC: 20,4 em 02/03/2026 e 19,9 em 01/06/2026 (2,5% a menos). " +
        "Peso de 40,00 kg para 39,00 kg e altura de 1,40 m para 1,40 m. Alerta aberto automaticamente pelo sistema.",
    )
    expect(await prisma.alertaNutricional.count({ where: { criancaId: crianca.id } })).toBe(1)
  })

  it("abre alerta quando a criança cresce sem ganhar peso, mesmo sem perder peso", async () => {
    const coord = await criarUsuario("COORDENADOR")
    const crianca = await criarCrianca({ nome: "Davi" })

    await medir(coord.auth, { criancaId: crianca.id, pesoKg: 30, alturaM: 1.3, data: "2026-03-02" })
    // Mesmo peso, 5 cm a mais: IMC de 17,8 para 16,5.
    const res = await medir(coord.auth, { criancaId: crianca.id, pesoKg: 30, alturaM: 1.35, data: "2026-09-01" })

    expect(res.body.alerta.descricao).toContain("Queda do IMC: 17,8 em 02/03/2026 e 16,5 em 01/09/2026")
    expect(res.body.alerta.descricao).toContain("altura de 1,30 m para 1,35 m")
  })

  it("não abre alerta na primeira medição, com IMC igual na tela ou quando o IMC sobe", async () => {
    const coord = await criarUsuario("COORDENADOR")
    const crianca = await criarCrianca({ nome: "Bia" })

    const primeira = await medir(coord.auth, { criancaId: crianca.id, pesoKg: 40, alturaM: 1.4, data: "2026-03-02" })
    // 50 g a menos não muda o IMC de uma casa decimal (continua 20,4).
    const igual = await medir(coord.auth, { criancaId: crianca.id, pesoKg: 39.95, alturaM: 1.4, data: "2026-04-01" })
    const sobe = await medir(coord.auth, { criancaId: crianca.id, pesoKg: 41, alturaM: 1.41, data: "2026-05-01" })

    expect([primeira, igual, sobe].map((r) => r.body.registro.imc)).toEqual([20.4, 20.4, 20.6])
    expect([primeira, igual, sobe].map((r) => r.body.alerta)).toEqual([null, null, null])
    expect(await prisma.alertaNutricional.count()).toBe(0)
  })

  it("compara com a medição anterior pela data, mesmo lançada fora de ordem", async () => {
    const coord = await criarUsuario("COORDENADOR")
    const crianca = await criarCrianca({ nome: "Caio" })

    await medir(coord.auth, { criancaId: crianca.id, pesoKg: 30, alturaM: 1.3, data: "2026-06-01" })
    // Lançada depois, mas é de março: não há medição anterior a ela.
    const antiga = await medir(coord.auth, { criancaId: crianca.id, pesoKg: 35, alturaM: 1.3, data: "2026-03-01" })
    expect(antiga.body.alerta).toBeNull()

    // A de julho compara com junho (17,8), não com a de março (20,7), que foi lançada por último.
    const julho = await medir(coord.auth, { criancaId: crianca.id, pesoKg: 31, alturaM: 1.3, data: "2026-07-01" })
    expect(julho.body.alerta).toBeNull()
  })
})
