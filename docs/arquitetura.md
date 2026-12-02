# Arquitetura

A API é um monólito em camadas, com Express e Prisma, sobre PostgreSQL. Cada módulo de negócio, como crianças, sessões ou relatórios, tem uma rota, um controller e um service.

## Fluxo de uma requisição

```mermaid
flowchart LR
  C[Cliente] --> A[app.ts<br/>helmet, cors, json 100kb]
  A --> R[routes/*<br/>autenticação e perfil]
  R --> CT[controllers/*<br/>HTTP: status e corpo]
  CT --> S[services/*<br/>validação e regras]
  S --> P[(Prisma → PostgreSQL)]
  S -. AppError .-> E[error.middleware]
  CT -. "next(error)" .-> E
  E --> C
```

| Camada      | Pasta             | Responsabilidade                                                                     | Não faz                                         |
| ----------- | ----------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------- |
| Aplicação   | `src/app.ts`      | Middlewares globais, rotas e tratamento de erro, nesta ordem                         | Iniciar o servidor, que fica em `src/server.ts` |
| Rotas       | `src/routes`      | Caminho, `authenticateUser` e `authorizeRoles`                                       | Regra de negócio                                |
| Controllers | `src/controllers` | Lê `req`, chama o service e define status e corpo                                    | Acessar o banco                                 |
| Services    | `src/services`    | Valida a entrada, aplica as regras e acessa o banco pelo Prisma                      | Conhecer `req` ou `res`                         |
| Bibliotecas | `src/lib`         | Funções puras e compartilhadas: validadores, datas, vulnerabilidade, JWT e paginação | Depender de controllers                         |
| Middlewares | `src/middlewares` | Autenticação, autorização por perfil e tratamento de erros                           | —                                               |

## Princípios

- **Validação nos services.** Os validadores de `src/lib/validators.ts` recebem `unknown`, normalizam o valor e lançam `AppError(400)`. Assim, o service nunca confia no corpo da requisição.
- **O banco é a última barreira.** Restrições únicas e chaves estrangeiras com `Restrict` impedem inconsistências mesmo em requisições concorrentes. O `errorHandler` traduz esses erros do Prisma para 404 ou 409. Veja [erros](erros-e-convencoes.md).
- **O perfil é lido do banco a cada requisição.** O token leva só o id do usuário, então trocar o perfil ou desativar uma conta vale na hora. Veja [autenticação](autenticacao-e-permissoes.md).
- **Desativar em vez de apagar.** Crianças, usuários, turmas e oficinas são desativados, para preservar o histórico. Veja o [ADR 0002](adr/0002-desativar-em-vez-de-apagar.md).
- **Cálculos sempre na hora.** Indicadores como frequência e análise social são calculados a cada requisição, sem cache. Veja a [análise social](regras-de-negocio/analise-social.md).
- **Datas sem horário.** Datas de calendário usam `@db.Date`, e "hoje" é calculado no fuso `America/Fortaleza`. Veja o [ADR 0005](adr/0005-fuso-america-fortaleza.md).

## Organização das pastas

```text
src/
├── app.ts             montagem do Express
├── server.ts          carrega o .env e inicia o servidor
├── routes/            um arquivo por módulo, montados em routes/index.ts
├── controllers/
├── services/
├── middlewares/       auth.middleware.ts e error.middleware.ts
├── lib/               regras puras e utilitários
└── scripts/           create-admin.ts
prisma/
├── schema.prisma
├── migrations/
└── seed*.ts           domínios e administrador
tests/
├── unit/              funções puras de src/lib
├── integration/       rotas HTTP com banco real
└── support/           banco de testes, factories e setup
```

## Adicionando um módulo

1. Modele as tabelas em `prisma/schema.prisma` e crie a migração.
2. Escreva o service com validação e regras, usando `AppError` para os erros.
3. Crie o controller e a rota, com `authenticateUser` aplicado a todo o router e `authorizeRoles` em cada rota.
4. Monte a rota em `src/routes/index.ts`.
5. Escreva os testes de integração, incluindo as permissões.
6. Documente o módulo em `docs/regras-de-negocio/` e atualize a [matriz de permissões](autenticacao-e-permissoes.md).
