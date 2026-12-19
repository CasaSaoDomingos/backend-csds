# Deploy

## Passo a passo

```bash
npm ci --include=dev   # o build usa o Prisma e o TypeScript, que são dependências de desenvolvimento
npm run build          # prisma generate + tsc → dist/
npm run db:deploy      # aplica as migrações pendentes
npm start              # node dist/server.js
```

Sem o `--include=dev`, um ambiente com `NODE_ENV=production` instala só as dependências de produção, e o build falha.

Na primeira implantação, rode também `npm run db:seed` para criar os domínios e o primeiro administrador. Depois disso, remova `ADMIN_SENHA` do ambiente.

## Variáveis em produção

| Variável               | Orientação                                                                                                                                                        |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`         | Banco exclusivo de produção, com SSL quando o provedor oferecer                                                                                                   |
| `JWT_SECRET`           | Valor aleatório exclusivo deste ambiente, com 48 bytes ou mais. Trocar o segredo desconecta todos os usuários.                                                    |
| `CORS_ORIGIN`          | Somente o domínio do frontend, por exemplo `https://app.exemplo.org`                                                                                              |
| `JWT_EXPIRES_IN`       | Mantenha curto, como o padrão de 15 minutos. A sessão continua pelo refresh token.                                                                                |
| `REFRESH_TOKEN_DIAS`   | Quantos dias sem usar o sistema até ser preciso entrar de novo. Padrão: 30.                                                                                       |
| `TRUST_PROXY`          | Quantos proxies ficam na frente da API. No Render, `1` (veja [Render](#render)). Sem ele, atrás de um proxy, todos dividem o mesmo limite de tentativas de login. |
| `NODE_ENV`             | `production`                                                                                                                                                      |
| `FRONTEND_URL`         | Obrigatória. Domínio do frontend, usado no link de recuperação de senha, por exemplo `https://app.exemplo.org`                                                    |
| `SMTP_HOST` e `SMTP_*` | Obrigatório. Servidor de e-mail da Casa para enviar a recuperação de senha. Sem ele, a API não inicia.                                                            |

O [`.env.example`](../.env.example) lista todas as variáveis, e a [configuração](configuracao.md) detalha cada uma.

## Cuidados

- **Migrações:** em produção, use apenas `npm run db:deploy`. O `db:migrate` é exclusivo do desenvolvimento e pode recriar o banco.
- **Backups:** faça backup do banco antes de aplicar migrações.
- **Dados de demonstração:** nunca rode seeds de demonstração em produção ([backend-csds#14](https://github.com/CasaSaoDomingos/backend-csds/issues/14)).
- **Começar do zero:** se o banco de produção recebeu dados de teste antes da entrega, o `npm run db:limpar -- --confirmar` do [database-csds](https://github.com/CasaSaoDomingos/database-csds) apaga todos os dados e deixa só os domínios e o ADMIN do `.env`. Faça backup antes: não tem volta.
- **Versão publicada:** publique apenas a partir de `main`, depois da promoção de `dev`.
- **Tokens após mudanças de JWT:** mudar o issuer ou a audience do JWT invalida os tokens emitidos, e os usuários precisam entrar novamente.

## Render

O sistema roda inteiro no Render, numa mesma região: o banco num **Postgres** e a API e o frontend em dois **Web Services**.

- **Banco:** PostgreSQL 18. A API usa a _Internal Database URL_. Do seu computador, use a _External Database URL_ com `?sslmode=require` no final.
- **Primeira implantação:** do seu computador, pelo [database-csds](https://github.com/CasaSaoDomingos/database-csds), com o `DATABASE_URL` apontando para a External Database URL, rode `npm run db:deploy` e `npm run db:seed`. Depois, volte o `DATABASE_URL` para o banco local: com ele apontando para o Render, um `db:limpar` apaga a produção.
- **API:**
  - Build Command: `npm ci --include=dev && npm run build && npm run db:deploy`. As migrações ficam no build porque o _pre-deploy command_ do Render só existe nos planos pagos.
  - Start Command: `npm start`. Health Check Path: `/health`.
  - Variáveis: as da tabela acima, com `TRUST_PROXY=1`. Não defina `PORT`: o Render define sozinho.
  - `CORS_ORIGIN` e `FRONTEND_URL` são o endereço do frontend. No frontend, `NEXT_PUBLIC_API_URL` é o endereço da API, sem barra no final.
- **Conferir o `TRUST_PROXY`:** abra `https://<sua-api>.onrender.com/health/ip`.
  - Se aparecer o seu IP, está certo. Se aparecer outro endereço, mude para `2` e confira de novo: o valor certo é o menor que mostra o seu IP.
  - Com o valor certo, inventar o cabeçalho não muda o resultado. O comando abaixo tem que continuar mostrando o seu IP, e não `1.2.3.4`:

    ```bash
    curl -H "X-Forwarded-For: 1.2.3.4" https://<sua-api>.onrender.com/health/ip
    ```

- **Plano grátis:**
  - o banco expira 30 dias depois de criado e, 14 dias depois, é apagado com os dados;
  - a API dorme depois de 15 minutos sem acesso, e o primeiro acesso seguinte leva cerca de 1 minuto;
  - o envio por SMTP (portas 465 e 587) é bloqueado: a API sobe, mas o e-mail de recuperação de senha não chega. Nos planos pagos, o envio funciona.
