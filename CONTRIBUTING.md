# Como contribuir

## Branches

| Branch                                 | Uso                                                                                        |
| -------------------------------------- | ------------------------------------------------------------------------------------------ |
| `main`                                 | Versão estável. Recebe código apenas de `dev`, por pull request, em uma entrega planejada. |
| `dev`                                  | Integração. Recebe todas as mudanças por pull request.                                     |
| `feat/*`, `fix/*`, `docs/*`, `chore/*` | Uma branch por issue, criada a partir de `dev`.                                            |

Não faça push direto em `main` nem em `dev`. No plano atual do GitHub, a organização não consegue bloquear isso tecnicamente, então a regra depende do processo. Mais detalhes em [backend-csds#1](https://github.com/CasaSaoDomingos/backend-csds/issues/1).

## Fluxo de trabalho

1. Escolha uma issue e crie a branch a partir de `dev` atualizada:
   ```bash
   git switch dev && git pull
   git switch -c feat/nome-curto
   ```
2. Faça commits pequenos e com um único assunto.
3. Antes de abrir o PR, rode localmente:
   ```bash
   npm run typecheck && npm run lint && npm run format:check && npm test && npm run docs:check && npm run openapi:lint
   ```
4. Abra o PR para `dev`, preenchendo o template e citando a issue.
5. Faça o merge só depois que a CI passar.

## Mensagens de commit

Use o padrão [Conventional Commits](https://www.conventionalcommits.org/pt-br/), em português:

```text
tipo(escopo opcional): descrição no imperativo, em minúsculas
```

| Tipo       | Quando usar                               |
| ---------- | ----------------------------------------- |
| `feat`     | Nova funcionalidade                       |
| `fix`      | Correção de bug                           |
| `docs`     | Somente documentação                      |
| `test`     | Somente testes                            |
| `refactor` | Mudança interna sem alterar comportamento |
| `style`    | Formatação                                |
| `chore`    | Configuração, dependências e manutenção   |
| `ci`       | Pipeline de integração contínua           |

**Não inclua atribuição ou coautoria de ferramentas de IA** em commits, PRs, issues ou arquivos. Nada de `Co-Authored-By` de assistentes nem rodapés do tipo "gerado com".

## Migrações do banco

- Crie migrações com `npm run db:migrate -- --name descricao_curta`.
- Nunca edite uma migração que já está em `dev`: crie outra.
- Garanta que os dados existentes continuem válidos. Uma coluna nova obrigatória precisa de valor padrão ou de preenchimento na própria migração.
- Restrições que o Prisma não expressa, como `CHECK` e triggers, vão em SQL dentro da migração, com um comentário explicando o motivo.
- Explique no PR o impacto da migração em produção.

## Testes

Toda regra de negócio nova ou alterada precisa de teste. Veja [docs/testes.md](docs/testes.md).

## Documentação

A documentação é atualizada **no mesmo PR** da mudança:

- uma rota nova ou alterada entra em [`docs/openapi.yaml`](docs/openapi.yaml) e no [teste de contrato](tests/integration/contrato.test.ts);
- uma rota nova entra na tabela do módulo, em `docs/regras-de-negocio/`, e na matriz de [permissões](docs/autenticacao-e-permissoes.md);
- uma variável de ambiente nova entra no `.env.example` e em [configuração](docs/configuracao.md);
- uma decisão de arquitetura entra como um novo [ADR](docs/adr/README.md).

O comando `npm run docs:check`, também executado na CI, falha quando um link interno está quebrado ou quando uma rota não aparece na documentação.

## Dados pessoais

Nunca use dados reais de crianças, famílias ou da equipe em código, testes, seeds, issues, PRs ou capturas de tela. Veja [docs/privacidade-lgpd.md](docs/privacidade-lgpd.md).
