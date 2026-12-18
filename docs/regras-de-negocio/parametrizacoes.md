# Parametrizações do sistema

Valores que a coordenação ajusta sem mexer no código. Ficam em uma única linha da tabela `parametros_sistema`. Enquanto ninguém salvar nada, valem os padrões abaixo, que reproduzem as regras da minuta.

| Parâmetro                                     | Padrão      | Onde vale                                                                                                        |
| --------------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------- |
| `anoLetivo.inicio` e `anoLetivo.fim`          | vazios      | Referência para as telas. O início precisa ser antes do fim.                                                     |
| `limiteFaltas`                                | `25` (%)    | Frequência baixa é presença **abaixo** de `100 − limiteFaltas` (padrão: 75%). Vale na ficha e na análise social. |
| `categoriasOficina`                           | lista vazia | Categorias aceitas no campo `categoria` da oficina. Até 30, de 2 a 60 caracteres, sem repetir.                   |
| `regrasMatricula.idadeMinima` e `idadeMaxima` | vazias      | Faixa de idade (0 a 25 anos) para matricular. Vazio não limita.                                                  |
| `regrasMatricula.maxOficinasPorCrianca`       | vazio       | Máximo de matrículas **ativas** ao mesmo tempo (1 a 20). Vazio não limita.                                       |

## Regras

- `PUT` é parcial: só muda o que vier no corpo. Dentro de `anoLetivo` e `regrasMatricula`, cada chave também é opcional, e `null` apaga o valor.
- A resposta traz `limitePresenca` (calculado), `atualizadoEm` e `atualizadoPor`.
- Uma categoria **em uso** por alguma oficina não pode sair da lista (409). Troque a categoria da oficina antes.
- A categoria da oficina é comparada sem diferenciar maiúsculas e é gravada com o nome da lista.
- As regras de matrícula valem quando a matrícula passa a ficar **ativa**: matrícula nova, reaberta ou retomada. Matrículas já ativas não são afetadas por uma mudança de regra.
- Fora da faixa de idade, a matrícula responde 400. Com o máximo de oficinas ativas atingido, responde 409. Pausar ou encerrar uma matrícula libera a vaga.
- Toda alteração entra na auditoria (`EDITAR`, entidade `parametros`), com os valores antes e depois. Salvar os mesmos valores não gera registro.
- O banco recusa uma segunda linha e valores fora das faixas (`CHECK`).

## Rotas

| Método | Rota                             | Quem   | O que faz                                                                                                |
| ------ | -------------------------------- | ------ | -------------------------------------------------------------------------------------------------------- |
| GET    | `/configuracoes/parametrizacoes` | Coord. | `{ parametros }`                                                                                         |
| PUT    | `/configuracoes/parametrizacoes` | Coord. | `{ anoLetivo?, limiteFaltas?, categoriasOficina?, regrasMatricula? }`. Devolve `{ message, parametros }` |
