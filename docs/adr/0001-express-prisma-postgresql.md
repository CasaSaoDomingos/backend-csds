# 0001. Backend com Express, Prisma e PostgreSQL

- Status: Aceita
- Data: 2026-10-18

## Contexto

O protótipo PDM-CSDS guardava tudo no próprio aparelho, em SQLite. O sistema real precisa de dados centralizados, acessados ao mesmo tempo pela coordenação e pelos professores, com regras e permissões aplicadas em um único lugar. A equipe já domina TypeScript e Node.js.

## Decisão

- API REST em **Node.js com Express 5 e TypeScript**, organizada em rotas, controllers e services.
- **PostgreSQL** como banco, acessado pelo **Prisma 7** com o adapter `pg`.
- Frontend em um repositório separado, consumindo apenas a API.

## Consequências

- Os dados são relacionais, e a integridade é garantida pelo banco, com chaves estrangeiras, restrições únicas e `Restrict`.
- Um único lugar valida regras e permissões, e o frontend não é confiável por definição.
- O contrato entre backend e frontend precisa ser explícito: [docs/openapi.yaml](../openapi.yaml), verificado por testes. Veja o [contrato da API](../api.md).
- O Prisma 7 exige o adapter de driver: a conexão é configurada em `src/lib/prisma.ts` e nos seeds.
