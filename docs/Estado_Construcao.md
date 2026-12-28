# REC — estado da construção e decisões novas (03/11/2026, tarde)

Complementa `App_Backlog_e_Especificacao_REC.md`. Onde houver conflito, vale este arquivo.

## Construído
- **Infra**: Cloudflare Worker + D1, publicado a partir do GitHub (`lucaverdade/REC-app`, branch `main`). Tabelas criadas sozinhas no primeiro acesso.
- **Garmin Personal API**: token por chave pessoal (secret `GARMIN_API_KEY`), HRV, estresse e resumo diário por faixa de datas, sono por dia, atividades. Confirmados com dados reais: HRV, sono, score do sono, estresse. Ajustados (aguardando novo teste): FC de repouso (`data.heartRate`) e respiração com decimais (`data.respiration`).
- **Histórico pela API** (tela Garmin → Puxar histórico), sem importar export. Retoma de onde parou e espera sozinho quando a Garmin limita chamadas.
- **Atualização na hora em que acorda**: o app busca a noite ao abrir; rotina a cada 15 min das 04:00 às 10:45 só enquanto a noite não chegou.
- **Aba Hoje**: anel do REC, contribuintes ao tocar, semana, avisos, comentário por regras, treino do dia com Strain, Forma do dia, nota opcional.
- **Aba Tendências**: Fitness, Fadiga e Forma com explicação e gráfico; carga por dia/semana; horas, carga e sessões por modalidade; razão aguda/crônica; Strain por dia; REC, HRV e FC de repouso contra a base; sono. Períodos 7 d / 30 d / 90 d / 1 ano.

## Decisões novas
- **Sem código de acesso por enquanto** (decisão do Luca). `APP_TOKEN` é opcional: se cadastrado, o app volta a pedir código. Login e Face ID ficam para quando o app for disponibilizado.
- **Strain = carga do treino por zonas de FC** (03/11, tarde): minutos em cada zona do Garmin × peso (Z1 = 1 … Z5 = 5) + 0,5 por minuto abaixo da Z1. Substitui a carga do Garmin (EPOC), que não crescia com a duração: bike de 2 h 50 em 01/11 = 127 no Garmin e 344 por zonas; Hyrox de 41 min = 242 no Garmin e 118 por zonas. Strain e carga passam a ser a mesma coisa (um número só). Fitness, Fadiga e Forma usam o Strain.
- **Forma em %** do Fitness, com faixas de Joe Friel (via intervals.icu): < −30% muito cansado, −30 a −10% em bloco de treino, −10 a +5% equilibrado, +5 a +20% descansado, > +20% perdendo forma (nomes escolhidos pelo Luca em 03/11).
- **Tendências por período de calendário**: Semana (seg–dom), Mês, 3 meses, 6 meses, 1 ano, com setas para voltar; mostra a variação de Fitness, Fadiga e Forma no período. Strain em barras de uma cor; Volume só em tabela.
- **Hoje**: medidor semicircular da Forma com as faixas; deslizar para a direita volta um dia (até 7 dias).
- **Forma no método TrainingPeaks**: Fitness = média ponderada de 42 dias da carga do Garmin; Fadiga = 7 dias; Forma = Fitness − Fadiga de ontem (forma ao acordar). Ritmo mostrado em % do Fitness em 7 dias. Detalhes em `Estudo_Carga_Treino.md`.
- **Strava fica para depois**, só para as descrições dos treinos (o que o Luca achou da sessão). Garmin cobre as atividades.
- **Previsão de prova**: calcular no app pela fórmula de Riegel a partir dos melhores esforços recentes de corrida. Fonte a definir (voltas/splits do Garmin ou Strava).

## Cores (03/11, pedido do Luca: "minimalista, chique")
- Fundo preto, texto branco/cinza. Destaque de interface azul-gelo (`#8fb6ec`): aba ativa, seletores, links.
- Modalidades (validadas para daltonismo e contraste sobre o preto): bike `#3f93d4`, corrida `#d2764a`, natação `#1f9e90`, Hyrox `#a86fd6`, academia cinza `#6e6e74` (à parte).
- Fitness azul `#5e97e0`, Fadiga rosé `#d46a94`; Forma positiva em azul, negativa em rosé.
- REC mantém o semáforo, levemente dessaturado (`#e2584f`, `#e7be45`, `#3fbf7f`). Inspiração: Oura usa uma cor por métrica, todas dessaturadas sobre preto.
- Gráficos com cor própria e degradê: Strain laranja, HRV verde-menta, FC de repouso âmbar, sono lavanda, REC com bolinhas no semáforo; faixas da Forma de rosé (risco) a azul (descansado).

## Cores (03/11, noite) — vale sobre a seção anterior
- **REC "Brasa → Gelo"** (escolha do Luca): baixo vermelho-brasa `#e2614f`, meio cinza-azulado `#a7a9b6`, alto azul-gelo `#74e6ff`; anel em 5 faixas. Sem amarelo no app.
- **Forma em tons frios**: muito cansado rosa `#e8698f`, em bloco lilás `#a98bf0`, equilibrado cinza, descansado azul `#5aa2f5`, perdendo forma azul-claro.
- Bom/ruim/atenção fora do REC têm cores próprias (`--good`, `--bad`, `--warn`).
- Frase do dia: 14 px, cinza, sem caixa. Temas de fundo: Preto, Grafite, Verde-escuro, Azul-marinho.

## Falta
Lista completa e viva em `ToDo.md`. Próximo passo: hrTSS com as zonas do Garmin.

## Falta (ordem sugerida, versão antiga)
1. Confirmar FC de repouso e respiração no teste real da Garmin.
2. Aba Treino (plano da semana publicado pelo Claude, planejado × executado, impacto no REC do dia seguinte).
3. Modo prova (semana de Aracaju) e previsão de prova.
4. Aba Nutrição (registro em dois toques).
5. Strava: descrições dos treinos.
6. Avisos de carga (razão fora de 0,8–1,4; corrida +15% na semana).

## Tendências (03/11, repaginada)
Cada bloco responde uma pergunta, com uma frase no topo que lê o gráfico:
1. **Strain semanal** (faixa 0,8–1,3 × média de 3 semanas; toque mostra os treinos da semana).
2. **Estou evoluindo?** Um gráfico: Fitness (área azul) + Fadiga (linha rosa) + faixa colorida da Forma por dia. Janela 2/3/6 meses/1 ano.
3. **Previsões de prova** com linha de melhora/piora.
4. **Como treinei?** Período de calendário (semana…1 ano, com navegação): horas por modalidade, sessões, Strain e tempo em zonas numa barra única.
5. **Meu corpo está recuperando?** Cartões REC, HRV, FC de repouso e sono com média de 7 dias, frase contra a base e mini-gráfico com a faixa normal (60 dias anteriores); toque amplia.
Saíram: calendário de Strain por dia, gráficos separados de Forma e os gráficos de recuperação por período curto.

### Resposta "Meu corpo está recuperando?" (03/11, v2 com pesos)
Regras em `src/verdict.ts`, sem IA. Usa os z do REC (cada sinal contra o normal do Luca): HRV 2, sono 1,5, FC 1, respiração 0,7, estresse 0,5.
- Nível = média ponderada dos últimos 7 dias (recentes pesam mais, meia-vida 3 dias): ≥ +0,30 recuperando bem; −0,20 a +0,30 dentro do normal; −0,50 a −0,20 um pouco abaixo; −0,90 a −0,50 abaixo; < −0,90 não está recuperando.
- Tendência: últimos 3 dias × 4 anteriores (±0,30).
- Motivos: até 2 sinais que mais puxaram para baixo (peso × z ≤ −0,4) e o que mais ajudou, com os números do Luca.
- Carga: cruza o nível com a faixa da Forma e os dias com Fadiga acima do Fitness. Respiração + FC acima do normal 2 dias seguidos = padrão de início de doença.
- Recalcula a cada noite nova.

## Revisão da noite de 18/12 (sem mudança de produto)
- Varredura com Playwright em todas as telas (390, 360 e 430 px), cliques em todos os botões, 234 dias × 5 rotas no servidor, 65 semanas, 150 atividades, modo sem internet: sem erro de JavaScript nem resposta 500.
- Corrigido: comentário para o treinador em atividade com ":" no id; refeição sem números; formulário de Experimentos e filtros do Progresso passando da tela; cartões da Prova em tela estreita; descrição antiga de Aracaju nos Ajustes.
- Desempenho: módulos baixam em paralelo (modulepreload, ~11% mais rápido até o anel com rede lenta); aba Hoje no servidor com consultas em paralelo e memória por requisição (antes ~70 consultas ao D1, várias repetidas); respostas comparadas iguais às de antes.
- Robustez: service worker só guarda resposta boa (fim do app sem estilo); sem internet, cada tela mostra a última resposta guardada com "Sem internet · dados de HH:MM"; erro do servidor vem como JSON com o motivo; o app se atualiza sozinho quando sai versão nova.
- Hoje: cartão "Treino feito" some 4 h depois do treino; áreas de toque maiores no "i", fechar e setas de dia; leitura da noite cita no máximo 3 marcações; cochilo do dia sincroniza sozinho de hora em hora (10–22 h).
- Nutrição nova (regras do treinador) continua no ramo `nutricao-v2`, sem publicar.

## Versão de 24/12 (telas mais enxutas)
- **Corpo** (`web/body.js`): conclusão dos 7 dias, 5 sinais da noite contra a faixa normal com 14 noites, Prontidão de 30 dias e índice. Cada sinal abre em `#tend/hrv|rhr|sleep|resp|stress|pront`, com período de 1M a 1A.
- **Treino → Semana**: barra fina no lugar do anel, um cartão por treino (toque abre detalhes, Mover e Pular), "Semana inteira" com planejado e feito. **Evolução**: Fitness/Fadiga/Forma à vista e índice; cada análise na própria tela.
- **Hoje**: registro em uma linha que abre uma folha (nota, dor, doença, hábitos); revisão com o treinador recolhida.
- **Nutrição**: refeições e macros primeiro; objetivo, peso, carbo e déficit × REC recolhidos.
- **Academia**: − e + de 2 kg.
- **Desempenho**: as abas abrem com a última resposta do dia guardada no aparelho e conferem com o servidor por trás; gravar invalida as cópias.
- Testada e descartada (decisão do Luca): previsão do REC de amanhã por horas de sono.

### Padrão visual único (24/12, segunda versão)
- Texto em 6 tamanhos (12, 14, 16, 20, 28, 48) mais o número do anel (64); números sempre no mesmo peso (`--num-w`).
- Azul só em dados (bike, Fitness, sinais); links e seleção em branco (`--accent`). A fase Base virou cinza-claro.
- Treino tem um desenho só: `sesRows` e `stIcon` em `web/ui.js` (círculo vazado previsto, cheio feito, meio parcial, traço não feito).
- Horas sempre no formato 8h30. Toda tela interna tem a seta à esquerda e o título embaixo.
- Hoje: o anel vem antes de "Treino feito" e "Amanhã". Recuperação usa a mesma lista de sinais da aba Corpo.
- Temporada: fases em linhas, explicações no "i", objetivo da fase completo (antes cortava em 200 letras).
- Provas: a próxima prova-alvo no topo, vinda de `temporada.json`, sem contagem até faltar 30 dias; Aracaju no histórico.

### Treinador e relógio (24/12, terceira versão)
- `src/icu.ts` refeito: alvo por FC em % da FC de limiar lida do Intervals.icu (ou zonas), pace absoluto, tiros por distância, strides e pausas. Bloco sem conversão vira "Ver nota" no lugar certo.
- Conferência depois do envio: o app relê o treino no Intervals.icu e compara passo a passo. Com problema, reenvia só com zonas e confere de novo. Resultado em Ajustes → Treinos no relógio e no relatório.
- `src/plancheck.ts` e `scripts/conferir_plano.ts`: avisos do plano. Campos novos: `mudancas`, `planoB`, `respostas.json`.
- Hoje: FC de repouso, HRV e respiração logo abaixo do anel.
- **Confirmado no relógio do Luca (24/12, fotos):** corrida até 145 bpm (chega 86–145), 5×1 km a 4:30–4:35/km, strides e pausas como "Sem objetivo", repetições e recuperação. O alvo por pace, que em 02/12 chegava só como texto, agora funciona. Teste C (bike) também: 4×8' chega 151–160 bpm (1 bpm de arredondamento), aquecimento e pausa em Z1 104–130.
- Para outro dia (decisão do Luca): carga dos exercícios da academia.

## Escala do REC e da Prontidão (25/12)
- Pedido do Luca: os valores pareciam sempre baixos (máximo perto de 60, fácil chegar a 0). Conferido contra as notas "como me sinto": ordem boa, altura errada. Só a conversão para 0–100 mudou (`src/scale.ts`); detalhes no guia de métricas, seção 3.
- `rec_daily.rec` = escala da tela; `rec_daily.raw` = conta antiga. Na primeira abertura depois do deploy o servidor converte as linhas sem `raw`; pode repetir sem risco.
- Comparado antes × depois com o mesmo banco (368 dias): conversão exata, Strain do dia idêntico, meta idêntica, Prontidão nunca acima do REC.
- Próxima revisão: fevereiro/2027, com mais notas.
- Relatórios antigos em `relatorio/` ficaram como foram publicados (escala antiga).

## Mensagem do dia (28/12)
- "Noite curta" saiu num dia com 8h56 dormidas: a dívida de 14 dias usava o mesmo código de causa da noite curta. Separado em `src/bodyread.ts`: noite curta (30 min ou mais abaixo da base), "Sono atrasado" (noite boa, dívida de 5 h ou mais) e "Voltando ao normal" (noite boa e sinais bem melhores que na véspera).
- Viagem, calor, saída e jantar têm título próprio em vez de "Noite ruim".
- Conferido em um ano de dados: 12 títulos errados antes, 0 depois.
