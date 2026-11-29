# Canta Comigo · protótipo de treino de canto

Protótipo funcional, em português do Brasil e pensado primeiro para o celular, de uma plataforma que ensina pessoas comuns a cantar as músicas de que gostam. É um arquivo só (`index.html`), sem servidor, sem conta e sem cobrança. Gravações e progresso ficam no aparelho.

Critério do protótipo: uma pessoa que nunca estudou canto abre, canta um trecho e sai da primeira sessão sabendo o que repetir e ouvindo a diferença entre as próprias tentativas.

## Como testar

O navegador só libera o microfone em endereço **https**, em **localhost** ou em arquivo aberto direto no Chrome. A prévia publicada no claude.ai **não** tem microfone: lá dá para ouvir as demonstrações, navegar e ver a análise com uma voz sintetizada (marcada como DEMONSTRAÇÃO).

**No celular (recomendado):**
1. Entre em https://app.netlify.com/drop e arraste a pasta `prototipos/canto` (ou só o `index.html` dentro de uma pasta).
2. Abra no celular o endereço https que aparecer, no Chrome (Android) ou no Safari (iPhone).
3. Coloque o fone, toque em **Cantar agora** e permita o microfone.

**No computador:** abra o `index.html` no Chrome (duplo clique) ou rode `python3 -m http.server` dentro da pasta e abra `http://localhost:8000`.

**Roteiro de 5 minutos:**
1. Cantar agora › Deixa o sol entrar › Ouvir a demonstração.
2. Estou de fone › Permitir o microfone › o app faz o teste do fone (2 s em silêncio).
3. Escolha a voz-guia (mais grave ou mais aguda) e, se quiser, calibre o tempo com 8 palmas.
4. Cante o refrão. No resultado: o trecho escolhido, o gráfico da sua voz contra a nota, “Você / Melodia / Juntos”.
5. Treinar este trecho: “ô” → palavra → frase com a base. Depois “Ouvir minha primeira tentativa” e “Ouvir como ficou”.
6. Feche e abra de novo: em Hoje aparece **Continuar meu treino** com o próximo passo.

Para testar os casos difíceis: cante muito baixo (o app diz que não ouviu), cante perto demais (estourou), toque em Encerrar no meio (gravação interrompida), negue o microfone (instruções para liberar), tire o fone (o teste do fone percebe o som vazando).

## O que funciona com o microfone real

- Captação pelo microfone do celular ou do fone, sem tratamento de eco/ruído do navegador (para não distorcer a altura).
- **Ponto ao vivo** que acompanha a voz sobre as faixas da melodia, com contagem de entrada e letra acendendo no tempo.
- **Análise de cada tentativa**, feita no aparelho: altura de cada nota cantada (método YIN), comparação com a nota da melodia em semitons, oitava da pessoa (homem cantando uma oitava abaixo não é erro), entrada de cada frase, sustentação da última nota.
- **Controle de qualidade**: silêncio, ruído alto, música ou vozes no ambiente antes da contagem, som estourado, gravação interrompida (botão, ligação, app em segundo plano, fone desconectado) e notas que não deu para medir. Quando a captação não deixa medir, o app pede outra tentativa e não mostra resultado.
- **Teste do fone**: toca um som curto e confere se o microfone o escutou. Sem fone, a voz-guia é desligada durante a gravação para a análise não medir a guia no lugar da voz.
- **Calibração de atraso** (opcional): 8 cliques e palmas. Sem calibração, o app analisa as notas normalmente e só comenta entradas muito fora do tempo (mais de 0,4 s). Com calibração, o limite cai para 0,22 s.
- **Escada do trecho**: duas notas com “ô” → palavra com a guia → frase com a base; pula passos já dominados (guardado por trecho), repete o passo em que errou sem voltar ao que já acertou e oferece versão mais fácil depois de dois erros.
- **Comparação audível** da mesma frase antes e depois, com volume igualado, e os números medidos de cada uma.
- **Conforto e tom**: pergunta como foi; se puxou, grava a mesma frase em dois tons e a pessoa escolhe. O tom escolhido vai para “Minhas músicas pra cantar”.
- **11 exercícios** em 6 objetivos (afinação, ritmo, fôlego, dicção, timbre, soltar a voz), cada um com objetivo, dificuldade, demonstração, instrução, o que é medido, o que depende da percepção, quando simplificar e como voltar à música.
- **Evolução**: a mesma frase ao longo das tentativas, com play em cada uma e “o que melhorou”; região onde a voz ficou estável; apagar uma gravação ou todas.
- **Desafio semanal**: gravação de início, dias de treino, gravação de fim, comparação. Compartilhar envia o arquivo WAV pelo menu do celular (WhatsApp, etc.), só quando a pessoa pede.

## O que é demonstração (e está marcado como tal)

- **Voz-guia e base** são sintetizadas no navegador. As três músicas (“Deixa o sol entrar”, “Volta pra casa devagar”, “Quintal em festa”) são composições originais feitas para o teste.
- **“Ver a demonstração da análise”** usa uma voz sintetizada com um erro proposital em “entrar” para mostrar o resultado sem microfone. A tela tem a faixa amarela DEMONSTRAÇÃO e nada disso vai para a Evolução.
- **Grupo de amigos** no desafio: as “versões de exemplo” são vozes sintetizadas e as reações ficam só no aparelho.
- Nenhuma nota ou análise fictícia aparece como resultado da voz do usuário.

## Como está organizado (código em `index.html`)

**Dois componentes separados:**

1. **Análise de áudio** (`quadros`, `yin`, `processar`, `Analise`): recebe a gravação e devolve observações com a confiança de cada uma: nota cantada por sílaba (mediana dos quadros com voz), erro em cents, cobertura, dispersão, oitava, deslocamento de cada frase (entrada), sustentação da nota final, ruído de fundo, estouro e sinais de interrupção. Não sabe nada de pedagogia.
2. **Escolha pedagógica** (`Treinador`): **regras escritas, não um modelo de IA.** Recebe as observações, o histórico (`dominio` por trecho) e o conforto relatado e escolhe **um foco**:
   - qualidade ruim → repetir a captação, sem resultado;
   - nota mais de 1 semitom fora → treinar a passagem (peso maior para notas longas; peso menor quando a medição é instável);
   - entrada fora do tempo (limite depende da calibração) → exercício de ritmo;
   - nota final que some antes do fim → exercício de respiro;
   - só as notas mais agudas (ou graves) fora e o meio certo → testar outro tom;
   - nada disso → reconhece o acerto e propõe o próximo passo (sem a guia, outro tom, outra música). Não inventa erro.
   Para cada foco o texto diz o que fazer, por que começar ali, como saber se melhorou e o que vem depois. O plano da próxima visita (“Continuar meu treino”) sai daqui.

Trocar as regras por um modelo de IA no futuro: o modelo recebe as mesmas observações e a biblioteca de exercícios (`EXERCICIOS`) e devolve o foco no mesmo formato; a análise não muda.

**Dados no aparelho:** progresso em `localStorage` (`canta-comigo:v1`); gravações em IndexedDB (`canta-comigo`), em 16 bits e ~22 kHz, até 60 tentativas (as do desafio ficam).

**Testes feitos aqui:** análise com vozes sintetizadas (afinada, uma oitava abaixo, “trar” 1,4 semitom abaixo, agudos baixos, atrasada 0,35 s, silêncio, ruído, interrompida); fluxo completo com microfone falso do Chromium (o beep cheio caiu em “estourou”, como deveria); escada inteira e os 11 exercícios com uma voz simulada no lugar do palco (`window.__palcoTeste`, gancho só de teste). Ainda falta o teste com pessoas e celulares reais.

## Limitações conhecidas

- A altura é estimada; vozes muito soprosas, vibrato largo, “brrr” e falas podem não ter nota medível (o app diz “não deu para medir”).
- O começo das sílabas na fala é estimado pelo volume: palavras muito ligadas escondem sílabas.
- Fone Bluetooth atrasa 0,15 a 0,3 s e, no modo com microfone, alguns trocam para qualidade de ligação (16 kHz). Fone com fio é melhor para o ritmo.
- iPhone: o Safari pode pedir o microfone de novo ao voltar para a página.
- Sem fone, a base vaza para o microfone; a análise fica menos confiável mesmo com a guia desligada.
- Timbre, apoio respiratório, posição da língua e do palato não são medidos: nesses exercícios o app pergunta como a pessoa sentiu.

## O que ficou para depois

- Músicas conhecidas: exigem bases e melodias licenciadas (e mapa de melodia sincronizado com cada versão).
- Conta, sincronização entre aparelhos e grupo de amigos de verdade (com convite e privacidade).
- Assinatura (hipótese: o grátis ensina e permite o desafio; trilhas personalizadas e aprofundamento seriam pagos). Nada de cobrança no protótipo.
- Escolha pedagógica por modelo de IA usando as mesmas observações.
- Videokê social para festas: ver `VIDEOKE.md`.
