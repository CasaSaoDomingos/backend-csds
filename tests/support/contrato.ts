import Ajv2020, { ValidateFunction } from "ajv/dist/2020"
import addFormats from "ajv-formats"
import { expect } from "vitest"
import { loadOpenApi } from "../../src/lib/api-docs"

// Valida respostas reais contra docs/openapi.yaml.
//
// Os schemas publicados aceitam campos extras (o frontend tolera evolução), mas aqui
// o contrato é aplicado de forma ESTRITA: um campo devolvido pela API e ausente do
// contrato faz o teste falhar. Para isso, as referências são expandidas e cada objeto
// recebe `unevaluatedProperties: false` (exceto as partes de um allOf, que se completam).

type Schema = Record<string, unknown>
const METODOS = ["get", "post", "put", "delete", "patch"] as const

const spec = loadOpenApi() as {
  paths: Record<string, Record<string, unknown>>
  components: Record<string, Record<string, Schema>>
}

const resolver = (ref: string): Schema => {
  const partes = ref.replace(/^#\//, "").split("/")
  let atual: unknown = spec
  for (const parte of partes) atual = (atual as Record<string, unknown>)[parte]
  if (!atual) throw new Error(`Referência inexistente no contrato: ${ref}`)
  return atual as Schema
}

const expandir = (no: unknown, dentroDeAllOf = false): unknown => {
  if (Array.isArray(no)) return no.map((item) => expandir(item))
  if (!no || typeof no !== "object") return no
  const obj = no as Schema
  if (typeof obj.$ref === "string") {
    const { $ref, ...resto } = obj
    return expandir({ ...resolver($ref), ...resto }, dentroDeAllOf)
  }

  const saida: Schema = {}
  for (const [chave, valor] of Object.entries(obj)) {
    if (chave === "allOf" && Array.isArray(valor)) saida.allOf = valor.map((item) => expandir(item, true))
    else if (chave === "properties" && valor && typeof valor === "object") {
      saida.properties = Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, expandir(v)]))
    } else saida[chave] = expandir(valor)
  }

  const ehObjeto = saida.type === "object" || saida.properties !== undefined || saida.allOf !== undefined
  if (ehObjeto && !dentroDeAllOf && saida.additionalProperties === undefined) {
    saida.unevaluatedProperties = false
  }
  return saida
}

const ajv = new Ajv2020({ strict: false, allErrors: true })
addFormats(ajv)

const validadores = new Map<string, ValidateFunction>()
export const operacoesDocumentadas: string[] = []

for (const [caminho, item] of Object.entries(spec.paths)) {
  for (const metodo of METODOS) {
    const operacao = item[metodo] as { responses?: Record<string, Schema> } | undefined
    if (!operacao) continue
    operacoesDocumentadas.push(`${metodo.toUpperCase()} ${caminho}`)
    for (const [status, resposta] of Object.entries(operacao.responses ?? {})) {
      const resolvida = (typeof resposta.$ref === "string" ? resolver(resposta.$ref) : resposta) as {
        content?: { "application/json"?: { schema?: Schema } }
      }
      const schema = resolvida.content?.["application/json"]?.schema
      if (!schema) continue
      validadores.set(`${metodo.toUpperCase()} ${caminho} ${status}`, ajv.compile(expandir(schema) as Schema))
    }
  }
}

export const operacoesCobertas = new Set<string>()

// Ex.: verificarContrato(res, "GET", "/criancas/{id}")
export const verificarContrato = (res: { status: number; body: unknown }, metodo: string, caminho: string): void => {
  const chave = `${metodo} ${caminho}`
  const validar = validadores.get(`${chave} ${res.status}`)
  expect(
    validar,
    `${chave} respondeu ${res.status}, que não está documentado: ${JSON.stringify(res.body)}`,
  ).toBeDefined()
  const valido = validar!(res.body)
  expect(
    valido,
    `${chave} ${res.status} não segue o contrato: ${ajv.errorsText(validar!.errors, { separator: "\n" })}\n` +
      JSON.stringify(res.body).slice(0, 1500),
  ).toBe(true)
  if (res.status >= 200 && res.status < 300) operacoesCobertas.add(chave)
}
