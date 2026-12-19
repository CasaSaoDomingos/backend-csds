# Alunos, responsáveis e histórico

Fonte: "Sincronize: Minuta Descritiva", o documento de regras de negócio da instituição, e a ficha cadastral do aluno em papel da Casa (2026).

## Ficha cadastral

| Regra                          | Implementação                                                                                                                                                                 |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cadastro com ficha completa    | `POST /criancas`, com os mesmos blocos da ficha em papel: dados pessoais, família, endereço, escola de origem, histórico médico, contato de emergência e termo de imagem      |
| Nome social                    | Só dos adultos: `nomeSocialMae`, `nomeSocialPai` e `nomeSocialResponsavel`, opcionais. A criança não tem nome social (os alunos têm de 7 a 15 anos).                          |
| Termo de imagem e deslocamento | `autorizaUsoImagem` e `autorizaDeslocamento`, separados, ambos `false` por padrão. O termo assinado fica com a Casa; a [auditoria](auditoria.md) guarda quando cada um mudou. |
| Consentimento LGPD obrigatório | `consentimentoLgpd: true`. A data é gravada pela API. Veja [privacidade](../privacidade-lgpd.md).                                                                             |
| Obrigatórios                   | `nome`, `dataNascimento`, `nomeMae`, `bairro` e `cidade`                                                                                                                      |
| Datas válidas                  | Nascimento não pode ser no futuro nem antes de 1900. Ingresso não pode ser no futuro.                                                                                         |
| Sim/não                        | Apenas `true` ou `false`. Qualquer outro valor retorna 400.                                                                                                                   |
| Documentos e contato           | CPF com dígitos verificadores, CEP com 8 dígitos, UF válida, celular com DDD (10 ou 11 dígitos), telefone fixo com DDD (10 dígitos)                                           |
| Endereço                       | Um endereço, o atual. Quando a família muda, a ficha é editada e a auditoria guarda o endereço anterior.                                                                      |
| Sem duplicidade                | Mesmo nome, nascimento e nome da mãe (sem diferenciar maiúsculas), ou mesmo CPF: 409                                                                                          |
| Edição                         | `PUT /criancas/:id`, parcial, com as mesmas validações. Grava `atualizadoPor`.                                                                                                |
| Turma                          | Opcional no cadastro. Depois, muda somente por `POST /criancas/:id/transferencias`, que registra o histórico.                                                                 |
| Domínios                       | Escolaridade dos pais e tipo de moradia por id. Restrições alimentares por nome, criadas se não existirem.                                                                    |
| Desligamento                   | `DELETE /criancas/:id` desativa e grava `dataDesligamento`. O registro nunca é apagado ([ADR 0002](../adr/0002-desativar-em-vez-de-apagar.md)).                               |

O professor vê a lista básica e a ficha reduzida. Veja [privacidade](../privacidade-lgpd.md#quem-vê-o-quê).

## Listagem

`GET /criancas` aceita os parâmetros abaixo:

| Grupo     | Parâmetros                                                                                                  |
| --------- | ----------------------------------------------------------------------------------------------------------- |
| Busca     | `q`: nome, sem diferenciar maiúsculas                                                                       |
| Filtros   | `ano`, `serie`, `bairro`, `turmaId`, `semTurma`, `ativo`, `recebeBolsaFamilia`, `possuiDeficiencia`         |
| Ordenação | `ordenarPor`: `nome`, `idade`, `serie`, `bairro`, `dataIngresso` ou `createdAt`; `direcao`: `asc` ou `desc` |
| Paginação | `page`, `limit`                                                                                             |

- **Filtro `ano`:** inclui os alunos **atendidos naquele ano**, ou seja, que ingressaram até 31/12 e não saíram antes de 01/01.
- **Idade:** sempre calculada a partir da data de nascimento.
- **Professor:** não usa os filtros de bairro, Bolsa Família e deficiência, nem ordena por bairro ou data de ingresso (403).

## Índice de vulnerabilidade social

Devolvido na ficha da coordenação e somado na [análise social](analise-social.md). Cada critério atendido soma 1 ponto:

1. Recebe Bolsa Família.
2. Mais de 5 pessoas na casa, ou seja, 6 ou mais.
3. **Baixa escolaridade dos pais:** ao menos um dos pais tem escolaridade informada, e **todas** as informadas estão marcadas como baixas. Veja o [ADR 0004](../adr/0004-criterio-baixa-escolaridade.md).
4. Tipo de moradia marcado como precário.
5. Precisa de transporte escolar.

Os níveis são **baixa** (0 a 1 ponto), **média** (2 a 3) e **alta** (4 a 5). As marcações "baixa" e "precária" são configuráveis em `/dominios`, sem mudar código.

## Histórico do aluno

- Lista do mais recente para o mais antigo, por data do evento e depois pela data de registro, com paginação.
- `POST` recebe `{ tipo, descricao, dataEvento }`. A criança e o autor são definidos pelo sistema, nunca pelo corpo da requisição.
- A data do evento não pode ser no futuro.
- **Imutável:** não existem rotas de edição nem de exclusão, e a chave estrangeira usa `Restrict`. Uma correção é feita com um novo registro.
- Registros automáticos (`automatico: true`): entrada no projeto, mudança de série, mudança de escola, desligamento, retorno e o contato com a família registrado a partir de um [relato de comportamento](relatos-de-comportamento.md) (tipo "Acompanhamento social").

## Responsáveis

- O cadastro de `Responsavel` exige `nome` e `celular`.
- O vínculo com a criança define `parentesco`, `principal`, `contatoEmergencia` e `autorizadoBuscar`.
- Quando o responsável principal é removido, o vínculo mais antigo que sobrar assume o papel.
- Um responsável vinculado a alguma criança não pode ser excluído.

## Rotas

| Método      | Rota                                                     | Quem   | O que faz                                                                        |
| ----------- | -------------------------------------------------------- | ------ | -------------------------------------------------------------------------------- |
| GET         | `/criancas`                                              | todos  | Listagem com filtros e paginação                                                 |
| GET         | `/criancas/:id`                                          | todos  | Ficha completa (Coord.) ou reduzida (professor)                                  |
| POST        | `/criancas`                                              | Coord. | Cadastro                                                                         |
| PUT         | `/criancas/:id`                                          | Coord. | Edição parcial                                                                   |
| DELETE      | `/criancas/:id`                                          | Coord. | Desligamento                                                                     |
| GET         | `/criancas/:id/historico`                                | todos  | Linha do tempo                                                                   |
| POST        | `/criancas/:id/historico`                                | todos  | Novo registro                                                                    |
| GET         | `/criancas/:id/transferencias`                           | todos  | Trocas de turma                                                                  |
| POST        | `/criancas/:id/transferencias`                           | Coord. | `{ turmaId, motivo? }`                                                           |
| POST        | `/criancas/:id/responsaveis`                             | Coord. | Vincula um responsável                                                           |
| PUT         | `/criancas/:id/responsaveis/:responsavelId`              | Coord. | Altera o vínculo                                                                 |
| DELETE      | `/criancas/:id/responsaveis/:responsavelId`              | Coord. | Remove o vínculo                                                                 |
| GET         | `/responsaveis`, `/responsaveis/:id`                     | todos  | Lista e detalhe                                                                  |
| POST        | `/responsaveis`                                          | Coord. | `{ nome, celular, email?, endereco? }`                                           |
| PUT, DELETE | `/responsaveis/:id`                                      | Coord. | Edita ou exclui, se não houver vínculo                                           |
| GET         | `/dominios`                                              | todos  | Sexos, cores/raça, escolaridades, tipos de moradia, restrições, séries e bairros |
| POST, PUT   | `/dominios/escolaridades`, `/dominios/escolaridades/:id` | Coord. | Cria ou edita, incluindo a marcação `baixa`                                      |
| POST, PUT   | `/dominios/tipos-moradia`, `/dominios/tipos-moradia/:id` | Coord. | Cria ou edita, incluindo a marcação `precaria`                                   |

Nas escolaridades e nos tipos de moradia, o nome não se repete na mesma lista, sem diferenciar
maiúsculas ("Alugada" e "alugada" contam como iguais): criar ou renomear para um nome que já
existe responde `409`.
