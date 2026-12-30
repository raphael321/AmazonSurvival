# 14. Marcha dos bichos de quatro patas

Vale para onça, capivara, cutia, paca e Amazonssauro. Código: `game3d/src/marcha4.js`. Prova sem navegador:
`node tools/estudio/marcha-bicho.mjs [onca|capivara|amazon|cutia|paca]`, dentro de `game3d`.

## O que saiu das pesquisas

| Bicho | O que está medido | Fonte |
|---|---|---|
| Felinos | Passo lateral de 0,21 a 0,72 m/s; a pata da frente pisa de 17 a 25% do ciclo depois da de trás do mesmo lado; as duas de trás se alternam em 51%; ciclos por segundo = 1,898 · v^0,628; tempo de apoio = 0,347 · v^-0,72 s | Gálvez-López e outros, 2011 |
| Grandes saurópodes | Frente de 31, 35 e 44% depois da de trás (três trilhas de pegadas): apoio em diagonal, nunca o passo de elefante; passadas de 2,3 a 3,4 m | Lallensack e Falkingham, 2022 |
| Cutia (corpo) | Fêmur mais curto que a tíbia e pé de trás comprido, corpo de corredora e saltadora; 3 a 6 kg, 48 a 64 cm; garupa mais alta que a frente | Esqueleto e exemplar com régua do Museu de Anatomia Veterinária da USP (Wikimedia Commons, CC BY-SA 4.0, só como referência); DOI 10.9734/ARRB/2017/30949; Wikipedia, Red-rumped agouti |
| Cutia (hábito) | Para com a cabeça erguida quando escuta algo, foge em zigue-zague para a mata, come sentada segurando a comida | Etograma de D. prymnolopha (ResearchGate 335182162); Wikipédia, D. azarae |
| Pele de titanossauro | Escamas que não se sobrepõem; rosetas com um tubérculo grande cercado de pequenos | Coria e Chiappe, 2007 |
| Pele de Diplodocus | Escamas retangulares, ovais, poligonais e redondas, até cerca de 10 mm | PeerJ 11202 |

## O que é estimativa nossa

- Ângulos da canela, do punho e dos dedos. O estudo que mede as juntas dos felinos (Day e Jayne) não abriu.
- Toda a ficha da capivara: não achamos medida publicada, partimos do felino e encurtamos o passo.
- Toda a marcha da cutia, inclusive a corrida de 6,9 m/s: não achamos medida publicada. As passadas saíram da semelhança dinâmica com bichos de outro tamanho.
- As distâncias em que a cutia percebe e foge (3,7 m devagar, 5,4 m andando, 8,8 m correndo) são escolha de jogo.
- Balanço do tronco, giro do quadril contra o ombro e atraso da cauda.
- Velocidades de troca para trote e galope.
- No jogo as escamas são maiores que as dos fósseis, para aparecerem a poucos metros.

## Como funciona

1. A ficha guarda, por velocidade (medida contra o tamanho da perna), a passada, o tempo de apoio, o atraso da frente e a altura da pata.
2. No apoio a pata fica presa a um ponto do mundo. O corpo anda por cima dela.
3. No ar ela segue uma curva até o próximo ponto de pisada, parada no primeiro e no último trecho, para não raspar.
4. A perna sai da pata para cima: canela, joelho por conta de triângulo, escápula. Se não alcança, o corpo cede.
5. Quadril e ombro giram em sentidos contrários, a cabeça compensa o balanço e a cauda vem atrasada.

## Limites que a prova confere

Escorregão da pata no apoio, pata que não alcança o ponto, ordem das pisadas, tempo no chão e tranco das juntas.
Além do passo reto: arrancar e parar, curva andando e correndo, virar parado, subir, descer, chão ondulado e atravessado.

## Cutia (29/12)

Comportamento em `pensaPresa` (`src/dinos.js`), prova em `node tools/estudio/cutia.mjs`. Fotos no jogo: cena `cutia` de `tools/estudio/jogo.mjs`.
O joelho agora aponta um quarto de volta a partir da perna; antes a direção sumia com a perna esticada na horizontal, e o galope dava trancos.
Isso vale para os quatro bichos: na prova, os trancos dos outros ficaram na mesma faixa.

A revisão independente achou e foram corrigidos: um trovão antes da primeira fuga estragava a posição e fazia os bichos sumirem;
perseguida na beira do rio, ela travava no barranco (42 de 120 casos, agora nenhum); corria por cima da água; o aviso dela escondia o de um bicho perigoso.

O tranco da perna de trás era na arrancada, não na parada: o calcanhar passava rente ao quadril e a coxa virava de uma vez. Com `folga` ele passa
por baixo, e com `troca` o galope entra mais cedo (`arrancada.mjs`: mediana de cerca de 450° para 325°; a onça fica perto de 110°). Só a cutia e a paca usam os dois.

Ainda abaixo do ideal: em algumas arrancadas o punho da frente dá um tranco de um ou dois quadros na passagem do trote ao galope;
deitada em ladeira, a barriga entra até 5 cm no chão; o tranco da corrida cresce com a velocidade (314° na régua da prova, a 6,9 m/s).

## Rodada da revisão independente (28/12)

- A sola acompanha o plano do chão (dois declives medidos em volta da pata, uma vez por apoio). Em ladeira de 0,6 o pé do Amazonssauro afundava 23 cm; agora até 2,5 cm.
- O tronco inclina 45% da ladeira de lado; o resto é das pernas.
- Amazonssauro: corpo mais alto e passada mais curta, para a perna ficar perto de uma coluna.
- Punho e joelho da onça dobram menos devagar (60%) e tudo só na corrida.
- Ao morrer, a perna solta da última pose em vez de voltar de uma vez para a pose da escultura.
- Virilha da onça: os pesos da pele são amaciados uma vez por modelo (`src/pesos.js`).

Ainda abaixo do ideal: a onça deitada fica agachada, com um vão escuro na virilha; a cauda dela tem sempre a mesma curva; a capivara não tem dedos separados;
o Amazonssauro correndo em curva deixa a pata até 15 cm fora do ponto por até meio segundo; o contorno da cabeça dele é facetado (poucos triângulos).

## Paca (29/12)

Modelo em `tools/bichos/faz.py` (`paca`), comportamento em `pensaPresa`, prova em `node tools/estudio/paca.mjs`. Fotos no jogo: cena `paca` de `tools/estudio/jogo.mjs`.

- Medidas de referência (Animal Diversity Web, GBIF, guia da UWI): 50 a 77 cm, ombro de 27 a 31 cm, pé de trás de 11 a 13 cm, garupa mais alta que a frente, 4 dedos na frente e 5 atrás, 3 a 5 fileiras de manchas claras.
- Hábitos de verdade usados no jogo: noturna, perto da água, foge para o rio e mergulha, não segura a comida com as mãos.
- Escolha de jogo, sem medida publicada: marcha, distâncias de fuga (2,9 m devagar, 4,3 m andando, 7,0 m correndo), 12 s de mergulho no máximo, dois bichos por vez e só com noite acima de 0,3.
- `limpa` na ficha da marcha levanta o pé de trás no meio da passada. Paca e cutia usam; antes o pé raspava o chão.

- Corpo em barril com perna curta: as pernas são volumes próprios que entram no tronco, e não uma pele só. Com pele única a virilha rasgava e o joelho saía pelo lombo. Na ficha da marcha, `recolhe` puxa para dentro o joelho que sobe demais e `nada` dá o centro e a amplitude da braçada.
- Água: `vau: 10` faz nadar a partir de 10 unidades de fundo; antes disso as patas pisam o leito (`leito` em `dinos.js`). Abatida no mergulho, sobe e boia. `achaTerra` escolhe a margem baixa mais perto que não seja a de quem a espantou.
- De dia ela some quando está a mais de 1950 unidades. Sem rio por perto não nasce: são 25 tentativas por vez, 1,3 ms em média.
- Fotos em quadros seguidos: cena `filme`. Acampamento à noite, com e sem paliçada: cena `acampa`.

- Encurralada (língua de areia, degrau do barranco): na segunda parada no mesmo lugar vai reto até a terra firme mais perto (`terraPerto`). Vale também para a cutia. Prova: `node tools/estudio/fugas.mjs [semente] [quantas] [paca|cutia]`; 0 paradas em 5.600 fugas da paca e 11.200 da cutia.
- `arranque: 600`: a paca acelera a cerca de 1,3 g; com 1100, como a cutia, o tranco da pata era maior.

Defeitos que restam: tranco curto da pata na arrancada (`arrancada.mjs`, 48 fases: mediana 274°, pior 369°; antes 324° e 453°) e no galope (cerca de 255° reto, 285° na curva). Mudar passada, altura do pé, folga ou dobra não melhora, e amortecer o joelho piora muito. Deitada, as pernas não ficam bem recolhidas.

## Bicho e rocha (30/12)

- `src/rocha-bicho.js`: quem anda em cima da terra segue a altura do terreno, e o terreno não sabe da caverna. `naCaverna` diz se o jogador está lá embaixo (bicho de cima e jogador de baixo não se percebem, não se mordem e não se empurram); `bocaOcupa` fecha o buraco do túnel e a pedra da boca; `rochaEntre` impede a mordida através de rocha ou penhasco.
- Tronco: `solidos` em `dinos.js` usa a forma real (`formaDoTronco`) e ignora árvore cortada.
- `contorna`: quem travou sai do canto por 2,5 s antes de voltar a encarar.
- Provas: `caverna-bichos.mjs [1|2|3]` e `tronco-bichos.mjs`, com `RAIZ=` para a versão antiga.
