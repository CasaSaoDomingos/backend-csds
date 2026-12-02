# Testes

## Como rodar

```bash
npm test                  # todos os testes
npm run test:coverage     # com relatório de cobertura (coverage/)
npm run test:watch        # modo interativo
npx vitest run tests/unit # só os unitários
```

Os testes precisam de um PostgreSQL acessível, inclusive os unitários: o setup global prepara o banco antes de qualquer teste.

## Banco de testes

Os testes de integração **apagam todos os dados** entre um caso e outro. Para nunca atingir o banco de desenvolvimento ou de produção:

- O banco usado é o de `TEST_DATABASE_URL`. Sem essa variável, vale o `DATABASE_URL` com o sufixo `_test`, por exemplo `db_casa_sds` → `db_casa_sds_test`.
- **Os testes se recusam a rodar** se o nome do banco não terminar em `_test`.
- Na primeira execução, o banco é criado, e as migrações são aplicadas automaticamente em toda execução ([`tests/support/global-setup.ts`](../tests/support/global-setup.ts)).
- Os arquivos de teste rodam um de cada vez, porque compartilham o mesmo banco.

## Estrutura

| Pasta               | O que testar                                      | Exemplo                                                            |
| ------------------- | ------------------------------------------------- | ------------------------------------------------------------------ |
| `tests/unit`        | Funções puras de `src/lib`                        | [`vulnerabilidade.test.ts`](../tests/unit/vulnerabilidade.test.ts) |
| `tests/integration` | Rotas HTTP com o banco real, inclusive permissões | [`permissoes.test.ts`](../tests/integration/permissoes.test.ts)    |
| `tests/support`     | Banco de testes, factories e setup                | [`factories.ts`](../tests/support/factories.ts)                    |

## Testes de contrato

[`tests/integration/contrato.test.ts`](../tests/integration/contrato.test.ts) chama todas as operações da API e confere cada resposta contra [`docs/openapi.yaml`](openapi.yaml), em modo estrito: campos não documentados fazem o teste falhar. Uma rota nova precisa entrar nesse teste. Veja o [contrato da API](api.md).

## Escrevendo um teste de integração

```ts
import request from "supertest"
import { beforeEach, expect, it } from "vitest"
import app from "../../src/app"
import { resetDatabase } from "../support/database"
import { criarCrianca, criarUsuario } from "../support/factories"

beforeEach(resetDatabase)

it("professor não vê o CPF", async () => {
  const { auth } = await criarUsuario("PROFESSOR")
  const crianca = await criarCrianca({ cpf: "52998224725" })

  const res = await request(app).get(`/criancas/${crianca.id}`).set("Authorization", auth)

  expect(res.body).not.toHaveProperty("cpf")
})
```

Orientações:

- Use as factories para preparar os dados. Elas geram tokens válidos sem passar pelo login, que tem limite de tentativas.
- Cada teste começa com o banco vazio.
- Teste também os caminhos de erro, inclusive 403 por perfil.
- Para depender de "hoje", use datas no passado ou `vi.setSystemTime`.

## Cobertura mínima

A execução falha se a cobertura ficar abaixo de **80%** em:

- `src/lib`;
- `src/services/analise-social.service.ts`.

As metas ficam em [`vitest.config.mts`](../vitest.config.mts).

## CI

O workflow [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) roda em todo PR e todo push para `dev` e `main`, com PostgreSQL 18, nesta ordem:

1. validação do schema;
2. tipos;
3. lint;
4. formatação;
5. `npm audit` das dependências de produção;
6. documentação, incluindo as rotas do contrato;
7. lint do contrato OpenAPI e geração de tipos;
8. testes com cobertura;
9. build.
