# Nutrição

Acompanhamento de peso e altura das crianças, por exemplo na volta das férias. Todo o módulo é **exclusivo da coordenação**.

## Regras

- **Medições:**
  - peso de 2 a 200 kg e altura de 0,40 a 2,50 m, com duas casas decimais;
  - a data padrão é hoje e não pode ser no futuro;
  - o IMC é calculado pela API em cada medição devolvida.
- **Correção de medição:** uma medição registrada errada é corrigida excluindo e registrando de novo.
- **Alertas:** descrição de 3 a 1000 caracteres. Ao resolver um alerta, a API grava quem resolveu e quando.

## Rotas

| Método | Rota                              | O que faz                                                                               |
| ------ | --------------------------------- | --------------------------------------------------------------------------------------- |
| GET    | `/nutricao/registros`             | Medições (filtros `criancaId`, `de`, `ate` e `ordem=asc\|desc`, com paginação), com IMC |
| POST   | `/nutricao/registros`             | `{ criancaId, pesoKg, alturaM, data? }`                                                 |
| DELETE | `/nutricao/registros/:id`         | Remove uma medição                                                                      |
| GET    | `/nutricao/alertas`               | Alertas (filtros `criancaId` e `resolvido`)                                             |
| POST   | `/nutricao/alertas`               | `{ criancaId, descricao }`                                                              |
| PUT    | `/nutricao/alertas/:id/resolucao` | Marca o alerta como resolvido                                                           |
