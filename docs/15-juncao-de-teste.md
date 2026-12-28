# Junção de teste das quatro frentes (28/12/2026)

Branch local `web-integracao`, a partir de `8377115`. Entraram, nesta ordem: `web-animais` 531b9f4, `web-aguas` 33920b5, `web-terreno` 8628926 e `web-clima` 6c5c2d9. A branch não foi enviada ao GitHub. A `claude/project-thread-61ep4w-web` e a página de jogar não foram tocadas.

## Conflitos

- Só `docs/07-decisoes.md`, duas vezes. Ficaram os textos de todas as frentes.
- `main.js`, `pos.js`, `trilha.js`, `world3d.js`, `props3d.js` e `terrain3d.js` foram juntados pelo Git sem conflito.

## O que foi conferido

- O jogo abre sem erro na página. Só com teclado e câmera, o jogador vai do início até a cachoeira em 8 segundos.
- As patas escorregam o mesmo que antes da junção (média de 0,9 a 2,1 cm).
- Oito pontos de foto vistos: início, noite, campo, cachoeira, trilha, rio, caverna e onça.

## O que quebrou ou piorou

- **Ponte, corrigido aqui (`physics3d.js`):** com o passo maior nas pontas, quem entrava rente ao corrimão subia na corda e caía na água. O passo maior agora vale só no meio do tabuleiro. A dona do arquivo precisa conferir.
- **Ponte, já existia:** rente ao corrimão ainda se cai às vezes, mais ou menos tanto quanto na versão atual (2 de 6 travessias aqui, 3 de 12 lá). São poucas travessias, então a comparação é fraca.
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

(a medir)
