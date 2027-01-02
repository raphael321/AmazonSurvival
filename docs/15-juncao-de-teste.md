# Junção de teste das quatro frentes (28/12/2026)

Branch local `web-integracao`, a partir de `8377115`. Entraram, nesta ordem: `web-animais` 531b9f4, `web-aguas` 33920b5, `web-terreno` 8628926, `web-clima` 6c5c2d9 e as levas seguintes da `web-terreno`, até 02f4b70. A branch não foi enviada ao GitHub. A `claude/project-thread-61ep4w-web` e a página de jogar não foram tocadas.

## Conflitos

- `docs/07-decisoes.md`, três vezes. Ficaram os textos de todas as frentes.
- `physics3d.js`, no trecho de `naPonta`: vale a versão da terreno, que já contém a correção feita aqui.
- `main.js`, `pos.js`, `trilha.js`, `world3d.js`, `props3d.js` e `terrain3d.js` foram juntados pelo Git sem conflito.

## O que foi conferido

- O jogo abre sem erro na página. Só com teclado e câmera, o jogador vai do início até a cachoeira em 8 segundos.
- As patas escorregam o mesmo que antes da junção (média de 0,9 a 2,1 cm).
- Oito pontos de foto vistos: início, noite, campo, cachoeira, trilha, rio, caverna e onça.

## O que quebrou ou piorou

- **Pontes, resolvido:** com o passo maior nas pontas, quem entrava rente ao corrimão subia na corda e caía na água. Com a trava da terreno (64842f4), nenhuma das 18 travessias no jogo terminou em queda, e 17 chegaram ao outro lado. A que faltava está em "Pontes, resolvido na entrada".
- **Bichos parados na margem, defeito antigo, corrigido aqui (`dinos.js`):** a onça passava 20% do tempo querendo andar e sem sair do lugar perto da água; agora 6%. O Amazonssauro foi de 7% para 4%. Na encosta, correndo, o corpo flutuava até 46 cm; agora até 24. O barranco novo não piorou nada disso. Prova: `tools/estudio/barranco-bichos.mjs`.
- **Barranco novo do rio, visual (terreno):** de longe parecia um bloco cor de tijolo. A cor foi corrigida em 0fa9efd; no ponto "rio" a beirada ainda é um pouco reta.
- **Montagem do mapa mais lenta:** o pior quadro com plantas, correndo, foi de 11 para 18 ms no teste sem navegador, e o de montar o chão de 7 para 11 a 14 ms. Pode aparecer como engasgo ao correr.

## Defeitos de imagem apontados pela frente de clima

| Defeito | Na versão junta | Dona |
|---|---|---|
| Cone cinza liso no topo da cachoeira | Continua: pedras claras e lisas atrás da beirada, vistas do início | águas, com terreno |
| Peixes laranja demais | Continua no ponto "rio", em dois peixes que saltam | águas |
| Forma marrom avermelhada em "noite" (1640, 680) | Não apareceu: ali há folhas escuras de palmeira | terreno, se voltar |
| Folha gigante semitransparente em "campo" | Não apareceu na foto | terreno, se voltar |
| Folhas em pontilhado perto da câmera | Não apareceu nas oito fotos; não foi conferido em movimento | terreno |

## Quadros por segundo

RTX 4050 do notebook, 1920 x 1080, qualidade 4, sem limite de quadros. Ordem: base, junção, junção, base. Cada medida começou com a placa abaixo de 61 °C e sem o Unity usando a placa. A junção medida foi a e86ce0a; os dois últimos commits do terreno, só de cor, vieram depois.

| Trecho | Base 8377115 | Junção |
|---|---|---|
| Andando, mediana | 11,3 e 10,7 ms | 12,4 e 12,1 ms |
| Andando, 1% pior | 43,7 e 25,8 ms | 21,5 e 21,2 ms |
| Nadando, mediana | 11,2 e 10,9 ms | 12,1 e 12,0 ms |
| Cachoeira, mediana | 10,3 e 9,5 ms | 10,5 e 10,3 ms |
| Cachoeira, pior quadro | 513 e 800 ms | 18 e 17 ms |
| Ponto trilha | 90 e 97 FPS | 93 e 92 FPS |
| Ponto rio | 97 e 107 FPS | 97 e 95 FPS |
| Ponto cachoeira | 78 e 87 FPS | 91 e 96 FPS |
| Ponto campo | 98 e 103 FPS | 93 e 97 FPS |
| Ponto noite | 97 e 97 FPS | 97 e 86 FPS |

- A junção custa cerca de 1,2 ms a mais por quadro andando e fica abaixo do limite de 16,6 ms.
- As paradas longas na cachoeira aparecem na base nas três medidas feitas e em nenhuma das três da junção. Não sabemos qual mudança as tirou.
- O valor de 17,2 ms visto antes foi com a placa a 85 °C e não se repetiu.
- Com a placa quente e as fotos em sequência, o contador da tela já marcou 39 FPS na cachoeira.

## Placa quente: dez minutos de jogo seguido

Provas: cenas `longo` e `perfil` de `tools/estudio/jogo.mjs`. Mesma placa, Unity parado, 1920 x 1080.

- **Estabiliza em 67 a 72 FPS**, com a placa entre 82 e 87 °C. Não cai com o tempo.
- **Quem segura é o código, não a placa:** 13,5 ms de código contra 9 ms de placa por quadro. Os 39 a 60 FPS vistos nas fotos eram do contador logo depois de saltar de lugar, com o mapa sendo montado.
- **Defeito na resolução automática (`qualidade.js`):** com o código no limite, ela baixava a imagem até 921 x 518 e o FPS quase não subia. Esse é o modo ligado para quem joga.

Mudanças propostas, já nesta branch, todas sem mudar a imagem:

| Arquivo | Mudança | Dona |
|---|---|---|
| `qualidade.js`, `main.js` | Mede o tempo da placa e só baixa a resolução quando é ela que segura | integradora |
| `pos.js` | As luzes entram na passada da chuva; sem isso o three refazia a chave de todos os materiais a cada quadro | integradora |
| `main.js`, `props3d.js` | Matrizes de quem está parado não são refeitas | integradora |
| `terrain3d.js` | Busca de plantas vizinhas por casas de 8 x 8 | terreno |
| `physics3d.js` | Lista de sólidos por perto guardada por 0,25 s | terreno |

| Andando, 1 minuto, alternado | Antes (f583717) | Depois |
|---|---|---|
| FPS | 72 a 76 | 85 a 89 |
| Código por quadro | 12,4 a 12,8 ms | 10,6 a 10,7 ms |

Com a resolução automática corrigida, quatro minutos a 1920 x 1080 ficaram entre 88 e 92 FPS, sem baixar a imagem. `tools/estudio/vizinhos.mjs` confere que a busca nova devolve as mesmas plantas: 3000 buscas, nenhuma diferença.

Falta conferir: jogar em navegador sem o relógio da placa (Firefox, Safari), onde vale o caminho reserva da resolução automática.

Qualidade mais baixa (`NIVEL=0`, 1152 x 648), três minutos seguidos na versão final: 92 a 98 FPS. Fotos da cachoeira, campo, trilha e rio sem o tufo verde acima da queda.
A frente do terreno revisou `terrain3d.js` e `physics3d.js` e aprovou; a guarda de sólidos passou de 8 para 24 lugares, por sugestão dela. A ordem dos vizinhos mudou: vendo cada uso, só o empurrão dos bichos contra troncos soma na ordem, e a diferença é mínima.

Com a segunda rodada do clima (a18ea20: sombra do fogo, relâmpago com direção): 82 a 83 FPS andando a 1920 x 1080, placa até 85 °C; a placa gasta perto de 1 ms a mais por quadro. Console sem erros de shader andando, nos pontos de foto (com chuva e de noite) e dentro da caverna.
Não conferido aqui: o clarão do raio na tela. A cena `trovao` só avisa os bichos.

Com a beirada do rio nova do terreno (1a55bcd): 83 a 85 FPS andando, console sem erros. Bichos na margem, 148 casos cada: onça parada querendo andar 6,9% do tempo (antes 5,8%) e Amazonssauro 4,8% (antes 4,4%); a onça afunda até 30 cm (antes 22). Os pontos sorteados mudam com o terreno, então a diferença é pequena demais para concluir piora.

### Pontes, resolvido na entrada

O jogador parava rente ao corrimão na cabeceira mais alta (`ponte@-4,0`, 17 de 18 travessias). Com a guia da frente do terreno (52c7439), 30 de 30 no jogo, só com teclado, em três pontes, até 0,95 da largura para o lado negativo e 0,75 para o positivo.

A função mexida só vale para o jogador e a capivara; os outros bichos não passam por `resolve()`. A capivara mansa tinha um defeito mais antigo: com raio 20, entalava entre os postes do meio da ponte (10 de 18 travessias falhavam antes da guia, 13 com ela). Com raio 16 (`capybara.js`, também na `web-animais`, 2d46532), 18 de 18. Prova: cena `capiponte` do `jogo.mjs`. Resta um caso: numa das pontes, chamada de um lado para o outro da entrada, ela não chega. Já era assim antes.

### Águas, terceira rodada (4c57bfb)

81 a 84 FPS andando a 1920 x 1080, placa até 85 °C, console sem erros.
