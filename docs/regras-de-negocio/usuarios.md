# Usuários

## Regras

| Regra                                                    | Implementação                                                                   |
| -------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Só administradores cadastram usuários                    | `POST /usuarios`, exclusivo de ADMIN. Não há cadastro público.                  |
| Nome completo, e-mail, senha e confirmação obrigatórios  | `nome` (nome e sobrenome), `email`, `senha` e `confirmarSenha`                  |
| Perfis                                                   | `role`: `PROFESSOR`, `COORDENADOR` ou `ADMIN`                                   |
| E-mail único                                             | Verificado no service e por índice único no banco                               |
| Senha de 8 a 72 caracteres, igual à confirmação          | Vale no cadastro e na troca de senha                                            |
| Trocar a própria senha exige a senha atual               | `senhaAtual`. Um token roubado não basta para trocar a senha.                   |
| Quem não é ADMIN não muda perfil nem status              | Nem os próprios (403)                                                           |
| Ninguém se desativa nem remove o próprio perfil de ADMIN | 400                                                                             |
| Usuários não são apagados                                | `DELETE /usuarios/:id` desativa (`ativo = false`), e o acesso é cortado na hora |
| Auditoria básica                                         | `createdAt`, `updatedAt`, `criadoPor` e `ultimoLoginEm`                         |

O primeiro administrador é criado por script. Veja a [configuração](../configuracao.md) e o [ADR 0003](../adr/0003-primeiro-admin-por-script.md).

## Rotas

| Método | Rota            | Quem             | O que faz                                                                |
| ------ | --------------- | ---------------- | ------------------------------------------------------------------------ |
| POST   | `/auth/login`   | público          | Login, que devolve `{ user, token }`                                     |
| GET    | `/auth/me`      | todos            | Perfil do usuário autenticado                                            |
| GET    | `/usuarios`     | ADMIN            | Lista de usuários                                                        |
| POST   | `/usuarios`     | ADMIN            | `{ nome, email, senha, confirmarSenha, role? }`                          |
| GET    | `/usuarios/:id` | ADMIN ou próprio | Detalhe                                                                  |
| PUT    | `/usuarios/:id` | ADMIN ou próprio | `{ nome?, email?, senha?, confirmarSenha?, senhaAtual?, role?, ativo? }` |
| DELETE | `/usuarios/:id` | ADMIN            | Desativa                                                                 |
