# Relatos de comportamento

Durante a aula, o professor pode escrever um **relato** sobre o comportamento de uma criança. A coordenação lê o relato, fala com a família por telefone ou WhatsApp e registra o contato. Esse contato entra no histórico da criança.

O relato é diferente do [registro de aula](registro-de-aula.md): o registro de aula pode ser editado e serve ao acompanhamento pedagógico, enquanto o relato é imutável e tem um fluxo de contato com os responsáveis.

## Andamento

| Status              | Quando                                                             |
| ------------------- | ------------------------------------------------------------------ |
| `NOVO`              | O professor registrou o relato.                                    |
| `LIDO`              | A coordenação chamou `POST /relatorios-comportamento/:id/leitura`. |
| `CONTATO_REALIZADO` | A coordenação registrou o contato com a família.                   |

## Regras

- **Registro:**
  - quem registra é o professor escalado na sessão ou alguém da coordenação (403 caso contrário);
  - a criança precisa estar na lista da sessão, ou seja, a chamada precisa estar aberta;
  - a sessão não pode estar cancelada;
  - o texto tem de 10 a 2000 caracteres;
  - o autor, o status e as datas são definidos pelo sistema, nunca pelo corpo da requisição.
- **Imutável:** não existem rotas de edição nem de exclusão. Um gatilho no banco também impede alterar o texto, a criança, a sessão, o autor e a data de criação, e impede apagar o relato.
- **Leitura:** abrir o detalhe (`GET`) não muda o status. O frontend chama `POST /leitura`. Ler de novo, ou ler um relato que já teve contato, não altera nada.
- **Contato:**
  - a observação tem de 5 a 2000 caracteres;
  - na **mesma transação**, o status vira `CONTATO_REALIZADO` e entra um registro automático do tipo "Acompanhamento social" no [histórico da criança](alunos-e-historico.md#histórico-do-aluno);
  - se o relato ainda não estava lido, a leitura é registrada junto;
  - o contato só é registrado uma vez (409 na segunda tentativa). Novas conversas com a família entram como registros do histórico.
- **Professor:**
  - vê apenas os próprios relatos (403 no relato de outro professor);
  - vê o andamento, mas não a observação da coordenação;
  - não recebe os telefones dos responsáveis.
- **Coordenação:** o detalhe traz `contatosResponsaveis`, com o responsável principal e os contatos de emergência e seus telefones.
- O painel da coordenação mostra o número de relatos `NOVO`, e o acompanhamento individual (`GET /relatorios/criancas/:id`) mostra os 10 mais recentes.
- Cada registro, leitura e contato entra na [auditoria](auditoria.md).

## Rotas

| Método | Rota                                    | Quem            | O que faz                                                                                                 |
| ------ | --------------------------------------- | --------------- | --------------------------------------------------------------------------------------------------------- |
| GET    | `/relatorios-comportamento`             | todos           | Lista paginada (filtros `status`, `criancaId`, `professorId`, `sessaoId`, `de` e `ate` pela data da aula) |
| POST   | `/relatorios-comportamento`             | todos           | `{ criancaId, sessaoId, texto }`                                                                          |
| GET    | `/relatorios-comportamento/:id`         | autor ou Coord. | Detalhe. Para a coordenação, com os telefones dos responsáveis                                            |
| POST   | `/relatorios-comportamento/:id/leitura` | Coord.          | Marca como lido                                                                                           |
| POST   | `/relatorios-comportamento/:id/contato` | Coord.          | `{ observacao }`. Registra o contato e cria o item no histórico                                           |
