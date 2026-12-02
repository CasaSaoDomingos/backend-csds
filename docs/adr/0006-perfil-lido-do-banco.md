# 0006. Perfil lido do banco a cada requisição

- Status: Aceita, complementada pelo [ADR 0008](0008-sessoes-com-refresh-token.md)
- Data: 2026-10-18

## Contexto

Guardar o perfil dentro do JWT evitaria uma consulta por requisição. Por outro lado, uma mudança de perfil ou uma desativação só valeria quando o token expirasse. Em um sistema com dados de crianças, desligar o acesso de alguém precisa valer na hora.

## Decisão

- O token leva apenas o id do usuário, na claim `sub`.
- `authenticateUser` busca o usuário no banco a cada requisição e recusa contas inexistentes ou desativadas.
- Os tokens são assinados com HS256, issuer `backend-csds` e audience `frontend-csds`, e expiram por padrão em 1 hora.

## Consequências

- Há uma consulta leve por requisição, por chave primária.
- Desativar um usuário ou mudar o seu perfil tem efeito imediato.
- Um logout real e a renovação de sessão ainda exigem tokens de renovação ([backend-csds#8](https://github.com/CasaSaoDomingos/backend-csds/issues/8)).
