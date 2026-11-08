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

## Dias não letivos

- Recebem `data`, `descricao` e `turmaId` opcional. Sem turma, o dia vale para todas.
- Cadastrar um dia não letivo remove as sessões futuras desse dia que foram geradas a partir de horários e ainda não têm chamada.

## Sessões

- `POST /sessoes/gerar` cria as sessões de um período, de até 366 dias, a partir dos horários ativos. Pula os dias não letivos e copia os professores do horário.
- **A geração é idempotente:** sessões que já existem para o mesmo horário e data são ignoradas. A resposta informa `criadas` e `jaExistentes`.
- Sessões avulsas são criadas por `POST /sessoes`.
- Status: `AGENDADA`, `REALIZADA` (quando a chamada termina sem pendências) e `CANCELADA`.
- Troca de turma ou oficina de uma sessão é bloqueada quando já há presença registrada: cancele a sessão e crie outra.
- Mudança de data ou horário verifica conflito com outras sessões dos professores escalados.
- `DELETE` apaga sessões sem presenças. Se já houver presenças, **cancela** a sessão, preservando o histórico.
- Sem `de` e `ate`, a listagem traz o mês atual. O **professor vê apenas as próprias sessões**.

Remarcar e cancelar com justificativa obrigatória e data original guardada está planejado em [backend-csds#6](https://github.com/CasaSaoDomingos/backend-csds/issues/6).

## Rotas

| Método | Rota                        | Quem                         | O que faz                                                                                        |
| ------ | --------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------ |
| GET    | `/horarios`                 | todos                        | Lista (filtros `turmaId`, `oficinaId`, `professorId`, `diaSemana` e `ativo`)                     |
| GET    | `/horarios/:id`             | todos                        | Detalhe                                                                                          |
| POST   | `/horarios`                 | Coord.                       | `{ oficinaId, turmaId, diaSemana, horaInicio, horaFim, vigenteDe?, vigenteAte?, professorIds? }` |
| PUT    | `/horarios/:id`             | Coord.                       | Edita e devolve `sessoesRemovidas`                                                               |
| PUT    | `/horarios/:id/professores` | Coord.                       | `{ professorIds }`, que também atualiza as sessões futuras agendadas                             |
| DELETE | `/horarios/:id`             | Coord.                       | Desativa                                                                                         |
| GET    | `/dias-nao-letivos`         | todos                        | Lista (filtros `de`, `ate` e `turmaId`)                                                          |
| POST   | `/dias-nao-letivos`         | Coord.                       | `{ data, descricao, turmaId? }`                                                                  |
| DELETE | `/dias-nao-letivos/:id`     | Coord.                       | Remove                                                                                           |
| GET    | `/sessoes`                  | todos                        | Calendário (filtros `de`, `ate`, `turmaId`, `oficinaId`, `professorId` e `status`)               |
| GET    | `/sessoes/:id`              | professor escalado ou Coord. | Detalhe                                                                                          |
| POST   | `/sessoes`                  | Coord.                       | Sessão avulsa: `{ oficinaId, turmaId, data, horaInicio, horaFim, professorIds?, observacao? }`   |
| POST   | `/sessoes/gerar`            | Coord.                       | `{ de, ate, turmaId?, oficinaId?, horarioIds? }`                                                 |
| PUT    | `/sessoes/:id`              | Coord.                       | Edita data, horário, status, observação, turma ou oficina                                        |
| PUT    | `/sessoes/:id/professores`  | Coord.                       | `{ professorIds }`, para escalar um substituto                                                   |
| DELETE | `/sessoes/:id`              | Coord.                       | Apaga ou cancela                                                                                 |
