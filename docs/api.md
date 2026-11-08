# Contrato da API (OpenAPI)

O arquivo [`docs/openapi.yaml`](openapi.yaml) descreve **todas as rotas** da API em OpenAPI 3.1, com:

- parâmetros, corpos de requisição e respostas;
- os erros possíveis de cada rota;
- os perfis com acesso, no campo `x-perfis`.

Ele é a fonte de verdade para o frontend.

## Como consultar

Com a API rodando fora de produção (`npm run dev`):

| Endereço                                  | Conteúdo                                   |
| ----------------------------------------- | ------------------------------------------ |
| `http://localhost:3000/docs`              | Swagger UI, para navegar e testar as rotas |
| `http://localhost:3000/docs/openapi.json` | O contrato em JSON                         |

Para testar rotas protegidas no Swagger UI:

1. chame `POST /auth/login`;
2. copie o `token` da resposta;
3. use o botão **Authorize**.

O token fica salvo enquanto a página estiver aberta.

Em produção (`NODE_ENV=production`), `/docs` não existe.

## Gerando tipos no frontend

```bash
npx openapi-typescript ../backend-csds/docs/openapi.yaml -o src/shared/api/generated/schema.d.ts
```

Também é possível gerar a partir de uma API em execução:

```bash
npx openapi-typescript http://localhost:3000/docs/openapi.json -o src/shared/api/generated/schema.d.ts
```

O backend verifica na CI se os tipos gerados a partir do contrato compilam (`npm run openapi:types`).

## Como o contrato se mantém correto

| Verificação | Comando                 | O que garante                                                                                                    |
| ----------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Lint        | `npm run openapi:lint`  | Contrato válido, segundo as regras recomendadas do Redocly ([`redocly.yaml`](../redocly.yaml))                   |
| Tipos       | `npm run openapi:types` | O `openapi-typescript` gera tipos que compilam                                                                   |
| Rotas       | `npm run docs:check`    | Toda rota do código está no contrato, e o contrato não tem rotas inexistentes                                    |
| Respostas   | `npm test`              | [`contrato.test.ts`](../tests/integration/contrato.test.ts) chama **todas** as operações e confere cada resposta |

No teste de contrato, a comparação é **estrita**: um campo devolvido pela API e ausente do contrato faz o teste falhar. O teste também falha se alguma operação documentada não for exercitada com sucesso.

## Alterando uma rota

No mesmo PR:

1. atualize o código;
2. atualize `docs/openapi.yaml`;
3. inclua a chamada da rota em `tests/integration/contrato.test.ts`, quando a rota for nova.

A CI aponta o que estiver faltando.
