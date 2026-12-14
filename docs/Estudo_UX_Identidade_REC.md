# REC: estudo de IHC, identidade visual e apps da área

14/12/2026. Para o Luca ler e marcar. Cada melhoria tem um **código** (ex.: U3) para responder rápido ("U1 sim, U4 depois").
Esforço: **P** = horas · **M** = 1–2 dias · **G** = vários dias. Complementa o `Estudo_Ideias_Apps.md` (03/11), que tratava de **métricas**. Este trata de **como o app se apresenta e se usa**.

---

## 1. Resumo

1. **Pouca coisa ou muita coisa?** As duas coisas, em camadas. Os apps da área mostram poucas coisas por vez e muita profundidade por baixo. O Whoop deixou várias abas e foi para uma tela inicial **mais densa e rolável**, com três mostradores no topo e o resto abaixo. O Oura cortou de 5 para 3 abas e deu à Hoje **"uma coisa principal"** por dia. A regra é: o topo responde à pergunta do momento e o detalhe vem quando você pede (divulgação progressiva).
2. **O que faz alguém gostar de um app de dados:** acertar a resposta em 3 segundos, confiar no número, poder agir sobre ele e achar o app bonito. Pesquisas sobre abandono de rastreadores apontam como causa principal "dado que não parece útil", e não falta de recurso.
3. **O REC já acerta muito:** tema escuro, uma cor só no REC, anéis, números grandes, desfazer, linguagem sem jargão e frases no lugar de tabelas.
4. **Onde ele mais erra hoje:**
   - a tela **Hoje virou um painel comprido**: cerca de 2,8 telas e 88 elementos tocáveis, mesmo sem dados;
   - o registro do dia mostra **20 hábitos abertos**;
   - o cinza mais fraco (`--text-3`) **não passa no contraste mínimo** para texto pequeno;
   - não há **sistema visual formal**: 92 cores escritas à mão e 33 tamanhos de fonte diferentes no CSS.
5. **As 5 melhorias que mais rendem:**
   - **U1:** Hoje em três camadas.
   - **U2:** registro com favoritos.
   - **U5:** um guia de identidade com tokens.
   - **U6:** contraste e alvos de toque.
   - **U9:** um momento de fechamento do dia.

---

## 2. Princípios de IHC que importam para o REC

| Princípio | O que diz | No REC |
|---|---|---|
| **Lei de Hick** | Quanto mais opções na tela, mais tempo para decidir e maior a chance de desistir. | 20 hábitos abertos, 10 botões de nota e 3 de dor no mesmo cartão. Mostrar os poucos usados e esconder o resto (U2). |
| **Divulgação progressiva** | Mostrar primeiro o essencial e o resto sob demanda. | O Whoop é o exemplo clássico: três números, com toque para ver o porquê. No REC, os contribuintes do REC já funcionam assim. Falta aplicar isso à Hoje inteira (U1). |
| **Visibilidade do estado do sistema** (Nielsen 1) | O usuário sabe sempre o que está acontecendo, com retorno imediato. | Bom em "Buscando a noite na Garmin…" e "Salvo". Fraco em "Carregando…" seco e no aviso de sincronização no rodapé, longe do anel (U7). |
| **Linguagem do usuário** (Nielsen 2) | Palavras do usuário, não jargão interno. | REC, Prontidão, Strain, carga, Forma e Fitness são seis conceitos. Você entende, mas a tela precisa ser coerente sobre qual manda (U8). |
| **Controle e saída** (Nielsen 3) | Desfazer e voltar sempre. | Já há o Desfazer do mover/pular. Levar o mesmo para marcações apagadas e nota (U7). |
| **Reconhecer em vez de lembrar** (Nielsen 6) | Não obrigar a lembrar informação de uma tela para outra. | A base de cada sinal já aparece ao lado do valor (bom). O treino de amanhã só aparece no widget. |
| **Estética minimalista** (Nielsen 8) | Toda informação a mais compete com a relevante e diminui a visibilidade dela. | Fitness/Fadiga/Forma, Nutrição e Revisão com o treinador ficam na Hoje todos os dias, mesmo quando não importam (U1, U3). |
| **Lei de Fitts e zona do polegar** | Alvo maior e mais perto é mais rápido e erra menos. O ideal é cerca de 11–12 mm por alvo, maior embaixo da tela. | Os números 1–10 da nota são pequenos e colados. As ações frequentes (nota, comentar) ficam no fim da rolagem (U6). |
| **Lei de Jakob** | As pessoas passam a maior parte do tempo em outros apps e esperam que o seu funcione igual. | Seguir o padrão iOS: abas embaixo, folha que sobe (sheet) para ações, voltar no topo à esquerda. Já seguimos quase tudo. |
| **Regra do pico e do fim** | Lembramos a experiência pelo momento mais intenso e pelo final. | Faltam um "fim" de dia e um "pico" depois do treino. Não é medalha: é fechar com o dado útil (U9). |
| **Efeito estética-usabilidade** | O que é bonito parece mais fácil e ganha mais paciência com defeitos. | Por isso o print sem CSS assustou tanto. A identidade é parte da confiança (U5). |

---

## 3. O que os apps da área fazem com a tela principal

- **Whoop (redesenho de 2025):**
  - três mostradores no topo (Sono, Recuperação e Strain), cada um com página própria de aprofundamento;
  - os planos da semana ficam na tela inicial;
  - os mostradores podem ser personalizados, e é possível esconder sono e recuperação nos dias em que você não quer vê-los;
  - um vocabulário de 3 cores (verde, amarelo e vermelho) repetido em todas as telas;
  - a filosofia declarada é "o design serve ao dado, não à estética".
- **Oura (app novo, out/2025):**
  - 5 abas viraram 3: Hoje, Sinais vitais e Minha saúde;
  - a Hoje funciona como a página de "principais notícias" de um app de notícias: o que importa agora, mudando ao longo do dia;
  - partes do app mudam de cor conforme os dados;
  - a faixa normal de cada métrica fica visível;
  - "Discoveries" liga os hábitos marcados às mudanças no corpo.
- **Bevel (Apple Watch):** o elogio mais repetido nas avaliações é "limpo, minimalista, bonito". Usa gradientes, animação sutil e tipografia clara. As queixas são sobre recursos e preço, não sobre a interface. Usuários que testaram vários apps escolhem pela interface ("uso várias vezes por dia, não quero navegar numa UI feia").
- **Garmin:** Relatório da manhã, um cartão único ao acordar. Já temos o equivalente na Hoje.
- **TrainingPeaks:** a cor do planejado × feito no calendário. Já temos os anéis por dia na aba Treino.

**O que tirar disso para o REC:**
- **Topo:** 1 número, 1 frase e o treino de hoje.
- **Meio:** 3 anéis e os vitais contra a base.
- **Resto:** sob demanda ou quando for relevante.
- **Personalização leve:** esconder cartões, não montar o painel.

---

## 4. Por que as pessoas largam apps de dados (pesquisa)

- **Motivos principais de abandono:** falta de utilidade percebida, tédio e defeito do aparelho. A Gartner estimou cerca de 30% de abandono por tédio, e um levantamento nos EUA viu metade dos donos de pulseira deixando de usar.
- **Motivos em estudo com usuários:** os dados "não pareceram úteis" e o aparelho "não combinava com a ideia que a pessoa tem de si". Quem para de usar relata de culpa a alívio.
- **Como o engajamento acontece:** em ciclos de *ver → reagir → refletir → responder*. O app precisa ajudar nos quatro, e não só no "ver".

**Para o REC:** cada número precisa terminar numa leitura ou numa ação, e a "leitura do corpo" e o comentário diário vão nessa direção. Nada de sequência de dias, medalha ou culpa por não abrir, como já está decidido.

---

## 5. Identidade visual do REC

**O que já existe e vale manter (é a identidade):**
- **Nome curto e anel como símbolo.** O REC é um anel, e o anel pode ser o ícone e a marca.
- **Preto puro de fundo.** É o padrão do iOS escuro e economiza bateria em tela OLED.
- **Manrope**, uma fonte geométrica e legível em números grandes.
- **Cor com significado e não decorativa:**
  - vermelho, amarelo e verde só no REC;
  - azul-ciano no Strain;
  - uma cor por modalidade.

**O que falta (U5):**
- **Tokens:** uma lista única de cores, tamanhos de texto, espaçamentos, raios e sombras, de onde tudo sai. Hoje há 92 cores e 33 tamanhos de fonte escritos à mão. Por isso cada tela nova sai um pouco diferente, e por isso tivemos os chips e o aviso com contraste errado. Para funcionar como sistema, os tokens têm que ser poucos, cerca de 6 tamanhos de texto e uma paleta fechada.
- **Hierarquia de texto em 3 níveis com contraste testado** (o iOS usa 4 níveis de cinza).
  - O `--text-3` (#5d5d63) tem contraste de cerca de 3,2:1 sobre preto. Só serve para texto grande, porque o mínimo para texto pequeno é 4,5:1.
  - Proposta: subir para cerca de #7c7c84, que dá ≈ 5,1:1.
- **Regra de cor de destaque:** a Apple recomenda usar a cor da marca com parcimônia, porque espalhada ela dilui o impacto. No REC, a cor é dado, e os botões e links podem ser neutros.
- **Gramática dos anéis:** os mesmos 3 tamanhos e a mesma espessura em todo o app, com a mesma lógica de "cheio = feito, tracejado = previsto".
- **Movimento:** 2 durações só, uma curta (150 ms) e uma de entrada (400 ms). Respeitar "reduzir movimento" do iPhone, o que já fazemos em parte.
- **Ícone e tela de abertura:** o anel do REC em cinza com um arco colorido, igual ao app.

---

## 6. Auditoria rápida do REC (local, com dados parciais)

| Aba | Altura | Elementos tocáveis | Problemas |
|---|---|---|---|
| **Hoje** | ≈ 2,8 telas, mesmo sem a leitura do corpo e alertas | 88 | Prontidão, 3 anéis, vitais, Fitness/Fadiga/Forma, treinos, nutrição, registro (nota + dor + doente + 20 hábitos) e revisão. A ação mais frequente, a nota do dia, fica no meio da rolagem. |
| **Treino** | ≈ 1,4 tela | 28 | Bem resolvida. Os chips de mover/pular repetem em cada cartão. |
| **Nutrição** | ≈ 2,6 telas | 21 | 7 cartões. "Déficit × REC" e "Últimos 7 dias" são de consulta, não do dia a dia. |
| **Tendências** | ≈ 2,7 telas | 17 | Gráficos bons. Cada um poderia abrir com a frase do que mudou. |

---

## 7. Banco de melhorias

### Estrutura
- **U1 · Hoje em três camadas.** *M.* **Prioridade alta.**
  - **Camada 1, primeira tela sem rolar:** Prontidão/REC grande, uma frase principal (a "uma coisa" do Oura), treino de hoje e o botão de nota.
  - **Camada 2:** 3 anéis (REC, Strain, Sono) e os vitais contra a base.
  - **Camada 3, só quando importa:** alertas, nutrição, revisão com o treinador e Fitness/Fadiga/Forma. Fitness/Fadiga/Forma vai para Treino, porque é dado de treino.
- **U2 · Registro com favoritos.** *P.* **Alta.** Mostrar os 6 hábitos que você mais marca, e o resto num "Mais…". "Estou doente" vira um item da lista e não um botão solto. Lei de Hick.
- **U3 · Cartões que aparecem só quando servem.** *P.*
  - Revisão com o treinador só no dia da revisão.
  - Nutrição na Hoje só em dia de treino, ou quando há meta ativa.
  - Aviso de sincronização junto do anel e não no rodapé.
- **U4 · Nutrição e Tendências em "hoje" × "consulta".** *P.* Na Nutrição, o dia fica no topo; histórico, peso e déficit × REC ficam num bloco "Ver mais". Em Tendências, cada gráfico ganha uma frase no topo, por exemplo "HRV 7 noites voltou à faixa".

### Visual e identidade
- **U5 · Guia de identidade e tokens.** *M.* **Alta.** Um arquivo de tokens (cores, 6 tamanhos de texto, espaçamento em múltiplos de 4, raios, 2 durações) e a troca das 92 cores soltas por esses tokens. Também uma página "Identidade do REC" nos docs, para qualquer tela nova seguir o mesmo padrão.
- **U6 · Contraste e alvos de toque.** *P.* **Alta.**
  - `--text-3` para ≥ 4,5:1.
  - Nota 1–10, chips e botões com área de toque ≥ 44 pt, mesmo que o desenho continue pequeno.
  - Testar com "Aumentar contraste" ligado.
- **U10 · Ícone, tela de abertura e anéis padronizados.** *P.* O anel como ícone, e 3 tamanhos de anel no app inteiro.

### Interação e retorno
- **U7 · Estados do sistema.** *P.*
  - Esqueleto cinza no lugar de "Carregando…".
  - "Salvo" e "Desfazer" em toda ação que muda dado (marcar hábito, nota, dor).
  - Erro com próximo passo, por exemplo "Sem rede. Tente de novo".
- **U8 · Vocabulário fixo.** *P.*
  - Um glossário de uma linha por termo, que aparece no "i" de cada cartão.
  - Uma regra clara de qual número manda no dia: Prontidão, com o REC como a parte do corpo.
  - Revisar frases que dizem a mesma coisa de dois jeitos.
- **U9 · Fechamento do dia e depois do treino.** *M.* Regra do pico e do fim, sem gamificação.
  - **Depois do treino:** um cartão curto com Strain feito × previsto, o que o treino trabalhou e o efeito esperado no REC de amanhã.
  - **À noite:** "seu dia em uma linha", com o Strain do dia, o que fica para a noite (hora de deitar para a meta de sono) e o treino de amanhã.
  - Liga com o "resumo da manhã" que ficou em aberto.
- **U11 · Ações na zona do polegar.** *P.* Nota do dia e "comentar para o treinador" ficam acessíveis sem rolar até o fim: um botão fixo discreto na Hoje, acima das abas.

### Engajamento sem gamificação
- **U12 · Cada número termina numa leitura.** *P–M.* Revisar os cartões que só mostram número, como Fitness, Fadiga e estresse acumulado, e dar a cada um uma frase de "o que isso quer dizer hoje". É o antídoto principal contra o abandono.
- **U13 · Descobertas em destaque.** *M.* Quando um hábito marcado mostrar efeito consistente no REC, por exemplo álcool, aparece uma vez na Hoje como "descoberta", e depois fica em Tendências.

---

## 8. Ordem sugerida
1. **U6** contraste e toque. Rápido e mexe em tudo.
2. **U5** tokens. É a base, e evita que cada mudança visual quebre outra.
3. **U1 + U3** Hoje em camadas e cartões condicionais.
4. **U2** registro com favoritos.
5. **U9** fechamento do dia e do treino, junto com o resumo da manhã.
6. **U12, U7, U8** leitura em cada número, estados e vocabulário.
7. **U4, U10, U11, U13**.

## 9. Fontes
- WHOOP, "The All-New WHOOP Home Screen" e "Everything WHOOP launched in 2025" (whoop.com/thelocker); the5krunner, "Whoop Homescreen Gets a Revamp" (out/2025); 925studios, "WHOOP Design Breakdown".
- Oura, "New Oura App Experience" (ouraring.com/blog); 9to5Google, "Oura app redesign" (out/2025).
- Bevel: avaliações na App Store e appshunter.io; screensdesign.com (análise do Bevel).
- Nielsen Norman Group: "10 Usability Heuristics", "Touch Target Size", "Peak–End Rule".
- Lei de Hick e divulgação progressiva: lawsofux.com, uxcel.com, The Decision Lab, Shopify Partners.
- Fitts e zona do polegar: Smashing Magazine (Hoober, 2022; Ingram, 2016; cheatsheet de alvos, 2023).
- Apple Human Interface Guidelines: Dark Mode, Color, Branding; WWDC19 "Implementing Dark Mode"; WWDC26 "Communicate your brand identity on iOS".
- Abandono de rastreadores: Epstein et al., Univ. de Washington (PMC5428074); Lazar et al. 2015 (UMD); Fadhil 2019 (arXiv 1904.13226); Constantiou et al. (CBS).
- Medições do REC: CSS e telas locais em 14/12 (sem a noite de hoje no banco local).
