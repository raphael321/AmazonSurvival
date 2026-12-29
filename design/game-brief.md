# Game Brief: Vagalume

## In your words
> "Write a 1-page design/game-brief.md for a single-screen dodge-and-collect prototype using primitives only (zero external assets)."

**Pitch:** Você é um vagalume que engorda a cada luz que pega, e precisa decidir quando parar para guardar tudo antes que algo acerte você. *(guessed)*

**Genre:** desviar e coletar, em uma tela só

**Controls:** setas ou WASD para voar em 8 direções; espaço para guardar a carga; R para recomeçar. *(guessed)*

**Question:** crescer a cada coleta faz o jogador hesitar entre "só mais uma" e "guardo agora"? *(guessed)*

**Hooks:** a carga é a pontuação e também o tamanho do alvo. Guardar rende **carga × carga**. *(guessed)*

## Look and references
- Look: noite na mata, só com formas do canvas (círculo, retângulo, triângulo, linha). Fundo azul-escuro, jogador amarelo, luzes verde-claras, perigos coral. Cada perigo tem contorno próprio, para não depender da cor. Assinatura: o brilho do vagalume cresce com a carga. *(guessed)*
- View: 2D de cima · Camera: fixa, 960 × 540, sem rolagem. *(guessed)*

## First minute *(guessed)*
Aos 0 s, há uma luz perto do jogador e nenhum perigo. Ao pegá-la, ele cresce e aparece "ESPAÇO guarda: +1". Aos 8 s, passa o primeiro tronco, lento. Aos 25 s, surge a primeira flecha. Perto dos 40 s, com 4 ou 5 luzes, o vão entre dois troncos fica apertado: guardar agora ou arriscar?

## Challenge *(guessed)*
O tronco (retângulo) cruza a tela em linha reta. A flecha (triângulo) mira onde o jogador está, avisa por 0,6 s e dispara. A partir dos 50 s, os dois vêm juntos e mais rápidos. Cada batida custa uma das 3 vidas e toda a carga.

## Core loop
- Pegar uma luz: a carga sobe 1, e o raio vai de 10 px até 40 px com 10 luzes (carga máxima).
- Desviar com um corpo maior, em vãos que não aumentam.
- Guardar: 0,5 s parado e vulnerável, depois soma carga × carga e volta ao tamanho inicial.
- Repetir, com perigos mais rápidos.

## Goal & fail state
- **Vence** quem chega aos 90 s com 250 pontos ou mais. **Perde** quem fica sem vidas ou termina abaixo disso. *(guessed)*
- Nasce no máximo uma luz a cada 1,2 s (75 por partida). Guardando de 3 em 3, o teto é 225 pontos: só vence quem arrisca cargas maiores.

## Features
- [ ] Voo em 8 direções, preso às bordas da tela
- [ ] Luzes, carga e crescimento
- [ ] Guardar com 0,5 s de risco
- [ ] Tronco e flecha com aviso
- [ ] 3 vidas, relógio de 90 s, vitória, derrota e recomeço em menos de 1 s
- [ ] Placar com pontos, vidas, tempo e quanto a carga vale agora

## Keep
- Vazio até alguém jogar.

## Avoid
- Qualquer arquivo externo: imagem, som, fonte baixada, biblioteca ou CDN.

## Out of scope
- Som, menus, recorde salvo, fases, melhorias, celular e controle.
- Qualquer ligação com o jogo principal (`game3d/`). O protótipo fica em `prototypes/vagalume/`.

## Build order
1. Voo, luzes, crescimento, guardar, tronco, vidas, relógio e recomeço: já é uma partida completa.
2. Flecha com aviso e aumento de ritmo.
3. Ajuste dos números, todos em constantes no topo do arquivo, e teste com alguém que nunca viu o jogo.

---
**Kill condition:** depois de duas rodadas de ajuste, quem joga ainda guarda de 1 em 1 ou ignora o tamanho, ou ninguém recomeça sem ser convidado. *(guessed)*

**Who it's for / what they feel:** quem tem dois minutos e quer sentir a ganância apertar. *(guessed)*
