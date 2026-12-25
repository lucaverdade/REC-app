# Guia das métricas do REC

Referência única de **o que cada número significa, como é calculado e como ler**, para conferir se o app está certo e se o Luca está melhorando. Atualizado em 03/11/2026. Código citado entre parênteses.

---

## 1. Princípio
Todo número do app compara o Luca **com ele mesmo**: cada sinal é medido contra a média recente dele (a "base"), não contra uma tabela da população. "Normal" = dentro da variação típica dele.

## 2. Sinais do corpo (manhã)
| Sinal | O que mede | Bom | Ruim | Base usada |
|---|---|---|---|---|
| **HRV** (ms) | Variação entre batimentos no sono; mais alta = sistema nervoso mais relaxado | acima da base | abaixo da base | média de ln(HRV) dos 120 dias anteriores (REC); faixa visual: ±1 desvio em 60 dias |
| **FC de repouso** (bpm) | Batimentos em repouso | igual ou abaixo da base | acima da base (≥ 2 bpm já conta) | mediana dos 120 dias anteriores; faixa visual: ±1 desvio em 60 dias (mín. 1 bpm) |
| **Sono** (h) | Horas dormidas na noite | ≥ necessidade | < necessidade | REC: 7,5 h fixas (spec v1.1). Cartão de sono: necessidade pessoal = média das últimas 90 noites sem os 10% extremos (~7 h 25) |
| **Respiração** (rpm) | Respirações por minuto no sono | igual ou abaixo da base | acima da base | média de 60 dias |
| **Estresse** (Garmin) | Estresse médio do dia anterior | abaixo da base | acima da base | média de 60 dias |

Sinais de alerta clássicos: HRV baixo **junto com** FC alta; respiração e FC acima do normal juntas (padrão de início de doença).

## 3. REC (0–100) — "estou recuperado hoje?"
(`src/rec.ts`, idêntico a `reference/rec_reference.py`)
- Cada sinal vira um **z** (quantos desvios acima/abaixo da base; positivo = melhor), limitado a ±3.
- Pesos: **HRV 2 · sono 1,5 · FC 1 · respiração 0,7 · estresse 0,5**.
- Valor cru = 100 × Φ(média ponderada dos z), idêntico à referência em Python (coluna `raw`).
- **Escala do app desde 25/12** (`src/scale.ts`, coluna `rec`): REC = 100 × Φ(0,4 + k·z), com k = 1 acima do normal e 0,8 abaixo. z = 0 → 66; +1 → ~92; −1 → ~34. Cru → tela: 3 → 13, 20 → 39, 33 → 52, 50 → 66, 59 → 73, 67 → 80, 90 → 95.
  - Motivo: em 33 notas "como me sinto" (18/11–24/12) a ordem dos dias estava boa (Spearman 0,66), mas os 13 dias com nota 7–8 tinham REC médio 53 (1 verde) e os 7 dias com REC ≤ 12 tinham nota média 5,1. Na escala nova: 68 e 7 verdes; nenhum dia com nota ≤ 5 ficou verde.
  - Últimos 12 meses: média 49 → 64; verdes 27% → 48%; vermelhos 27% → 11%. Setembro 71 → 82.
  - O histórico inteiro foi convertido uma vez. A Prontidão usa a mesma conversão. **Não mudam:** peso do estado no Strain do dia, meta de Strain (usam o valor cru, `toRaw`), alerta de doença, leitura do corpo e resposta de 7 dias (usam os z).
  - A base continua em 120 dias: 60, 90, 180 e 365 acompanham as notas do mesmo jeito (0,64 a 0,68). Rever em fevereiro com mais notas.
- Zonas por cor: vermelho 0–33, amarelo 34–66, verde 67–100. Sem HRV ou sem sono → traço.
- **Carga de treino não entra no REC** (nos dados do Luca, sono e rotina mexem mais no HRV que o treino da véspera).
- Modo sombra nas primeiras 6–8 semanas: os portões do plano (HRV ≥ 100, FC ≤ 41) continuam valendo.

## 4. Strain — "quanto o treino custou"
(`worker/index.ts`, STRAIN_SQL; `src/load.ts`)
- **Strain de um treino = Σ minutos em cada zona de FC × peso da zona**: abaixo da Z1 = 0,5; Z1 = 1; Z2 = 2; Z3 = 3; Z4 = 4; Z5 = 5. É o **TRIMP de Edwards** (1993).
- Cresce com duração e intensidade. Como usa a FC, o mesmo treino vale menos quando o condicionamento melhora.
- Zonas por modalidade conforme o Garmin (bike tem zonas próprias desde 03/11, %HRR com FC máx. da bike ~185).
- Por que não a carga do Garmin (EPOC): não crescia com a duração (2 h 50 de bike = 127 vs Hyrox 41 min = 242). Teste com 277 treinos com RPE: **TRIMP 0,82** de correlação com o esforço percebido (RPE × minutos) vs **EPOC 0,52**.
- Limite: qualquer carga por FC subestima intervalos curtos acima do limiar (Hyrox).
- Rótulos do dia (vs o dia médio = Fitness): < 0,5× leve · até 1,25× moderado · até 2× pesado · acima muito pesado.

## 5. Fitness, Fadiga e Forma — "estou evoluindo?"
(`src/load.ts`; modelo de Banister, como TrainingPeaks/Strava)
- **Fitness** = média exponencial do Strain diário com constante de **42 dias**. Mede quanto treino o corpo está acostumado a fazer; anda 1/42 (~2,4%) por dia na direção do Strain do dia. Ler em semanas, não por dia.
- **Fadiga** = mesma conta com **7 dias**. Sobe e desce rápido.
- **Forma** = (Fitness − Fadiga de ontem) ÷ Fitness, em %. É como o Luca acorda, antes do treino do dia.

| Forma | Nome no app | Leitura |
|---|---|---|
| < −30% | Muito cansado | carga muito acima do costume |
| −30% a −10% | Em bloco de treino | fadiga acima do fitness; normal em bloco |
| −10% a +5% | Equilibrado | treinando no ritmo de costume |
| +5% a +20% | Descansado | cansaço saindo; alvo de polimento |
| > +20% | Perdendo forma | carga baixa há tempo |

Faixas de Joe Friel, adaptadas em % pelo intervals.icu. **Ganho real**: o Fitness sobe na carga, mas o corpo só "entrega" quando a Fadiga cai (supercompensação). O modelo não sabe se o corpo absorveu o treino; quem diz isso são os sinais do item 2.

## 6. Strain semanal e faixa — "a carga está subindo no ritmo certo?"
(`strainWeeksPayload`)
- Faixa da semana = **0,8 a 1,3 × média de Strain das 3 semanas anteriores** (Strava usa média de 3 semanas; 0,8–1,3 é a faixa de referência da razão aguda/crônica, Gabbett).
- Abaixo = semana leve (recuperação/polimento) · Dentro = progressão gradual · Acima (até 1,5×) = cresceu rápido · Bem acima (> 1,5×) = salto grande.
- Aviso na aba Hoje: Strain de 7 dias fora de 0,8–1,4 da média semanal de 4 semanas; corrida da semana +15% sobre a média de 4 semanas.

## 7. Sono — base, dívida e meta (revisado 04/11)
(`src/sleep.ts`)
- **Base pela resposta do HRV** (não pelo hábito; antes era a média de 90 noites = 7 h 25): HRV de cada noite contra a base de 60 dias; platô = HRV médio das noites ≥ 7 h 30; base = menor duração t (6 h 30–8 h 30) cujo HRV médio entre t ± 30 min fica a até 1,5 ponto do platô. Últimas 180 noites, refeita no 1º dia de cada mês, limitada a 7 h–8 h 30. Nov/2026: **7 h 45** (abaixo de 7 h o HRV fica ~+1,6% da base; com 7 h ou mais, ~+8,4%).
- Análise de 04/11 (347 noites): abaixo de 7 h o HRV cai; de 7 h a 8 h 30 o ganho é ~1%/h; em semanas de carga alta o HRV rende mais com 8–8,5 h (+8%) do que com 7–7,5 h.
- **Dívida**: 14 dias contra a base, noites recentes pesam mais (meia-vida 7 dias); cochilos contam. Faixas Oura: baixa < 2 h, moderada 2–5 h, alta > 5 h.
- **Meta da noite (muda todo dia)**: base + 30 min se a Forma está em bloco de treino ou muito cansado + até 30 min pela dívida + até 30 min pelo treino do dia − cochilo; acréscimos no máximo +1 h.
- **Deitar até** e **regularidade**: ver 8d.

## 8. "Meu corpo está recuperando?" — a resposta
(`src/verdict.ts`)
- Mesmos z e pesos do REC, média ponderada dos **últimos 7 dias** (meia-vida 3 dias).

| Nota | Resposta |
|---|---|
| ≥ +0,30 | Sim, está recuperando bem |
| −0,20 a +0,30 | Sim, dentro do seu normal |
| −0,50 a −0,20 | Um pouco abaixo do normal |
| −0,90 a −0,50 | Abaixo do normal |
| < −0,90 | Não está recuperando |

- Tendência: últimos 3 dias × 4 anteriores (±0,30 = melhorando/piorando).
- Motivos: até 2 sinais que mais puxaram para baixo (peso × z ≤ −0,4) e o que mais ajudou, com os números.
- Carga × recuperação:

| Forma | Recuperação ok | Recuperação caindo/baixa |
|---|---|---|
| Muito cansado | segurando a carga por enquanto | carga acima do que absorve |
| Em bloco de treino | bloco sendo absorvido | no limite / acima do que absorve |
| Equilibrado | corpo acompanhando | queda vem de fora do treino |
| Descansado / perdendo forma | recuperado | queda vem de fora do treino |

- Respiração + FC acima do normal 2 dias seguidos → "padrão de início de doença", acima de qualquer leitura de carga.
- Recalcula a cada noite nova.

## 8b. Resumo do dia e meta de Strain
(`src/daily.ts`)
- Frase entre os anéis: cruza a cor do REC (verde/amarelo/vermelho) com a Forma (descansado ou equilibrado / em bloco de treino / muito cansado). Ex.: amarelo + bloco = "Treino moderado; o forte fica para quando o REC subir".
- Direção do REC: dias seguidos subindo ou caindo (diferença mínima de 2 pontos).
- **Meta de Strain do dia v2** (`src/target.ts`, 03/11): olha dia, semana e tendência.
  - Base = Fitness de ontem (seu Strain médio diário, 42 dias).
  - × Prontidão de hoje no valor cru (acima de 66: 1,4 · 34–66: 1,0 · até 33: 0,5; na tela os cortes são cerca de 79 e 52) × recuperação dos últimos 7 dias (bem 1,1 · normal 1,0 · um pouco abaixo 0,9 · abaixo 0,8 · não recuperando 0,65).
  - × carga recente: muito cansado 0,75 / descansado 1,15; Fadiga +15% em 3 dias 0,9; razão aguda/crônica > 1,3 → 0,85, < 0,8 → 1,1; ontem ≥ 1,8 × Fitness → 0,85.
  - Limite da semana: teto = 1,3 × média das 3 semanas anteriores; o que sobra (teto − feito de seg. até ontem) ÷ dias restantes × 1,8 limita a meta (mínimo 0,3 × Fitness).
  - O plano do treinador não muda a meta; o app só mostra se a sessão planejada está acima, dentro ou abaixo.
  - Backtest 120 dias (03/11): passar da meta não derrubou o REC do dia seguinte (+2,3 vs −4,6 pontos), coerente com o estudo: carga da véspera mexe pouco no REC. A meta é guia de carga, não previsão do REC.

## 8c. Strain previsto e Forma até a prova
- Strain previsto de uma sessão planejada = minutos × mediana do seu Strain por minuto em treinos da mesma modalidade e mesma zona predominante (onde ficou mais tempo; abaixo da Z1 conta como Z1) nos últimos 120 dias, com 3+ treinos. Sem isso: o `strain` do plano; sem ele, minutos × peso da zona. Ex. 03/11: bike leve 60 min "Z1" → 38 (plano dizia 60; feito 31).
  - **24/12:** a mediana passou a ser ponderada: sessões de duração parecida e mais recentes pesam mais (`src/planload.ts`). No histórico de 2026 o erro médio caiu de 2,02 para 1,63 na bike e de 1,16 para 1,05 na natação; corrida e Hyrox iguais. Boxe planejado se compara com boxe (a partir de 3 sessões); caminhada usa a FC escrita no treino.
  - **24/12:** planejado × feito casa pelo par mais parecido (exercícios marcados, modalidade, duração), em `src/match.ts`. Academia com 60% ou mais dos exercícios marcados conta como feita, mesmo sem atividade no relógio.
- Forma até a prova: o mesmo modelo de Fitness (42 dias) e Fadiga (7 dias) continua dia a dia com o Strain previsto do plano publicado (dia sem sessão = descanso), até onde há plano. Alvo no dia da prova: Descansado (+5% a +20%).

## 8d. Leituras novas (03/11)
- **Tendência do HRV** (`src/hrvtrend.ts`, HRV4Training): média de 7 noites do ln(HRV) × faixa normal (média dos 60 dias anteriores ± 0,5 DP); CV de 7 dias × CV típico (mediana de 60 dias). Acima → adaptando bem; dentro → estável; abaixo + CV subindo (> 1,25× o típico ou 7 dias antes) → risco de má adaptação; abaixo sem CV subindo → fadiga acumulada.
- **Alerta de doença** (`src/illness.ts`): dia suspeito = 2+ sinais com z ≤ −1 entre respiração, FC de repouso, HRV e estresse, incluindo respiração ou FC. Alerta com 2 dias seguidos suspeitos, ou 1 dia + "Doente" marcado no diário.
- **Intensidade 80/20**: leve = abaixo da Z1 + Z1 + Z2; média = Z3; alta = Z4 + Z5 (academia fora).
- **Diário de hábitos e impacto** (`src/habits.ts`): REC da manhã seguinte com × sem cada marcação, desde o primeiro uso; precisa de 5 dias de cada lado. Horário irregular = deitar ou acordar > 60 min da mediana das 14 noites anteriores.
- **Deitar até** (`src/sleep.ts`): acordar típico (mediana, mesmo tipo de dia) − meta da noite − tempo acordado na cama (mediana) − 15 min. **Regularidade** = 100 − 1,2 × média dos desvios de deitar e acordar (min).
  - **24/12:** a nota de regularidade agora é o Sleep Regularity Index (Phillips 2017): chance de estar no mesmo estado, dormindo ou acordado, no mesmo minuto de dois dias seguidos, em 14 noites (100 = idêntico, 0 = ao acaso). A fórmula anterior, por desvio-padrão, foi abandonada: uma noite fora do lugar zerava a nota.

## 8.0 Qual leitura responde o quê (coerência, 04/11)
| Pergunta | Resposta principal | Sinais de apoio (explicam, não competem) | Janela |
|---|---|---|---|
| Como acordei hoje? | **REC** | contribuintes do REC, frase do dia | 1 noite |
| Meu corpo está recuperando? | **Resposta de recuperação** (verdict) | tendência do HRV, estresse acumulado | 7 dias (apoio: 7 noites; 31 dias) |
| Estou treinando no ritmo certo? | **Status de treino** | Forma, Fitness, carga da semana, foco da carga | 4 semanas |
| Quanto treinar hoje? | **Meta de Strain** | REC, recuperação, semana | hoje |
| Como estou para a prova? | **Forma prevista no dia da prova** | previsões, calor | até 29/11 |
- Regra de coerência: o status só diz "corpo cansado" (Carga sem resposta, Sobrecarga, Recuperando por fadiga) quando **duas** leituras independentes concordam: tendência do HRV em fadiga/risco **e** recuperação dos 7 dias abaixo do normal. As respostas das abas citam os sinais de apoio ("Por quê: …").

## 8f. Leituras inspiradas em Garmin, Oura, Whoop e Strava (04/11) — `src/insights.ts`
- **Status de treino** (Garmin Training Status): Sobrecarga se razão aguda/crônica > 1,5 ou (Forma < −30% e HRV em fadiga/risco); Pico se Forma ≥ +5% e Fitness em 4 semanas ≥ −5%; Carga sem resposta se Fitness 4 sem ≥ +5% e HRV em fadiga/risco; Produtivo se Fitness 4 sem ≥ +5%; Recuperando se razão < 0,8; Perdendo forma se Fitness 4 sem ≤ −5%; senão Mantendo.
- **Foco da carga** (Garmin Load Focus): Strain de 4 semanas dividido em aeróbico leve (abaixo da Z1 × 0,5 + Z1 + Z2 × 2), aeróbico forte (Z3 × 3 + Z4 × 4) e anaeróbico (Z5 × 5). Referência: 55–75%, 20–40%, 3–12%.
- **Estresse acumulado** (Oura Cumulative Stress): 31 dias. Média dos z do REC (HRV 2, sono 1,5, estresse 1,5, FC 1; só o lado ruim) + aumento de noites irregulares contra os 90 dias anteriores (0,5) + dias com Fadiga acima do Fitness (0,5). < 0,15 baixo, < 0,4 moderado, senão alto.
- **Destaques do treino** (Strava): maior Strain da modalidade em 6 semanas; mais longo desde…; FC média ≥ 5 bpm diferente dos treinos do mesmo tipo (rua × indoor) e duração parecida (±25%) em 90 dias. Sem comparar ritmo (vento, subida, calor).
- **Aviso da véspera** (Whoop): a partir das 17 h, sessões de amanhã (plano) e a meta de sono/horário de deitar.
- **Idade fitness e VO2máx**: valores da Garmin (`/fitnessage-service/fitnessage/v2/{data}`, mensal; `vO2MaxValue` das atividades).

## 8j. Strain 0–21 (01/12) — `src/strain21.ts`, `web/ui.js`
O Luca não sabia ler o Strain do dia: a escala era aberta (dia típico ~33, longão ~120, 70.3 ~530). Agora são duas coisas com nome próprio:
- **Carga**: a conta da 8h (régua do Relative Effort). Soma por dia e por semana; alimenta Fitness/Fadiga/Forma, faixas semanais, carga esperada da temporada, Prontidão e meta (cálculo).
- **Strain**: a carga de um dia ou de um treino numa escala de 0 a 21, como a do Whoop. **Strain = 21 × (1 − e^(−carga/64,6))**. Não soma (para semana, carga).
Calibrado no histórico (dez/25–nov/26, 227 dias com treino): mediana 33 → 8,4; p75 51 → 11; p90 71 → 14; p99 137 → 18,5; longão de 3 h (~120) → 17; 70.3 (~530) → 21. Faixas: até 9 leve, 10–13 moderado, 14–17 alto, 18–21 máximo (top ~10% dos dias a partir de 14).
Onde aparece: anel e tile do Hoje, detalhe do Strain (meta também em 0–21), cada treino, sessões planejadas (previsto), cartão de compartilhar, widget, frase do dia e relatório do treinador (com a carga entre parênteses). Semana, mês, temporada e progresso mostram **carga**.

**Strain do dia (01/12, pedido do Luca):** além dos treinos, soma o movimento fora deles (kcal ativas da Garmin − kcal ativas dos treinos, × 0,025 de carga por kcal: 500 kcal de rotina ≈ Strain 3,7) e pesa pelo estado da manhã: × (1 + 0,5 × (50 − Prontidão crua)/50), entre 0,8 e 1,5 (na tela: 44 → ×1,25; 66 → ×1; 82 ou mais → ×0,8). A meta do dia é mostrada na mesma régua (meta + movimento típico de 14 dias, × o mesmo fator). O Strain de cada treino e a carga (Fitness/Fadiga, semana) continuam só com o treino.

## 8k. Leitura do corpo v2 (01/12) — `src/bodyread.ts`
Três partes, só com dados (sem rótulo como "prova"):
1. **Estado**: Recuperado (HRV z ≥ 0,7), Corpo no normal, Cansaço de treino, Carga acumulada, Noite ruim, Estresse fora do treino, Possível doença, Sinais abaixo do normal (sem causa). "Fora do normal" = HRV ou FC z ≤ −0,7, ou respiração ≤ −1.
2. **Por quê** (causas pontuadas, as 2 mais fortes, com número): dia muito pesado nos últimos 7 dias (carga ≥ 2,5× o dia típico de treino = mediana de 120 dias; "o dia mais pesado do ano / dos últimos 3 meses" quando for), treino forte ontem (≥ 1,4×), semana acima do normal (razão 7 d/28 d ≥ 1,25, ou HRV de 7 noites caindo; fica fora se um dia extremo já explica a semana), noite > 1 h abaixo da base ou dívida ≥ 5 h, registro de ontem (álcool, saída, estresse ou estresse z ≤ −1, viagem, calor, jantar, "Doente"). Possível doença: padrão de doença sem carga forte que explique, ou "Doente".
3. **O que esperar**: treino forte 1–2 noites; dia muito pesado até 3–4 dias (data "volta até …"); os dois juntos 2–3 dias; semana pesada: até uma semana mais leve; álcool/jantar/calor: só a noite. Se os sinais já estavam fora antes da carga, ou passam do tempo esperado, vira alerta ("Fora do normal há dias." / "Recuperação mais lenta que o normal.").
Na tela inicial: fora do normal → título = estado + a primeira frase; normal → a frase entra junto da frase do dia. Completo em Recuperação.

## 8l. Análises de treino (01/12) — `src/heat.ts`, `src/fuel.ts`, `web/fitmetrics.js`, `/api/run-analysis`
- **Pace corrigido pelo calor**: temperatura e ponto de orvalho médios nas horas do treino (Open-Meteo; local do início pelo GPS do arquivo, senão Brasília). Soma em °F → piora (Hadley/Runalyze): ≤100 = 0; 110 = 0,5%; 120 = 1%; 130 = 2%; 140 = 3%; 150 = 4,5%; 160 = 6%; 170 = 8%; 180 = 10% (interpolado). Pace corrigido = pace ÷ (1 + piora).
- **Corrida depois da bike**: corrida que começa até 20 min depois do fim de uma bike. Eficiência = velocidade (pace corrigido pelo calor quando há) ÷ FC média, contra a mediana das corridas descansadas na rua dos 180 dias anteriores com FC média ±6 bpm e duração parecida (0,7–1,4×); sem 3 parecidas, não mostra. Negativo = custo da bike. (Corrigido em 01/12: antes a duração não entrava e a meia do 70.3 foi comparada com corridas curtas e fortes.)
- **Durabilidade** (treinos ≥ 90 min, corrida e bike): velocidade ÷ FC dos minutos 10–60 contra o resto; perda de eficiência em %. Até 5% = boa base aeróbica (referência do TrainingPeaks). Bike na rua sofre com vento e subida.
- **Recuperação da FC**: queda da FC em 60 s depois de parar um esforço ≥ 85% da FC máx. do treino (parada de ≥ 55 s gravada); mediana das paradas do treino. Com pausa automática a parada não é gravada.
- **Teste de limiar** (Friel): melhor bloco de 30 min do arquivo; FC de limiar = média dos últimos 20 min; pace/velocidade do bloco. Zonas Friel por % da FC de limiar (corrida: <85, 85–89, 90–94, 95–99, 100+; bike: <81, 81–89, 90–93, 94–99, 100+) e, na corrida, por % do pace de limiar (>129%, 114–129, 106–113, 99–105, <99). Salvo no REC; as zonas do relógio o Luca troca no Garmin.
- **Carbo do treino** (só quando o Luca pedir: fechado na tela do treino e na Nutrição): sessão planejada ≥ 75 min: 45 g/h (até 2 h leve), 60 g/h (2–3 h, Z3+ ou chave), 75 g/h (> 3 h). Garrafas = horas arredondadas × gramas da garrafa; géis = o resto ÷ gramas do gel (unidades editáveis em Nutrição). Depois do treino: cumpri / menos / não comi.
- O arquivo do relógio é lido no navegador: 3 treinos por abertura do app, na hora ao abrir um treino, ou "Analisar agora" na Evolução.

## 8h. Strain v3 (05/11) — na régua do Strava (desde 01/12 chamado de carga)
O Luca comparou com o Relative Effort do Strava: no Strain v1/v2 (minutos × zona do Garmin, Z1 = 1 … Z5 = 5) a bike leve de 05/11 deu o mesmo que um Hyrox pesado (115 × 114; Strava 13 × 57). Causas: peso linear dava muito valor à duração em zona baixa, e as zonas por modalidade do Garmin (bike e natação mudaram em 03/11) empurravam a bike para cima.
**Conta nova:** reserva = (FC média − 35) / (194 − 35); Strain = 0,0223 × minutos × reserva × e^(5,75 × reserva). Uma régua só para todos os esportes, sem depender das zonas.
**Ajuste:** 160 treinos de jun–nov/2026 com Relative Effort do Strava (bike 48, academia 31, corrida 28, Hyrox 26, natação 24): correlação 0,98, erro médio 6 pontos. Conta antiga contra o Strava: correlação 0,40. Exemplos: bike 2 h 50 FC 141 → 117 (Strava 113); Hyrox 41 min FC 150 → 43 (53); corrida 41 min FC 147 → 37 (35); rolo 30 min FC 104 → 4 (4).
**Efeitos:** todo o histórico foi recalculado (coluna `trimp`); Fitness/Fadiga/Forma, faixas semanais, meta do dia, Prontidão e previsões usam a escala nova (números ~4–5× menores). Sem FC média, cai para a conta antiga × 0,2. As zonas continuam valendo só para "Zonas de treino" e distribuição de intensidade.

## 8g. Prontidão (04/11) — `src/readiness.ts`
"Quão pronto acordei para hoje." Anel grande do Hoje; REC e Forma ficam como números menores embaixo. Fixa desde a manhã (usa dados até ontem; o treino de hoje entra na de amanhã). O REC não muda.

| Parte | Peso | Como vira nota (z: + ajuda, − pesa) |
|---|---|---|
| Corpo | 55% | z do próprio REC (Φ⁻¹(REC/100)) |
| Carga de 7 dias | 20% | Strain de 7 dias ÷ sua média semanal de 28 dias, contra a distribuição dessa razão nos seus últimos 180 dias |
| Treino de ontem | 10% | Strain de ontem contra os seus dias de treino dos últimos 120 dias; descanso = +0,5 |
| Sono acumulado | 15% | dívida de 14 dias contra a sua dívida típica dos últimos 120 dias |

Prontidão = 100 × Φ(1,3 × z médio ponderado), depois convertida para a escala de 25/12 (`src/scale.ts`). O 1,3 devolve a dispersão do REC (média de partes pouco correlacionadas encolhe a escala). Tetos (08/12): **nunca acima do REC** — carga, treino de ontem e dívida de sono só puxam para baixo (backtest out/25–nov/26: o bônus de semana leve piorava a previsão do REC do dia seguinte; carga, ontem e sono não acrescentavam nada ao REC; depois de treino forte, sono e FC de repouso não pioraram e o HRV subiu em 2–3 dias). Ontem ≥ 2 DP acima do seu treino típico → no máximo 74 (60 antes da escala de 25/12). Doença: sem trava própria desde 11/12 (pedido do Luca: ver o corpo evoluindo); a Prontidão segue o REC, e a meta de Strain some enquanto estiver doente. Sem REC → traço.

Backtest 03/11/2025–03/11/2026 (354 dias, escala antiga): REC média 50, DP 24; Prontidão média 48, DP 22; correlação 0,88. Maiores quedas em relação ao REC: dias depois de treinos de Strain 230–300 (ex.: 12/02 REC 63 → 31).
Inspiração: Whoop (Recovery separado do Strain), Oura Readiness (atividade de ontem, balanço de 2 semanas, sono de 2 semanas), Garmin Training Readiness (carga aguda, tempo de recuperação, sono de 3 noites). Pesos são ponto de partida; recalibrar depois da prova com "Como me sinto".

## 8i. Frase do dia (05/11, v3) — `src/headline.ts`
Título curto: faixa da Prontidão (0–20, 21–40, 41–60, 61–80, 81–100) × situação do dia (treino-chave, treino, folga no plano, sem plano), com 2–3 versões por caso; a versão sai de um hash da data (o mesmo dia mostra sempre a mesma frase). Embaixo, uma linha sem números com o que mais puxou (ex.: "Treino forte ontem e semana pesada.") e a meta de Strain (fora em dia de folga). Prioridade: dia de prova, véspera, alerta de doença.

## 9. Previsões de prova (corrida)
(`src/predict.ts`)
- Regras do Strava: só corridas ao ar livre, janela de 24 semanas, mínimo 10 corridas, recentes pesam mais, percurso plano.
- Motor: VO2máx de cada corrida pelo pace e pela % da FC de reserva (Daniels/Swain), média ponderada da metade melhor (meia-vida 6 semanas), tempo pela curva de Daniels. Calibração opcional com os números do Strava.

## 10. Como conferir se está certo
- **REC**: `npm test` compara o TS com o Python em todos os dias (tolerância 1e-9).
- **Strain**: correlação com RPE × minutos (refazer a cada temporada; esperado ≥ 0,75).
- **Forma**: antes de provas boas, a Forma deveria estar em "Descansado"; antes de provas ruins, abaixo de −10%.
- **Resposta de recuperação**: com 40–60 notas "como me sinto", comparar o nível da resposta com a nota média da semana; ajustar limites se discordarem.
- **Previsões**: comparar com o tempo real de cada prova.

## 11. Fontes
TrainingPeaks (glossário de métricas; TSS × hrTSS) · Strava (Fitness & Freshness; Relative Effort; Performance Predictions) · Garmin (Acute Load) · Whoop (Strain; Sleep need) · Oura (Sleep debt; design) · intervals.icu (Form %, HRSS) · Edwards (1993, TRIMP por zonas) · Banister (modelo impulso-resposta) · Gabbett (razão aguda/crônica) · Daniels & Gilbert (VO2 e tempo de prova).

## 8m. Avisos de doença e HRV (09/12, a partir do guia de estudo de HRV do Luca)
- **Dois níveis.** (1) **Aviso cedo** — numa noite, 2 de 3 entre HRV, FC de repouso e respiração em z ≤ −1,5, sem treino de ontem ≥ 2× o típico nem álcool/saída marcados ontem. Só avisa (sem intensidade hoje); não mexe na Prontidão. Reforço: sono ≥ 1 h acima da base. (2) **Possível doença** — regra de antes (2 dias seguidos com 2+ sinais em z ≤ −1, um deles FC ou respiração; ou 1 dia + "Doente"): Prontidão no vermelho.
- **Calibração nos dados do Luca (out/25–nov/26):** o índice do TCC (z_FC − z_RMSSD > 1) disparava em 24–33% dos dias (atleta oscila muito com treino) — descartado. Aviso cedo: ~0,8 por mês. Influenza de jul/26 (doente em 09/07, confirmado pelo Luca): aviso cedo em 08/07, um dia antes; alerta de doença em 09/07; a respiração foi o primeiro sinal (18,9 rpm, base ~15,5). Doença de dez/26: alerta no domingo 06/12, noite em que começou. Ganho real nos dados dele: ~1 dia, não os 3–8 dias dos estudos; recalibrar com mais episódios marcados com "Estou doente".
- **HRV alto demais:** HRV z ≥ +1,5 e FC de repouso z ≥ +1 com "como me sinto" ≤ 4 (hoje ou ontem) → aviso de possível saturação vagal (Bellenger 2016), não é dia para carga.
- **Frases:** a partir de 6 dias fora do normal, sugere médico se não voltar com descanso ou se houver febre, falta de ar ou dor no peito; intensidade só depois de HRV e FC de repouso voltarem ao normal por 2 dias.
- Já existia e segue: média de 7 noites do lnRMSSD contra a faixa ±0,5 DP de 60 dias e CV de 7 dias (Plews), no cartão de HRV e no relatório do treinador.
- **Como o corpo do Luca reagiu (para ler os próximos casos):**
  - *Influenza, jul/26 (doente 09/07; febre e dor no corpo):* a respiração foi o primeiro sinal (08/07: 18,9 rpm, base ~15,5) junto com o HRV desabando (45 ms); a FC de repouso subiu devagar (40 → 45 em 3 dias) e **ficou alta ~1 semana depois** de o HRV voltar (45 até 15/07, 43 até 20/07). A volta da FC de repouso é o sinal mais lento.
  - *Resfriado leve, dez/26 (começou dom 06/12 à noite; garganta coçando, sem febre):* sinal misturado — 9 dias depois do 70.3 (29/11), noites ruins, vinho na sexta 04/12 (sábado: HRV 69, FC 49, sono 4h21). Nos dias doentes: HRV ~15% abaixo (86–93, base 108), FC de repouso +3 a +6, **respiração normal** (13,0, base 14,6), sono mais longo (10 h na segunda). Doença leve pode não subir a respiração; com prova, álcool e sono ruim juntos, a causa fica ambígua — por isso marcar o contexto (álcool, "Doente") é o que separa.
  - *Leitura:* a intensidade dos sinais acompanhou a da doença — doença com febre mexe em respiração, HRV e FC de repouso fortemente; resfriado leve mexe pouco em HRV/FC e nada na respiração. Nível 1 (aviso cedo) tende a pegar a primeira; a segunda pode só aparecer como "Possível doença" depois de 2 dias, ou como cansaço.

- **Sono no REC em dia doente (11/12):** com "Doente" marcado ou padrão de doença nos sinais, dormir acima da base não dá crédito (z do sono = 0); dormir menos continua contando contra. Motivo: sono longo é sinal comum de doença. Efeito em 6–11/12: seg 43→28, qui 49→34. Fora disso o REC segue o rec_reference.py.
