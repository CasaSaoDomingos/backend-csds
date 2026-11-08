# Backend da Casa São Domingos Sávio

API do sistema de gestão da **Casa São Domingos Sávio**, instituição sem fins lucrativos de Campina Grande (PB) que atende crianças de 7 a 15 anos com oficinas, reforço escolar e alimentação.

A API cuida de:

- ficha cadastral completa dos alunos e seu histórico;
- turmas, oficinas e matrículas;
- calendário e chamada;
- justificativas de falta;
- acompanhamento pedagógico e nutricional;
- dashboard de análise social.

O frontend fica em outro repositório: [CasaSaoDomingos/frontend-csds](https://github.com/CasaSaoDomingos/frontend-csds).

## Tecnologias

| Camada       | Escolha                                                 |
| ------------ | ------------------------------------------------------- |
| Runtime      | Node.js 24 e TypeScript em modo estrito                 |
| HTTP         | Express 5, Helmet, CORS e limite de tentativas no login |
| Banco        | PostgreSQL com Prisma 7 (adapter `pg`)                  |
| Autenticação | JWT (HS256) e senhas com bcrypt                         |
| Qualidade    | Vitest, Supertest, ESLint, Prettier e GitHub Actions    |

## Início rápido

Pré-requisitos: Node.js 24 e PostgreSQL 16 ou mais recente.

```bash
npm ci
cp .env.example .env    # preencha DATABASE_URL, JWT_SECRET e ADMIN_*
npm run db:deploy       # cria as tabelas
npm run db:seed         # domínios da ficha e o primeiro administrador
npm run dev             # http://localhost:3000
```

`GET /` responde `{"status":"Online"}` quando a API está no ar. O passo a passo completo, com cada variável de ambiente, está em [docs/configuracao.md](docs/configuracao.md).

## Comandos

| Comando                                          | O que faz                                                    |
| ------------------------------------------------ | ------------------------------------------------------------ |
| `npm run dev`                                    | Sobe a API com recarga automática                            |
| `npm run build` / `npm start`                    | Compila para `dist/` e executa a versão compilada            |
| `npm test`                                       | Roda os testes unitários e de integração                     |
| `npm run test:coverage`                          | Roda os testes com relatório de cobertura                    |
| `npm run typecheck`                              | Verifica os tipos, incluindo os testes                       |
| `npm run lint` / `npm run format`                | Lint e formatação                                            |
| `npm run openapi:lint` / `npm run openapi:types` | Valida o contrato OpenAPI e gera os tipos                    |
| `npm run docs:check`                             | Confere links internos e cobertura das rotas na documentação |
| `npm run db:migrate`                             | Cria uma migração em desenvolvimento                         |
| `npm run db:deploy`                              | Aplica as migrações pendentes                                |
| `npm run db:seed`                                | Popula os domínios e cria ou atualiza o administrador        |
| `npm run create-admin`                           | Cria o primeiro administrador sem alterar o restante         |

## Documentação

Toda a documentação está em [docs/](docs/README.md):

- [Contrato da API (OpenAPI)](docs/api.md): Swagger UI em `http://localhost:3000/docs`
- [Arquitetura](docs/arquitetura.md)
- [Configuração](docs/configuracao.md)
- [Banco de dados](docs/banco-de-dados.md)
- [Autenticação e permissões](docs/autenticacao-e-permissoes.md)
- [Erros e convenções](docs/erros-e-convencoes.md)
- [Privacidade e LGPD](docs/privacidade-lgpd.md)
- [Testes](docs/testes.md)
- [Deploy](docs/deploy.md)
- [Regras de negócio por módulo](docs/regras-de-negocio/README.md)
- [Decisões de arquitetura (ADRs)](docs/adr/README.md)
- [Diferenças em relação ao protótipo](docs/prototipo-vs-sistema.md)

## Contribuindo

Leia o [CONTRIBUTING.md](CONTRIBUTING.md). Em resumo:

- toda mudança entra em `dev` por pull request, com a CI aprovada;
- `main` recebe apenas versões estáveis.
