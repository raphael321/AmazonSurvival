# Junção de teste das quatro frentes (28/12/2026)

Branch local `web-integracao`, a partir de `8377115`. Entraram, nesta ordem: `web-animais` 531b9f4, `web-aguas` 33920b5, `web-terreno` 8628926, `web-clima` 6c5c2d9 e a segunda leva da `web-terreno`, d1b3b97. A branch não foi enviada ao GitHub. A `claude/project-thread-61ep4w-web` e a página de jogar não foram tocadas.

## Conflitos

- `docs/07-decisoes.md`, três vezes. Ficaram os textos de todas as frentes.
- `physics3d.js`, no trecho de `naPonta`: vale a versão da terreno, que já contém a correção feita aqui.
- `main.js`, `pos.js`, `trilha.js`, `world3d.js`, `props3d.js` e `terrain3d.js` foram juntados pelo Git sem conflito.

## O que foi conferido

- O jogo abre sem erro na página. Só com teclado e câmera, o jogador vai do início até a cachoeira em 8 segundos.
- As patas escorregam o mesmo que antes da junção (média de 0,9 a 2,1 cm).
- Oito pontos de foto vistos: início, noite, campo, cachoeira, trilha, rio, caverna e onça.

## O que quebrou ou piorou

- **Pontes, resolvido:** com o passo maior nas pontas, quem entrava rente ao corrimão subia na corda e caía na água. Com a trava da terreno (64842f4), 18 de 18 travessias no jogo terminaram sem queda.
- **Bichos parados na margem, defeito antigo, corrigido aqui (`dinos.js`):** a onça passava 20% do tempo querendo andar e sem sair do lugar perto da água; agora 6%. O Amazonssauro foi de 7% para 4%. Na encosta, correndo, o corpo flutuava até 46 cm; agora até 24. O barranco novo não piorou nada disso. Prova: `tools/estudio/barranco-bichos.mjs`.
- **Barranco novo do rio, visual (terreno):** de longe, à direita da cachoeira e no ponto "rio", ele aparece como blocos retos cor de tijolo.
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
