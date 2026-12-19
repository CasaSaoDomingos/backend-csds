# Turmas, oficinas e matrículas

## Turmas

- Hoje são duas: **Manhã**, com as crianças mais novas, e **Tarde**, com as mais velhas.
- Turma é um catálogo: criar, renomear ou desativar não exige migração, e o código não depende dos nomes.
- O critério de idade de cada turma é da coordenação. Não há regra no banco.
- `DELETE /turmas/:id` desativa a turma (`ativa = false`).

## Oficinas

- Catálogo dinâmico, com `nome` único e `slug` gerado a partir do nome (por exemplo, "Judô Infantil" vira `judo-infantil`).
- `local` (opcional, até 150 caracteres) diz onde a oficina acontece, como "Quadra" ou "Sala 2".
- `categoria` (opcional) é uma das categorias cadastradas nas [parametrizações](parametrizacoes.md). Vazio ou `null` apaga.
- A oficina **não** guarda dia, hora, turma nem professor: isso fica nos [horários e sessões](calendario.md).
- O detalhe (`GET /oficinas/:id`) traz os **professores** da oficina e a contagem de **matrículas** por status. Os professores saem dos horários recorrentes ativos e vigentes (sem fim de vigência ou com fim a partir de hoje), contando só usuários ativos. Não existe outra tabela de vínculo, para não haver duas fontes de verdade.
- `DELETE /oficinas/:id` desativa a oficina (`ativa = false`), preservando o histórico.
- Para reativar, `PUT /oficinas/:id` com `ativa: true` (na tela: Editar → Ativa), como nas turmas.
- Enquanto a oficina está desativada, ninguém é matriculado nela e nenhuma matrícula dela é
  reativada: a API responde `400` pedindo para reativar a oficina antes.

## Matrículas

- A matrícula liga uma criança a uma oficina e não depende da turma: uma criança tem no máximo uma matrícula por oficina.
- Status possíveis: `ATIVA`, `PAUSADA` e `ENCERRADA`.
- Matricular de novo uma criança com matrícula `ENCERRADA` reativa a matrícula existente.
- `inicioEm` recebe a data de hoje no fuso de Fortaleza.
- A lista de chamada de uma sessão inclui as crianças **ativas** da **turma da sessão** com matrícula **ATIVA** na oficina, iniciada até a data da aula.
- Não há exclusão de matrícula: use o status.
- As [parametrizações](parametrizacoes.md) podem limitar a faixa de idade (400 fora dela) e o número de matrículas ativas por criança (409 acima dele). A conferência acontece quando a matrícula passa a ficar ativa.

## Rotas

| Método | Rota                         | Quem   | O que faz                                                          |
| ------ | ---------------------------- | ------ | ------------------------------------------------------------------ |
| GET    | `/turmas`, `/turmas/:id`     | todos  | Lista, com a quantidade de crianças, e detalhe                     |
| POST   | `/turmas`                    | Coord. | `{ nome }`                                                         |
| PUT    | `/turmas/:id`                | Coord. | `{ nome?, ativa? }`                                                |
| DELETE | `/turmas/:id`                | Coord. | Desativa                                                           |
| GET    | `/oficinas`, `/oficinas/:id` | todos  | Lista (filtro `ativa`) e detalhe, com professores e matrículas     |
| POST   | `/oficinas`                  | Coord. | `{ nome, descricao?, local? }`                                     |
| PUT    | `/oficinas/:id`              | Coord. | `{ nome?, descricao?, local?, ativa? }`                            |
| DELETE | `/oficinas/:id`              | Coord. | Desativa                                                           |
| GET    | `/matriculas`                | todos  | Lista (filtros `criancaId`, `oficinaId` e `status`, com paginação) |
| GET    | `/matriculas/:id`            | todos  | Detalhe                                                            |
| POST   | `/matriculas`                | Coord. | `{ criancaId, oficinaId }`. Reativa se estava encerrada.           |
| PUT    | `/matriculas/:id`            | Coord. | `{ status }`                                                       |
