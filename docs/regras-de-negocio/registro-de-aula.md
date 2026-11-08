# Registro de aula

Acompanhamento pedagógico individual de cada criança em cada oficina: uma **nota opcional de 0 a 10** e uma **observação**.

## Regras

- É preciso informar a nota, a observação ou as duas.
- **Professor:**
  - registra sempre a partir de uma sessão (`sessaoId`);
  - a criança precisa estar na lista de chamada dessa sessão;
  - a sessão não pode estar cancelada.
- **Coordenação:** pode registrar sem sessão, informando `{ criancaId, oficinaId, data }`.
- Há no máximo um registro por criança em cada sessão. Para mudar, edite o registro existente (409 se tentar criar outro).
- O professor vê, edita e exclui **apenas os próprios** registros. A coordenação acessa todos.

O registro de aula é diferente dos **relatórios de comportamento** planejados em [backend-csds#11](https://github.com/CasaSaoDomingos/backend-csds/issues/11). Aqueles serão imutáveis e terão um fluxo de contato com os responsáveis.

## Rotas

| Método | Rota                  | Quem            | O que faz                                                                                                     |
| ------ | --------------------- | --------------- | ------------------------------------------------------------------------------------------------------------- |
| GET    | `/registros-aula`     | todos           | Lista (filtros `criancaId`, `oficinaId`, `sessaoId`, `professorId`, `de` e `ate`). O professor vê só os seus. |
| GET    | `/registros-aula/:id` | autor ou Coord. | Detalhe                                                                                                       |
| POST   | `/registros-aula`     | todos           | `{ criancaId, sessaoId, nota?, observacao? }`, ou `{ criancaId, oficinaId, data, ... }` pela coordenação      |
| PUT    | `/registros-aula/:id` | autor ou Coord. | `{ nota?, observacao? }`                                                                                      |
| DELETE | `/registros-aula/:id` | autor ou Coord. | Remove                                                                                                        |
