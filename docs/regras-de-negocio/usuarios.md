# Usuários

## Regras

| Regra                                                     | Implementação                                                                                                          |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Só administradores cadastram usuários                     | `POST /usuarios`, exclusivo de ADMIN. Não há cadastro público.                                                         |
| Nome completo, e-mail, senha e confirmação obrigatórios   | `nome` (nome e sobrenome), `email`, `senha` e `confirmarSenha`                                                         |
| Perfis                                                    | `role`: `PROFESSOR`, `COORDENADOR` ou `ADMIN`                                                                          |
| E-mail único                                              | Verificado no service (400) e por índice único no banco                                                                |
| Senha de 8 a 72 caracteres, igual à confirmação           | Vale no cadastro e na troca de senha                                                                                   |
| Trocar a própria senha exige a senha atual                | `senhaAtual`. Um token roubado não basta para trocar a senha.                                                          |
| Quem não é ADMIN não muda perfil nem status               | Nem os próprios (403)                                                                                                  |
| Ninguém se desativa nem remove o próprio perfil de ADMIN  | 400                                                                                                                    |
| Usuários não são apagados                                 | `DELETE /usuarios/:id` desativa (`ativo = false`), e o acesso é cortado na hora                                        |
| Telefone opcional                                         | `telefone`: celular com DDD, guardado só com os dígitos (10 ou 11). `null` ou vazio apaga.                             |
| A coordenação lista professores sem ver todos os usuários | `GET /usuarios/professores` devolve só professores ativos, com nome, e-mail e telefone, para os formulários de horário |
| Auditoria básica                                          | `createdAt`, `updatedAt`, `criadoPor` e `ultimoLoginEm`                                                                |

O primeiro administrador é criado por script. Veja a [configuração](../configuracao.md) e o [ADR 0003](../adr/0003-primeiro-admin-por-script.md).

## Rotas

| Método | Rota                    | Quem             | O que faz                                                                           |
| ------ | ----------------------- | ---------------- | ----------------------------------------------------------------------------------- |
| POST   | `/auth/login`           | público          | Login, que devolve `{ user, token, refreshToken, refreshTokenExpiraEm }`            |
| POST   | `/auth/refresh`         | público          | `{ refreshToken }`. Renova a sessão e troca o refresh token                         |
| POST   | `/auth/logout`          | público          | `{ refreshToken }`. Encerra a sessão                                                |
| POST   | `/auth/esqueci-senha`   | público          | `{ email }`. Envia o link de redefinição de senha por e-mail                        |
| POST   | `/auth/redefinir-senha` | público          | `{ tokenRecuperacao, novaSenha, confirmarSenha }`. Troca a senha pelo link          |
| GET    | `/auth/me`              | todos            | Perfil do usuário autenticado                                                       |
| GET    | `/usuarios`             | ADMIN            | Lista de usuários                                                                   |
| GET    | `/usuarios/professores` | Coord.           | Professores ativos, com contato, em ordem alfabética                                |
| POST   | `/usuarios`             | ADMIN            | `{ nome, email, telefone?, senha, confirmarSenha, role? }`                          |
| GET    | `/usuarios/:id`         | ADMIN ou próprio | Detalhe                                                                             |
| PUT    | `/usuarios/:id`         | ADMIN ou próprio | `{ nome?, email?, telefone?, senha?, confirmarSenha?, senhaAtual?, role?, ativo? }` |
| DELETE | `/usuarios/:id`         | ADMIN            | Desativa                                                                            |
