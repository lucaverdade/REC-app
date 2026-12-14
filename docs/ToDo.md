# REC — ToDo (futuro)

Lista viva do que o Luca pediu para depois.

**Feitos em 03/11**: previsões de prova, modo prova, sono. **Próximos**: aba Nutrição; Strava (descrições); recalcular zonas por esporte no histórico (opcional).

**Confirmado (03/11)**: a API entrega todos os campos (14 de 14 no teste de conexão).

## Métricas
- [x] **Análises de treino (01/12)**: pace corrigido pelo calor, corrida depois da bike, durabilidade, recuperação da FC, teste de limiar → zonas e carbo do treino. Ver Guia 8l. Na tela do treino (Análise) e em Treino → Evolução → Capacidade.
- [x] **Leitura do corpo (01/12)**: frases com o provável motivo dos sinais (prova/treino muito grande, doença, álcool, sono, vários dias seguidos). "O que mexe no meu REC" saiu do Corpo (pedido do Luca); as marcações seguem para a leitura e os Experimentos.
- [x] **Strain 0–21 (01/12)**: dia e treino numa escala com teto calibrada no histórico; semana/mês/temporada/progresso viram "carga". Ver Guia 8j.
- [ ] ~~Strain no padrão hrTSS~~ — **não adotado** (03/11): o Strain fica no TRIMP de Edwards (zonas × 1…5). Reavaliar só se houver potência na bike ou limiar de FC confiável. Ver `Estudo_Carga_Treino.md`, seção 7.
- [x] **Tempo em zonas** (03/11): seção em Tendências e barra em cada treino (Hoje e Treino).
- [x] **Previsões de prova (corrida)** (03/11): regras do Strava (ao ar livre, 24 semanas, recentes pesam mais), motor aberto (VO2máx por pace + FC), tendência 1/3/6 meses, calibração opcional com os números do Strava. **Pendente: o Luca digitar as previsões atuais do Strava** (Tendências → Previsões → Ajustar).
- [x] Sono (03/11, revisado): necessidade pessoal (média de 90 noites sem extremos, como a Oura), dívida de 14 dias com noites recentes pesando mais e faixas da Oura, meta da noite estilo Whoop (necessidade + dívida + treino − cochilo). O REC segue com 7,5 h fixas (spec v1.1); alinhar na calibração.
- [x] Regularidade do sono (03/11): horário médio de deitar/acordar e variação em 14 noites. **Pendente: Garmin → Buscar 90 dias** para preencher os horários.
- [ ] ~~Indicadores de forma~~ — descartado (03/11): pace e velocidade dependem de elevação, calor, vento e indoor × outdoor. A previsão de prova já mede adaptação na corrida.

- [x] **Zonas de FC por modalidade** (03/11): o Luca criou zonas de ciclismo no Garmin (%HRR; usar FC máx. da bike, ~185–186). Treinos novos já chegam com o tempo em zonas certo.
- [x] **Zonas do histórico recalculadas** (04/11): Garmin → Zonas do histórico → Recalcular. Lê o FIT de cada treino (bike, corrida, natação, Hyrox; último ano, até 02/11) no navegador e refaz o tempo em zona com as zonas atuais por modalidade (`/biometric-service/heartRateZones`). Guarda as zonas originais (`z_orig`) para desfazer; buscas novas na Garmin não sobrescrevem as recalculadas. **Pendente: o Luca rodar e conferir.**

- [x] Strain semanal com faixa (03/11), estilo Relative Effort do Strava: faixa = 0,8–1,3 × média das 3 semanas anteriores; 16 semanas em Tendências.

- [x] **Strain previsto pelo histórico** (03/11): minutos × Strain/min típico em treinos parecidos (modalidade + zona predominante, 120 dias); vence o `strain` do plano. Ainda conferir a partir de 04/11 com as zonas novas. Pedido original: **Conferir Strain previsto × feito a partir de 04/11** (zonas de ciclismo e natação atualizadas no Garmin em 03/11). Se continuar desproporcional: (a) chat de treino informar `strain` em toda sessão usando as zonas do Garmin; (b) app estimar o previsto pelo histórico (Strain/min médio de sessões da mesma modalidade e zona) quando o plano não trouxer `strain`. Caso de 03/11: rolo planejado "Z1" 60 min → previsto 60 (60 × 1); feito 31 (58,6 min abaixo da Z1 a 0,5/min, zonas antigas, FC média 107).

- [x] **Meta de Strain do dia v2** (03/11, `src/target.ts`; ver Guia 8b). Itens (c) e (d) entraram como "ontem pesado" e comparação com o plano. Pedido original: Hoje: Fitness (carga de 42 dias) × fator do REC (que já usa bases de 60–120 dias) × ajuste da Forma. Melhorar com: (a) quanto ainda cabe na **faixa semanal** (0,8–1,3 × média de 3 semanas) dividido pelos dias que faltam; (b) razão aguda/crônica e tendência da Fadiga; (c) dias desde o último dia pesado; (d) Strain previsto da sessão do plano; (e) a resposta de recuperação de 7 dias, não só o REC do dia. Validar contra o histórico: dias em que o Strain passou da meta deveriam ser seguidos de REC mais baixo.

- [ ] **Leitura do corpo usa o que aconteceu na noite (pedido 05/12, o Luca vai detalhar)**: ex. "HRV muito ruim hoje, mas bebi vinho e dormi pouco" → a frase da manhã explica pela noite. Já existe: álcool/saída/jantar/calor/viagem/estresse marcados **ontem** e noite curta entram no porquê. Falta: (1) marcar de manhã o que foi na noite anterior e a frase recalcular na hora (hoje álcool marcado de manhã cai no dia de hoje e não explica nada); (2) usar as marcações de "Noite passada" (acordei várias vezes, quarto quente, dormi tarde, dor) no porquê; (3) frase curta quando a causa é clara ("HRV baixo: vinho e 4h21 de sono; costuma voltar em 1 noite"). Esperar a explicação do Luca antes de fazer.

- [x] **Doença como episódio (08/12)**: "Estou doente" no Registro do dia abre o episódio; cada dia ganha "Doente" até "Melhorei". Aparece no relatório do treinador (linha **Doença** no topo), na leitura do corpo, fica fora dos Experimentos e aparece como faixa clara nos gráficos de Corpo → Recuperação, com a lista dos episódios do período.

- [x] **Prontidão com doença (08/12; trava de 33 retirada em 11/12 — segue o REC; meta de Strain escondida quando doente)**: "Doente" marcado **ou** padrão de doença nos sinais (o mesmo alerta da leitura do corpo, hoje e ontem) → Prontidão no máximo min(REC, 33), com aviso. Sem desconto por marcação da noite (pedido do Luca: a qualidade do sono tem que vir do cálculo, não de marcar). O REC não mudou.
- [x] **Prontidão nunca acima do REC (08/12, aprovado)**: carga, ontem e dívida de sono só descem; testes com 362 dias no Guia (8g).
- [x] **Topo do Hoje (08/12)**: anéis menores de REC, Strain e Sono abaixo da Prontidão + FC de repouso, HRV e respiração contra a base (substitui os três quadrados).

- [x] **Avisos de doença em dois níveis (09/12)**: aviso cedo (2 de 3 sinais ≤ −1,5 numa noite) + possível doença; HRV alto demais com cansaço; frase de médico e de volta à intensidade. Detalhes e calibração no Guia (8m). Próximo: recalibrar quando houver mais episódios marcados.

- [x] **Nutrição (10/12)**: treino planejado só entra no gasto depois de feito (antes: aviso "~X kcal quando for feito"). Macros: proteína 2,0 g/kg (2,2 no déficit), gordura 0,9 g/kg, carbo = resto, mostrado em g/kg com o tipo do dia; proteína em 4 doses, uma depois da academia; aviso se carbo < 3 g/kg. Fase de base: manter o peso e academia pesada (ganho de massa).

- [x] **Mover, trocar e pular treinos (14/12)**: Treino → Semana; segurar e arrastar até um dia da faixa, ou Mover/Pular; Desfazer. Edita o arquivo da semana no GitHub (cópia em D1 por 15 min até publicar), relógio acompanha, relatório lista as mudanças; aviso se ficar dois treinos fortes no mesmo dia ou em dias seguidos. Sem edição de conteúdo (decisão do Luca).

## Abas e telas
- [x] **Visual 17/11 (1–8)**: faixa dos 7 dias no topo do Hoje (toque troca o dia); anel fino das 4 partes em volta do principal; minigráfico de 7 dias em Sono/Strain/Recuperação; fonte Manrope nos números (auto-hospedada, números de largura fixa); brilho de fundo pela hora; "Seu dia" em faixa de 24 h (sono e treinos · estresse por cor · FC); telas vazias com desenho; ícones novos com significado próprio (estresse, hábitos, ano, nota, HRV, volume).
- [x] **Análise 17/11 aplicada**: Hoje não busca de novo quando a Garmin não trouxe nada; leituras que saem juntas viram uma chamada (`/api/batch`); cartões de Corpo/Evolução carregam ao chegar perto da tela; taper resumido (hoje, atrasados e 2 próximos); sem "Ainda sem dados" contradizendo o anel; explicações num ⓘ por cartão; Strain semanal em barras; HRV/FC só com a base; nota do dia sem pontos; cinza e textos pequenos mais legíveis; um padrão de filtro; Evolução em três blocos com atalho; Volume vira resumo + Progresso; Registro abre o grupo da hora; treinos feitos sobem no Hoje; a aba vira "Provas" depois de 29/11. Compactar CSS/JS não feito: a Cloudflare já comprime; a limpeza automática do CSS só tirava 11% com risco de quebrar telas.
- [x] Visual fino nas outras telas (05/11): anel herói em Recuperação, Strain, Sono, Semana e Prova; anelzinhos por dia na Semana; linhas com degradê e eixos só nas pontas em Corpo; pílula de período; cartões sem borda; Ajustes agrupado estilo iOS.
- [x] Frase do dia v2 (05/11): título por Prontidão × situação, variações por data, até 3 porquês.
- [x] Anel principal sem nome (05/11): degradê, brilho, animação; tile Corpo → Recuperação.
- [x] Strain previsto × feito por sessão e na semana (03/11), estilo TSS planejado × realizado do TrainingPeaks.
- [x] Aba Treino (03/11): semana seg–dom, planejado × executado, REC do dia seguinte. Plano em `web/plan/<segunda>.json` (ver `Formato_Plano.md`). Falta: o chat de treino começar a publicar.
- [ ] Aba Nutrição: registro em dois toques (carbo total, barriga).
- [x] Modo prova (03/11): contagem, checklist escrito pelo Luca e salvo no servidor, carbo e plano de prova vindos de `web/plan/prova.json` (chat de treino). Aparece sozinho a partir de 23/11; prévia pelo rodapé da aba Hoje.
- [x] Avisos de carga (03/11) na aba Hoje: razão aguda/crônica fora de 0,8–1,4; corrida da semana +15% sobre a média de 4 semanas.

- [x] **Aviso de sincronização** (03/11): no topo da aba Hoje quando a última busca falhou, a noite não chegou até 11:00 ou a busca automática parou há mais de 90 min.
- [x] **Forma até a prova** (03/11): no Modo prova, Forma real de 14 dias + projetada com o Strain previsto do plano publicado; mostra a Forma prevista em 29/11 quando o plano das últimas semanas existir.

- [x] **Fase 1 das ideias** (03/11): diário de hábitos, "O que mexe no meu REC" (com horário irregular automático), deitar até, nota de regularidade, clima de Aracaju. Fase 2 feita em 03/11 (tendência do HRV, alerta de doença, 80/20, relatório da manhã, resumo da semana). Fase 3 (desacoplamento e eficiência) feita e **removida** em 03/11: métrica volátil demais fora de treino controlado.

- [x] **Tendências em 3 abas** (04/11): Carga, Corpo e Prova; resposta de uma frase no topo; blocos fechados que abrem ao tocar (carregam ao abrir); última aba lembrada.
- [x] **Cartão do treino para compartilhar** (04/11): toque no treino na aba Hoje → story 9:16 (Strain, duração, distância, ritmo, calorias ativas, FC, zonas, REC e Forma). Campos novos da Garmin: nome, calorias (ativas = total − basal), subida, velocidade, potência, cadência, TE anaeróbico.
- [x] Cartão de compartilhar v2 (04/11): "Salvar imagem" (PNG 1080×1920 em canvas; no iPhone abre a folha de compartilhar) e escolha de até 6 números + blocos, guardada no aparelho.
- [x] **Strain do dia sem %** (04/11): anel mostra o número; meta = tracinho; excesso em outra cor.

- [x] **F1 fase do plano** (04/11) na aba Hoje.
- [x] **F3 aclimatação ao calor** (04/11): sessões do plano marcadas como calor + rua ≥ 28 °C em Brasília (Open-Meteo), últimos 14 dias; modo prova e Tendências → Prova.
- [x] **H SpO2** (04/11): mostrado e retirado no mesmo dia (não entra no REC). O app só guarda o valor da Garmin, sem tela.
- [x] **Body Battery × REC** (30/11): Ajustes → O REC acerta? → Body Battery × REC (90 dias: relação, mesma faixa, dias que discordam, as duas linhas). Antes: **Validar Body Battery × REC (por volta de 25/11)**: o app guarda Body Battery ao acordar e máximo do dia desde 04/11, sem mostrar. Cruzar com o REC (correlação e dias em que discordam) e reportar ao Luca.

- [x] **I1–I6** (04/11): status de treino, foco da carga, destaques do treino, aviso da véspera, estresse acumulado (31 dias), idade fitness e VO2máx da Garmin. Ver Guia 8f. Idade fitness: confirmar se a Garmin entrega para a chave pessoal.

- [x] **Velocidade** (04/11): respostas GET guardadas no D1 por versão dos dados (`api_cache`); qualquer escrita invalida; a rotina aquece Hoje e Tendências depois de buscar dados. Aba Hoje: ~140 ms → ~15 ms no teste local.
- [x] **Coerência das leituras** (04/11): status de treino só diz "corpo cansado" com duas confirmações (HRV + recuperação de 7 dias); respostas das abas citam os sinais de apoio; tabela "qual leitura responde o quê" no Guia (8.0).
- [x] **Completar treinos (12 meses)** (04/11): Garmin → Completar treinos troca as linhas do CSV pelas da API (sem duplicar), em janelas de 31 dias. **Pendente: o Luca rodar (antes de recalcular zonas).**
- **Decidido 30/11:** as marcações do registro (noite, dia, recuperação) **não entram no cálculo do REC** — variável demais. Seguem só como correlação em Corpo → O que mexe no meu REC.
- [x] **Recalibração da Prontidão (30/11)**: Ajustes → O REC acerta? → Recalibrar a Prontidão. Grade de pesos (corpo ≥ 40%) contra "como me sinto", conferida em metades; só libera "Aplicar" com 40+ notas e ganho que se repete. REC segue com os pesos da especificação.
- [ ] **Calibrar e testar sempre (pedido do Luca, contínuo)**: toda mudança de métrica roda backtest de 12 meses (média, DP, zonas, maiores diferenças) antes de subir; conferir REC e Prontidão × "Como me sinto" todo mês; recalibrar pesos depois da prova.
- [x] **Cor da Prontidão** (04/11): opção C3, arco cheio com cor contínua brasa → rosa-claro → lavanda → azul → gelo; o número leva a mesma cor. Tendências → Corpo → "O REC acerta?" agora mostra também Prontidão × como me sinto.
- [x] **Visual v3.1** (05/11): transições entre telas (detalhe entra da direita, voltar da esquerda, abas com fade), esqueleto brilhante no lugar de "Carregando…", cartões sem aninhamento, estresse acumulado em grade, Ajustes → Personalizar o Hoje (mostrar/ocultar e ordem). Plano: campo `esforco` (escala v3) substitui `strain`.
- [x] **Visual v3** (05/11, estudo Whoop/Oura/Garmin/Bevel): Hoje com anel da Prontidão, uma frase do dia (resumo + alertas + meta), três portas (Sono → noite em detalhe com "hoje à noite"; Strain → meta, treinos, carga e curva do dia; Corpo → sinais do REC e 7 dias), linha Fitness · Fadiga · Forma, treinos planejado × feito numa lista e Registro do dia (nota em um toque + diário). Prova em "Até lá | No dia". Cores com significado fixo (Fitness/Fadiga/HRV/FC/carbo em branco e cinza) e texto com mais contraste.
- [x] **Strain v3** (05/11): TRIMP exponencial pela FC média na escala do Relative Effort do Strava (correlação 0,98 em 160 treinos); histórico todo recalculado. Ver Guia 8h.
- [x] **Relatório do treinador** (04/11): o servidor publica `relatorio/ultimo.md` e `relatorio/AAAA-MM-DD.md` no GitHub (manhã quando a noite chega + 20 h); prévia e "Enviar agora" em Ajustes → Relatório do treinador. **Pendente (Luca): token do GitHub (fine-grained, só REC-app, Contents read/write) como secret `GITHUB_TOKEN` no Cloudflare; Build watch paths excluindo `relatorio/*`; instrução no projeto do chat de treino.**
- [x] **Abas reorganizadas (04/11, v3)**: Tendências virou **Corpo** (painel rolável com gráficos à vista e um seletor 7D/1M/3M/6M/1A: resumo, Prontidão e REC, HRV, FC de repouso, sono, estresse, o que mexe no REC, ano em quadradinhos). **Treino** ganhou Semana | Mês | Evolução: calendário do mês (círculo = Strain, cor = modalidade, tracinho = Prontidão) e Evolução com Strain semanal, Fitness/Fadiga/Forma, **Strain × Prontidão** (dispersão, 6 meses), zonas, volume, foco e VO2máx. "O REC acerta?" foi para Ajustes.
- [x] **Noite em detalhe** (`#sono/<data>`): fases (hipnograma), FC da noite, minutos por fase × 14 noites, HRV/FC/respiração. Fases guardadas a partir de 04/11 (tabela `sleep_stages`); noites antigas via Garmin → Avançado → Buscar de novo os últimos 90 dias. **Conferir se a API pessoal manda `sleepLevels`/`sleepHeartRate`.**
- [x] **Revisão da semana** (`#semana/<segunda>`): Prontidão média × semana anterior, dia a dia (Strain + Prontidão), melhor dia, pior noite, treino mais pesado, números e texto do chat de treino.
- [x] **Tendências v2 + Zonas de treino** (04/11): tela inicial com resumo (Corpo e Carga) e lista agrupada (Corpo, Treino, Histórico) com o valor de hoje em cada linha; cada métrica abre na própria tela (`#tend/<id>`). Zonas de treino estilo Strava: % em cada zona de FC por modalidade, faixas em bpm do Garmin, 7D/1M/3M/6M/1A e diferença vs. período anterior (`/api/zones-dist`). Zonas por pace ficam de fora: a API não entrega o ritmo segundo a segundo.
- [x] **Pacote 04/11 (1–6)**: Prontidão no relatório da manhã, cartão para compartilhar, meta de Strain e aba Prova; manhã sem a noite mostra a Prontidão de ontem apagada; widget do iPhone (Scriptable, `web/widget-rec.js`, rota `/api/widget`); calibração automática (`/api/backtest`, retrato mensal no cron, `npm run backtest -- <url>`, aviso no cartão "O REC acerta?"); reta final na aba Prova (a partir de 28 dias) + taper do plano (`prova.json` → `taper`); relatório da prova (`#relatorio/<data>`, também para qualquer treino combinado a partir do ano em quadradinhos).
- [x] **Prontidão** (04/11): anel grande do Hoje (REC 55% + carga de 7 dias 20% + treino de ontem 10% + sono acumulado 15%, contra o normal do Luca; fixa na manhã; teto REC + 15). Ver Guia 8g. Recalibrar pesos depois da prova com "Como me sinto".
- [x] **Visual 04/11**: engrenagem → Ajustes (Garmin, Tema); anel animado; escala de texto; diário em uma linha; Seu dia e ano em quadradinhos legíveis; Sono e cartão de Tendências com detalhe no ⓘ.
- [x] **Tela Garmin repaginada** (04/11): diagnóstico com uma linha por parte dos dados (conexão, noite de hoje, dias, horários de sono, treinos do último ano, zonas do histórico, REC), cada uma ✓ / ! / ×. Um botão só, "Completar o que falta", roda na ordem certa (dias → horários → treinos → zonas → REC) e só o que falta; o servidor guarda os intervalos já pedidos (`fetched`) para um dia que a Garmin não tem não virar pendência eterna. Erros de zona: o botão tenta de novo (`/api/zones/retry`). Resto foi para "Avançado" (testar conexão, ver zonas, testar 1 treino, buscar 90 dias de novo, voltar às zonas originais com confirmação, últimas buscas). **Pendente: o Luca abrir Garmin e tocar em Completar o que falta.**
- [x] **Calibração do REC preparada** (04/11): Tendências → Corpo → "O REC acerta?": REC × "como me sinto", progresso até 40 notas, REC médio por faixa de nota e o sinal que mais acompanha. **Calibrar de fato depois de Aracaju.**

- [x] **Aba Prova** (04/11) no lugar de Nutrição (que volta depois): contagem, Forma até a prova, previsões, calor, clima, checklist, carbo e plano de prova. Tendências ficou com Carga e Corpo.
- [x] **O ano em quadradinhos** (04/11): Tendências → Carga; REC, Strain ou sono por dia em 53 semanas; toque mostra o dia.
- [x] **Linha do tempo do dia** (04/11): aba Hoje → "Seu dia": sono, treinos, FC (`/wellness-service/wellness/dailyHeartRate`) e estresse (`/wellness-service/wellness/dailyStress/{data}`, se a chave tiver acesso) em médias de 5 min, guardadas por dia (`intraday`).

## Ideias para depois (04/11, "fora da cartola")
- [ ] Widget no iPhone pelo app Scriptable lendo o REC (precisa fechar o acesso antes).
- [ ] Atalhos da Siri: "nota 7", "álcool hoje" (precisa fechar o acesso antes).
- [x] (01/12) Resumo diário publicado no repositório para o chat de treino ler (chave do GitHub só para esse arquivo, em segredo no servidor).
- [x] Experimentos (01/12): Corpo → Experimentos. Um hábito (evitar ou fazer) por 2–4 semanas contra as 4 semanas antes; REC, HRV da noite, FC de repouso e sono da manhã seguinte; só dias cumpridos e não doentes; "melhor/pior" só com 7+ dias e diferença > 2 erros-padrão; aviso se a carga mudou ≥ 30%. Linha no Hoje durante o experimento.
- [ ] Dia da prova ao vivo: linha do tempo da manhã, plano por etapa e carbo por hora.
- [x] Relatório da prova (30/11): etapas e transições com segundos; por etapa, o FIT do relógio × regras do `prova.json` (janela inicial, faixa e teto de FC, ritmo/velocidade, meta de tempo), metades, eficiência e parciais; dias até REC/HRV voltarem à base.
- [x] Planejador da temporada (01/12): Treino → Temporada → "Fitness na temporada" (real + projeção pela carga esperada de cada fase), `fitness` alvo por fase com a carga semanal que leva até ele, `provas` A/B/C no gráfico. Falta só o Luca decidir a prova-alvo.
- [ ] Retrospectiva da temporada em story (horas, km, recordes, evolução) — dezembro.
- [ ] Segurança: Cloudflare Access (login por e-mail) antes de widget/atalhos.

## Depois de Aracaju (29/11): treinador automatizado, tudo num lugar só (pedido 16/11)
Objetivo: o chat de treino (o outro, que já está treinado) lê os dados do Luca sozinho na hora de passar o treino, e o treino passado chega sozinho no relógio.
- [x] **Treinador lendo os dados sempre (01/12)**: `GITHUB_TOKEN` como Secret, watch paths sem `relatorio/*`, relatório publicado de manhã e às 20 h com dor, leitura do corpo, Strain 0–21, fase, nutrição e experimento; instruções em `Instrucoes_Treinador.md`; revisão de 3 dias pelo cartão no Hoje (o Luca manda a mensagem).
- [x] **Plano → Intervals.icu → Garmin (02/12)**: secrets `INTERVALS_API_KEY` e `INTERVALS_ATHLETE_ID`; a cada rodada do cron (ou Ajustes → Treinos no relógio → Enviar agora) as sessões de bike e corrida de hoje a +7 dias vão por `events/bulk?upsert=true` com `external_id` = `rec-<data>-<índice>`; o que sai do plano é apagado. Conversão dos `blocos` em `src/icu.ts` (alvo por zona de FC: "Z2 HR"; repetição "3x").
- [x] **Formato do plano**: campo novo `blocos` em cada sessão de bike/corrida (texto no formato do Intervals.icu, ex.: `- 15m Z2` / `3x` / `- 8m Z4` / `- 3m Z1` / `- 10m Z1`), escrito pelo chat de treino. Documentar em `Formato_Plano.md`.
- [x] **Testes no relógio (02/12)**: A (corrida, zona de FC, 3×) e C (bike, zona de FC, nota) chegaram estruturados no Garmin, com passos e faixas certas; B (pace) chegou só como texto (faltava ritmo de limiar; preenchido em 02/12 com 4:28/km, LT2 do estudo de 01/12). Decidido: alvo por **zona de FC**; pace só no texto. Zonas do intervals.icu (02/12): corrida igual ao Garmin (limiar 173, máx 192); bike pela tabela do treinador (Z1 <131, Z2 131–147, Z3 148–155, Z4 156–166, Z5 167+); Garmin (ciclismo) trocado para as mesmas faixas em 02/12. Se mudar zonas no Garmin ou o estudo de limiares, atualizar lá também.
- [x] **Aba Treino mostra o relógio (02/12)**: sessões de bike e corrida de hoje a +7 dias com "no relógio" (o que está no Intervals.icu é igual ao plano) ou "indo para o relógio" (plano mudou, vai no próximo envio).

## Depois de Aracaju: app para mais uma pessoa (pedido 17/11)
- [ ] Uma segunda pessoa usar o REC com os dados dela: login separado, dados separados por pessoa no banco, conexão com o Garmin dela (a chave pessoal é individual: ela precisaria da própria chave, ou o caminho Intervals.icu), plano/treinos dela e o envio para o relógio dela. Bases (120 dias) e calibração por pessoa. Antes: decidir hospedagem (mesmo Worker com várias contas × uma cópia separada) e privacidade (LGPD, dados de saúde de outra pessoa).

## Fases da temporada na aba Treino (pedido 24/11) — feito 30/11
- [x] Treino → Temporada + linha no topo da Semana; formato em `Formato_Plano.md`. **Falta: o chat de treino publicar `web/plan/temporada.json`.**
- [x] (30/11) Strain esperado por fase (faixa sobre a semana normal ou `strain` no arquivo) no mapa, no topo e em cada fase; frase do dia cita a fase (recuperação/transição/polimento) e avisa semana acima da faixa.

### (pedido original)
Hoje o app só mostra a fase da semana ("Polimento, semana 1 de 2", vinda do plano). Ideia: ver o caminho inteiro até a prova.
- [x] **Dados**: arquivo novo publicado pelo chat de treino (ex.: `web/plan/temporada.json`) com a prova-alvo e as fases em ordem: nome, tipo (base, força, construção/progressão, específico/pico, polimento, recuperação/transição), início e número de semanas, objetivo em uma frase. Os treinos continuam chegando semana a semana; a temporada só dá o mapa.
- [x] **Tela**: em Treino, uma faixa do tempo com as fases (cor por tipo, largura = semanas), marcador "você está aqui", semanas que faltam em cada fase e até a prova. Toque numa fase abre a explicação.
- [x] **Explicação curta por tipo** (2–3 linhas, escrita uma vez no app): para que serve, como costuma ser a intensidade e o volume, e o que isso significa para comer. Ex.: base = muito volume em baixa intensidade, a fase mais tranquila para um déficit calórico leve; construção/pico = mais intensidade, comer para treinar; polimento = menos volume, manter a intensidade, carbo nos dias antes da prova; recuperação = descanso ativo.
- [x] Ligar com o que já existe: Strain semanal × o esperado para a fase, e a frase do dia citando a fase quando fizer sentido.
- [ ] Pensado também para a versão de outra pessoa (cada uma com a própria temporada).

## Nutrição: calorias, macros e peso — feito 30/11
- [x] Tela Nutrição (cartão no Hoje → `#nutricao`): gasto do dia da Garmin (basal + ativas, colunas novas em daily_metrics) × refeições; refeição entra colando a linha da IA ("Nome | kcal | P g | C g | G g", botão "Copiar pedido para a IA") ou digitando; macros e % das kcal; proteína por kg; saldo dos últimos 7 dias; peso com média de 7 dias, variação em ~4 semanas e percepção (secando/estável/engordando). Sem metas agressivas.
- [x] v2 (30/11): gasto do dia atualizado ao abrir o app/a Nutrição (resumo diário da Garmin na rotina leve); gasto previsto = basal (mediana 14 dias) + ativas até agora + treino do plano que falta (kcal/min típico da modalidade) + resto do dia (ativo fora de treino × horas acordado que faltam); objetivo Déficit/Manter/Superávit com ajuste de 50 em 50 kcal (guardado no servidor); meta do dia e quanto ainda cabe; metas de macros (proteína 1,8 g/kg, 2 no déficit; gordura 0,9 g/kg; resto carbo); sugestão pela fase da temporada (base/força/transição → déficit leve; demais → manter).
- [x] 30/11: **Nutrição virou aba** (no lugar de Prova; Provas foi para Ajustes). **Pausa** (day off ou férias até uma data): sem meta, dias fora da média da semana. O Luca começa a dieta pesando comida na semana de 07/12.
- [x] Déficit × REC (01/12): Nutrição → REC médio da manhã seguinte por saldo do dia (sobrou / perto / déficit leve / grande), com 14+ dias válidos (fora da pausa, ≥ 800 kcal registradas). Pausas agora ficam no histórico.
- [ ] Depois: atalho do iPhone para mandar a refeição direto (antes: Cloudflare Access); peso da balança Garmin: feito em 01/12 (importa ao abrir a Nutrição, a cada 6 h, sem sobrescrever o digitado; confirmar com pesagem real).

### (ideia original, 16/11)
Muda a decisão inicial ("contador de calorias fora do app"): agora o Luca quer acompanhar dentro do REC.
- [x] Gasto: calorias ativas do dia (Garmin) + basal; testar se a chave pessoal traz as duas (resumo diário). Total do dia = basal + ativas.
- [x] Consumo: registro ao longo do dia, aos poucos (não só no fim). Fluxo dele hoje: foto do prato numa IA → macros. Opções para entrar no app:
      (a) colar o texto/JSON que a IA devolve (kcal, P, C, G, nome) num campo "Adicionar refeição"; (b) atalho do iPhone que manda para uma rota /api/meal;
      (c) arquivo no GitHub escrito pelo chat, como o plano. Decidir antes de construir. Sem IA paga dentro do app.
- [x] Tela do dia: consumido × gasto (déficit/superávit), barras de proteína/carbo/gordura contra metas, lista das refeições com horário.
- [x] Peso: registro a cada X dias (manual, ou da balança se vier pela Garmin), gráfico com média móvel de 7 dias.
- [x] Percepção: marcação rápida "secando / estável / engordando" junto do peso, para comparar com a tendência.
- [x] Semana/mês: déficit médio, peso médio, tendência; ligar com Strain e REC (dias de déficit grande × REC no dia seguinte).
- Cuidado: nada de meta agressiva ou gamificação; mostrar números e tendência. Perto da prova (taper), carbo dos treinos já é tratado na aba Nutrição.

## Integrações
- [ ] **Strava — pausado (30/11, pedido do Luca: "fazemos outra hora")**: o código ficou pronto e desligado (sem a linha em Ajustes e sem os secrets não faz nada). Para religar: voltar a linha "Strava" em Ajustes e a rota `#strava`. Como foi feito: Conexão OAuth uma vez (secrets `STRAVA_CLIENT_ID`/`STRAVA_CLIENT_SECRET` no Cloudflare; o token fica no banco). A rotina da manhã (no máximo a cada 30 min) liga cada atividade do Strava à da Garmin pelo horário (±10 min) e guarda nome, descrição e Relative Effort. Nome do Strava aparece no treino, na semana e no Hoje; descrição embaixo.
- [x] (pedido original) **Strava no app** (o Luca cria a conexão/API do Strava): trazer o **nome e a descrição** que ele escreve no Strava para cada treino feito, na aba Treino, ao lado do planejado do dia (e do dia seguinte). Sincroniza depois do treino.

## Visual
- [x] **Temas de cor** (03/11): Preto, Grafite, Verde-escuro, Azul-marinho; rodapé da aba Hoje → Tema; guardado no aparelho. Pedido original: **Temas de cor**: sair do preto puro para tons escuros (cinza grafite, verde muito escuro, azul-marinho) e deixar escolher entre 3 temas pré-definidos num ajuste do app (guardado no aparelho).

## Depois (pode ter custo)
- [ ] Login / Face ID (quando o app for disponibilizado).
- [ ] Widgets e push (app nativo).
