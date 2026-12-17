import request from "supertest"
import { beforeEach, describe, expect, it } from "vitest"
import app from "../../src/app"
import { Role } from "../../src/middlewares/auth.middleware"
import { resetDatabase } from "../support/database"
import { criarCrianca, criarUsuario } from "../support/factories"

beforeEach(resetDatabase)

const tokens = async () => {
  const [admin, coordenador, professor] = await Promise.all([
    criarUsuario("ADMIN"),
    criarUsuario("COORDENADOR"),
    criarUsuario("PROFESSOR"),
  ])
  return { ADMIN: admin.auth, COORDENADOR: coordenador.auth, PROFESSOR: professor.auth } as Record<Role, string>
}

// [método, rota, status esperado para ADMIN, COORDENADOR e PROFESSOR]
const matriz: [string, string, number, number, number][] = [
  ["get", "/relatorios/analise-social", 200, 200, 403],
  ["get", "/relatorios/frequencia", 200, 200, 403],
  ["get", "/relatorios/dashboard", 200, 200, 200],
  ["get", "/usuarios", 200, 403, 403],
  ["get", "/criancas", 200, 200, 200],
  ["get", "/nutricao/alertas", 200, 200, 403],
  ["get", "/justificativas", 200, 200, 403],
  ["get", "/dominios", 200, 200, 200],
  ["get", "/relatorios-comportamento", 200, 200, 200],
  // Id inexistente: a coordenação chega ao 404; o professor é barrado antes (403).
  ["post", "/relatorios-comportamento/inexistente/leitura", 404, 404, 403],
  ["post", "/relatorios-comportamento/inexistente/contato", 404, 404, 403],
]

describe("matriz de permissões por perfil", () => {
  it.each(matriz)("%s %s", async (metodo, rota, admin, coordenador, professor) => {
    const auth = await tokens()
    const chamar = (perfil: Role) =>
      (request(app) as unknown as Record<string, (rota: string) => request.Test>)
        [metodo](rota)
        .set("Authorization", auth[perfil])

    expect((await chamar("ADMIN")).status).toBe(admin)
    expect((await chamar("COORDENADOR")).status).toBe(coordenador)
    expect((await chamar("PROFESSOR")).status).toBe(professor)
  })

  it("todas as rotas da matriz exigem autenticação", async () => {
    for (const [metodo, rota] of matriz) {
      const res = await (request(app) as unknown as Record<string, (rota: string) => request.Test>)[metodo](rota)
      expect(res.status, `${metodo} ${rota}`).toBe(401)
    }
  })
})

describe("crianças: o que o professor pode ver", () => {
  it("professor não cadastra, não edita e não desliga alunos", async () => {
    const { auth } = await criarUsuario("PROFESSOR")
    const crianca = await criarCrianca()

    expect((await request(app).post("/criancas").set("Authorization", auth).send({})).status).toBe(403)
    expect((await request(app).put(`/criancas/${crianca.id}`).set("Authorization", auth).send({})).status).toBe(403)
    expect((await request(app).delete(`/criancas/${crianca.id}`).set("Authorization", auth)).status).toBe(403)
  })

  it("professor vê a lista básica, sem dados socioeconômicos", async () => {
    const { auth } = await criarUsuario("PROFESSOR")
    await criarCrianca({ recebeBolsaFamilia: true })

    const res = await request(app).get("/criancas").set("Authorization", auth)

    expect(res.status).toBe(200)
    expect(res.body.data).toHaveLength(1)
    expect(res.body.data[0]).not.toHaveProperty("bairro")
    expect(res.body.data[0]).not.toHaveProperty("recebeBolsaFamilia")
  })

  it("professor não filtra nem ordena por dados socioeconômicos", async () => {
    const { auth } = await criarUsuario("PROFESSOR")

    expect((await request(app).get("/criancas?bairro=Centro").set("Authorization", auth)).status).toBe(403)
    expect((await request(app).get("/criancas?recebeBolsaFamilia=true").set("Authorization", auth)).status).toBe(403)
    expect((await request(app).get("/criancas?ordenarPor=bairro").set("Authorization", auth)).status).toBe(403)
  })

  it("professor vê a ficha reduzida, sem CPF, endereço e índice de vulnerabilidade", async () => {
    const professor = await criarUsuario("PROFESSOR")
    const coordenador = await criarUsuario("COORDENADOR")
    const crianca = await criarCrianca({ cpf: "52998224725", rua: "Rua A", asma: true })

    const reduzida = await request(app).get(`/criancas/${crianca.id}`).set("Authorization", professor.auth)
    const completa = await request(app).get(`/criancas/${crianca.id}`).set("Authorization", coordenador.auth)

    expect(reduzida.status).toBe(200)
    expect(reduzida.body).not.toHaveProperty("cpf")
    expect(reduzida.body).not.toHaveProperty("rua")
    expect(reduzida.body).not.toHaveProperty("vulnerabilidade")
    expect(reduzida.body.asma).toBe(true)

    expect(completa.body.cpf).toBe("52998224725")
    expect(completa.body.vulnerabilidade).toBeDefined()
  })

  it("professor vê o contato de emergência e as autorizações, mas não os dados da família", async () => {
    const professor = await criarUsuario("PROFESSOR")
    const crianca = await criarCrianca({
      emergenciaNome: "Tia Carla",
      autorizaUsoImagem: true,
      medicamentoDosagem: "5 mg",
      localTrabalhoMae: "Mercado Central",
      nomeSocialMae: "Jo Souza",
      telefoneFixo: "8333334444",
    })

    const res = await request(app).get(`/criancas/${crianca.id}`).set("Authorization", professor.auth)

    expect(res.body).toMatchObject({ emergenciaNome: "Tia Carla", autorizaUsoImagem: true, medicamentoDosagem: "5 mg" })
    expect(res.body).not.toHaveProperty("localTrabalhoMae")
    expect(res.body).not.toHaveProperty("nomeSocialMae")
    expect(res.body).not.toHaveProperty("telefoneFixo")
  })
})
