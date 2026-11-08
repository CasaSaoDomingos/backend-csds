// Verifica a documentação:
// 1. Links internos de Markdown apontam para arquivos e títulos que existem.
// 2. Toda rota registrada em src/routes aparece na matriz de permissões, na
//    documentação de regras de negócio e no contrato OpenAPI (docs/openapi.yaml),
//    e o contrato não descreve rotas que não existem.
// Uso: npm run docs:check
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { parse } from "yaml"

const raiz = resolve(import.meta.dirname, "..")
const erros = []

const listarMarkdown = (dir) =>
  readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome)
    if (statSync(caminho).isDirectory()) return listarMarkdown(caminho)
    return nome.endsWith(".md") ? [caminho] : []
  })

const arquivos = [join(raiz, "README.md"), join(raiz, "CONTRIBUTING.md"), ...listarMarkdown(join(raiz, "docs"))]

// Mesmo algoritmo do GitHub para as âncoras dos títulos.
const slug = (titulo) =>
  titulo
    .trim()
    .toLowerCase()
    .replace(/`/g, "")
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-")

const ancoras = (arquivo) => {
  const texto = readFileSync(arquivo, "utf8").replace(/```[\s\S]*?```/g, "")
  return new Set([...texto.matchAll(/^#{1,6}\s+(.+)$/gm)].map((m) => slug(m[1])))
}

// 1. Links internos
for (const arquivo of arquivos) {
  const texto = readFileSync(arquivo, "utf8").replace(/```[\s\S]*?```/g, "")
  for (const [, destino] of texto.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^(https?:|mailto:)/.test(destino)) continue
    const [caminho, ancora] = destino.split("#")
    const alvo = caminho ? resolve(dirname(arquivo), decodeURIComponent(caminho)) : arquivo
    const origem = relative(raiz, arquivo)
    if (!existsSync(alvo)) {
      erros.push(`${origem}: link quebrado para "${destino}"`)
      continue
    }
    if (ancora && alvo.endsWith(".md") && !ancoras(alvo).has(ancora)) {
      erros.push(`${origem}: título "#${ancora}" não existe em ${relative(raiz, alvo)}`)
    }
  }
}

// 2. Rotas documentadas
const indice = readFileSync(join(raiz, "src/routes/index.ts"), "utf8")
const imports = Object.fromEntries([...indice.matchAll(/import (\w+) from "\.\/([\w.-]+)"/g)].map((m) => [m[1], m[2]]))
const rotas = []
for (const [, base, variavel] of indice.matchAll(/router\.use\("([^"]+)",\s*(\w+)\)/g)) {
  const fonte = readFileSync(join(raiz, "src/routes", `${imports[variavel]}.ts`), "utf8")
  for (const [, metodo, caminho] of fonte.matchAll(/\w+Routes\.(get|post|put|delete|patch)\(\s*"([^"]*)"/g)) {
    rotas.push({ metodo: metodo.toUpperCase(), caminho: base + (caminho === "/" ? "" : caminho) })
  }
}

const permissoes = readFileSync(join(raiz, "docs/autenticacao-e-permissoes.md"), "utf8")
const regras = listarMarkdown(join(raiz, "docs/regras-de-negocio"))
  .map((arquivo) => readFileSync(arquivo, "utf8"))
  .join("\n")

for (const { metodo, caminho } of rotas) {
  const marcado = "`" + caminho + "`"
  if (!permissoes.includes(marcado)) erros.push(`${metodo} ${caminho}: ausente em docs/autenticacao-e-permissoes.md`)
  if (!regras.includes(marcado)) erros.push(`${metodo} ${caminho}: ausente em docs/regras-de-negocio/`)
}

const contrato = parse(readFileSync(join(raiz, "docs/openapi.yaml"), "utf8"))
const noContrato = new Set(
  Object.entries(contrato.paths).flatMap(([caminho, item]) =>
    Object.keys(item)
      .filter((chave) => ["get", "post", "put", "delete", "patch"].includes(chave))
      .map((metodo) => `${metodo.toUpperCase()} ${caminho}`),
  ),
)
const noCodigo = new Set(rotas.map(({ metodo, caminho }) => `${metodo} ${caminho.replace(/:([A-Za-z]+)/g, "{$1}")}`))
for (const rota of noCodigo) if (!noContrato.has(rota)) erros.push(`${rota}: ausente em docs/openapi.yaml`)
for (const rota of noContrato)
  if (!noCodigo.has(rota)) erros.push(`${rota}: está em docs/openapi.yaml, mas não existe no código`)

if (erros.length > 0) {
  console.error(`Documentação com ${erros.length} problema(s):\n- ${erros.join("\n- ")}`)
  process.exit(1)
}
console.log(`Documentação OK: ${arquivos.length} arquivos, ${rotas.length} rotas e o contrato OpenAPI conferidos.`)
