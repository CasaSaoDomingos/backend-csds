# Configuração

## Pré-requisitos

- Node.js 24, a mesma versão da CI
- PostgreSQL 16 ou mais recente. A CI usa a versão 18.

## Variáveis de ambiente

Copie `.env.example` para `.env`. O arquivo `.env` nunca é versionado.

| Variável                    | Obrigatória   | Padrão                                             | Uso                                                                                                  |
| --------------------------- | ------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`              | Sim           | —                                                  | Conexão com o PostgreSQL. Caracteres especiais da senha precisam ser codificados (`@` vira `%40`).   |
| `JWT_SECRET`                | Sim           | —                                                  | Segredo dos tokens, com no mínimo 32 caracteres. Sem ele, a API não inicia.                          |
| `JWT_EXPIRES_IN`            | Não           | `15m`                                              | Validade do token de acesso, no formato aceito pelo `jsonwebtoken` (`15m`, `1h`).                    |
| `REFRESH_TOKEN_DIAS`        | Não           | `30`                                               | Validade do refresh token, em dias (de 1 a 365). Cada renovação recomeça a contagem.                 |
| `PORT`                      | Não           | `3000`                                             | Porta HTTP.                                                                                          |
| `CORS_ORIGIN`               | Não           | vazio                                              | Origens permitidas, separadas por vírgula. Vazio bloqueia todos os navegadores.                      |
| `TRUST_PROXY`               | Não           | `0`                                                | Quantos proxies ficam na frente da API (de 0 a 10). No Render, `1`. Veja [deploy](deploy.md#render). |
| `ADMIN_NOME`                | Não           | `Administrador do Sistema`                         | Nome do primeiro administrador.                                                                      |
| `ADMIN_EMAIL`               | Para os seeds | —                                                  | E-mail do primeiro administrador.                                                                    |
| `ADMIN_SENHA`               | Para os seeds | —                                                  | Senha do primeiro administrador, de 8 a 72 caracteres.                                               |
| `TEST_DATABASE_URL`         | Não           | `DATABASE_URL` com sufixo `_test`                  | Banco usado por `npm test`. Veja [testes](testes.md).                                                |
| `CONTATO_EMAIL`             | Não           | vazio                                              | E-mail de contato da página pública (`GET /publico/institucional`).                                  |
| `CONTATO_TELEFONE`          | Não           | vazio                                              | Telefone de contato da página pública.                                                               |
| `CONTATO_ENDERECO`          | Não           | vazio                                              | Endereço da página pública.                                                                          |
| `CONTATO_INSTAGRAM`         | Não           | vazio                                              | Instagram da página pública (ex.: `@exemplo`).                                                       |
| `FRONTEND_URL`              | Em produção   | `http://localhost:3000`                            | Endereço do frontend, usado no link de recuperação de senha.                                         |
| `RECUPERACAO_SENHA_MINUTOS` | Não           | `30`                                               | Validade do link de recuperação de senha, em minutos (de 5 a 1440).                                  |
| `SMTP_HOST`                 | Em produção   | vazio                                              | Servidor de e-mail. Sem ele, fora de produção, o e-mail aparece no terminal.                         |
| `SMTP_PORTA`                | Não           | `587`                                              | Porta do servidor de e-mail.                                                                         |
| `SMTP_SEGURO`               | Não           | `false`                                            | `true` para conexão TLS direta (porta 465).                                                          |
| `SMTP_USUARIO`              | Não           | vazio                                              | Usuário do SMTP. Vazio envia sem autenticação.                                                       |
| `SMTP_SENHA`                | Não           | vazio                                              | Senha do SMTP.                                                                                       |
| `SMTP_REMETENTE`            | Não           | `Casa São Domingos Sávio <nao-responda@localhost>` | Remetente dos e-mails.                                                                               |

Para gerar um `JWT_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

## Banco de dados

```bash
npm run db:deploy   # aplica todas as migrações
npm run db:seed     # domínios da ficha e primeiro administrador
```

O `db:seed` roda dois scripts, nesta ordem:

1. **`prisma/seed-dominios.ts`** cria escolaridades, tipos de moradia e restrições alimentares. É idempotente e não sobrescreve ajustes feitos depois pela coordenação.
2. **`prisma/seed-admin.ts`** cria ou atualiza o administrador de `ADMIN_EMAIL`. Ao rodar de novo, o usuário volta a ser `ADMIN` ativo, e a senha é redefinida para `ADMIN_SENHA`.

Para criar o primeiro administrador sem tocar em um usuário existente, use `npm run create-admin`: se o e-mail já existir, o script não faz nada.

Para testar com o sistema cheio de dados fictícios, use o [database-csds](https://github.com/CasaSaoDomingos/database-csds) apontando para o mesmo banco: `npm run db:seed:demo` cria turmas, oficinas, alunos, aulas com chamada, relatos e medições, e `npm run db:limpar -- --confirmar` apaga tudo e deixa só os domínios e o ADMIN. O passo a passo e os usuários de demonstração estão no README de lá.

Para dar acesso a outro módulo, crie a API Key dele com `npm run integracao:chave -- <modulo>`. Veja a [integração](regras-de-negocio/integracao.md).

Não existe cadastro público nem tela de primeiro acesso. Os demais usuários são criados por um administrador, por `POST /usuarios`. Veja o [ADR 0003](adr/0003-primeiro-admin-por-script.md).

## Desenvolvimento

```bash
npm run dev
```

A documentação interativa da API fica em `http://localhost:3000/docs`. Veja o [contrato da API](api.md).

Durante o desenvolvimento, o Prisma Studio ajuda a inspecionar os dados:

```bash
npx prisma studio
```
