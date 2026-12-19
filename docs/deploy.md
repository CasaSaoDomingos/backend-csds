# Deploy

## Passo a passo

```bash
npm ci
npm run build          # prisma generate + tsc → dist/
npm run db:deploy      # aplica as migrações pendentes
npm start              # node dist/server.js
```

Na primeira implantação, rode também `npm run db:seed` para criar os domínios e o primeiro administrador. Depois disso, remova `ADMIN_SENHA` do ambiente.

## Variáveis em produção

| Variável               | Orientação                                                                                                     |
| ---------------------- | -------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`         | Banco exclusivo de produção, com SSL quando o provedor oferecer                                                |
| `JWT_SECRET`           | Valor aleatório exclusivo deste ambiente, com 48 bytes ou mais. Trocar o segredo desconecta todos os usuários. |
| `CORS_ORIGIN`          | Somente o domínio do frontend, por exemplo `https://app.exemplo.org`                                           |
| `JWT_EXPIRES_IN`       | Mantenha curto, como o padrão de 15 minutos. A sessão continua pelo refresh token.                             |
| `REFRESH_TOKEN_DIAS`   | Quantos dias sem usar o sistema até ser preciso entrar de novo. Padrão: 30.                                    |
| `NODE_ENV`             | `production`                                                                                                   |
| `FRONTEND_URL`         | Obrigatória. Domínio do frontend, usado no link de recuperação de senha, por exemplo `https://app.exemplo.org` |
| `SMTP_HOST` e `SMTP_*` | Obrigatório. Servidor de e-mail da Casa para enviar a recuperação de senha. Sem ele, a API não inicia.         |

O [`.env.example`](../.env.example) lista todas as variáveis, e a [configuração](configuracao.md) detalha cada uma.

## Cuidados

- **Migrações:** em produção, use apenas `npm run db:deploy`. O `db:migrate` é exclusivo do desenvolvimento e pode recriar o banco.
- **Backups:** faça backup do banco antes de aplicar migrações.
- **Dados de demonstração:** nunca rode seeds de demonstração em produção ([backend-csds#14](https://github.com/CasaSaoDomingos/backend-csds/issues/14)).
- **Começar do zero:** se o banco de produção recebeu dados de teste antes da entrega, o `npm run db:limpar -- --confirmar` do [database-csds](https://github.com/CasaSaoDomingos/database-csds) apaga todos os dados e deixa só os domínios e o ADMIN do `.env`. Faça backup antes: não tem volta.
- **Versão publicada:** publique apenas a partir de `main`, depois da promoção de `dev`.
- **Tokens após mudanças de JWT:** mudar o issuer ou a audience do JWT invalida os tokens emitidos, e os usuários precisam entrar novamente.
