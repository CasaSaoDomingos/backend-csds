# Calendário

O calendário tem três peças:

| Peça                   | O que é                                                                     |
| ---------------------- | --------------------------------------------------------------------------- |
| **Horário recorrente** | O modelo semanal, por exemplo "Judô, terça, Manhã, 08:00 às 09:00, prof. X" |
| **Dia não letivo**     | Uma data sem aula, para uma turma ou para todas                             |
| **Sessão**             | A aula real, que aparece no calendário e recebe a chamada                   |

## Horários recorrentes

- Têm `diaSemana` (0 = domingo … 6 = sábado), horários em `HH:MM` com o fim depois do início, vigência (`vigenteDe` e `vigenteAte` opcional) e professores.
- Só usuários com perfil `PROFESSOR` e ativos podem ser escalados.
- Um professor não pode ter dois horários sobrepostos no mesmo dia da semana com vigências que se cruzam (409).
- Ao editar um horário:
  - mudou **só o horário**: as sessões futuras `AGENDADA` são atualizadas;
  - mudou **dia, oficina, turma ou vigência**, ou o horário foi desativado: as sessões futuras `AGENDADA` **sem chamada** são removidas, e a resposta informa `sessoesRemovidas`. Gere as sessões de novo.
- Aulas passadas ou com presença registrada nunca são alteradas.
- `DELETE` desativa o horário e remove as sessões futuras sem chamada.

### Agendamento

`POST /horarios/agendamento` é o caminho usado pela tela do calendário para agendar uma oficina:

- recebe a oficina, a turma, os **dias da semana** (`diasSemana`, um ou mais), o horário, os professores e o **período** (`vigenteDe` e `vigenteAte`, os dois obrigatórios, de até 366 dias);
- cria um horário recorrente por dia escolhido, todos com o mesmo período, numa única transação: se um professor tiver conflito em um dos dias, nada é criado (409);
- recusa (400) um dia da semana que não existe no período, por exemplo sábado num período de segunda a quarta;
- em seguida gera as aulas do período só desses horários, com as mesmas regras de `POST /sessoes/gerar`, e devolve `horarios` e `aulas` (`criadas` e `jaExistentes`).

## Dias não letivos

- Recebem `data`, `descricao` e `turmaId` opcional. Sem turma, o dia vale para todas.
- Cadastrar um dia não letivo remove as sessões futuras desse dia que foram geradas a partir de horários e ainda não têm chamada.

## Sessões

- `POST /sessoes/gerar` cria as sessões de um período, de até 366 dias, a partir dos horários ativos. Pula os dias não letivos e copia os professores do horário.
- **A geração é idempotente:** sessões que já existem para o mesmo horário e data são ignoradas. A resposta informa `criadas` e `jaExistentes`. A data original de uma aula remarcada também conta como ocupada, então gerar de novo não recria a aula ali.
- Sessões avulsas são criadas por `POST /sessoes`.
- Status: `AGENDADA`, `REALIZADA` (quando a chamada termina sem pendências) e `CANCELADA`.
- `PUT /sessoes/:id` edita só turma, oficina e observação. Troca de turma ou oficina é bloqueada quando já há presença registrada: cancele a sessão e crie outra. Enviar `data`, `horaInicio`, `horaFim` ou `status` retorna 400.
- `DELETE` apaga só sessões **sem nenhuma presença**. Se a lista de chamada já foi aberta, retorna 409: use o cancelamento.
- Sem `de` e `ate`, a listagem traz o mês atual. O **professor vê apenas as próprias sessões**, já com a justificativa de remarcações e cancelamentos.

## Remarcar e cancelar aulas

Data, horário e status só mudam por estes dois fluxos, que exigem **justificativa** (de 10 a 500 caracteres) e registram quem alterou e quando (`alteradaPor` e `alteradaEm`).

| Regra                       | Remarcação (`POST /sessoes/:id/remarcacao`)                                                                                      | Cancelamento (`POST /sessoes/:id/cancelamento`)   |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Corpo                       | `{ data, horaInicio, horaFim, justificativa }`                                                                                   | `{ justificativa }`                               |
| Aula com chamada registrada | 409. Presença diferente de `PENDENTE` trava a aula.                                                                              | 409                                               |
| Aula já cancelada           | 409. Crie uma nova sessão.                                                                                                       | 409                                               |
| Data original               | A **primeira** remarcação guarda `dataOriginal`, `horaInicioOriginal` e `horaFimOriginal`. As seguintes não mudam esses campos.  | Não muda                                          |
| Outras verificações         | Nova data em dia não letivo (409), horário semanal que já tem aula na nova data (409), professor ocupado (409), nada mudou (400) | —                                                 |
| Lista de chamada pendente   | Descartada: é montada de novo para a nova data, pois depende das matrículas iniciadas até a aula                                 | Mantida                                           |
| Resultado                   | Status volta a `AGENDADA`                                                                                                        | Status `CANCELADA`; a aula continua no calendário |

`justificativaAlteracao` guarda o motivo da última mudança. O histórico completo de alterações fica para a auditoria ([backend-csds#7](https://github.com/CasaSaoDomingos/backend-csds/issues/7)).

## Rotas

| Método | Rota                        | Quem                         | O que faz                                                                                                                                 |
| ------ | --------------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/horarios`                 | todos                        | Lista (filtros `turmaId`, `oficinaId`, `professorId`, `diaSemana` e `ativo`)                                                              |
| GET    | `/horarios/:id`             | todos                        | Detalhe                                                                                                                                   |
| POST   | `/horarios`                 | Coord.                       | `{ oficinaId, turmaId, diaSemana, horaInicio, horaFim, vigenteDe?, vigenteAte?, professorIds? }`                                          |
| POST   | `/horarios/agendamento`     | Coord.                       | `{ oficinaId, turmaId, diasSemana, horaInicio, horaFim, vigenteDe, vigenteAte, professorIds? }`: um horário por dia e as aulas do período |
| PUT    | `/horarios/:id`             | Coord.                       | Edita e devolve `sessoesRemovidas`                                                                                                        |
| PUT    | `/horarios/:id/professores` | Coord.                       | `{ professorIds }`, que também atualiza as sessões futuras agendadas                                                                      |
| DELETE | `/horarios/:id`             | Coord.                       | Desativa                                                                                                                                  |
| GET    | `/dias-nao-letivos`         | todos                        | Lista (filtros `de`, `ate` e `turmaId`)                                                                                                   |
| POST   | `/dias-nao-letivos`         | Coord.                       | `{ data, descricao, turmaId? }`                                                                                                           |
| DELETE | `/dias-nao-letivos/:id`     | Coord.                       | Remove                                                                                                                                    |
| GET    | `/sessoes`                  | todos                        | Calendário (filtros `de`, `ate`, `turmaId`, `oficinaId`, `professorId`, `status` e `remarcadas`)                                          |
| GET    | `/sessoes/:id`              | professor escalado ou Coord. | Detalhe                                                                                                                                   |
| POST   | `/sessoes`                  | Coord.                       | Sessão avulsa: `{ oficinaId, turmaId, data, horaInicio, horaFim, professorIds?, observacao? }`                                            |
| POST   | `/sessoes/gerar`            | Coord.                       | `{ de, ate, turmaId?, oficinaId?, horarioIds? }`                                                                                          |
| PUT    | `/sessoes/:id`              | Coord.                       | Edita observação, turma ou oficina                                                                                                        |
| POST   | `/sessoes/:id/remarcacao`   | Coord.                       | `{ data, horaInicio, horaFim, justificativa }`                                                                                            |
| POST   | `/sessoes/:id/cancelamento` | Coord.                       | `{ justificativa }`                                                                                                                       |
| PUT    | `/sessoes/:id/professores`  | Coord.                       | `{ professorIds }`, para escalar um substituto                                                                                            |
| DELETE | `/sessoes/:id`              | Coord.                       | Apaga sessão sem presenças                                                                                                                |
