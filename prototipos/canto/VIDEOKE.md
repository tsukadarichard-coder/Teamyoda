# Videokê da festa · visão para uma fase futura

Registrado agora, **sem implementação**. A prioridade do protótipo é o treino individual.

## A situação

Um churrasco. Os amigos querem escolher karaokês do YouTube, acompanhar a letra na TV pelo espelhamento da tela, usar a caixa de som que já têm e competir.

## O que a festa precisa

- **Sala com QR Code**: até quatro celulares entram na mesma sala para identificar os jogadores e organizar a fila.
- **Fila** de quem canta e de qual música.
- **Nota automática** de afinação e ritmo para cada apresentação.
- **Ranking** individual ou por equipes.
- **Sem bônus nem desafios extras** durante a disputa: a nota é só o canto.
- **Modo equipes**: os times se alternam e o número de apresentações por equipe é o mesmo; a fila completa a rodada antes de fechar o placar.

## Música e catálogo

- Busca por link colado ou pela integração oficial com o YouTube, tocando no player incorporado só os vídeos que permitem incorporação.
- **Para pontuar é preciso um mapa da melodia sincronizado com aquela versão específica** (as notas esperadas e quando cada uma começa). O link, a letra na tela e o relógio do vídeo, sozinhos, não dizem quais notas a pessoa deveria cantar.
- Por isso, dois modos:
  - **Catálogo compatível** (com mapa de melodia): vale nota e ranking.
  - **Busca livre**: qualquer karaokê, só para cantar, sem nota.
- Treino com mudança de tom continua usando bases próprias ou licenciadas (não dá para mudar o tom de um vídeo do YouTube de forma confiável e autorizada).

## O que o treino individual já adianta

O treino já aprende a melodia de um trecho do YouTube pelo microfone (`extrairMelodia`), com confirmação de ouvido. Isso pode virar o “mapa de melodia” da festa: o mapa é capturado antes, com calma, e fica guardado para aquele vídeo. Ainda assim, durante a festa o problema continua sendo ouvir a voz limpa por cima da caixa de som.

## Por que ficou para depois (limitações que precisam de prova)

- **Caixa Bluetooth comum recebe o áudio do celular, mas não garante devolver ao app a voz cantada no microfone da caixa.** Na JBL PartyBox Encore original, o P2 (AUX IN) é uma **entrada**: não existe saída para mandar a voz de volta ao celular.
- **Captar pelo celular perto da caixa mistura voz, base e ambiente.** A base tem melodia e harmonia; o app pode medir a base no lugar da voz.
- **Quatro celulares como microfones amplificados ao vivo** somam atraso de rede e de reprodução; o cantor se ouve atrasado e o eco atrapalha.
- **Não prometer sincronismo universal**: cada TV, espelhamento e caixa tem um atraso diferente.
- **Volume não é afinação**: cantar alto não pode virar nota alta no ranking.

## Prova antes de construir

Em volume real de festa, com a caixa e o celular nas posições de uso, gravar e comparar:
1. a base sozinha (ninguém cantando);
2. a base com alguém cantando afinado;
3. a base com alguém cantando fora do tom.

Só seguir se a análise separar claramente 2 de 3 e não der nota para 1. Medir também o atraso entre o vídeo na TV, o som da caixa e o microfone.

## Caminhos técnicos a avaliar nessa prova

- Microfone com fio ou sem fio ligado ao celular de quem canta (o celular grava a voz limpa; a caixa só toca a base).
- Subtrair a base conhecida do sinal do microfone (só funciona com a base sincronizada e sem reverberação forte).
- Calibração de atraso por sala, como a das palmas do treino individual.
