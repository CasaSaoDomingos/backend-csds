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
- **Status da sessão:** quando não resta nenhuma presença pendente **e todos os presentes têm estrelas**, a sessão vira `REALIZADA` automaticamente. Se voltar a ter pendência, retorna a `AGENDADA`.
- A resposta traz o resumo: `total`, `presentes`, `faltas`, `pendentes` e `semAvaliacao` (presentes ainda sem estrelas).

## Estrelas de comportamento

Durante a chamada, o professor avalia o comportamento de cada aluno **presente** com **1 a 5 estrelas**. É diferente da `nota` do [registro de aula](registro-de-aula.md) (0 a 10), que continua opcional e pedagógica. As estrelas vão alimentar o ranking de comportamento por turma ([backend-csds#12](https://github.com/CasaSaoDomingos/backend-csds/issues/12)).

| Regra                                | Implementação                                                                                                   |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| Só presentes são avaliados           | `comportamento` em `PUT /sessoes/:id/presencas`. Enviar estrelas para `FALTOU` ou `PENDENTE` retorna 400.       |
| De 1 a 5, inteiro                    | 0, 6, decimais e textos retornam 400. O banco também recusa, com restrições `CHECK`.                            |
| Obrigatórias para concluir a chamada | A sessão só vira `REALIZADA` com todos os presentes avaliados. `resumo.semAvaliacao` mostra quantos faltam.     |
| Salvamento parcial                   | Sem o campo, o presente mantém as estrelas que já tinha. Assim, salvar a chamada pela metade não apaga nada.    |
| Correção                             | Basta enviar o novo valor. `null` apaga. Mudar o aluno para falta ou pendente também apaga.                     |
| Quem avalia                          | O professor escalado e a coordenação, como no restante da chamada.                                              |
| Auditoria                            | A mudança das estrelas entra em `REGISTRAR_PRESENCA`, com o valor anterior e o novo.                            |
| Dados antigos                        | Chamadas realizadas antes da funcionalidade continuam `REALIZADA`. Estrelas nulas não entram em nenhum cálculo. |

Ainda depende do ranking ([backend-csds#12](https://github.com/CasaSaoDomingos/backend-csds/issues/12)): bloquear a correção das estrelas depois do fechamento do ranking do mês.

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
| PUT    | `/sessoes/:id/presencas`               | professor escalado ou Coord. | `{ presencas: [{ criancaId, status, comportamento? }] }`                     |
| POST   | `/presencas/:presencaId/justificativa` | professor escalado ou Coord. | `{ motivo }`                                                                 |
| GET    | `/justificativas`                      | Coord.                       | Fila (filtros `status`, `criancaId`, `turmaId`, `de` e `ate`, com paginação) |
| PUT    | `/justificativas/:id/avaliacao`        | Coord.                       | `{ status: "APROVADA" \| "REJEITADA" }`                                      |
