# 11 — Amazon Survival no Unity: do zero ao Play

O jogo novo fica na pasta `unity/`. Unity **6.3 LTS** com **HDRP**, para PC com placa RTX.

> **Estado em 26/12/2026:** todo o código compila contra o Unity 6.3 e as regras do jogo passam nos testes, mas o projeto **ainda não foi aberto no Unity**. A primeira abertura no seu PC é o primeiro teste de verdade: conte com ajustes.

## 1. Instalar (uma vez só)

1. Baixe o **Unity Hub** em https://unity.com/download e entre com a sua conta. A licença **Personal** é gratuita (até US$ 200 mil de receita em 12 meses).
2. No Hub: **Installs > Install Editor > 6.3 LTS**. O projeto foi feito na versão **6000.3.31f1**; outra 6000.3 também serve (o Hub pergunta se pode converter, aceite).
3. Baixe o **GitHub Desktop** (https://desktop.github.com), entre na sua conta e clone `raphael321/AmazonSurvival`. No alto, em **Current branch**, escolha `claude/vibrant-bell-wxsx3r`.

## 2. Abrir e montar

1. Unity Hub > **Projects > Add > Add project from disk** e escolha a pasta **`unity`** (a de dentro, não a pasta inteira do repositório).
2. Abra. A primeira vez demora: o Unity importa todos os modelos e texturas.
3. Vai aparecer "O jogo ainda não foi montado neste computador". Clique em **Montar**. Se não aparecer: menu **Amazon Survival > Montar jogo**.
4. Terminou: aperte **Play** (o triângulo no alto).

Se o montador mostrar avisos, copie o texto da janela **Console** e me mande. Ele confere o tamanho de cada modelo e avisa o que não bateu.

## 3. Controles

| Tecla | Ação |
|---|---|
| W A S D | andar |
| Shift / Alt | correr / andar devagar (o bicho percebe menos) |
| Espaço | pular; na água, subir |
| C ou Ctrl | mergulhar |
| E | colher, beber, abrir, dar comida ao animal, mandar seguir ou esperar |
| Botão esquerdo | bater, usar, colocar peça |
| Botão direito | mirar com o arco |
| 1 a 8 ou roda do mouse | barra rápida |
| Tab | mochila, roupas, atributos e fabricação |
| R ou roda | girar a peça de construção |
| X (segurar) | desmontar peça |
| T | trocar tipo de flecha |
| F | montar ou descer do animal |
| B | bolsa do animal domado |
| Esc | pausa e salvar |

## 4. Primeira hora de jogo

1. Colha capim (**E**) para ter fibra e pegue pedras e galhos. **Tab** e faça o **machado de pedra**.
2. Derrube uma árvore. Faça **fogueira** e **lança** antes de escurecer: a onça caça à noite.
3. Suba de nível, faça **bancada**, **fundação**, **paredes**, **telhado** e **rede** (é onde você renasce).
4. **Domar:** o amazonssauro é manso, basta oferecer buriti. A onça precisa dormir antes: flecha com timbó, depois carne.

## 5. Ligar o Claude ao Unity (recomendado)

Precisa ser o Claude Code **aberto no PC**: a sessão da nuvem não enxerga o Unity. Se o MCP já está instalado, pule para o passo 5.

Com isto o Claude Code do seu PC vê a cena, lê o Console, aperta Play e corrige sozinho. É o que mais acelera daqui para a frente.

1. Instale o Claude Code: https://code.claude.com/docs/en/setup
2. Instale o **uv** (ele cuida do Python): https://docs.astral.sh/uv/getting-started/installation/
3. No Unity: **Window > Package Manager > + > Install package from git URL** e cole:

```
https://github.com/CoplayDev/unity-mcp.git?path=/MCPForUnity#main
```

4. No Unity: **Window > MCP for Unity > Configure All Detected Clients**.
5. Com o Unity aberto, abra o Claude Code na pasta do repositório e cole:

```
Leia CLAUDE.md, docs/11-unity.md e o fim de docs/07-decisoes.md. O projeto Unity está em unity/ e
nunca foi aberto antes: ele só foi compilado fora do Unity.

1. Confirme que você enxerga o MCP do Unity. Se não enxergar, pare e me ajude a ligar (docs/11-unity.md, parte 5).
2. Leia o Console e corrija os erros de compilação e de importação.
3. Os arquivos .meta de Assets nascem na primeira abertura: faça um commit só com eles antes de mudar o resto.
4. Rode o menu "Amazon Survival/Montar jogo" e resolva os avisos.
5. Abra a cena Jogo, entre em Play e tire screenshots do menu, da criação de personagem e do mundo.
   Confira também se os sons tocam.
6. Corrija o que estiver errado, um problema por vez, e meça o FPS em 1080p e 1440p (meta: 60).

Registre as decisões em docs/07-decisoes.md. Faça commits pequenos em português e envie para o GitHub
na branch em que o projeto está aberto.
```

## 6. Onde fica cada coisa

| Pasta (`unity/Assets/AmazonSurvival/`) | Conteúdo |
|---|---|
| `Scripts/Nucleo/` | regras puras: mapa, itens, receitas, sobrevivência, doma, encaixe da casa |
| `Scripts/Jogo/` | o jogo: terreno, plantas, céu, água, jogador, animais, construção, interface |
| `Scripts/Editor/` | importador e o menu "Montar jogo" |
| `Modelos/` | FBX, texturas e fichas |
| `Interface/` | ícones, cores e tema |
| `Shaders/Vento.hlsl` | vento nas plantas |
| `Gerado/` | criado pelo montador; não vai para o Git e pode ser refeito |

**Item ou receita novos:** `Scripts/Nucleo/Itens.cs`. **Modelo novo de animal:** coloque o `.fbx` em `Modelos/Criaturas/`, o material em `Modelos/materiais.json`, a espécie em `Scripts/Nucleo/Sobrevivencia.cs` e rode **Montar jogo**.

## 7. O que ainda falta

- **Som:** 147 arquivos em `Assets/AmazonSurvival/Sons`, ligados por `Scripts/Jogo/Som.cs`. Aprovados pela prévia `previas/sons.mp4`, mas nunca tocaram dentro do Unity. Se um som estiver ruim, diga o nome do arquivo.
  - Refazer: `python3 tools/sons/baixa.py PASTA`, `python3 tools/sons/faz_sons.py PASTA [nomes]`, `python3 tools/sons/confere.py`.
  - Mudou o código? `python3 tools/sons/confere_nomes.py` acusa som pedido que não existe.
- **Mais animais:** anta, capivara, jacaré-açu, ariranha e outros precisam de modelo.
- **Animais:** todos têm esqueleto. A harpia só fica pousada e segue o jogador com a cabeça: o modelo tem as asas coladas no corpo e precisa de outra versão, de asas abertas, para voar.
- **Caverna, cachoeira e folclore** da versão de navegador ainda não vieram para o Unity.
- **FPS real:** só dá para medir no seu PC.
