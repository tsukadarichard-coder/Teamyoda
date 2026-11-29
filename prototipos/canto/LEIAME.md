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

## Jornada (29/11/2026, “como alguém pode aprender a cantar nesse app?”)

Os cursos de canto na internet são vídeos gravados: ninguém ouve o aluno. Aqui o app ouve cada tentativa e decide o próximo passo. A Jornada é o caminho principal da tela Hoje (o “Cantar uma música agora” continua):

- **Teste de partida (3 min):** ouvido (qual nota é mais aguda, sem cantar, com escada de dificuldade), região confortável (um “ô” do grave ao agudo) e achar a nota (ouvir e cantar sozinho, 3 vezes). Define o nível inicial (1 ou 2), o centro e a região da voz.
- **6 níveis**, cada um com uma habilidade medida: 1 achar a nota, 2 notas vizinhas, 3 saltos, 4 frases curtas, 5 o refrão inteiro, 6 o refrão sem a guia e sem o ponto. **Passa de nível** quem tem 2 dias diferentes com o exercício do nível feito sem a guia (≥ 3 acertos e ≥ 75%; nos níveis de música, menos exercícios).
- **Sessão diária (~10 min), montada pelo app:** aquecer (sem medida), ouvido (5 rodadas), exercícios do nível, revisões do dia e, nos níveis 1 a 3, uma frase de música.
- **A guia sai aos poucos** (por habilidade): guia alta + ponto → guia baixinha + ponto → sem guia (ouve antes, canta sozinho) → sem guia e sem ponto. Dois acertos seguidos tiram apoio; dois erros devolvem.
- **“Você acha que acertou?”** antes de cada resultado: compara a impressão da pessoa com a medida e mostra a porcentagem de “ouvido interno”.
- **Revisão espaçada:** o que a pessoa acertou sem a guia volta em 3 dias; acertou de novo, o intervalo dobra (6, 12, 24…); errou, volta no dia seguinte.
- **Evolução:** nível, ouvido (teste → agora), ouvido interno, acertos sem guia por dia e “achar a nota, dia 1 × agora” para ouvir.

Teste: teste de partida e sessão completa com voz simulada (sem erros; apoio passou de guia alta para sem guia em 4 acertos; dia não aprovado porque nenhum exercício foi sem guia, como manda a regra).

## Oito ideias “fora da caixa” (29/11/2026, “Faça todas”)

1. **Meta: a música do dia especial vira o plano** (`fluxoMeta`, `itensDaMeta`). A pessoa escolhe a música (do catálogo, do YouTube ou de uma gravação) e a data. O app acha os pontos difíceis dela (os maiores saltos, a nota mais aguda, a mais longa), avisa se passa da região da voz (e sugere o tom) e, todo dia, coloca na sessão exercícios dessa música, em 4 fases até a data: pontos difíceis separados → frases com esses pontos → refrão com guia → refrão sem guia e a **versão final** gravada.
2. **Treino sem tela** (`fluxoSoAudio`): 8 rodadas, o celular fala a instrução (voz do próprio aparelho), toca a nota, ouve e responde com som (“plim” no acerto, “ficou um pouco abaixo”). O apoio muda sozinho, como na sessão.
3. **Ouvir a afinação** (`somAfinacao` no palco): nos exercícios sem guia, um som limpo da nota “acende” no fone quando a voz chega a meio semitom dela. Liga/desliga em Evolução › Ajustes.
4. **Achar o erro** (`jogoErro`): uma frase do catálogo com uma nota errada de propósito; a pessoa toca na palavra. Fica mais difícil a cada dois acertos. Em “Quero treinar o ouvido” e, nos dias pares, 2 rodadas na sessão.
5. **A sua voz como guia** (`talvezGuardarGuia`): quando uma frase ou o refrão sai com ≥ 90% das notas certas, essa gravação vira a guia daquela parte. Aparece como “Guia: a minha melhor versão” no cantar e substitui a voz sintetizada nos exercícios com guia.
6. **Mudar o tom de uma gravação** (`transpor`: reamostragem + WSOLA): − grave / + agudo (até 4 semitons) nas gravações em Músicas, e oferecido quando a pessoa diz que ficou puxado. Teste: 220 Hz → 247,0 / 196,0 / 277,2 Hz com a mesma duração. O som fica um pouco artificial (dito na tela).
7. **Instalar e lembrete diário**: `manifest.webmanifest`, ícones, `sw.js` (só recebe o lembrete e abre a sessão; não guarda páginas). No iPhone, o app explica “Compartilhar › Adicionar à Tela de Início”; aberto pelo ícone, a pessoa escolhe a hora e liga o lembrete (Web Push, iOS 16.4+). Servidor no mesmo site do Netlify: `netlify/functions/lembrete.mjs` (assina, cancela, marca a sessão do dia como feita; só aceita endereços dos serviços oficiais de notificação) e `lembrete-envio.mjs` (de hora em hora; manda só na hora escolhida, uma vez por dia e só se a sessão não foi feita). Guarda só o endereço de entrega do aparelho, a hora e o fuso (Netlify Blobs, loja `lembretes`). Chaves VAPID nas variáveis do site (`VAPID_PUBLIC`, `VAPID_PRIVATE`). Regras testadas em `_lembrete-regras.mjs`; a entrega real ainda não foi testada num iPhone.
8. **Meu antes e depois** (`montarFilme`, Evolução): um áudio com o “achar a nota” do dia 1, o primeiro refrão, o “achar a nota” de agora e o refrão mais recente, com um sininho entre eles; dá para ouvir e compartilhar (WAV).

Publicar este site: a pasta de publicação é `publico/`, montada pelo `netlify.toml` desta pasta (não é o site do Team Yoda).

## Treinar com músicas do YouTube

Em **Músicas › Do YouTube**: cole o link, escolha o trecho (4 a 30 s) e o app:

1. **Aprende a melodia pelo microfone.** Sem fone, o vídeo toca pelo alto-falante e o app extrai a melodia principal (a voz do cantor) da mistura: soma de harmônicos no espectro, preferência pela linha mais aguda e contínua, notas por trechos estáveis. O app não tem acesso ao som do vídeo (o player é do YouTube) e **guarda só as notas**, nunca o som.
2. **Pede confirmação de ouvido**: “O que eu entendi” (voz sintetizada cantando as notas) ao lado de “O original”. Só treina numa melodia que a pessoa confirmou.
3. **Treina igual às músicas próprias**: com fone, a pessoa canta junto com o vídeo (que começa 2 s antes do trecho), com o ponto da voz sobre as faixas da melodia aprendida; resultado, um foco, escada “ô” → **ouvir e repetir** (ouve a frase no vídeo e canta sozinho) → **junto com o vídeo**, comparação e Evolução. Sem fone, tudo vira “ouvir e repetir”, porque o microfone ouviria o vídeo no lugar da voz.

**Atenção, teste real de 29/11/2026: no celular, o app não ouviu o vídeo tocando no próprio celular.** Com o microfone ligado, Android e iPhone entram em “modo ligação”: abaixam ou desviam o som do vídeo e o filtro de eco do sistema apaga esse som antes de chegar ao app (o app pede o microfone sem filtro, mas muitos aparelhos aplicam mesmo assim). Por isso o caminho principal agora é **tocar o vídeo em outro aparelho** (computador, TV, tablet, outro celular):
- o app mostra o link do vídeo começando 3 s antes do trecho (`youtu.be/ID?t=…`), com botão de copiar;
- a pessoa toca em “Começar a ouvir” e dá play no outro aparelho; o app acha sozinho o instante em que a música começou (`inicioDaMusica`) e alinha a melodia ao vídeo (teste com música sintética: notas a no máximo 0,02 s do tempo certo; reconhece “o vídeo já estava tocando” e “não ouvi nada”);
- se o vídeo não começou exatamente no ponto do link (por exemplo, começou sozinho e foi pausado), na primeira vez que a pessoa canta com o fone o app procura em ±3 s onde a voz dela mais combina com a melodia e corrige o mapa (`alinharPorVoz`; teste: recuperou desvios de 1,2 s e −0,8 s com erro de 0,02 s e não mexeu quando o tempo já estava certo).
- **iPhone (confirmado pelo Richard em 29/11/2026: o som saía no alto-falante, mas o app não ouvia):** o cancelamento de eco do iOS apaga do microfone o som do próprio aparelho e o Safari não deixa desligar. No iPhone o app só oferece “outro aparelho”.
- O modo pelo alto-falante do próprio celular continua como segunda opção, e a tela de falha mostra o volume que o microfone ouviu.

**Com um aparelho só (pedido do Richard em 29/11/2026: “nem sempre posso tocar em outro aparelho”): gravação da tela ou arquivo de áudio.** A pessoa grava a tela do iPhone enquanto a música toca no YouTube (ou escolhe um mp3, um áudio do WhatsApp, o professor cantando a frase) e escolhe o arquivo em Músicas. O app lê o som direto do arquivo (`decodificar`, sem microfone: o cancelamento de eco não atrapalha), extrai a melodia do som digital, pede a confirmação de ouvido e guarda no aparelho só o trecho (do início −3 s ao fim +1,5 s) para tocar no treino. No treino o próprio app toca o trecho com sincronia exata (`fonteArquivo`, ramo `arq` do palco), como nas músicas próprias. No iPhone esse cartão aparece primeiro. Teste: arquivo WAV sintético → trecho marcado sozinho (≤30 s) → melodia → cantar → escada → comparação; ao recarregar a página, o trecho continua disponível. Falta testar com uma gravação de tela real (formato .mp4/.mov do iPhone).

Limites honestos:
- Funciona bem quando a voz do cantor se destaca. Com instrumentos mais altos que a voz, a extração pode pegar outra linha; karaokê sem voz não tem melodia para aprender (às vezes o app pega um instrumento, por isso a confirmação de ouvido).
- Não dá para mudar o tom de um vídeo. O app explica as saídas: cantar uma oitava abaixo/acima (ele entende) ou treinar com outra versão do YouTube.
- Só tocam vídeos que o dono deixa incorporar; os outros mostram o aviso do YouTube.
- Busca dentro do app exigiria a chave da API de dados do YouTube: por enquanto a pessoa procura no YouTube e cola o link.
- A sincronia usa o relógio do player (`getCurrentTime`); a análise procura o melhor encaixe de cada frase (até ~0,45 s) e não comenta o tempo da entrada nos trechos do YouTube.
- iPhone: com o microfone aberto, o iOS pode mandar o som do vídeo para o alto-falante de ligação; ainda não testado.
- Nesta máquina de desenvolvimento o YouTube é bloqueado: o fluxo foi testado com um player falso que imita a API oficial e com uma música sintética (voz + acordes + baixo). Com a voz no mesmo volume dos acordes, a extração acertou 11 de 11 notas; com os acordes no dobro do volume da voz, 7 de 11. Falta testar com vídeos reais.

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

- Músicas conhecidas com base própria e mudança de tom: exigem bases licenciadas. (Treinar em cima do vídeo do YouTube já funciona, sem mudar o tom.)
- Busca de músicas dentro do app (API de dados do YouTube, com chave).
- Conta, sincronização entre aparelhos e grupo de amigos de verdade (com convite e privacidade).
- Assinatura (hipótese: o grátis ensina e permite o desafio; trilhas personalizadas e aprofundamento seriam pagos). Nada de cobrança no protótipo.
- Escolha pedagógica por modelo de IA usando as mesmas observações.
- Videokê social para festas: ver `VIDEOKE.md`.


## Estado em 29/11/2026 (pausa pedida pelo Richard)

**No branch, ainda não publicado no Netlify** (o site no ar é a v9):
- **v10, identidade visual:** logo oficial (com fundo transparente; símbolo nos ícones do app), tema grafite/marfim/laranja centralizado no `<style>`, Fredoka nos títulos e Rubik no texto, botões com estados (pressionado, foco, carregando, desabilitado), Hoje com o cartão laranja do treino do dia, “Meu repertório” e “Buscar no YouTube”, tela Treinos de voz, player com onda e progresso, painel “Melodia não captada”.
- **v11, sessão de frase:** escolher a frase → aviso de comparação disponível → cantar → uma orientação (nota abaixo/acima, entrada fora do tempo ou fim curto; a palavra da letra só aparece quando a sincronia é confiável) → “Ouvir a nota / Cantar a nota / Voltar à frase” (a guia toca antes e para; não toca durante a sua vez) → comparação “Primeira tentativa / Nova tentativa / Ouvir referência” com margem de incerteza (“As duas tentativas ficaram próximas”) → salvar. Histórico por frase em `S.p.pratica` (música, início/fim, referência e versão, tom, velocidade, tentativas) e “Frases praticadas” em Evolução com retomada. Karaokê para vídeo sem melodia conferida (grava e deixa ouvir, sem nota). Fechar durante a gravação descarta. Suspende a avaliação quando o vídeo trava (sincronia) ou quando, sem fone, o microfone só ouviu o som do app. Avisa quando o aparelho não deixa salvar.
- **Testes passados** (voz simulada): nota certa, nota abaixo, entrada atrasada, silêncio, mesmo erro duas vezes (“próximas”), música do catálogo, vídeo sem guia (karaokê), melodia não captada, microfone negado, retomada depois de reabrir, dados antigos, fechar durante reprodução e gravação; bateria antiga (análise, refrão inteiro, 11 exercícios, Jornada) sem erros. Larguras de 320 px, iPhone e computador sem controles abaixo de 44 px.
- **Ao retomar:** rodar de novo o teste do percurso completo (o último foi interrompido pela pausa logo depois de uma correção nos botões da comparação), publicar no site `canta-comigo-prototipo` e testar num iPhone de verdade (microfone, gravação de tela, YouTube com o microfone ligado, lembrete).
- O plano em Markdown enviado como link do ChatGPT não abriu (precisa de login); a v11 seguiu a especificação escrita na mensagem.
