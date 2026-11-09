# Chamada e justificativas

## Chamada

- `POST /sessoes/:id/chamada` monta a lista: as crianças **ativas** da turma da sessão com matrícula **ATIVA** na oficina, iniciada até a data da aula. Cada criança entra com status `PENDENTE`.
- A chamada pode ser aberta de novo para atualizar a lista. Nesse caso, só entram ou saem crianças que ainda estão `PENDENTE`.
- Só o **professor escalado** na sessão e a coordenação operam a chamada (403 para os demais).
- **Ninguém**, nem a coordenação, abre a chamada ou marca presença **antes do dia da aula**, no fuso de Fortaleza (400).
- Uma sessão cancelada não recebe chamada.
- `PUT /sessoes/:id/presencas` marca `PRESENTE`, `FALTOU` ou `PENDENTE`:
  - aceita até 300 crianças por envio;
  - se a mesma criança vier repetida, vale a última marcação;
  - voltar uma criança para `PENDENTE` desfaz a marcação;
  - deixar de marcar falta apaga a justificativa da criança.
- **Status da sessão:** quando não resta nenhuma presença pendente, a sessão vira `REALIZADA` automaticamente. Se voltar a ter pendência, retorna a `AGENDADA`.
- A resposta traz o resumo: `total`, `presentes`, `faltas` e `pendentes`.

## Justificativas

- Só faltas (`FALTOU`) podem ser justificadas.
- O professor escalado ou a coordenação registram `{ motivo }`.
- Reenviar uma justificativa a coloca de volta em `PENDENTE`. Depois que a coordenação a avalia, só a coordenação pode alterá-la.
- A coordenação avalia como `APROVADA` ou `REJEITADA`, registrando quem avaliou e quando.
- Faltas com justificativa aprovada aparecem em separado na [frequência](analise-social.md#frequência), em `faltasJustificadas`, mas **continuam contando como falta** no cálculo da taxa.

## Rotas

| Método | Rota                                   | Quem                         | O que faz                                                                    |
| ------ | -------------------------------------- | ---------------------------- | ---------------------------------------------------------------------------- |
| POST   | `/sessoes/:id/chamada`                 | professor escalado ou Coord. | Monta ou atualiza a lista                                                    |
| GET    | `/sessoes/:id/presencas`               | professor escalado ou Coord. | Lista e resumo                                                               |
| PUT    | `/sessoes/:id/presencas`               | professor escalado ou Coord. | `{ presencas: [{ criancaId, status }] }`                                     |
| POST   | `/presencas/:presencaId/justificativa` | professor escalado ou Coord. | `{ motivo }`                                                                 |
| GET    | `/justificativas`                      | Coord.                       | Fila (filtros `status`, `criancaId`, `turmaId`, `de` e `ate`, com paginação) |
| PUT    | `/justificativas/:id/avaliacao`        | Coord.                       | `{ status: "APROVADA" \| "REJEITADA" }`                                      |

Avaliar o comportamento de cada aluno com estrelas durante a chamada está planejado em [backend-csds#10](https://github.com/CasaSaoDomingos/backend-csds/issues/10).
