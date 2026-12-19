# Autenticação e permissões

## Login e token

- `POST /auth/login` recebe `{ email, senha }` e devolve `{ user, token, refreshToken, refreshTokenExpiraEm }`.
- O e-mail é normalizado com `trim` e minúsculas.
- Erros de credencial devolvem sempre a mesma mensagem, "E-mail ou senha inválidos." (401), para não revelar quais e-mails existem. Quando o e-mail não existe, o login compara a senha com um hash falso, para que o tempo de resposta também não revele isso.
- Usuário desativado com a senha correta recebe 403.
- O login aceita **10 tentativas a cada 15 minutos por IP**. Acima disso, responde 429.
- As senhas têm de 8 a 72 caracteres e são guardadas com bcrypt de custo 12.

O token de acesso é um JWT HS256 com:

| Claim | Valor                                            |
| ----- | ------------------------------------------------ |
| `sub` | id do usuário                                    |
| `sid` | sessão (o login) a que o token pertence          |
| `iss` | `backend-csds`                                   |
| `aud` | `frontend-csds`                                  |
| `exp` | conforme `JWT_EXPIRES_IN` (padrão de 15 minutos) |

O cliente envia o token em todas as rotas protegidas:

```http
Authorization: Bearer <token>
```

O token **não carrega o perfil**. A cada requisição, `authenticateUser` busca o usuário no banco e recusa com 401 contas inexistentes ou desativadas e sessões encerradas. Por isso, mudar o perfil, desativar um usuário ou sair do sistema vale imediatamente.

## Sessão e renovação

Decisão registrada no [ADR 0008](adr/0008-sessoes-com-refresh-token.md).

- O **refresh token** vale por `REFRESH_TOKEN_DIAS` (padrão de 30 dias). O banco guarda só o hash SHA-256.
- `POST /auth/refresh` recebe `{ refreshToken }` e devolve um novo `{ token, refreshToken, refreshTokenExpiraEm }`. O refresh token enviado deixa de valer (**rotação**).
- Reapresentar um refresh token já usado encerra todas as sessões **daquele login** e entra na auditoria como `TOKEN_REUTILIZADO`. Os outros logins do usuário continuam.
- O frontend renova quando recebe 401 ou pouco antes de o token de acesso expirar, **uma renovação por vez**: duas renovações simultâneas com o mesmo token contam como reuso.
- `POST /auth/logout` recebe `{ refreshToken }` e encerra a sessão: o refresh token e os tokens de acesso daquele login deixam de valer na hora. Responde 200 mesmo para um token desconhecido.
- **Trocar a senha** ou **desativar o usuário** encerra todas as sessões dele.
- Renovação e logout aceitam **30 pedidos a cada 15 minutos por IP**. Acima disso, respondem 429.

## Recuperação de senha

- `POST /auth/esqueci-senha` recebe `{ email }` e responde sempre "Se o e-mail estiver cadastrado, enviaremos as instruções para redefinir a senha.", exista a conta ou não. O e-mail é enviado sem a resposta esperar por ele.
- Só contas **ativas** recebem o link `FRONTEND_URL/redefinir-senha?token=...`. O token tem 32 bytes aleatórios, o banco guarda só o hash SHA-256 e ele vale por `RECUPERACAO_SENHA_MINUTOS` (padrão de 30 minutos).
- Um pedido novo invalida os links anteriores do mesmo usuário.
- `POST /auth/redefinir-senha` recebe `{ tokenRecuperacao, novaSenha, confirmarSenha }`. A senha segue as mesmas regras do cadastro. O link vale **uma vez**: usado, expirado, substituído ou de conta desativada, responde 400 "Link de recuperação inválido ou expirado. Peça um novo."
- Redefinir a senha **encerra todas as sessões** do usuário, como a troca de senha.
- O pedido e a redefinição entram na auditoria (`SOLICITAR_RECUPERACAO` e `REDEFINIR_SENHA`).
- Limites por IP: **5 pedidos de link** e **10 redefinições** a cada 15 minutos.
- O e-mail sai pelo SMTP configurado em `SMTP_*`. Em produção, a API não inicia sem `SMTP_HOST` e `FRONTEND_URL`. Fora de produção, sem SMTP, a mensagem aparece no terminal do servidor.

## Perfis

| Perfil        | Papel                                                                                           |
| ------------- | ----------------------------------------------------------------------------------------------- |
| `ADMIN`       | Tudo, inclusive gerenciar usuários                                                              |
| `COORDENADOR` | Gestão pedagógica e social: alunos, calendário, chamadas, justificativas, nutrição e relatórios |
| `PROFESSOR`   | As próprias aulas: chamada, justificativas e registros de aula, com acesso reduzido às fichas   |

Nos documentos, **Coord.** significa `COORDENADOR` e `ADMIN`.

## Matriz de permissões

Legenda:

- **todos**: qualquer usuário autenticado;
- **Coord.**: `COORDENADOR` e `ADMIN`;
- **próprio**: o próprio usuário;
- **(†)**: o service aplica uma restrição adicional, descrita abaixo da tabela.

| Método            | Rota                                                     | Acesso                  |
| ----------------- | -------------------------------------------------------- | ----------------------- |
| POST              | `/auth/login`                                            | público                 |
| POST              | `/auth/refresh`, `/auth/logout`                          | público (refresh token) |
| POST              | `/auth/esqueci-senha`, `/auth/redefinir-senha`           | público                 |
| GET               | `/auth/me`                                               | todos                   |
| GET, POST         | `/usuarios`                                              | ADMIN                   |
| GET               | `/usuarios/professores`                                  | Coord.                  |
| GET, PUT          | `/usuarios/:id`                                          | ADMIN ou próprio (†)    |
| DELETE            | `/usuarios/:id`                                          | ADMIN (desativa) (†)    |
| GET               | `/turmas`, `/turmas/:id`                                 | todos                   |
| POST, PUT, DELETE | `/turmas`, `/turmas/:id`                                 | Coord.                  |
| GET               | `/oficinas`, `/oficinas/:id`                             | todos                   |
| POST, PUT, DELETE | `/oficinas`, `/oficinas/:id`                             | Coord.                  |
| GET               | `/responsaveis`, `/responsaveis/:id`                     | todos                   |
| POST, PUT, DELETE | `/responsaveis`, `/responsaveis/:id`                     | Coord.                  |
| GET               | `/criancas`, `/criancas/:id`                             | todos (†)               |
| POST, PUT, DELETE | `/criancas`, `/criancas/:id`                             | Coord.                  |
| GET, POST         | `/criancas/:id/historico`                                | todos                   |
| GET               | `/criancas/:id/transferencias`                           | todos                   |
| POST              | `/criancas/:id/transferencias`                           | Coord.                  |
| POST              | `/criancas/:id/responsaveis`                             | Coord.                  |
| PUT, DELETE       | `/criancas/:id/responsaveis/:responsavelId`              | Coord.                  |
| GET               | `/matriculas`, `/matriculas/:id`                         | todos                   |
| POST, PUT         | `/matriculas`, `/matriculas/:id`                         | Coord.                  |
| GET               | `/horarios`, `/horarios/:id`                             | todos                   |
| POST, PUT, DELETE | `/horarios`, `/horarios/:id`                             | Coord.                  |
| PUT               | `/horarios/:id/professores`                              | Coord.                  |
| POST              | `/horarios/agendamento`                                  | Coord.                  |
| GET               | `/dias-nao-letivos`                                      | todos                   |
| POST, DELETE      | `/dias-nao-letivos`, `/dias-nao-letivos/:id`             | Coord.                  |
| GET               | `/sessoes`                                               | todos (†)               |
| GET               | `/sessoes/:id`                                           | todos (†)               |
| POST              | `/sessoes`, `/sessoes/gerar`                             | Coord.                  |
| PUT, DELETE       | `/sessoes/:id`                                           | Coord.                  |
| POST              | `/sessoes/:id/remarcacao`, `/sessoes/:id/cancelamento`   | Coord.                  |
| PUT               | `/sessoes/:id/professores`                               | Coord.                  |
| POST              | `/sessoes/:id/chamada`                                   | todos (†)               |
| GET, PUT          | `/sessoes/:id/presencas`                                 | todos (†)               |
| POST              | `/presencas/:presencaId/justificativa`                   | todos (†)               |
| GET               | `/justificativas`                                        | Coord.                  |
| PUT               | `/justificativas/:id/avaliacao`                          | Coord.                  |
| GET, POST         | `/registros-aula`                                        | todos (†)               |
| GET, PUT, DELETE  | `/registros-aula/:id`                                    | todos (†)               |
| GET, POST         | `/relatorios-comportamento`                              | todos (†)               |
| GET               | `/relatorios-comportamento/:id`                          | todos (†)               |
| POST              | `/relatorios-comportamento/:id/leitura`                  | Coord.                  |
| POST              | `/relatorios-comportamento/:id/contato`                  | Coord.                  |
| GET, POST         | `/nutricao/registros`                                    | Coord.                  |
| DELETE            | `/nutricao/registros/:id`                                | Coord.                  |
| GET, POST         | `/nutricao/alertas`                                      | Coord.                  |
| PUT               | `/nutricao/alertas/:id/resolucao`                        | Coord.                  |
| GET, POST         | `/nutricao/planos`                                       | Coord.                  |
| PUT               | `/nutricao/planos/:id`                                   | Coord.                  |
| PUT               | `/nutricao/planos/:id/encerramento`                      | Coord.                  |
| GET, POST         | `/nutricao/metas`                                        | Coord.                  |
| PUT               | `/nutricao/metas/:id`                                    | Coord.                  |
| PUT               | `/nutricao/metas/:id/encerramento`                       | Coord.                  |
| GET               | `/relatorios/dashboard`                                  | todos (†)               |
| GET               | `/relatorios/analise-social`                             | Coord.                  |
| GET               | `/relatorios/frequencia`                                 | Coord.                  |
| GET               | `/relatorios/criancas/:id`                               | Coord.                  |
| GET               | `/dominios`                                              | todos                   |
| POST, PUT         | `/dominios/escolaridades`, `/dominios/escolaridades/:id` | Coord.                  |
| POST, PUT         | `/dominios/tipos-moradia`, `/dominios/tipos-moradia/:id` | Coord.                  |
| GET, PUT          | `/configuracoes/parametrizacoes`                         | Coord.                  |
| GET               | `/integracao/health`                                     | módulo (API Key)        |
| POST              | `/integracao/auth/validar-token`                         | módulo (API Key)        |
| GET               | `/integracao/alunos`, `/integracao/alunos/:id`           | módulo (API Key)        |
| GET               | `/integracao/alunos/:id/frequencia`                      | módulo (API Key)        |
| GET               | `/integracao/turmas`                                     | módulo (API Key)        |
| POST              | `/integracao/eventos/registrar`                          | módulo (API Key)        |
| GET               | `/auditoria`                                             | ADMIN                   |
| GET               | `/rankings/comportamento`                                | todos (†)               |
| POST, GET         | `/rankings/comportamento/fechamentos`                    | Coord.                  |
| GET               | `/rankings/comportamento/fechamentos/situacao`           | Coord.                  |
| GET               | `/rankings/comportamento/fechamentos/:id`                | Coord.                  |
| POST              | `/rankings/comportamento/fechamentos/:id/reabertura`     | ADMIN                   |
| GET               | `/publico/institucional`                                 | público                 |

### Restrições adicionais (†)

- **`/usuarios/:id`:**
  - quem não é ADMIN edita apenas os próprios dados e nunca altera `role` nem `ativo`, nem os próprios;
  - ninguém pode desativar a própria conta.
- **`/criancas`:** o professor recebe a lista básica e a ficha reduzida, sem CPF, RG, endereço e dados socioeconômicos, mas com saúde e restrições. O professor também não filtra nem ordena por bairro, Bolsa Família, deficiência ou data de ingresso (403). Detalhes em [privacidade](privacidade-lgpd.md#quem-vê-o-quê).
- **`/sessoes`:** o professor vê apenas as sessões em que está escalado. O detalhe de uma sessão exige ser professor escalado ou da coordenação.
- **Chamada, presenças e justificativas:** exigem ser professor escalado na sessão ou da coordenação (403 caso contrário). Ninguém abre a chamada nem marca presença antes do dia da aula. Depois que a coordenação avalia uma justificativa, só ela pode alterá-la.
- **`/registros-aula`:**
  - o professor lista e altera apenas os próprios registros;
  - o professor só registra a partir de uma sessão em que a criança está na lista;
  - a coordenação pode registrar sem sessão.
- **`/relatorios-comportamento`:**
  - o professor registra apenas em sessões em que está escalado, para crianças da lista;
  - o professor vê apenas os próprios relatos, sem a observação da coordenação e sem os telefones dos responsáveis.
- **`/relatorios/dashboard`:** o conteúdo muda conforme o perfil. Veja [relatórios](regras-de-negocio/analise-social.md#painel-inicial).
- **`/rankings/comportamento`:** o professor vê apenas o top 10 de cada turma; a coordenação e o ADMIN veem a lista completa.

> **A matriz é verificada pelos testes.** [`tests/integration/permissoes.test.ts`](../tests/integration/permissoes.test.ts) confere as rotas mais sensíveis para os três perfis. Ao mudar uma permissão, atualize esta tabela e o teste no mesmo PR.
