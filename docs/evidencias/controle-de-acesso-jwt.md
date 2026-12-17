# Evidência — Login e controle de acesso por JWT

Validação do card **[Core / Obrigatório] Implementar Webpage principal, login e controle de acesso JWT**: acesso autorizado funcionando e tentativas não autorizadas bloqueadas, na API e nas telas.

Executado em 17/12/2026, com o backend e o frontend locais e **só dados fictícios** (usuários `admin@evidencia.teste`, `coordenador@evidencia.teste` e `professor@evidencia.teste`, no banco de testes).

## Como funciona

- `POST /auth/login` devolve um **token de acesso** (JWT, 15 minutos) e um **refresh token** (30 dias, guardado no banco só como hash).
- Toda rota protegida exige `Authorization: Bearer <token>`. A API confere a assinatura, a validade, se a sessão continua aberta e se o usuário continua ativo, e lê o perfil **do banco** a cada requisição ([ADR 0006](../adr/0006-perfil-lido-do-banco.md)).
- O perfil decide o que cada um pode fazer ([matriz de permissões](../autenticacao-e-permissoes.md)). Sem permissão, a API responde **403**.
- O refresh token é trocado a cada renovação. Reapresentar um já usado encerra a sessão inteira ([ADR 0008](../adr/0008-sessoes-com-refresh-token.md)).
- No frontend, quem não está logado vai para o login; o menu mostra só o que o perfil pode usar; e uma tela proibida para o perfil nem chega a ser montada.

## Na API

Requisições feitas com `curl` contra a API local. Para o cenário de expiração, a API rodou com `JWT_EXPIRES_IN=1m`.

| #   | Cenário                                                        | Esperado | Obtido |
| --- | -------------------------------------------------------------- | -------- | ------ |
| 1   | Rota protegida sem token (`GET /auth/me`)                      | 401      | 401    |
| 2   | Login com senha errada                                         | 401      | 401    |
| 3   | Login do PROFESSOR com a senha certa                           | 200      | 200    |
| 4   | PROFESSOR com token válido (`GET /auth/me`)                    | 200      | 200    |
| 5   | PROFESSOR em `GET /usuarios` (só ADMIN)                        | 403      | 403    |
| 6   | PROFESSOR em `GET /auditoria` (só ADMIN)                       | 403      | 403    |
| 7   | PROFESSOR em `POST /turmas` (só coordenação)                   | 403      | 403    |
| 8   | ADMIN em `GET /usuarios`                                       | 200      | 200    |
| 9   | Token com a assinatura alterada                                | 401      | 401    |
| 10  | Token sem o prefixo `Bearer`                                   | 401      | 401    |
| 11  | Renovação com o refresh token (`POST /auth/refresh`)           | 200      | 200    |
| 12  | O token renovado funciona                                      | 200      | 200    |
| 13  | Reapresentar o refresh token antigo (já trocado)               | 401      | 401    |
| 14  | Depois do reuso, até o token renovado deixa de valer           | 401      | 401    |
| 15  | Logout (`POST /auth/logout`)                                   | 200      | 200    |
| 16  | Token de acesso antigo depois do logout                        | 401      | 401    |
| 17  | Token de acesso recém-emitido                                  | 200      | 200    |
| 18  | O mesmo token depois de expirar                                | 401      | 401    |
| 19  | Tentativas de login erradas em sequência (limite de 10/15 min) | 429      | 429    |

Registros na auditoria depois dos cenários (consultados como ADMIN):

| Ação                | Quantidade |
| ------------------- | ---------- |
| `LOGIN`             | 6          |
| `LOGIN_FALHOU`      | 5          |
| `LOGOUT`            | 1          |
| `TOKEN_REUTILIZADO` | 1          |

## Nas telas

| #   | Cenário                                                 | Resultado                                                                            | Print                                                             |
| --- | ------------------------------------------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| 1   | Abrir `/usuarios` sem estar logado                      | Vai para `/login`                                                                    | [01](controle-de-acesso/01-sem-login-vai-para-o-login.jpg)        |
| 2   | Senha errada                                            | Mostra "E-mail ou senha inválidos."                                                  | [02](controle-de-acesso/02-senha-errada.jpg)                      |
| 3   | Entrar como PROFESSOR                                   | O menu mostra só Painel, Alunos, Oficinas, Calendário, Chamada e Relatos             | [03](controle-de-acesso/03-professor-menu-reduzido.jpg)           |
| 4   | PROFESSOR digita `/usuarios` e `/turmas`                | "Você não tem permissão", **sem nenhuma chamada à API**                              | [04](controle-de-acesso/04-professor-bloqueado-em-usuarios.jpg)   |
| 5   | Token de acesso expira com o PROFESSOR usando o sistema | As chamadas dão 401, o sistema faz **uma** renovação e repete; o usuário nem percebe | [05](controle-de-acesso/05-professor-apos-renovacao-do-token.jpg) |
| 6   | Clicar em **Sair** e depois em Voltar                   | `POST /auth/logout` 200, tokens apagados do navegador e volta para `/login`          | —                                                                 |
| 7   | Entrar como ADMIN e abrir `/usuarios`                   | Acesso liberado, menu completo                                                       | [06](controle-de-acesso/06-admin-acessa-usuarios.jpg)             |
| 8   | ADMIN abre a auditoria                                  | Login, login que falhou e logout registrados, com o usuário e o motivo               | [07](controle-de-acesso/07-auditoria-dos-acessos.jpg)             |

## Testes automáticos

Os mesmos cenários rodam em todo PR na CI, com `npm test`:

| Arquivo                                     | O que cobre                                                                         |
| ------------------------------------------- | ----------------------------------------------------------------------------------- |
| `tests/integration/auth.test.ts`            | Login, mensagem genérica, token ausente, malformado ou inválido, usuário desativado |
| `tests/integration/sessao.test.ts`          | Refresh com rotação, reuso, expiração, logout e revogação de todas as sessões       |
| `tests/integration/permissoes.test.ts`      | A matriz de permissões inteira, perfil por perfil, e o que o professor não vê       |
| `tests/integration/auth-rate-limit.test.ts` | Limite de tentativas de login e de renovação                                        |
| `tests/integration/auditoria.test.ts`       | Registro de login, falha, logout e reuso de token                                   |
