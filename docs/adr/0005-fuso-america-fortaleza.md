# 0005. "Hoje" no fuso America/Fortaleza

- Status: Aceita
- Data: 2026-10-18

## Contexto

Várias regras dependem do dia atual, como a abertura da chamada, a recusa de datas no futuro, a data de matrícula e o ano corrente. Os servidores costumam rodar em UTC: entre 21h e meia-noite no horário da Paraíba, o dia em UTC já é o seguinte.

## Decisão

- "Hoje" é calculado em `src/lib/datetime.ts` (`todayDateOnly`) no fuso **`America/Fortaleza`**, que corresponde a UTC−3, sem horário de verão, como na Paraíba.
- Datas de calendário são guardadas como `@db.Date` e manipuladas como meia-noite UTC.

## Consequências

- O comportamento independe do fuso do servidor e do navegador.
- Todo código novo que precisar do dia atual deve usar `todayDateOnly()`, e nunca `new Date()` diretamente.
- Os testes fixam o relógio com `vi.setSystemTime` para cobrir a virada do dia.
