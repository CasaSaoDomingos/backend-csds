# Ranking de comportamento

Valoriza o bom comportamento das crianças a partir das **estrelas** lançadas na chamada
(1 a 5, só para quem está PRESENTE). O ranking é **separado por turma**, para que crianças
de idades muito diferentes não concorram entre si.

> Entregue em duas fatias da [backend-csds#12](https://github.com/CasaSaoDomingos/backend-csds/issues/12):
> a **fatia A** é o ranking **parcial**, calculado em tempo real; a **fatia B** são os
> **fechamentos imutáveis** mensal e anual, a reabertura (ADMIN) e o bloqueio de edição de
> estrelas em período fechado.

## Rotas

- **`GET` `/rankings/comportamento`** — ranking em tempo real, agrupado por turma.
  - Filtros (query): `ano` (padrão: ano atual), `mes` (1–12; ausente = ranking **anual**),
    `dia` (1–31, junto com `mes`: ranking **diário**), `turmaId` (uma turma) e `limite`
    (tamanho do top por turma, padrão 10).
  - `dia` sem `mes` ou uma data que não existe (ex.: 31 de abril) respondem `400`.
  - Campo `tipo`: `diario`, `mensal` ou `anual`; `dia` vem preenchido só no diário.
  - Campo `parcial`: `true` enquanto o período ainda não terminou — o resultado pode mudar.
- **`POST` `/rankings/comportamento/fechamentos`** — fecha um período (coordenação e ADMIN).
- **`GET` `/rankings/comportamento/fechamentos`** — lista os fechamentos (coordenação e ADMIN).
- **`GET` `/rankings/comportamento/fechamentos/situacao`** — diz se um período pode ser fechado
  e, se não puder, o motivo (coordenação e ADMIN).
- **`GET` `/rankings/comportamento/fechamentos/:id`** — detalha um fechamento (coordenação e ADMIN).
- **`POST` `/rankings/comportamento/fechamentos/:id/reabertura`** — reabre um fechamento (**só ADMIN**).

## Fechamentos

Fechar um período tira a **fotografia oficial** do ranking: o **top 10 de cada turma** é
congelado em um fechamento imutável, com a média, as avaliações e a taxa de presença de cada
colocado no momento do fechamento. Depois disso o resultado não muda, mesmo que estrelas antigas
sejam corrigidas.

- Só se fecha um período **já terminado** (fim do mês ou do ano no fuso `America/Fortaleza`).
- O ranking **diário** serve para acompanhar o dia a dia e **não tem fechamento**.
- `ano` é obrigatório; `mes` ausente faz um fechamento **anual**, e presente (1–12), **mensal**.
- Há no máximo **um fechamento ativo por período**: fechar de novo o mesmo período retorna `409`.
- O fechamento **anual** exige que todos os meses do ano **com aulas avaliadas** já estejam
  fechados; senão a API responde `409` listando os meses pendentes.
- `GET /rankings/comportamento/fechamentos/situacao?ano=&mes=` aplica essas mesmas regras sem
  fechar nada e devolve `podeFechar` e o `motivo`. A tela consulta antes de abrir a confirmação,
  para explicar por que um período não pode ser fechado em vez de receber um erro.
- O mínimo de avaliações gravado é o do período (`RANKING_MIN_AVALIACOES_MES` ou `..._ANO`).

## Reabertura e correção de estrelas

- Enquanto existe um fechamento **ativo** cobrindo a data de uma sessão (o mensal do mês **ou** o
  anual do ano), a chamada **recusa mudanças de estrelas** daquele período (`409`). Marcar
  presença ou falta sem mexer nas estrelas continua permitido.
- Só o **ADMIN** reabre um fechamento, informando um `motivo` (3–500 caracteres). A reabertura
  retira a validade oficial e volta a liberar a correção das estrelas do período.
- Um fechamento só pode ser reaberto **uma vez**. Para oficializar de novo, basta fechar o
  período outra vez, gerando uma nova fotografia.
- Fechar e reabrir ficam registrados na [auditoria](auditoria.md) (`FECHAR`, `REABRIR`).

## Cálculo

- **Pontuação**: média das estrelas do período, com 2 casas decimais. Presenças sem estrela e
  **aulas canceladas** não entram.
- Cada avaliação conta para a **turma da sessão** em que foi dada. Em transferência, as médias
  das turmas não se somam: a criança aparece em cada turma em que atingir o mínimo de avaliações.
- O ranking **anual** usa a média de todas as avaliações do ano (não a média das médias mensais).
- O ranking **diário** usa só as avaliações daquele dia.

## Elegibilidade

- A criança precisa do mínimo de avaliações no período: `RANKING_MIN_AVALIACOES_MES` (padrão 4)
  e `RANKING_MIN_AVALIACOES_ANO` (padrão 20). Assim, uma única aula com 5 estrelas não leva
  ninguém ao topo. No ranking **diário** o mínimo é **1**: quem foi avaliado no dia aparece.
- Toda turma com chamada no período aparece na resposta, mesmo que ninguém tenha atingido o
  mínimo (o `ranking` vem vazio).
- Para a coordenação, cada turma traz também `abaixoDoMinimo`: quem teve chamada na turma mas
  ainda não tem avaliações suficientes, em ordem alfabética e só com a quantidade de avaliações.
  Serve para explicar por que uma criança ainda não aparece.

## Desempate

1. Maior média.
2. Maior número de avaliações.
3. Maior taxa de presença.
4. Persistindo o empate, as crianças **dividem a mesma posição**, e a lista pode ter mais nomes
   que o limite. A ordem alfabética nunca decide posição.

## Privacidade

- Só existe a lista dos melhores: a API não expõe os piores colocados nem ordenação crescente. A lista
  `abaixoDoMinimo` não traz média nem posição, só o número de avaliações.
- Coordenação e ADMIN veem a lista completa (até o `limite` pedido). O **professor** vê apenas o
  **top 10** de cada turma.
