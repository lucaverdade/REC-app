# Formato do plano da semana (para o Claude do chat de treino)

O app REC lê o plano de um arquivo JSON por semana no repositório `lucaverdade/REC-app`:

```
web/plan/AAAA-MM-DD.json      ← data da SEGUNDA-FEIRA da semana
```

Fazer commit na branch `main` publica sozinho (Cloudflare) em 1–2 minutos. O app exibe e, desde 14/12, o Luca pode mover, trocar ou pular treinos por ele (ver o fim deste arquivo).

## Como publicar
- **Um arquivo por semana**, nomeado pela segunda-feira (ex.: semana de 9 a 15/11 → `web/plan/2026-11-09.json`).
- **Mudou algo na semana?** Reescreva o arquivo inteiro da semana (não existe edição parcial).
- **Caminho A (com acesso de escrita ao repositório):** criar/atualizar o arquivo e fazer commit na `main` com a mensagem `Plano da semana AAAA-MM-DD`.
- **Caminho B (sem acesso de escrita):** entregar o JSON completo num bloco de código, com o nome do arquivo. O Luca cola em github.com/lucaverdade/REC-app → `web/plan/` → Add file → Create new file → Commit.
- Antes de entregar, conferir que é JSON válido (aspas duplas, sem vírgula sobrando, sem comentários).

## Estrutura
```json
{
  "semana": "2026-11-02",
  "fase": "Polimento, semana 2 de 3",
  "notas": "Uma frase curta sobre o foco da semana.",
  "dias": {
    "2026-11-03": [
      { "modalidade": "bike", "titulo": "Rolo regenerativo", "minutos": 60, "zona": "Z1–Z2", "detalhe": "cadência 90+" }
    ],
    "2026-11-04": [
      { "modalidade": "corrida", "titulo": "Limiar 3×8 min", "minutos": 50, "zona": "Z4", "detalhe": "rec 2 min trote", "chave": true },
      { "modalidade": "natacao", "titulo": "Técnica", "minutos": 40 }
    ]
  }
}
```

- **Como escrever a sessão (01/12, pedido do Luca): técnico, sem frase óbvia.**
  - `blocos`: a estrutura, um bloco por item (lista) ou separados por ` · `. Ex.: `["15' Z2", "3×8' Z4 r2' Z1", "10' Z1"]`, `["400 m solto", "8×50 m forte r20\"", "200 m solto"]`, `["30' Z1 caminhada"]`. O app mostra como lista numerada em "Detalhes". É o mesmo campo que depois vai para o relógio (Intervals.icu).
  - **Vai para o relógio** (bike e corrida, via Intervals.icu). Regras de 24/12:
    - **O que está fora dos parênteses é o alvo do relógio; o que está dentro é só orientação.** Escreva `30' FC ≤145 (~6:00–6:30/km)` para guiar por FC e `5×1 km a 4:30–4:35 (FC ≤165) r60"` para guiar por pace. Teto de FC até 150 vence sempre. FC e zona fora dos parênteses no mesmo bloco: vale a FC.
    - Alvos aceitos: zona (`Z2`, `Z1–Z2`), FC (`FC ≤145`, `FC 152–160`), pace de corrida (`4:30–4:35`, com ou sem `/km`).
    - Duração ou distância primeiro: `15' Z2`, `1h30 Z2`, `1'30" Z4`, `1 km a 4:30`, `400 m a 4:00`.
    - Repetição: `3×8' Z4 r2' Z1`, `4×2 km a 4:40 r90" trote`, `4×15" strides r60" andando`. Pausa sem alvo escrito não apita no relógio.
    - Série dentro de série (`2 × 10× 30"/30"`) não existe no relógio: escreva um bloco por série.
    - Uma coisa por bloco: em vez de `20' Z1–Z2 com 3×1' forte`, escreva `15' Z1–Z2` e `3×1' Z4 r1' Z1`.
    - Bloco que o app não entende vira o passo "Ver nota", com o tempo que falta.
    - **Antes do commit, rode `node scripts/conferir_plano.ts <segunda>`** no repositório: mostra os avisos e como cada treino chega no relógio. Depois de enviar, o app relê o treino no Intervals.icu; o resultado sai no relatório em "Treinos no relógio" e "Avisos do plano".
  - `nota`: opcional, no máximo 1 frase curta, só o que não é óbvio e muda a execução (ex.: "FC manda, ignore o pace no calor", "cadência 90+ nos blocos"). Nada de "ritmo de passeio", "se o corpo reclamar, pare", "sem olhar pace" em sessão leve: o Luca sabe.
  - `detalhe`: antigo; ainda aparece se não houver `blocos`. Prefira `blocos` + `nota`.
- `modalidade`: `bike`, `corrida`, `natacao`, `hyrox`, `academia` (aceita variações como "ciclismo", "natação", "força").
- `minutos`: usado para marcar o treino como **feito** (≥ 80% do tempo planejado) ou **parcial**.
- `chave`: opcional; destaca a sessão principal do dia.
- `zona`: usada também para o **Strain previsto** = minutos × peso médio da zona ("Z2" → 2/min; "Z1–Z2" → 1,5/min; sem zona → 2/min). Pesos: abaixo da Z1 = 0,5/min, Z1 = 1, Z2 = 2, Z3 = 3, Z4 = 4, Z5 = 5. Para sessões com blocos de intensidade diferente, informe `strain` somando os blocos (ex.: 15 min Z1 + 4×8 min Z4 + 12 min de recuperação Z1 + 10 min Z1 = 15 + 128 + 12 + 10 ≈ 165). Zonas de FC por modalidade (bike tem zonas próprias). **No relógio (Intervals.icu, 02/12):** corrida Z1 <131 · Z2 131–148 · Z3 149–159 · Z4 160–176 · Z5 177+ (iguais ao Garmin); bike Z1 <131 · Z2 131–147 · Z3 148–155 · Z4 156–166 · Z5 167+ (tabela de domínios do estudo de 01/12). Escrever `Z2` na bike = 131–147 no relógio.
- `strain`: opcional. **Desde 03/11 o app prefere o histórico**: Strain previsto = minutos × Strain por minuto típico do Luca em treinos parecidos (mesma modalidade e zona predominante, últimos 120 dias, 3+ treinos). O `strain` do plano só vale quando não há 3 treinos parecidos (ex.: bike em Z3 com as zonas novas). Continue informando em sessões com blocos de intensidade.
- Dias sem treino: omitir a data ou usar lista vazia.

## Como o app compara
Para cada sessão planejada, procura no mesmo dia uma atividade do Garmin da mesma modalidade:
- encontrou e durou ≥ 80% → **feito**; menos → **parcial**;
- não encontrou e o dia já passou → **não feito**; hoje ou futuro → **previsto**.
Atividades sem sessão correspondente aparecem como extras.


# Modo prova: `web/plan/prova.json`

Publicado pelo chat de treino quando quiser (o app mostra "ainda não publicado" enquanto não existir).

```json
{
  "carbo": [
    { "data": "2026-11-27", "gramas": 500, "nota": "texto curto opcional" },
    { "data": "2026-11-28", "gramas": 550 }
  ],
  "pace": {
    "natacao": "texto curto (ex.: ritmo/esforço por trecho)",
    "bike": "texto curto (ex.: faixa de FC ou potência)",
    "corrida": "texto curto (ex.: pace por bloco de km)",
    "nutricao": "texto curto (ex.: g/h de carbo, sódio, quando)"
  },
  "notas": "Uma frase opcional.",
  "taper": [
    { "dia": "2026-11-26", "item": "Último treino de bike com 3 × 5 min no ritmo de prova" },
    "Texto solto também vale (sem dia)"
  ]
}
```
- Todos os campos são opcionais.
- `taper` (04/11): lista da reta final que aparece na aba Prova com caixinhas para marcar. O que o Luca marca fica no aparelho.
- `pace` também aparece no **relatório da prova** (depois de 29/11), ao lado de cada etapa.
- O **checklist não vem daqui**: o Luca escreve os próprios itens no app (Modo prova), e eles ficam salvos no servidor.


## Resumo da semana (opcional)
Arquivo `web/plan/resumo-<segunda>.md` (ex.: `resumo-2026-11-02.md`), texto curto escrito pelo chat de treino. O app mostra junto com os números da semana: na aba Hoje no domingo a partir das 18 h e na segunda, e na aba Treino ao abrir a semana. Formato aceito: parágrafos, `**negrito**`, listas com `- ` e uma linha de título com `#`. Sem HTML.

## Sessões de calor (aclimatação)
Marque a sessão com `"calor": true` (ou título começando com "Calor", ex.: "Calor 1 (sem casaco)"). O app conta como sessão no calor quando ela é feita, e mostra no modo prova e em Tendências → Prova. Treinos na rua com ≥ 28 °C em Brasília também contam sozinhos.

## Fase
O campo `fase` da semana aparece na aba Hoje, logo abaixo da data.


## Strain 0–21 e carga (01/12)
Desde 01/12 o app separa: **carga** (a régua abaixo, que soma por dia e por semana) e **Strain** (a carga de um dia ou treino numa escala de 0 a 21, como a do Whoop: até 9 leve, 10–13 moderado, 14–17 alto, 18–21 máximo; dia típico ≈ 8, longão de 3 h ≈ 17). O campo `esforco` do plano continua **na escala de carga** (o app converte para mostrar). Para semanas, fases e `strain` da temporada, use carga.

## Strain na escala nova (05/11) — hoje chamada de carga
O Strain do REC agora usa a mesma régua do **Relative Effort do Strava** (FC média em escala exponencial). Para informar o esforço previsto de uma sessão, use o campo **`esforco`** (o campo antigo `strain`, na escala velha, é ignorado). Referências: rolo leve de 1 h ≈ 10–15, longão de bike de 3 h ≈ 110–120, Hyrox ≈ 40–60, corrida de 40 min em Z2 ≈ 30–40. Ordem do app: histórico do Luca para a mesma modalidade e zona → `esforco` do plano → estimativa pela zona. Vale a pena mandar `esforco` em sessões fora do comum (simulado, prova, Hyrox).

## Relatório do REC para o chat de treino (04/11)
O app publica no mesmo repositório **`relatorio/ultimo.md`** (sempre o mais recente) e **`relatorio/AAAA-MM-DD.md`** (histórico), duas vezes por dia: assim que a noite chega da Garmin e às 20 h. Conteúdo: Prontidão (com as 4 partes), REC e sinais contra a base, sono e dívida, Fitness/Fadiga/Forma, status de treino, alertas, "como me sinto", tabela dos últimos 14 dias (Prontidão, REC, HRV, FC de repouso, sono, Strain, treinos com RPE, diário) e a semana atual planejado × feito.
**Antes de montar ou ajustar treinos, leia `relatorio/ultimo.md`.** O relatório só traz números e fatos; a decisão do treino é do chat de treino.


## Temporada (30/11) — `web/plan/temporada.json`
O mapa das fases da temporada. **Sem prova-alvo obrigatória (30/11):** o Luca decide se e quando quer uma; sem `prova`, o app mostra só as fases, sem contagem. Os treinos continuam em `web/plan/<segunda>.json`, semana a semana; este arquivo só diz em que fase cada semana está. O app mostra em Treino → Temporada (fase atual, linha do tempo, carga feita por semana e uma explicação curta de cada fase) e numa linha no topo de Treino → Semana.

```json
{
  "atualizado": "AAAA-MM-DD",
  "fases": [
    { "tipo": "recuperacao", "nome": "Volta da prova", "inicio": "AAAA-MM-DD", "semanas": 2, "objetivo": "uma frase" },
    { "tipo": "base", "semanas": 6, "objetivo": "uma frase" },
    { "tipo": "construcao", "semanas": 6 }
  ]
}
```
- `prova` (opcional): `{ "nome": "...", "data": "AAAA-MM-DD" }` — conta como prova A. **A contagem só aparece a partir de 30 dias antes** da prova A mais próxima (pedido do Luca, 02/12); antes disso a prova fica só marcada no gráfico.
- `tipo`: `base`, `forca`, `construcao`, `especifico`, `polimento`, `prova`, `recuperacao` ou `transicao` (define a cor e a explicação no app).
- `inicio` só é obrigatório na primeira fase (uma segunda-feira); as outras começam logo depois da anterior. Pode repetir `inicio` para forçar uma data.
- `semanas`: inteiro de 1 a 52. `nome` e `objetivo` são opcionais (o nome padrão é o do tipo).
- `strain` (opcional): `[mín, máx]` do Strain semanal esperado na fase. Sem ele, o app usa a faixa padrão do tipo sobre a semana normal do Luca (mediana das 26 semanas antes da temporada): recuperação 25–55%, transição 30–70%, base 70–100%, força 60–90%, construção 90–120%, específico 90–115%, polimento 50–75%, prova 40–70%.
- O app usa a fase em Treino → Temporada (faixa esperada × feito por semana) e na frase do dia: em recuperação, transição e polimento o título lembra a fase quando o corpo está bem, e uma semana acima da faixa aparece no porquê.
- `fitness` (opcional, por fase): Fitness que se quer ter no fim da fase. O app mostra a carga semanal que leva até lá.
- `provas` (opcional): `[{ "nome": "...", "data": "AAAA-MM-DD", "prioridade": "A" | "B" | "C" }]`, marcadas no gráfico de Fitness. Provas de 2027 (02/12): Ironman 70.3 Goiânia 18/07/2027 (A, prova-alvo do 1º semestre) e Hyrox ~novembro (A, data a confirmar); mantenha as duas ao reescrever o arquivo.
- Mudou o plano? Reescreva o arquivo inteiro; o app relê.


## Mudanças feitas pelo Luca no app (14/12)
O Luca pode **mover, trocar ou pular** treinos planejados direto no app (Treino → Semana). O app edita o próprio arquivo da semana no GitHub, com commits como "Treino movido no app: Bike Z2 de ter 15/12 para qua 16/12 (motivo: sem tempo)", "Trocado no app: …", "Pulado no app: …".
- Treino pulado fica no arquivo com `"pulado": true` (o app mostra riscado e não conta no previsto). Para trazer de volta, o Luca toca em "Voltar".
- Mover para outra semana escreve nos dois arquivos.
- **Decisão do Luca: mantenha as mudanças dele.** Ao reescrever a semana, parta do arquivo atual (já com as mudanças) e ajuste o resto em volta; não desfaça sem perguntar. O relatório traz a lista em "Mudanças que o Luca fez no plano".

## Comentários do Luca (14/12)
O app tem um campo "Comentário para o treinador" em cada treino feito, em cada dia (Treino → Semana) e um recado da semana. Tudo entra no relatório (`relatorio/ultimo.md`), na seção "Comentários do Luca (7 dias)", publicada de novo assim que ele salva.


## Notas, mudanças, plano B e respostas (24/12)
- **`notas`**: até 300 letras, só o foco da semana. **`mudancas`**: o histórico das revisões, a mais nova primeiro. O app mostra as duas separadas.
```json
"notas": "Volta da corrida, 22 km em 4 treinos. Testes de LT1 no sábado e no domingo.",
"mudancas": [ { "data": "2026-12-23", "texto": "Joelho doeu: corrida fora até a dor sumir." } ]
```
- **`planoB`** (opcional, dentro da sessão): a troca pronta quando houver uma condição. O Luca toca em "Trocar" no app; o arquivo muda, o relógio acompanha e dá para voltar. Use no lugar de "se doer, troca por…" na nota.
```json
{ "modalidade": "corrida", "titulo": "Corrida-teste do joelho", "minutos": 20, "zona": "Z1–Z2", "blocos": ["20' FC ≤145"],
  "planoB": { "se": "o joelho doer 3/10 ou mais", "modalidade": "hyrox", "titulo": "Boxe aeróbico", "minutos": 30, "zona": "Z2", "blocos": ["5' solto", "6×3' no saco r1'", "5' solto"] } }
```
- **Respostas**: `web/plan/respostas.json`. A chave vem no relatório, ao lado de cada comentário ("responder: day:2026-12-23"). A resposta aparece no app embaixo do comentário. Até 2 frases; apague as com mais de 30 dias.
```json
{ "day:2026-12-23": { "data": "2026-12-24", "texto": "Visto. Contei o Peito e Tríceps; a corrida volta quando a dor sumir." } }
```
- **`nota` da sessão não cita dia da semana** ("o Upper de quinta"): o Luca move os treinos e a frase fica errada.
