# Erros e convenções

## Formato de erro

Todo erro tem o mesmo corpo:

```json
{ "status": "error", "message": "Texto em português, pronto para exibir ao usuário." }
```

| Status | Quando                                                                                                                          |
| ------ | ------------------------------------------------------------------------------------------------------------------------------- |
| 400    | Validação. Também JSON malformado: "JSON inválido no corpo da requisição."                                                      |
| 401    | Sem token, token inválido ou expirado, usuário desativado, ou credenciais erradas no login                                      |
| 403    | Perfil sem permissão, ou restrição do service (por exemplo, professor não escalado)                                             |
| 404    | Registro não encontrado. Rotas inexistentes também respondem 404, mas com a resposta padrão do Express, fora deste formato.     |
| 409    | Conflito: duplicidade de CPF ou de aluno, registro vinculado ou conflito de horário. O e-mail de usuário duplicado devolve 400. |
| 413    | Corpo da requisição acima de 100 KB                                                                                             |
| 429    | Limite de tentativas de login                                                                                                   |
| 500    | Erro inesperado. A mensagem é genérica, e o detalhe vai apenas para o log do servidor.                                          |

Os services lançam `AppError(mensagem, status)`. O `errorHandler` também traduz erros conhecidos do Prisma, que funcionam como rede de segurança quando duas requisições disputam o mesmo registro:

| Código do Prisma            | Resposta                                                |
| --------------------------- | ------------------------------------------------------- |
| `P2002` (único)             | 409 "Já existe um registro com estes dados."            |
| `P2003` (chave estrangeira) | 409 "Operação bloqueada: existem registros vinculados." |
| `P2025` (não encontrado)    | 404 "Registro não encontrado."                          |

## Paginação

As listagens paginadas aceitam `?page=1&limit=20`. O limite máximo é 100: valores maiores são reduzidos para 100. A resposta tem este formato:

```json
{ "data": [], "meta": { "page": 1, "limit": 20, "total": 41, "totalPages": 3 } }
```

## Datas e horários

| Tipo                        | Formato                                              | Exemplo                                  |
| --------------------------- | ---------------------------------------------------- | ---------------------------------------- |
| Data, na entrada e na saída | `AAAA-MM-DD`. A saída vem como ISO à meia-noite UTC. | `2026-03-10`, `2026-03-10T00:00:00.000Z` |
| Horário de aula             | `HH:MM`, 24 horas                                    | `08:00`                                  |
| Dia da semana               | inteiro de 0 (domingo) a 6 (sábado)                  | `1`                                      |
| Data e hora de auditoria    | ISO 8601 em UTC                                      | `2026-03-10T14:32:00.000Z`               |

"Hoje" é calculado no fuso **`America/Fortaleza`** (UTC−3, sem horário de verão). Isso vale para chamadas, datas futuras e o ano corrente. Veja o [ADR 0005](adr/0005-fuso-america-fortaleza.md).

Nos filtros de período `?de=&ate=`:

- sem nenhum dos dois, vale o mês atual;
- só com `de`, vale do dia informado até 30 dias depois;
- só com `ate`, vale de 30 dias antes até o dia informado.

## Validação de entrada

- Textos têm espaços removidos nas pontas. Em campos curtos, espaços repetidos viram um só.
- Em campos opcionais, `null`, `""` ou só espaços **limpam o campo**, gravando `null`.
- Campos sim/não aceitam apenas `true` ou `false`. Valores como `"sim"` ou `1` retornam 400.
- CPF, CEP e celular são guardados só com os dígitos. O CPF é conferido pelos dígitos verificadores.
- UF é a sigla, em maiúsculas.
- Ids são UUIDs.

## Nomes

- Rotas e campos em português, em `camelCase`, como `dataNascimento` e `recebeBolsaFamilia`.
- Tabelas em `snake_case` no plural, com `@@map`.
- Enums em `MAIÚSCULAS`, como `AGENDADA` e `PRESENTE`.
