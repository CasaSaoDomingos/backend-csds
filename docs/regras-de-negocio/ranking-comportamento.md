# Ranking de comportamento

Valoriza o bom comportamento das crianças a partir das **estrelas** lançadas na chamada
(1 a 5, só para quem está PRESENTE). O ranking é **separado por turma**, para que crianças
de idades muito diferentes não concorram entre si.

> Esta é a **fatia A** da [backend-csds#12](https://github.com/CasaSaoDomingos/backend-csds/issues/12):
> o ranking **parcial**, calculado em tempo real. Os **fechamentos imutáveis** mensal e anual,
> a reabertura (ADMIN) e o bloqueio de edição de estrelas em período fechado são a fatia B.

## Rotas

- **`GET` `/rankings/comportamento`** — ranking em tempo real, agrupado por turma.
  - Filtros (query): `ano` (padrão: ano atual), `mes` (1–12; ausente = ranking **anual**),
    `turmaId` (uma turma) e `limite` (tamanho do top por turma, padrão 10).
  - Campo `parcial`: `true` enquanto o período ainda não terminou — o resultado pode mudar.

## Cálculo

- **Pontuação**: média das estrelas do período, com 2 casas decimais. Presenças sem estrela e
  **aulas canceladas** não entram.
- Cada avaliação conta para a **turma da sessão** em que foi dada. Em transferência, as médias
  das turmas não se somam: a criança aparece em cada turma em que atingir o mínimo de avaliações.
- O ranking **anual** usa a média de todas as avaliações do ano (não a média das médias mensais).

## Elegibilidade

- A criança precisa do mínimo de avaliações no período: `RANKING_MIN_AVALIACOES_MES` (padrão 4)
  e `RANKING_MIN_AVALIACOES_ANO` (padrão 20). Assim, uma única aula com 5 estrelas não leva
  ninguém ao topo.

## Desempate

1. Maior média.
2. Maior número de avaliações.
3. Maior taxa de presença.
4. Persistindo o empate, as crianças **dividem a mesma posição**, e a lista pode ter mais nomes
   que o limite. A ordem alfabética nunca decide posição.

## Privacidade

- Só existe a lista dos melhores: a API não expõe os piores colocados nem ordenação crescente.
- Coordenação e ADMIN veem a lista completa (até o `limite` pedido). O **professor** vê apenas o
  **top 10** de cada turma.
