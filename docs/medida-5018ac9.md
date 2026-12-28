# Medida de 5018ac9 (29/12/2026)

RTX 4050, 1080p, qualidade 4. Nenhum erro de console. Feita na bateria: só os itens que não dependem da velocidade da placa.

## Falta medir (precisa da tomada)
- FPS e tempo de placa andando: 5018ac9, f2d84fc e ddbac03 na mesma rodada.
- O ponto (420, 860), à parte.
- O mesmo trajeto com `barranco` e `barranco-longe` escondidos.
- O tempo da onça para sair do rio.

## Sombra da caverna
Seis aberturas (cena `chave`): nenhum shader novo ao entrar na caverna, em nenhuma. Em f2d84fc nascia em duas de seis.

## Troca de detalhe do barranco
Cena `troca`: 13 percursos curtos pela margem e pelo rio, com sol das 14 h; em 11 deles houve trocas guardadas com o controle abaixo. Em cada troca guardada, o mesmo instante foi desenhado com os dois detalhes, sem o tempo andar, e outra vez com a malha escondida, para saber quanto dela aparece.

- **17 m e 21 m (800 e 1000 unidades):** não dá para ver. A mudança fica abaixo de 0,01% da tela.
- **7 m (330 unidades), andando em terra:** no máximo 0,03% da tela, sem salto visível nos lugares testados; as plantas cobrem quase toda a parede.
- **7 m, dentro do rio e perto da parede:** dá para notar, se a pessoa estiver olhando para o pé da parede. Mudou 0,11% da tela em duas trocas (percurso `rio4`, que começa em 1377, 123): um degrau claro rente à água existe no detalhe fino e some no simples, então aparece de uma vez ao chegar perto. O contorno de cima não muda.
- Sugestão, se valer a pena: incluir na versão rala a linha de pontos desse degrau, ou afastar só essa troca.

Não testado: outras horas do dia, chuva e corrida.
