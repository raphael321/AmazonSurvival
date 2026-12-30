# 16 — Megascans (Fab, Epic) no jogo do navegador

Pedido do Raphael em 2026-12-30. Peças escaneadas de graça, com a Fab Standard License.

## O que a licença deixa (lida em fab.com/eula, 2026-12-30)

- Uso comercial, em qualquer motor, sem crédito obrigatório. Modificar pode.
- **Repositório só privado**: o arquivo da peça, mesmo convertido, não pode ficar onde qualquer um baixa. Conferir `gh api repos/raphael321/amazonsurvival --jq .visibility` antes de qualquer commit com peça.
- Jogo distribuído pode levar a peça dentro, mas quem joga não pode conseguir extraí-la. A página de hoje é privada. Antes de abrir ao público ou vender, empacotar os `.glb` e `.webp` das peças.
- Não misturar com material GPL ou CC-BY-SA na mesma peça. Peça marcada "NoAI" não entra em treino de IA.

## O caminho

1. Baixar da Fab em glTF, uma subpasta por peça, fora do repositório.
2. `cd game3d/tools/megascans && npm i && node converte.mjs <pasta>`. A lista fica em `pecas.json`.
3. Saem `www/assets/megascans.glb`, `www/assets/tex/scan_ms_*.webp` e `src/megascans-meta.js`. Com a lista vazia, o jogo usa as peças CC0 de sempre.

A peça nova assume nome, comprimento, eixo e apoio da antiga, então posições no mapa e colisão seguem valendo. Por enquanto o conversor só faz peça rígida (`__R`): troncos e pedras. Planta (`__S`, folha recortada e vento) entra quando houver o arquivo real para ver como vem o recorte.

## Ordem das trocas

Contagem do que ocupa a tela em `ponto('trilha')` e `ponto('campo')`: as plantas de perto e a casca das árvores grandes contam muito mais que troncos caídos e pedras, que quase não aparecem ali.

| Ordem | No jogo | Peça da Fab (id) |
|---|---|---|
| 1 | tajá | Taro (77c77f1b-b3ee-4682-9579-91237914d15b) |
| 1 | filodendro | Xanadu (088ff3a1-c25e-46a3-8d16-b1260c468212) |
| 1 | antúrio | Arrowhead Plant (8456d717-3c4e-4398-8bb4-95d47dcce345) |
| 1 | ubim | Cat Palm (f116ca04-cb6c-43c9-a74a-0b505d71ccd2) |
| 2 | casca das árvores grandes | Buttress Root (41345e44-98c5-4053-adc0-1a8cbfff3fc3) |
| 2 | chão de folhas | Moist Fallen Leaves (1eb8ff02-d0f9-4ac7-ac7b-bf6ded352635) |
| 3 | troncos caídos e pedras | os de `pecas.json` |

Limites: mata até 1,3 milhão de triângulos no quadro, 60 FPS na RTX 4050 e peso de download medido a cada troca.
