# Medida de 5018ac9 (29/12/2026)

RTX 4050, 1080p, qualidade 4. Nenhum erro de console. Caverna e troca de detalhe foram conferidas na bateria; FPS, onça e corrida, na tomada, com a placa sem outro programa.

## FPS andando
Seis lugares, mesmo ponto e rumo, versões na mesma sessão (cena `andando`). Nas rodadas 3 e 4 cada abertura começou com a placa a 55 °C, então são elas que valem para comparar; nas duas primeiras a ordem pesou (a primeira abertura do dia, com a placa fria, deu 90).

| Versão | Rodadas 1 e 2 | Rodadas 3 e 4 | Média de 3 e 4 | Placa, 3 e 4 |
|---|---|---|---|---|
| 5018ac9 | 90,3 e 81,3 | 82,7 e 84,3 | 83,5 | 10,3 ms |
| f2d84fc | 83,2 e 83,2 | 83,0 e 83,5 | 83,3 | 10,3 ms |
| ddbac03 | 93,5 e 88,8 | 90,2 e 88,5 | 89,4 | 9,7 ms |

O barranco leve não mudou a média do trajeto. A diferença para ddbac03 continua em cerca de 6 FPS e 0,6 ms de placa.

## Ponto (420, 860)
O jogador anda só 1 m ali: encosta na parede e fica diante dela.

| Versão | FPS, rodadas 1 a 4 | Placa, rodadas 1 a 4 |
|---|---|---|
| 5018ac9 | 90, 82, 80, 85 | 10,8 / 10,7 / 10,9 / 10,8 ms |
| f2d84fc | 77, 80, 81, 80 | 11,6 / 11,1 / 11,3 / 11,0 ms |
| ddbac03 | 93, 92, 90, 91 | 10,0 / 9,5 / 10,0 / 9,8 ms |

Aqui a versão nova melhorou cerca de 0,4 ms de placa.

## Barranco escondido
5018ac9, mesma abertura, alternando duas vezes em cada lugar (`BARRANCO=1`).

| | FPS | Placa | JavaScript por quadro |
|---|---|---|---|
| Com barranco | 82,3 | 10,6 ms | 11,5 ms |
| Sem barranco | 85,4 | 10,2 ms | 10,9 ms |

Escondê-lo devolve cerca de 3 FPS. No ponto (420, 860) quase não muda: 74 e 75 com, 76 e 76 sem. O que ainda pesa ali não é o barranco; não descobri o que é. O número de triângulos que a cena informa não serve nesta versão, porque as malhas dividem o mesmo índice.

## Onça saindo do rio
Dois lugares sem saída, duas vezes cada (cena `sobe`): 6,9 e 10,3 s em (916, 252); 6,7 e 6,7 s em (1108, 60). Os 10 a 11 s da bateria eram em boa parte a lentidão do jogo. Numa das quatro ela ainda levou 10 s.

## Corrida em ritmos diferentes (8c9a02b)
Tecla W com Shift por 4 s, em três lugares, quatro vezes por ritmo (cena `corrida`). Os ritmos foram impostos dentro da página, em janela de teste, sem mexer no Windows.

| Distância em 4 s, unidades | 30 | 60 | 144 |
|---|---|---|---|
| 8c9a02b, chão plano | 903,6 | 903,6 | 903,6 |
| 8c9a02b, (-60, 120) | 901,0 | 900,2 | 899,7 |
| 8c9a02b, (470, 262) | 900,3 | 899,8 | 899,5 |
| 5018ac9, chão plano | 907,1 | 905,4 | 904,4 |

- Entre 60 e 144 quadros, a diferença agora é zero no plano e até 0,5 unidade (1 cm) com relevo. Depois de soltar a tecla, ela desliza 16,4 unidades em todos os ritmos; em 5018ac9 eram 12,9, 14,6 e 15,6.
- Com a imagem sendo desenhada, mesmo em 960x540 e qualidade 0, o ritmo pedido de 144 ficou entre 97 e 113, com o mesmo resultado (903,6 no plano). Os 144 da tabela foram com o desenho desligado, só com a conta do jogo. A tela dele é de 165 Hz.
- Não testados aqui: andar, pular, golpes e ladeira forte.

## Sombra da caverna
Seis aberturas (cena `chave`): nenhum shader novo ao entrar na caverna, em nenhuma. Em f2d84fc nascia em duas de seis.

## Troca de detalhe do barranco
Cena `troca`: 13 percursos curtos pela margem e pelo rio, com sol das 14 h; em 11 deles houve trocas guardadas com o controle abaixo. Em cada troca guardada, o mesmo instante foi desenhado com os dois detalhes, sem o tempo andar, e outra vez com a malha escondida, para saber quanto dela aparece.

- **17 m e 21 m (800 e 1000 unidades):** não dá para ver. A mudança fica abaixo de 0,01% da tela.
- **7 m (330 unidades), andando em terra:** no máximo 0,03% da tela, sem salto visível nos lugares testados; as plantas cobrem quase toda a parede.
- **7 m, dentro do rio e perto da parede:** dá para notar, se a pessoa estiver olhando para o pé da parede. Mudou 0,11% da tela em duas trocas (percurso `rio4`, que começa em 1377, 123): um degrau claro rente à água existe no detalhe fino e some no simples, então aparece de uma vez ao chegar perto. O contorno de cima não muda.
- Sugestão, se valer a pena: incluir na versão rala a linha de pontos desse degrau, ou afastar só essa troca.

Não testado: outras horas do dia, chuva e corrida.
