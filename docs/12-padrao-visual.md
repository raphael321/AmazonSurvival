# Padrão visual do navegador (vale para todas as frentes)

Pedido do Raphael (2026-12-27): imagem de nível AAA em todos os objetos, sem mudar a jogabilidade, a 60 FPS. Referência de visual: **Green Hell** (só para comparar, sem copiar arquivos nem marca): mata em camadas, feixes de luz pela copa, sombra funda com detalhe, ar úmido, verdes variados e pouco saturados, tudo molhado e sujo.

## Material

1. Todo objeto sólido usa `MeshStandardMaterial` (ou shader próprio que siga o item 4), com relevo e aspereza. Metal só em metal.
2. Mapa novo compacto: `nome_nr.webp` com R, G = normal (OpenGL, Y para cima), B = aspereza, A não usado. O normal Z sai de R e G. Textura de cor sem sombra pintada, entre 0,04 e 0,6 de luz.
3. Aspereza seca de referência: folha 0,45 a 0,6 · casca 0,85 · barro 0,8 · pedra 0,75 · pelo 0,8 · tecido 0,9 · pele 0,55.
4. Molhado (`uMolhado`, em `clima.js`): cor × 0,65 a 0,8; aspereza × 0,35 a 0,6, mais liso onde a normal aponta para cima. Objeto pronto em .glb: passar por `afinaMaterial` (`real.js`).
5. Luz de ambiente: vem do céu do momento (`scene.environment`, frente de clima). Material padrão recebe sozinho; não somar luz fixa.
6. Névoa: incluir `fog_vertex` e `fog_fragment`; nunca pintar a névoa à mão.

## O que cada shader próprio entrega

- Cor **linear, HDR**; termina com `#include <tonemapping_fragment>` e `#include <colorspace_fragment>` (não fazem nada na cena, servem fora dela).
- `depthWrite` ligado em tudo que é opaco ou recortado: a profundidade alimenta reflexo, oclusão e movimento.
- Nada de pontilhado fixo na tela. Para sumir aos poucos, usar o ruído `granulado(gl_FragCoord.xy + uQuadro * 5.588238)` (`reflexo.js`): o antisserrilhado temporal o desfaz.
- Nada de brilho isolado acima de 8.

## Movimento (antisserrilhado temporal e desfoque)

- A câmera é resolvida pela profundidade: chão, água, árvores e instâncias paradas **não entregam nada**.
- Vento em folha e capim: também nada (o movimento é curto e a comparação de vizinhos segura). Limite: até 3 unidades por quadro.
- Corpo que anda (esqueleto ou objeto rígido): marcar a malha com `mesh.userData.move = true`. `movimento.js` acha sozinho as marcadas, guarda a pose anterior e desenha a velocidade.
- Transparente que se move depressa (chuva, respingo, folha solta, fumaça): camada 2, desenhada depois do antisserrilhado.

## Fotos

`__game.ponto('trilha' | 'rio' | 'cachoeira' | 'campo' | 'retrato' | 'onca' | 'noite')` trava câmera, hora, clima e bicho; `__game.ponto()` solta. O "antes" é o commit 36ad371. Comparar sempre também a 390 px de largura.

## Divisão do quadro (RTX 4050 de notebook, 1080p, meta 16,6 ms, medir CPU e placa separados)

| Parte | Limite |
|---|---|
| Terreno, mata, capim e sombras | 6,5 ms |
| Pós-processamento (oclusão, feixes, temporal, desfoque, brilho, cor) | 3,0 ms |
| Águas e reflexos | 1,2 ms |
| Céu, clima e luz de ambiente | 1,2 ms |
| Pessoas e animais | 1,2 ms |
| Lógica do jogo | 1,5 ms |
| Folga | 2,0 ms |

A mata não passa de 1,3 milhão de triângulos no quadro.
