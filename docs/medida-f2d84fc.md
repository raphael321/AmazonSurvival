# Medida de f2d84fc (28/12/2026)

RTX 4050, 1080p, qualidade 4. Nenhum erro de console. Dois pontos ainda precisam de conserto: a onça na rocha da cachoeira e a sombra da caverna.

## FPS andando
Seis lugares, mesmo ponto e rumo, uma abertura por rodada, versões alternadas (cena `andando`).

| Versão | 1ª rodada | 2ª rodada |
|---|---|---|
| f2d84fc | 83,8 | 80,2 |
| 741f1f4 | 82,2 | 81,7 |
| ddbac03 | 90,0 | 89,3 |

A malha leve de sombra não mostrou ganho visível. A placa chegou a 86 °C, então as segundas rodadas podem estar um pouco piores.

## Custo do barranco
`barranco` e `barranco-longe` escondidos na mesma abertura, alternando duas vezes em cada lugar (`BARRANCO=1`).

| | FPS | Placa | JavaScript por quadro |
|---|---|---|---|
| f2d84fc com barranco | 82,2 | 10,7 ms | 11,4 ms |
| f2d84fc sem barranco | 86,0 | 10,2 ms | 10,9 ms |
| ddbac03, logo depois | 87,8 | 9,8 ms | 10,7 ms |

- O barranco explica mais ou menos metade da diferença, e é desenho na placa. O JavaScript inclui a espera pela placa, por isso acompanha o quadro.
- `world.update`, onde a montagem deve cair, ficou abaixo de 1 ms por quadro em média. A montagem isolada não foi medida.
- São 23 a 28 malhas, com 166 a 202 mil triângulos no total, contando as fora da câmera. Em 741f1f4 eram 145 a 177 mil.
- O resto aparece mais no ponto 420, 860: sem o barranco a placa ainda leva cerca de 11,4 ms, contra 10,2 em ddbac03. Suspeita, não testada: as plantas do paredão.
- Quadros soltos de 200 a 460 ms aparecem nas três versões. Causa não encontrada; pode ser o teletransporte do teste.

## Sombra da caverna
Seis aberturas (cena `chave`): o shader ainda nasceu lá em duas, a 1ª e a 3ª, em `m:blocos_musgo`. Na 1ª nasceu também a sombra de `raizes`, não instanciada. Nas outras quatro ele já existia, criado por `f:matacao__R`.

Chave completa, copiada da medida de 741f1f4 (em f2d84fc só o dono e o tipo foram conferidos):

```
depth,highp,srgb-linear,false,,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,,false,false,0,,2,5,0,0,1,0,1,1,0,0,0,1,0,0,0,3201,3,144384,srgb,onBeforeCompile() {
  }
```

Esperar três mapas de sombra não garante. Sugestão: forçar no ensaio uma peça instanciada opaca e uma `raizes` dentro da câmera da sombra, ou compilar as duas direto.

## Onça
- **Rio:** saiu dos dois lugares sem saída testados e começa a subir cerca de 5 s depois de solta. A subida ficou natural, quadro a quadro.
- **Cachoeira, defeito novo:** `spotFor` não consulta `naRocha`. De 16 onças postas pelo `spotFor`, a 250 a 600 unidades do jogador (cena `cerco`), 4 passaram os 40 s inteiros dentro da área proibida, sem conseguir sair (pararam, por exemplo, em 1425,1707; 1195,1412; 1243,1340). Outras 4 ficaram lá menos de 1 s.
- Posta em (1108, 1428), agora proibido, ela não anda, em vez de atravessar a pedra. Em (1060, 1380), água funda, também não sai.
- No jogo as novas nascem a 2600 a 4200 do jogador, então deve ser mais raro. O Amazonssauro usa o mesmo `spotFor`.
- Sugestão: `spotFor` recusar `naRocha`, e quem já estiver dentro poder andar para fora.
