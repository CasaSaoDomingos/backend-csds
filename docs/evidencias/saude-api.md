# Evidência — Saúde da API e conexão com o banco

Validação do card **[Padrão] Padronizar base de Backend e Frontend na stack do projeto**.

## Como reproduzir

```bash
npm ci
cp .env.example .env    # preencha DATABASE_URL, JWT_SECRET e ADMIN_*
npm run db:deploy
npm run dev             # http://localhost:3000
```

Depois:

```bash
curl -i http://localhost:3000/          # saúde da API
curl -i http://localhost:3000/health    # saúde da API + banco (SELECT 1)
```

## Versões da stack (instaladas)

| Item       | Versão    |
| ---------- | --------- |
| Node.js    | 24.12.0   |
| Express    | 5.3.0     |
| TypeScript | 5.9.3     |
| Prisma     | 7.10.1    |

## Resultados

| Verificação                             | Comando                     | Esperado | Obtido |
| --------------------------------------- | --------------------------- | -------- | ------ |
| Typecheck sem erros                     | `npm run typecheck`         | exit 0   | exit 0 |
| Saúde da API                            | `GET /`                     | 200      | 200    |
| Saúde da API + banco (banco no ar)      | `GET /health`               | 200      | 200    |
| Healthcheck reflete banco fora          | `GET /health` (banco caído) | 503      | 503    |

Respostas:

- `GET /` → `200 {"status":"Online","message":"API operacional"}`
- `GET /health` → `200 {"status":"Online","banco":"conectado"}`
- `GET /health` com o banco inacessível → `503 {"status":"Offline","banco":"desconectado"}`

**Resultado: SUCESSO** — a aplicação sobe localmente sem erros, o `.env.example`
está documentado sem segredos, a conexão com o banco está ativa (SELECT 1) e o
endpoint `/health` reflete o estado real do banco.
