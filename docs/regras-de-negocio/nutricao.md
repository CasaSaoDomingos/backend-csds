# Nutrição

Acompanhamento de peso e altura das crianças, por exemplo na volta das férias. Todo o módulo é **exclusivo da coordenação**.

## Regras

- **Medições:**
  - peso de 2 a 200 kg e altura de 0,40 a 2,50 m, com duas casas decimais;
  - a data padrão é hoje e não pode ser no futuro;
  - o IMC é calculado pela API em cada medição devolvida.
- **Correção de medição:** uma medição registrada errada é corrigida excluindo e registrando de novo.
- **Alertas:** um aviso de que a criança precisa de atenção da nutrição. Fica aberto até alguém marcar como resolvido; a API grava quem resolveu e quando.
  - **automático:** ao registrar uma medição, a API calcula o IMC e compara com o da medição anterior da criança (a mais recente com data igual ou anterior). Se o IMC **caiu**, abre um alerta na mesma transação. A comparação usa o IMC com uma casa decimal, o mesmo que aparece na tela: queda que não muda esse número não abre alerta. A descrição traz os dois IMCs com as datas, a queda em %, e o peso e a altura das duas medições, porque o IMC também cai quando a criança cresce sem ganhar peso. A resposta do `POST /nutricao/registros` devolve o alerta em `alerta` (ou `null`);
  - **manual:** a coordenação abre pelo `POST /nutricao/alertas`, com descrição de 3 a 1000 caracteres, para qualquer outra preocupação.
- **Plano alimentar:**
  - orientações de 10 a 5000 caracteres, restrições opcionais (até 2000) e vigência com início (padrão hoje) e fim opcional, que não pode ser antes do início;
  - **um plano ativo por criança**, garantido também por índice no banco. Criar um plano novo encerra o anterior na mesma transação, e o anterior fica no histórico;
  - só o plano ativo pode ser editado. Encerrar grava quem encerrou e quando.
- **Metas:**
  - tipo `PESO` (alvo de 2 a 200 kg) ou `IMC` (alvo de 8 a 60), prazo que não pode estar no passado e observação opcional;
  - ao criar, a API guarda o valor da última medição como `valorInicial`. Sem medição anterior, o valor inicial e o progresso ficam `null`;
  - o progresso é calculado em cada resposta a partir da **última medição**: quanto do caminho entre o valor inicial e o alvo já foi percorrido, de 0 a 100. Vale para subir ou descer (ex.: meta de reduzir o IMC). `alvoAlcancado` diz se a medição já chegou ao alvo, e `prazoVencido` se o prazo passou com a meta em andamento;
  - só metas `EM_ANDAMENTO` podem ser editadas (alvo, prazo e observação; o tipo não muda). O encerramento escolhe a situação final: `ATINGIDA`, `NAO_ATINGIDA` ou `CANCELADA`. A API não encerra metas sozinha: a decisão é da coordenação.

## Rotas

| Método | Rota                                | O que faz                                                                               |
| ------ | ----------------------------------- | --------------------------------------------------------------------------------------- |
| GET    | `/nutricao/registros`               | Medições (filtros `criancaId`, `de`, `ate` e `ordem=asc\|desc`, com paginação), com IMC |
| POST   | `/nutricao/registros`               | `{ criancaId, pesoKg, alturaM, data? }`                                                 |
| DELETE | `/nutricao/registros/:id`           | Remove uma medição                                                                      |
| GET    | `/nutricao/alertas`                 | Alertas (filtros `criancaId` e `resolvido`)                                             |
| POST   | `/nutricao/alertas`                 | `{ criancaId, descricao }`                                                              |
| PUT    | `/nutricao/alertas/:id/resolucao`   | Marca o alerta como resolvido                                                           |
| GET    | `/nutricao/planos`                  | Planos alimentares (filtros `criancaId` e `ativo`), do ativo para o mais antigo         |
| POST   | `/nutricao/planos`                  | `{ criancaId, orientacoes, restricoes?, vigenteDe?, vigenteAte? }`                      |
| PUT    | `/nutricao/planos/:id`              | Edita o plano ativo                                                                     |
| PUT    | `/nutricao/planos/:id/encerramento` | Encerra o plano ativo                                                                   |
| GET    | `/nutricao/metas`                   | Metas com o progresso (filtros `criancaId` e `situacao`)                                |
| POST   | `/nutricao/metas`                   | `{ criancaId, tipo, valorAlvo, prazo, observacao? }`                                    |
| PUT    | `/nutricao/metas/:id`               | Edita uma meta em andamento                                                             |
| PUT    | `/nutricao/metas/:id/encerramento`  | `{ situacao, observacao? }`: encerra a meta                                             |
