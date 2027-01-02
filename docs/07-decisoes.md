# 07 — Registro de decisões

Formato: data · decisão · motivo · alternativas descartadas. Atualize sempre que algo importante for decidido.

| Data | Decisão | Motivo | Descartado |
|---|---|---|---|
| 2026-10-30 | Gênero: survival + domar criaturas (inspirado em ARK) | Survival craft tem a melhor taxa de sucesso (20,8%) e pouca concorrência; Raphael quer ARK | Idle cripto, simulador de loja |
| 2026-10-30 | Ambientação: Amazônia | Diferenciação; quase todo survival é fantasia/zumbi | Sertão (fica como ideia futura) |
| 2026-10-30 | Tom: realista + folclore misturados | Pedido do Raphael; fauna real + megafauna fóssil + lendas | Só realista, só fantasia |
| 2026-10-30 | Plataforma: navegador primeiro | Distribuição por link, portais, Telegram depois | Steam primeiro |
| 2026-10-30 | Técnica: tudo desenhado por código em Canvas 2D, esqueleto 3D invisível + IK (estilo Dunloc Online) | Anima dezenas de criaturas reaproveitando esqueletos; leve; estilo consistente | Sprites gerados por IA (estilo @giroka_eu), Phaser, WebGL |
| 2026-10-30 | Câmera isométrica 3/4, 8 direções, estilo HQ | Referência Dunloc/Hades; leitura boa para criaturas | Top-down puro, pixel art |
| 2026-10-30 | Sem moeda digital até a v3, e só com análise jurídica | Risco regulatório (valores mobiliários, jogos de azar) | Token desde o MVP |
| 2026-10-30 | Primeira criatura do piloto: capivara | Dócil, quadrúpede, simpática e icônica | Onça (complexa demais para o piloto) |
| 2026-10-30 | Esqueleto: **um núcleo genérico** (`Frame` + IK de 2 ossos + `Rig` com marcha procedural por grupos de pés); espécie = dados (ancoragens, comprimentos, pares de passada) + função de pintura | Bípede e quadrúpede já rodam no mesmo `Rig`; nova criatura não exige motor novo. Decidido direto (sem `the-jury`) para economizar tokens | Dois sistemas separados (bípede/quadrúpede) |
| 2026-10-30 | ~~Projeção 3/4 alinhada à tela~~ → **substituída** pela isométrica em losango (ver abaixo) | — | — |
| 2026-10-30 | Paleta ganhou tons extras: casca (samaúma), pedra, açaí, pele, cabelo, calça, camisa, aço, capivara, camu-camu (ver `game/src/art/palette.js`) | Faltavam cinzas/roxos/pele na paleta base | — |
| 2026-10-30 | Fruta para domar a capivara: **camu-camu** (arbusto real da beira de rio de várzea) | Real, regional e fácil de ler (frutinhas vermelhas) | Fruta genérica |
| 2026-10-30 | Quadrúpedes: patas sempre pintadas sob o corpo; passo encurta com a velocidade | Vista de cima, pata por cima do barril parecia inseto; passo longo esticava a IK | Ordenar patas só pela profundidade |
| 2026-10-30 | Dinossauros da Amazônia Legal (Amazonsaurus, Oxalaia, Pycnonemosaurus) entram como camada **"Ecos do Cretáceo"**, depois da megafauna | Pedido do Raphael; ancora o "tier final" em fósseis brasileiros reais em vez de tecnologia futurista | Colocar dinossauros desde o MVP |
| 2026-10-30 | **Redesign para ficar fiel ao Dunloc:** isométrico em losango (45°, ~35° de elevação); terreno em tiles de 64 com **altura** (barrancos com estratos e raízes, rio afundado, borda do mapa caindo no escuro); **iluminação** de mata (penumbra, poças de sol, raios de luz, poeira, vinheta) | Raphael: "o jogo não está nada a ver com o vídeo". A thumbnail do Dunloc mostra volume (blocos) e luz dramática; era isso que faltava | Manter 3/4 chapado e só trocar cores |
| 2026-10-30 | Luz e sombra são **assadas** nos chunks do chão e nos sprites de cada objeto (pela posição); por quadro só raios de sol + poeira. Personagens não recebem a sombra assada (destacam do fundo) | Mesclar mapa de luz por quadro custava ~10 FPS; assado ficou ~60 FPS | Multiply/screen por quadro em tela cheia |
| 2026-10-30 | Gradientes são permitidos **só para luz** (poças, raios, vinheta, abismo); formas continuam chapadas em 2–3 tons com contorno | A luz é o que dá o clima do Dunloc/Hades | Proibir qualquer gradiente |
| 2026-10-30 | WASD é relativo à tela (W sobe na tela = noroeste no mundo) | Natural no isométrico | WASD alinhado aos eixos do mundo |
| 2026-10-30 | **Mundo infinito procedural** com ruído Perlin (fBm): relevo, rios (ruído "ridged", o rio corre onde o valor cruza zero), mata fechada e clareiras de sol são funções da posição; objetos por hash de tile (sem guardar estado) | Pedido do Raphael: cenário infinito que só existe enquanto se anda | Mapa fixo pintado à mão |
| 2026-10-30 | **Streaming**: chunks de vista de 512 px; visíveis pintados na hora (sem buracos), anel de pré-carga numa fila por distância com orçamento de 4 ms/quadro e **pintura fatiada** (gerador que pausa por faixa de tiles); LRU de 90 chunks e 160 blocos de objetos | Pintar um chunk custa ~10 ms; inteiro num quadro dava engasgo de 83 ms. Fatiado: pior quadro ≤ 50 ms em navegador sem GPU | Pintar tudo ao carregar; Web Worker com OffscreenCanvas (fica como próximo passo se precisar) |
| 2026-10-30 | Sprites de objetos **compartilhados** por tipo × variante × 4 níveis de luz; zoom ajustado à escala dos caches e sprites alinhados ao pixel; vento por deslocamento (skew só na moita sacudida) | Memória limitada no mundo infinito; cópia 1:1 levou de 48 para 56–59 FPS sem GPU | Um sprite por objeto; skew em todo sprite |
| 2026-10-30 | **Debugger (F1 ou `)**: controles do ruído ao vivo (escala/quantidade de morrotes, rios, mata, clareiras; densidades; seed; oitavas; pré-carga), métricas de streaming, minimapa do ruído, grade de chunks/tiles e modo voo; parâmetros salvos no navegador e copiáveis em JSON | Iterar o mundo sem mexer em código | Editar constantes no código |
| 2026-10-31 | Relevo por **mapa de altura contínuo** (referência: vídeo do André Elias): fbm(frequência, oitavas, persistência, lacunaridade) → [0,1] → ^expoente × altura máxima, quantizado em níveis de bloco; abaixo do nível da água vira lago/rio; acima da "linha da rocha" a mata vira rocha | Um só campo gera montanhas, vales e água coerentes, e é editável como no vídeo | Morrotes por limiar (sim/não) |
| 2026-10-31 | Personagens andam em qualquer nível: degrau de 1 nível sobe/desce suave; paredão de 2+ bloqueia | Leitura clara do relevo e colisão simples | Rampa livre |
| 2026-10-31 | **Oclusão por re-blit recortado**: depois de pintar uma entidade, as colunas de tile mais altas à frente dela são redesenhadas do cache do chunk, recortadas pela silhueta da coluna; e a entidade aparece como silhueta translúcida atrás da parede | O chão é cache (barato) e mesmo assim paredões cobrem o personagem como no Dunloc; o jogador nunca some | Desenhar cada tile alto como sprite ordenado (caro) |
| 2026-10-31 | Debugger no estilo Tweakpane: pastas (Terreno › Ruído/Forma/Rios, Bioma, Mundo), controle + caixa numérica, minimapa com relevo sombreado e **zoom de câmera** para editar o mapa visto de longe | Mesmo fluxo do vídeo de referência | Painel lateral simples |
| 2026-10-31 | **Vibe Jam cancelada** como objetivo. Meta: jogo bom e diferente, no navegador **e na Steam**, para vender | Pedido do Raphael | Participar da Vibe Jam 2027 |
| 2026-10-31 | **Piloto 3D em Three.js** (`game3d/`), ao lado do 2D. Reaproveita sem cópia: gerador Perlin, esqueleto/IK (agora com pés apoiados no relevo), lógica do jogador e da capivara, HUD. Terreno contínuo em chunks com streaming, objetos low-poly por código em InstancedMesh com contorno, toon de 3 tons, sol com sombra, neblina, painel Tweakpane | Raphael vai produzir coisas em 3D; Three.js abre na hora no navegador e eu consigo testar sozinho | Godot (export web pesado, editor que eu não opero) |
| 2026-10-31 | Steam: empacotar o mesmo build web com **Electron** (ou Tauri) + **steamworks.js** (conquistas, nuvem) | Um código só para navegador e desktop | Reescrever em engine nativa |
| 2026-10-31 | Bibliotecas: three, tweakpane, esbuild (build). Depois, sob demanda: gltf-transform (comprimir modelos), postprocessing (contorno/bloom/raios), three-mesh-bvh (colisão em modelos), Rapier (física), Colyseus/ws (multiplayer). Sem React Three Fiber por enquanto | Leves e focadas; cada uma entra só quando o jogo pedir | Engine/framework completo agora |
| 2026-10-31 | **O jogo será em 3D (Three.js).** `game3d/` passa a ser o jogo principal; `game/` (2D) fica como referência e fonte dos módulos compartilhados (gerador, esqueleto, entidades) até a migração completa | Raphael aprovou o piloto 3D: "bem melhor em 3D, será assim" | Seguir no Canvas 2D |
| 2026-10-31 | Modelos 3D do Raphael (Tripo) entram pelo pipeline de `docs/08-pipeline-de-modelos.md`: separar → simplificar → textura 2048 WebP → meshopt, + LOD; no jogo, material toon com a textura pintada e contorno | Original vinha numa malha só com textura 8K (~540 MB de VRAM); otimizado: ~1 MB e 26 objetos | Usar o arquivo como veio |
| 2026-10-31 | Objetos instanciados em **pools globais** (um InstancedMesh por tipo), com distância de desenho por tamanho, LOD e sombra só em médios/grandes | De 2,56 M para ~430 mil triângulos por quadro (com sombra e terreno), ~80 draw calls | Um InstancedMesh por tipo por chunk |
| 2026-10-31 | Samaúma e açaí seguem procedurais por enquanto, mas destoam dos modelos: pedir à Tripo modelos de samaúma, açaí, buriti e castanheira no mesmo estilo | Coerência visual | — |
| 2026-10-31 | Construções do Raphael (bancada, ponte, paliçada com portão, sela) no pacote `construcoes.glb`: ~950 mil → ~7,5 mil triângulos cada (123 MB → 0,7 MB + LOD); vitrine perto do início e espalhadas para pré-visualização | Ver os modelos no mundo antes de virarem sistemas (crafting, base, montaria) | — |
| 2026-10-31 | **Pontes procedurais sobre os rios**: por região de 2×2 chunks, a travessia mais curta de um rio de verdade (ruído de rio, não lagoa), com terra firme depois das margens; o modelo `ponte` é esticado e girado na travessia e o tabuleiro é andável; objetos não nascem na água nem no caminho da ponte | Pedido do Raphael: "nos rios ter pontes" | Ponte espalhada aleatória |
| 2026-10-31 | **Mapa**: minimapa no canto e mapa grande (M) com relevo sombreado, água, mata, rocha, pontes marcadas e seta do jogador; relevo amostrado do campo de altura e refeito só quando o jogador se afasta; pontes buscadas aos poucos | Pedido: "marcar no mapa" | — |
| 2026-10-31 | Build de página única reprodutível: `npm run page` (game3d/tools/build-page.mjs) embute os .glb em base64 | Publicar sem servidor (Artifact, itch.io) | Montar o HTML à mão |
| 2026-10-31 | **Física de personagem com three-mesh-bvh** (colisão contra a forma real dos modelos): corpo = cápsula empurrada para fora dos triângulos; chão = raio vertical (pisa no tabuleiro da ponte, sobe degraus de até 20); gravidade e pulo (Espaço); quem cai na água funda nada até sair. Construções, troncos, tocos, pedras e a ponte colidem pela malha; árvores seguem com círculo no tronco | Pedido: andar na ponte de verdade e passar pelo vão do portão da paliçada. Custo medido: ~0,23 ms/quadro | Rapier (motor de física completo, ~10× mais pesado; fica para quando houver objetos dinâmicos) |
| 2026-10-31 | Ponte posicionada pela **altura medida do tabuleiro** (raios sobre o próprio modelo), não por estimativa | Tabuleiro exatamente na altura das margens | Metade da altura do modelo |
| 2026-10-31 | **Vento global por ruído Perlin**, o mesmo campo na GPU (Perlin clássico em GLSL) e na CPU (partículas): direção que muda devagar + rajadas em faixas que viajam no sentido do vento | Grama, árvores, traços e fumaça se movem juntos e coerentes | Animações independentes por objeto |
| 2026-10-31 | **Gramado em volta do personagem** (como a referência): folhas instanciadas presas ao mundo em células de 128; só existem as células dentro do raio (vagas reaproveitadas), e no shader a folha encolhe na borda do círculo; dobra com o vento e abre quando o personagem passa | Grama densa sem custo no mundo infinito | Grama em todo o mapa |
| 2026-10-31 | **Árvores e moitas balançam** por patch de shader (deslocamento ∝ altura², com tremor); o contorno de tinta usa o mesmo patch; pedras, troncos e construções ficam firmes | Vento visível na mata sem custo de CPU | Animação por esqueleto nas árvores |
| 2026-10-31 | **Água azul com rio correndo**: shader com mapa de profundidade + direção do fluxo (tangente ao traçado do ruído de rio), flowmap de duas fases, raso claro/fundo escuro, espuma branca na margem, brilhos que correm com o fluxo; mapa refeito em fatias | Pedido do Raphael (água azul, rio passando) | Plano de cor única |
| 2026-10-31 | **Traços brancos do vento** (fitas estilizadas que seguem o campo com volteios de ruído) e **fogueira com fumaça** levada pelo vento | Pedido: "partes brancas do vento, na fumaça" | — |
| 2026-10-31 | **Câmera em terceira pessoa** como padrão (referência: vídeo enviado pelo Raphael, câmera de aventura em mundo aberto): atrás e baixa, girada pelo mouse (clique trava; Esc solta; botão direito arrasta), roda = distância, não entra no terreno; WASD relativo à câmera; **V** alterna para a visão tática de cima | Pedido do Raphael | Só a visão tática |
| 2026-10-31 | **Árvore entre a câmera e o personagem some** (volta quando sai da linha de visão; a colisão continua); spawn longe de samaúma | Câmera aproximando colava no tronco/sapopemas | Aproximar a câmera do tronco |
| 2026-10-31 | **Céu** (gradiente, sol com halo, nuvens de ruído), **névoa exponencial** com a cor do horizonte, terreno até 6 chunks com **LOD** (48/24/12) e **saias** contra frestas; objetos só nos chunks próximos; relevo padrão 1,8× mais alto | Vistas longas com verticalidade sem custo alto | Raio curto sem horizonte |
| 2026-10-31 | Vento mais calmo e natural (rajadas largas e lentas, tremor leve); grama com raio maior (1150) e densidade que cai com a distância | Feedback: "movimentando demais", "raio da grama feio" | — |
| 2026-10-31 | **Mata fechada andável**: só troncos colidem; árvores espaçadas (no máximo uma por casa de tabuleiro); parâmetros salvos passam para v2 | Feedback: "árvores muito próximas, não dá para passar" | Mata bloqueada |
| 2026-10-31 | **Peixes no rio**: cardumes pequenos (dourados) e pirarucus raros, a favor da correnteza, só em água funda, saltos com respingo; cauda ondulando no shader | Pedido do Raphael | — |
| 2026-10-31 | **Inclinação só limita SUBIR** (subida ÷ passo dado no centro do corpo); descer qualquer encosta é livre, acompanhando o chão (encosta muito íngreme = queda com gravidade); água funda checada em volta do corpo | Feedback: "nesse desnível ele não está descendo". Teste: 25 encostas íngremes, nenhuma travada pelo terreno ao descer | Limite de inclinação igual para subir e descer |
| 2026-10-31 | **Nado**: água funda é atravessável; o corpo boia na superfície (jogador com água no peito, capivara com o lombo de fora), balança de leve, anda a 55% da velocidade e escala a margem para sair | Pedido: "um jeito do personagem nadar nessas águas" | Água como parede |
| 2026-10-31 | Moitas, samambaias e flores sem colisão (vegetação baixa atravessável); pedras, troncos, construções e troncos de árvore seguem sólidos | Feedback: "algumas brushes o personagem trava" | — |
| 2026-10-31 | Tabuleiro da ponte com folga mínima de 16 acima da água (a ponte de cordas cede no meio) e degrau automático de 24 | Feedback: ponte afundando no rio e ponta que não atravessava | — |

## Dúvidas em aberto

- Nome final do jogo (projeto chama-se Amazon Survival por enquanto).
- Single player com save local no MVP: ok? (proposto: sim)
- Representação de povos indígenas: incluir ou não, e com qual consultoria.
- Controle no celular: joystick virtual ou toque-para-andar.
- Licença comercial dos modelos gerados na Tripo: confirmar no plano usado antes de vender na Steam.
- Oxalaia é conhecido só por fragmentos do crânio e os tamanhos dos três dinossauros são estimativas: decidir quanto de "licença artística" aceitar e deixar isso claro no Diário do Naturalista.

## 2026-10-31 — Kit de relevo (penhascos) da Tripo

- Três modelos do Raphael: `penhasco_raizes` (pilar com raízes), `falesia` (morro escarpado em camadas) e `blocos_musgo` (conjunto de blocos). Pacote `game3d/www/assets/penhascos.glb` (+ LOD), ~33 mil triângulos, textura 1024 WebP.
- A placa do "chão" que a Tripo põe embaixo é cortada no pipeline (`game3d/tools/trim-base.mjs`, triângulos abaixo de 1,5–2,2% da altura).
- Posição: grade de 4 blocos; encosta com inclinação > 0,55 → penhasco/falésia (> 0,9) ou blocos; alto dos morros → chance menor. Assentado pelo ponto mais baixo da área ocupada (não flutua na encosta). Parâmetro `cliffs` no painel (Bioma → Objetos).
- Colisão pela malha (MESH_PHYS); a câmera esconde o penhasco que fica entre ela e o jogador; o ponto inicial evita penhascos.

## 2026-10-31 — Fidelidade ao bioma (ver `docs/09-bioma-amazonico.md`)

- Rios com **cor real**: água branca (barrenta) e água preta (chá), por bacia, com fronteira nítida tipo Encontro das Águas. O azul aprovado antes continua disponível no painel ("água real" = 0).
- Sub-bosque sem capim e com chão de folhas; várzea pintada junto da água; açaí e samaúma concentrados perto dos rios.

## 2026-10-31 — Dinossauros no 3D (Ecos do Cretáceo)

- `game3d/src/dinos.js`: Amazonssauro, Pycnonemosaurus e Oxalaia desenhados por código (esqueleto procedural: coluna em corrente, pernas com IK de dois ossos + metatarso, passo com pé no chão). Proporções e cores tiradas das fichas em `refs/CRIATURAS/`.
- Todas as peças de todos os dinos em 2 malhas instanciadas com cor por instância (+ contorno): poucas chamadas de desenho.
- Comportamento: Amazonssauro manso (anda, empina para comer, deita, se afasta do jogador); Pycnonemosaurus na mata e Oxalaia na margem/rio (nada): rugem antes de atacar (aviso justo), perseguem por pouco tempo e mordem (dano e empurrão). Sem vida, o jogador acorda no acampamento; a vida volta devagar.
- População: um de cada perto do início; depois o jogo mantém até 3 amazonssauros, 1 pycno e 1 oxalaia em volta do jogador. Painel: "dinossauros" liga/desliga.
- A cor da água agora fica salva junto com os outros ajustes (sem botão de salvar: tudo grava sozinho).

## 2026-10-31 — Rios: azul alternando com barrento

- Pedido do Raphael: em vez de água preta, os rios **alternam azul e barrento** por bacia (metade de cada; fronteira nítida onde se encontram). "rios barrentos" = 0 deixa tudo azul. Fica salvo sozinho.
- Dinossauros procedurais não agradaram: o Raphael vai modelar (Tripo) a partir das vistas laterais em `refs/CRIATURAS/para-modelar/`. Os procedurais ficam até os modelos chegarem.

## 2026-10-31 — Dinossauros com os modelos do Raphael

- Modelos da Tripo (Pycnonemosaurus, Oxalaia, Amazonssauro) em `game3d/www/assets/dinos.glb` (~10 mil triângulos cada, textura 1024). O Amazonssauro foi girado 90° no pipeline (`trim-base.mjs` ganhou o parâmetro de giro) para todos terem a cabeça em +X.
- Sem esqueleto: **animação no shader de vértice**. O jogo mede no modelo os pés, o quadril, a barriga, a cauda e o pescoço; cada perna gira em volta do quadril (passo alternado e pé levantando), a cauda ondula e curva nas viradas, o pescoço ergue no rugido / abaixa para pastar, e deitado as pernas encolhem. O corpo inclina com o terreno (limitado a ±17°). Os procedurais continuam como reserva enquanto os modelos carregam.
- Comprimento no jogo: Pycnonemosaurus 430, Oxalaia 560, Amazonssauro 600 unidades (~9, 12 e 12,5 m).
- Regra do Raphael: **carnívoros atacam** quem chega perto (com rugido de aviso); **herbívoros só atacam se forem atacados** (golpe de facão deixa o bicho furioso por 25 s). Saurópode revida pisoteando.

## 2026-10-31 — Animais com esqueleto (auto-rig da Tripo)

- Fluxo: no Tripo, **3D Rigging → Other** (não Humanoid) → escolher animações → exportar GLB com esqueleto. Conferimos o arquivo antes (ossos, pesos, animações).
- `game3d/src/rigs.js` (`RigBody`): toca as animações prontas (ex.: `preset:quadruped:walk` da onça) no ritmo da velocidade; sem animação (Amazonssauro), os ossos são movidos por código (coxa balança, joelho dobra no balanço). Camada procedural por cima: cauda em onda e curva na virada, pescoço olha/ergue/abaixa, deitar dobra as patas. Os nomes dos ossos chegam sem `::` (`tripoSpine_0`).
- Ordem de corpo: rigado > modelo animado no shader > procedural.
- Onça-pintada entra como carnívora (ataca), na mata, ~2,4 m.
- Correções: bípedes com tronco inclinado na pose do modelo são nivelados (excesso de inclinação desfeito, pernas compensadas); inclinação no terreno limitada (±7° bípedes, ±14° quadrúpedes); rugido ergue menos a cabeça. Animais colidem entre si e com troncos e penhascos.

## 2026-10-31 — Mata fechada, caça realista, cachoeira no início, câmera travada

- **Mapa:** antes 41% água e 10% mata. Agora ~12% água e ~84% da terra em mata fechada, pouca rocha (`forestAmount` 0.75, `waterLevel` 0.8, `riverWidth` 0.022, `heightExponent` 1.4, `rockLine` 0.8). Sub-bosque com samambaias e palmeiras nas baixadas. Ajustes salvos antes voltam ao padrão (chave `params:v3`). Névoa úmida mais densa.
- **Desempenho da mata:** LOD sem contorno de tinta, LOD dos penhascos bem mais leve (~10% dos triângulos, simplificação soldando por posição), distância de desenho menor. Corrigido: moitas e pedras com modelo desenhavam também a versão procedural ("bolas" verdes).
- **Caça:** carnívoros avisam (rugido / onça encara agachada) → **rodeiam** o jogador a uma distância segura → **investem** (a onça **pula** no bote) → mordem → recuam → rodeiam de novo. Perto do alvo freiam e viram mais rápido. Desistem longe de casa. Animais atravessam água rasa e sobem encostas como o jogador (antes travavam).
- **Bug:** o 1º quadro tinha tempo negativo e deixava o Amazonssauro "bravo" sem provocação. `dt` agora nunca é negativo.
- **Cachoeira** (`game3d/src/waterfall.js`): procura um barranco alto (≥170) colado na água perto do início; cortina d'água em arco com faixas descendo, espuma no pé, névoa, pedras emoldurando; zona sem árvores na queda e na vista. O jogador nasce de frente para ela.
- **Câmera:** travada em 3ª pessoa (visão tática só no F2, para depurar); volta sozinha para trás do personagem ao andar para frente sem mexer o mouse.

## 2026-11-01 — Inventário, combate, caverna e bichos da caverna

- **Inventário** (`game3d/src/combat.js`): barra 1–4 (facão, machado, espada, arco), madeira, carne, flechas (20; **C** faz 5 flechas com 1 madeira). Arma desenhada na mão do personagem.
- **Árvores**: têm vida; o machado derruba em 3 golpes (facão 12, espada 24). A árvore **tomba** para o lado oposto ao jogador, afunda e some; dá madeira. Cortadas saem do pool, da colisão e da física (`world.cut`). Tronco da mata com colisão maior (antes dava para atravessar).
- **Animais**: têm vida e morrem (tombam de lado e ficam 40 s); abater dá carne. Golpe/flecha deixa herbívoro furioso (regra: só revida se atacado). Flechas com gravidade, cravam no chão.
- **Caverna híbrida** (`cave.js`): boca = modelo do Raphael (sem a placa do chão, ~11 mil triângulos) numa clareira perto do início; terreno com **buraco** (shader descarta) embaixo da boca; túnel (anéis com piso plano) desce por baixo do morro até um **salão** (elipsoide com ruído) com estalactites, estalagmites e cristais com luz. Dentro: física e câmera usam a malha da caverna (terreno vira teto), câmera encosta na rocha, sol some, **tocha** acende.
- **Bichos da caverna** (`cavelife.js`): **sucuri** (modelo rigado do Raphael, coluna inteira ondula), **aranha-caranguejeira** (8 patas em grupos alternados, pula no bote) e **morcegos** (asas batendo, rasante). Só percebem quem está dentro da caverna.

## 2026-11-01 — Correções da caverna

- Buraco do terreno agora é um **corredor do tamanho do túnel** (começo reto, sem tampa redonda) em vez de um círculo: acabaram os "vazios brancos" dos lados da boca. O túnel começa dentro do arco (a ponta não sai para fora).
- Fim do túnel: anéis que entravam no salão viravam paredes soltas; agora o túnel atravessa a parede só o necessário e a abertura do salão é do tamanho dele.
- O modelo da boca é vazado dos dois lados: um maciço de pedra tampa o fundo.
- Dentro da caverna o céu e a água não são desenhados (nada aparece por frestas).

## 2026-12-25 — Mapa fiel à Amazônia, visual realista e meta de 60 FPS

- **Estilo:** o 3D troca o HQ/toon por **realismo** (pedido do Raphael). Ver `05-direcao-de-arte.md`.
- **Relevo e rios** (`amazonia.js`, `field.js`): sai o ruído genérico, entra hidrografia com forma real: rios em **meandros**, **praia** na curva de dentro e **barranco** na de fora, **lagos em ferradura**, **igarapés** ramificados, **várzea**, **igapó**, **buritizal**, terra firme e serras raras. Rios barrentos e azuis continuam alternando; igarapé de terra firme corre claro. Ajustes salvos antes voltam ao padrão (chave v4).
- **Flora** (`flora.js`): 12 árvores e palmeiras (samaúma, castanheira, angelim, matamatá, ipê, árvore de igapó, açaí, buriti, paxiúba, embaúba e 2 jovens) e sub-bosque, plantados por ambiente. Modelos feitos por script no Blender (`game3d/tools/blender/`).
- **Desempenho:** quadro mais pesado no início caiu de 1,59 milhão para ~271 mil triângulos e de 459 para 178 chamadas de desenho. Planta distante vira foto, corte por planta fora da tela, sombra a cada 2 quadros e **resolução adaptativa** (`qualidade.js`). O FPS real só pode ser medido numa máquina com placa de vídeo.
- **Vista livre** (`vista.js`): flora e animais entre a câmera e o personagem se recortam.
- **Correções:** quem saía do rio perto da boca da caverna caía para fora do mundo (a caverna agora exige chegada seca e há rede de segurança); barranco até a cintura é escalável; peixes menos laranja e sempre submersos.
- **Pendente:** personagem ainda é um boneco simples e destoa do resto; precisa de um modelo humano rigado.

## 2026-12-25 — Mudança para Unity 6.3 LTS com HDRP

- **Decisão do Raphael:** mais realismo; o jogo passa para o **Unity** (PC/Steam, placa RTX, meta 60 FPS). A versão Three.js (`game3d/`) fica como protótipo jogável e referência do mapa.
- **HDRP e não URP:** tem água, nuvens, névoa volumétrica, luz em unidades reais e pele/folha translúcidas prontas. Preço: exige placa boa e não roda no navegador.
- **Escopo agora:** o básico de um survival de base e doma, com identidade própria: colher, fabricar, cozinhar, vestir, construir casa de palafita, domar, montar.
- **Mapa idêntico ao do navegador:** o gerador foi reescrito em C# e bate com o JavaScript em 4 mil pontos (diferença zero).
- **Regras separadas do Unity** (`Scripts/Nucleo`), para poder testar sem abrir o editor.
- **Cena montada por código** (menu "Montar jogo"): materiais, prefabs, céu e cena nascem dos arquivos em `Modelos/`. Trocar um modelo é trocar o arquivo e montar de novo.
- **Personagem:** corpo, peles, cabelos e roupas do MakeHuman (CC0), movimentos captados da CMU. Roupa atual e de trabalho, sem fantasia "tribal".
- **Licença:** três peças (dois cabelos e a barba) foram trocadas porque o arquivo dizia AGPL3 e o catálogo dizia CC0. Só entra o que o autor declara CC0 (ver `10-creditos.md`).
- **Timbó** aparece como sonífero de animal. É liberdade de jogo: na vida real o cipó é usado para atordoar peixes. O texto do item diz isso.
- **Revisão independente do código:** 23 pontos corrigidos antes da primeira abertura (os piores: a interface nascia antes da hora e a tecla E abria e fechava o baú no mesmo quadro).
- **Unity só pelo PC do Raphael:** a sessão na nuvem não alcança o Unity nem o MCP do PC. Teste e ajuste visual são feitos por uma sessão do Claude Code aberta no PC, com o texto pronto de `11-unity.md`.
- **Não testado:** o projeto nunca foi aberto no Unity. Ver `11-unity.md`.

## 2026-12-25 — Esqueleto dos quatro animais que faltavam

- Oxalaia, Pycnonemosaurus, sucuri e harpia ganharam ossos por código (`unity/tools/blender/esqueletos.py`), com os nomes que o `RigBicho.cs` já procura. Dispensa o UniRig (que exige placa NVIDIA de 8 GB).
- Dinos modelados no meio do passo (os dois carnívoros e o Amazonssauro) foram levados à pose neutra, senão mancam.
- **Erro antigo corrigido no Unity:** o joelho dobrava ao contrário e o pé levantava na hora do apoio. A passada agora sai do comprimento da perna. Teste com o código C# real (`unity/tools/testes/passo`): o pé de apoio escorrega menos de 0,5 cm em todas as patas. A primeira medição, no Blender, só olhava as patas da esquerda; a conta foi refeita para patas que não nascem embaixo do quadril. O protótipo `game3d/` ainda tem o erro (`src/rigs.js`, só afeta o Amazonssauro).
- Sucuri: os três tufos de mato colados no modelo foram retirados.
- Ideias de prompts de vídeo analisadas: servem boia na onda (canoa), respingo por força e som ligado à ação. Fora: LYGIA (licença gratuita não permite uso comercial).
- **Não testado no Unity.** A prévia `unity/previas/animais.mp4` é do Blender, com a mesma conta de movimento.

## 2026-12-26 — Sons do jogo no Unity

- 147 sons feitos por script (`unity/tools/sons/faz_sons.py`) a partir de 62 gravações livres; o resto é síntese. Nada de banco pago nem de gerador com crédito.
- **A mata reage:** muda com a hora, com o vento que balança as folhas e com a distância da água, e **se cala quando um predador caça por perto**. O silêncio é o aviso.
- Rugidos dos dinossauros: camadas de rosnados e bufos de cão, gato e "fera" tocados mais devagar. Berrante, tromba e baleia soavam a corneta e quase saíram.
- Passo: sai no instante em que o osso do pé vira de frente para trás, medido na animação, com som conforme o chão (folha, capim, lama, areia, pedra, madeira, água). Teste: um som por pisada de 30 a 144 quadros por segundo.
- Os ouvidos ficam perto da cabeça do personagem, não na câmera; senão o passo saía mais baixo que a mata.
- Insetos agudos baixados em até 14 dB: tomavam 80% da energia do som da mata.
- Volume geral e dos sons da mata no menu e na pausa.
- **Aprovados pelo Raphael** pela prévia `unity/previas/sons.mp4` (2026-12-26). Não trocar os sons sem pedido.
- **Não testado no Unity:** o código só foi compilado aqui.

## 2026-12-26 — Harpia de asas abertas (em avaliação)

- No modelo pousado as asas são só um relevo do corpo; não há asa por dentro para desdobrar. `harpia_voo.fbx` aproveita corpo, cabeça e pés e ganha asas e cauda novas, pena por pena, feitas por código (`unity/tools/blender/harpia_voo.py` e `harpia_penas.py`).
- 18 ossos (4 por asa), duas animações: `voar` (22 quadros) e `planar` (90 quadros). 2 m de asa a asa, 39.318 triângulos, textura extra `harpia_asas_d.jpg`.
- O modelo pousado continua igual. O jogo ainda não usa a versão de voo: falta a aprovação do Raphael e o código de decolar, voar e pousar.
- **Não testado no Unity.**

## 2026-12-27 — Harpia de voo para o navegador (em avaliação)

- `game3d/www/assets/bicho-harpia-voo.glb` (852 KB, 28.318 triângulos, 2 chamadas de desenho, clipes `voar` e `planar`). O jogo ainda não carrega este arquivo: espera a aprovação das asas.
- Mapas de cor, normal e oclusão/aspereza/metal no formato do glTF, lidos por `afinaMaterial`. É a exceção ao `_nr.webp` do `12-padrao-visual.md`, que o carregador de `.glb` não lê. Aspereza: penas 0,75 a 0,85 · patas 0,55 · bico 0,34 · garras 0,38 · olhos 0,06.
- O relevo das penas é calculado sobre o corpo em 3D, e não a partir da foto da textura: os mapas antigos (`harpia_n.jpg`) marcavam as emendas entre as ilhas.
- Para refazer: `harpia_voo.py` com o terceiro argumento (`.blend`), depois `game3d/tools/harpia/malha.py`, `mapas.py` e `exporta.py`.
- As penas saíam do `harpia_voo.py` com a face virada para dentro: o forro claro aparecia por cima e o lado de cima da asa não recebia sol. O `exporta.py` vira as faces e desenha só a frente de cada uma. O `harpia_voo.fbx` do Unity continua como estava.
- Pendente: medir no jogo, com a luz e o FPS de verdade.

## 2026-12-26 — Primeira abertura no Unity (6000.3.31f1, no PC)

- Abriu **sem erro de compilação** e o "Montar jogo" terminou **sem avisos**. Os `.meta` entraram num commit só deles.
- **Editor controlado por script, sem MCP:** `Scripts/Editor/Controle.cs` só acorda com o argumento `-controle <porta>` e atende `unity/tools/controle.js` (Play, clique, tecla, foto, FPS, sons). É o mesmo jeito do outro jogo do Raphael e dispensa instalar uv e pacote extra. Antes do Play ele guarda o jogo salvo e o devolve no fim.
- **Roupa borrada e transparente, corrigida:** a cor da peça ia num `MaterialPropertyBlock`, e com ele o HDRP errava o vetor de movimento da malha com ossos; o borrão de movimento arrastava a roupa. Agora cada cor é uma cópia do material (`Personagem.cs`). Não usar `MaterialPropertyBlock` em malha com ossos.
- **Linha dura no menu, corrigida:** o escuro virou um degradê desenhado em código, porque o USS não tem degradê.
- `controle.js` ganhou `liga` e `desliga` de um recurso do HDRP por vez, para medir o peso de cada um.
- **Primeiro FPS** (no editor, RTX 4050 de notebook, com outros programas abertos): 34 a 37 em 1080p e 24 em 1440p. Meta: 60.
- Menu, criação de personagem, caminhada e sons (mata, rio, vento, aves, passos) funcionam em Play.

## 2026-12-27 — O jogo volta para o navegador (Three.js)

- **Decisão do Raphael:** voltar para o navegador com Three.js e modelos da Tripo ou do Blender. Substitui a de 2026-12-25 pelo Unity. `game3d/` é de novo o jogo principal; `unity/` para e fica guardado, com os PRs 1 e 2 abertos.
- **Pessoas:** saíram as peças de cilindro e bola. O personagem é a malha MakeHuman já corrigida no PR 2, com ossos, roupa e nove gestos. Pernas e tronco tocam clipes separados, para golpear andando. Homem ou mulher se escolhe no painel (tecla `). Um só traje por corpo, para o arquivo ficar em 2 MB.
- **Animais:** onça, sucuri, Amazonssauro, Oxalaia, Pycnonemosaurus e tucunaré usam os modelos do projeto Unity, com relevo e aspereza. A caverna passou a usar a sucuri de verdade. Saiu o desenho por código dos dinossauros.
- **Capivara:** não havia modelo; foi modelada por script (`tools/blender/capivara.py`).
- **Passada:** o erro de `rigs.js` (joelho para o lado errado, pé no ar no apoio) foi corrigido com a mesma conta do Unity. Medido no jogo: escorregão do pé de apoio 0% no Amazonssauro e até 4% no Oxalaia correndo.
- **Oxalaia e Pycnonemosaurus:** só a cor mudou (tons de terra no lugar do preto e branco). A troca dos modelos segue em aberto com o Raphael.
- **Pirarucu:** ainda é o corpo do tucunaré alongado e escurecido; falta modelo próprio. Aranha e morcego seguem feitos por código.
- **FPS:** não medido em placa de vídeo.

## 2026-12-27 — Céu, clima e luz de ambiente no navegador

- **Uma fonte só para o tempo:** `clima.js` (`CLIMA`, `climaUniforms`, `ouveClima`). Só `tempo3d.js` escreve; terreno, água, animais e som leem. Estados: sol, nublado, chuva, tempestade, abrindo. Nada muda de um quadro para o outro.
- **Céu calculado, sem foto:** atmosfera e nuvens com volume numa textura panorâmica, um pedaço de 48 por quadro. A foto do Poly Haven saiu do `game3d/`.
- **Luz de ambiente por imagem** (`ambiente.js`): o mapa HDR sai desse céu, com a mata em volta e o chão embaixo, e é refeito a cada céu novo. Onde a luz difusa vem do mapa, a da `HemisphereLight` é descontada; shader que troca `lights_fragment_maps` pelo seu (a mata) continua com a `HemisphereLight`. O mapa é acertado para ter a mesma força e quase a mesma cor dela, em `uAcerto`. Não somar luz fixa.
- **Névoa de distância e altura** (`nevoa.js`): trocada nos trechos `fog_*` do three, vale para todo material com névoa. Os valores são objetos partilhados: mudar os campos, nunca o objeto.
- **Vento somado no tempo** (`uWindDesl`, `uWindDeslF`): direção × tempo dava um salto a cada rajada.
- **Chuva, folhas soltas, chama e fumaça na camada 2:** ficam fora dos espelhos da água e do antisserrilhado temporal.
- **Trovão e raio por código**, sem gravação; o som chega depois do clarão conforme a distância.
- **Medido** (RTX 4050 de notebook, 1080p, tempestade, com outras frentes usando a placa): pedaço do céu 0,19 ms, luz de ambiente 0,13 ms uma vez a cada 48 quadros; domo, chuva e névoa abaixo da variação da medida. Cena 3,1 ms antes e depois.

## 2026-12-27 — Terreno e mata refeitos (frente do terreno)

- **Chão:** encostas usam a foto projetada de lado (duas projeções misturadas), sem esticar; terra com relevo, torrões e manchas secas e úmidas. Microrrelevo e sulcos só acima da altura 8: a margem da água não muda.
- **Serrapilheira** (`serrapilheira.js`): folhas secas, gravetos e brotos em 3D em volta do personagem. O capim (`grass.js`) virou touceiras que recebem sombra. Os dois usam `tapete.js`, que preenche por células.
- **Plantas por código** (`mudas.js`): quatro árvores jovens, duas mudas, camu-camu e capim alto no lugar das copas em bola. `forma` troca a malha sem mudar a espécie (`sp`), porque as regras de outros arquivos olham `sp`.
- **Recorte da câmera:** a planta colada no personagem também some na frente dele.
- **Molhado:** a folha reflete o céu com a normal da própria face; na encosta o brilho é menor, senão parece plástico.
- **Crítica de arte independente** (antes da junção com a chuva): de 4,5 para 6,5. Os defeitos apontados foram corrigidos; a nota não foi refeita.
- **Tempo por quadro** (RTX 4050, 1080p, ponto inicial, chuva, com outros programas usando a placa): base 5,5 ms, com esta frente 8,2 ms (mediana). O alvo de 60 FPS é 16,7 ms. As medições variaram muito entre rodadas (até 17 ms na mata).
- **Testado no jogo:** andar, colher camu-camu e cortar três árvores jovens. Não testado: caverna e pontes.

## 2026-12-27 — Mata em material físico (frente do terreno)

- **Material:** chão, plantas, cascas, pedras, troncos, capim e folhas caídas em `MeshStandardMaterial`, com relevo e aspereza no mapa `nome_nr.webp` (`materia.js`). O brilho somado à mão (`brilho.js`) saiu. As seis camadas do chão usam uma pilha de texturas só (`CHAO_NR`), para não estourar o limite de 16 texturas por shader.
- **Luz do céu:** a difusa vem só da HemisphereLight, igual à dos cartões de longe; o mapa de ambiente entra só como reflexo, reduzido debaixo da copa.
- **Sol salpicado:** a sombra da copa tem furos escolhidos pelo ponto do chão onde o raio cai, então a mancha não anda com a câmera nem com o sol. Ajuste em `FUROS` (`materia.js`). Medido no mapa de sombra, no ponto "campo", num quadrado de 20 m: 10,6% do chão com sol antes, 36,4% com `FUROS` 0,5. O pedido é de 15 a 25%; passou para 0,6, ainda sem medir.
- **Mata em camadas:** sororoca, helicônia, filodendro, cipós e raízes feitos por código (`mudas.js`). Raízes e cipós não nascem na trilha.
- **Desempenho:** capim e folhas caídas em blocos recortados pela câmera (`tapete.js`); planta fora da vista entra só no mapa de sombra (`props3d.js`). Quadro inteiro a 1080p na RTX 4050, mediana e p95: trilha 8,4 e 10,4 ms; rio 6,8 e 8,8; campo 7,0 e 9,8. Triângulos: 1,54, 0,93 e 1,00 milhão; a trilha ainda passa do limite de 1,3.
- **Comparação cega em 390 px** (crítico sem saber qual era a nova): diferença óbvia nos quatro pontos; a nova ganhou em trilha, campo e retrato e perdeu no rio.
- **2ª comparação cega** (antes de os últimos ajustes entrarem): diferença óbvia e versão nova preferida nos quatro pontos. Notas da nova de 5 a 6,5; ainda longe de Green Hell.
- **3ª comparação cega:** nova preferida nos quatro pontos, com notas de 5 a 7 contra 3 a 4,5 da antiga. As folhas caídas mudaram de tom e tamanho depois dela.
- **Rodada 3:** na chuva, folha e casca ganham uma película que reflete só o céu aberto. Desenhar manchas ou escorridos por cima virou estampa (zebra no tronco, pele de sapo na folha); quem quebra o brilho é a normal. A folha seca encharcada fica quase plana, porque curva e lisa parecia seixo. Nos cartões de longe, cada árvore tem o seu verde e a sua altura, com tufos em andares.
- **Última medida** (1080p, quadro inteiro, qualidade fixada no nível 4, sozinho na fila; mediana e p95; milhões de triângulos): trilha 7,9 e 12,4 ms (1,24); rio 7,1 e 10,5 (1,12); campo 8,9 e 11,9 (1,07); retrato 8,3 e 12,1 (1,19); cachoeira 8,9 e 13,3 (1,12). Limite de triângulos: 1,3.
- **Brilho da folha:** o reflexo direto não passa de 0,8 da luz difusa que a folha recebe. Sem isso o luar rasante deixava a borda branca.
- **Capim e folhas caídas:** bloco afastado usa a peça com menos triângulos (`niveis` em `tapete.js`), e o tapete fica fora do espelho d'água (`semReflexo`).
- **Margem:** `vaoDoRio` (`flora.js`) tira planta alta a 1,5 m de água funda, menos em moitas espaçadas; vale também para as plantas da trilha.
- **Falta:** folha grande sem espessura, folhas caídas ainda parecidas entre si, pedra da margem com aresta dura, galhos claros e nus nas árvores do fundo.

## 2026-12-27 — Águas no navegador (rios e cachoeira)

- **Referência:** Green Hell, só para comparar. O azul de piscina saiu; rio claro é verde turvo e rio barrento é marrom-oliva, com o fundo aparecendo só no raso.
- **Reflexo da mata:** câmera espelhada própria, a 42% da resolução e refeita um quadro em cada três. Peixes, capim e partículas ficam fora dela. Fresnel e brilho do sol e da lua saem da rugosidade das ondas.
- **Fundo:** a água lê a cor e a profundidade do que já foi pintado; por isso a margem, a pedra e a perna de quem nada entram na conta da turbidez.
- **Quem entra na água** avisa por `toque-agua.js`: `tocaAgua` a cada quadro, `respingaAgua` uma vez. Vale para pessoa e bicho.
- **Margem molhada:** `beira.js` (`molhaBeira`) é a fonte única da faixa molhada, para chão, pedra e tronco.
- **Cachoeira:** paredão de arenito com musgo feito por código, com colisão; a água cai no tempo real de queda. Continua uma só no mapa.
- **Custo medido** na RTX 4050 de notebook, 1080p, relógio da placa: 0,9 ms por quadro no ponto `rio` e 0,6 ms no `cachoeira` (limite: 1,2); na CPU, 1,3 a 1,6 ms. Outras frentes estavam abertas no mesmo computador, e o valor chegou a 2,6 ms quando elas usavam a placa.
- Nada externo foi baixado: só código e texturas livres que já estavam no projeto.

## 2026-12-27 — Animais: forma, pele e movimento

- **Modelos novos por código** (`game3d/tools/bichos/`, só Python): capivara, aranha-caranguejeira, morcego e pirarucu. Substituem a capivara de `tools/blender/capivara.py`, a aranha e o morcego de cilindros e o tucunaré esticado.
- **Pelo em camadas** (`src/pelagem.js`): a malha é desenhada até 20 vezes, um pouco mais para fora a cada vez. De longe os fios se juntam em mechas, para não virar granulado. `PELAGEM.camadas = 0` desliga.
- **Material físico** (`src/pele.js`): relevo fino e aspereza na pose de descanso, regiões molhadas (olho, nariz), brilho ao longo do fio, luz que atravessa a asa e olho com córnea. A sucuri e o Amazonssauro não tinham olho visível.
- **Movimento:** galope, cabeça que segue o jogador, patas plantadas ao agachar e deitar, aranha com passo de verdade, morcego que bate, dobra a asa e dorme pendurado, pirarucu que sobe para respirar.
- **Comportamento:** trovão assusta (herbívoro foge em manada, caçador recua), chuva e noite mudam o quanto percebem, onça ferida foge.
- **Custo medido** (RTX 4050 de notebook, 1080p, resolução cheia, sem outro teste rodando): 2 onças e 2 Amazonssauros na tela somam cerca de 0,8 ms (6,7 para 7,5 ms de mediana, já com o pós-processamento), dos quais 0,3 ms são lógica e ossos no processador. O limite de 1,2 ms vale para pessoas e animais juntos. Bicho fora da vista não é desenhado, e os da caverna só aparecem com o jogador lá dentro. Peixe: só os que estão à vista, modelo leve a partir de 380 unidades, e submerso a mais de 750 não é desenhado.
- **Falta:** Oxalaia e Pycnonemosaurus esperam a decisão do Raphael e não receberam pele nova.

## 2026-12-27 — Águas com o pós-processamento novo

- A água **grava profundidade**: sem isso, névoa e feixes eram calculados até o fundo do rio e os peixes viravam silhueta. O fundo é copiado antes, então a transparência não muda.
- Gotas e respingos vão na camada 2, depois do antisserrilhado temporal. A cortina da cachoeira fica na camada 0, para aparecer no espelho.
- No ponto `rio`, a primeira versão perdeu para a antiga na comparação cega, por ser lisa e escura. Entraram ondinhas curtas da correnteza, mais reflexo e barro mais turvo.
- **Custo** na RTX 4050 de notebook, 1080p, um navegador por vez: `rio` 0,97 ms, `cachoeira` 0,91 ms, nadando no sol 1,26 ms e nadando na tempestade 1,43 ms (acima do limite de 1,2). CPU: 0,9 a 1,1 ms. Jogo entre 66 e 101 quadros por segundo.

- **Névoa só ao fundo** (27/12): começa a uns 9 m da câmera e a bruma a uns 15 m, para o primeiro plano não lavar.
- **Quadro inteiro medido** com as quatro frentes juntas (9a8305b, RTX 4050 de notebook, 1080p, qualidade 4, sem outro teste aberto), mediana e pior 5%, em ms, antes desse ajuste da névoa. Placa: rio 6,7 e 8,2 · cachoeira 8,3 e 9,9 · campo 6,9 e 8,4 · retrato 9,4 e 10,8 · onça 8,6 e 10,1 · noite 8,0 e 9,5 · trilha na tempestade 9,0 e 10,2. Processador: 8,3 a 10,1 e 12,0 a 15,2. A trilha na chuva foi medida com o jogo ainda carregando (placa 9,3 e 13,6; processador 22 e 103) e não vale como regime.
- **Nada da placa volta para o processador durante o jogo** (27/12). A nuvem na frente do sol (`Sky.medeSol`) é calculada no processador com uma cópia do ruído, lida uma vez ao abrir; quem mudar `densidade()` no shader muda também a cópia em JS. A média do céu fica numa textura de um ponto, lida pelo próprio mapa de ambiente. Medido na trilha, 1080p, com o jogo já aquecido, 10 s por medida: as leituras seguravam o jogo 45 a 66 ms no total, a pior 10,2 ms; agora zero, e a conta nova custa no máximo 0,8 ms a cada 48 quadros. O valor bate com o da placa em seis climas (diferença de até 0,006).

## 2026-12-27 — Cachoeira em fios e rio menos opaco

- A queda é uma lista de **fios** (`FIOS` em `waterfall.js`): centro, largura e, se houver, a altura da pedra em que o fio bate. A mesma lista abre os sulcos na beirada, faz a pedra avançar da face e solta névoa e gotas ali.
- O paredão quebra em **blocos** (`blocos()`), não em ruído suave, e desce aos saltos nos flancos. Cada vértice guarda se é fenda ou quina (`aFenda`), o que escurece as fendas e guia o musgo.
- A absorção do barro caiu a cerca de um quarto: no raso aparecem o fundo, as pernas e os peixes.
- Custo na RTX 4050, 1080p: `rio` 1,01 ms, `cachoeira` 0,92 ms, nado no sol 1,33 ms, nado na tempestade 1,42 ms.

## 2026-12-27 — Queda encostada no barranco (águas, rodada 3)

- O paredão continua no morro: lombo de terra atrás, taludes deitados dos lados e capoeira plantada na própria malha. Só o riacho corta um vale nele.
- Cada fio de `FIOS` pode bater em várias pedras (`bate`), com altura de saída e desvio próprios. `caminhos()` calcula a queda livre trecho a trecho, e a pedra avança até onde o fio chega.
- Jatos brancos curtos (`jatos`) no pé de cada fio, na camada 2, e espuma que sai boiando.
- Tucunarés nadam a 9–17 unidades (antes 6–10) e não saltam a menos de 300 da câmera. A água filtra também a luz que desce, então eles tomam a cor do rio.
- Custo na RTX 4050, 1080p, sozinho na fila: `rio` 1,21 ms (no limite de 1,2), `cachoeira` 1,02 ms, nado no sol 1,35 ms, nado na tempestade 1,42 ms.

- **Noite de fogo, não de azul** (27/12, rodada 3): luar, céu e horizonte noturnos quase neutros e mais escuros (céu de 2,5 para 1,25, lua de 1,7 para 1,2), névoa mais rala à noite, fogueira mais forte (de 3000 para 6000 à noite, alcance de 620 para 900) e fumaça acesa pela brasa em vez de branca.
- **O véu claro que sobra vem dos feixes** (`uFeixe`, em `pos.js`): na cachoeira ele é a névoa bege na frente da mata; à noite, um véu cinza sobre a trilha. Conferido desligando cada fonte de névoa em separado no mesmo ponto.

## 27/12: caminho da imagem, trecho de mata na chuva e caverna (integração)

- **Referência:** Green Hell, só para comparar com capturas oficiais. Faixa medida (0 a 255): mata de dia com preto (5%) de 13 a 21, mediana de 49 a 62, saturação de 0,33 a 0,54. Câmera e jogabilidade continuam as nossas.
- **Caminho da imagem** (`pos.js`): cena em HDR, oclusão e sombra de contato, névoa baixa, feixes de sol, suavização no tempo, brilho de lente, exposição medida, desfoque de movimento e AgX.
- **Exposição sem realimentação:** a medição usa só a imagem do quadro atual. Com realimentação, o brilho derivava com o tempo e as fotos de teste saíam mais escuras que o jogo na placa. As fotos agora zeram o histórico antes de medir, e a chave da exposição foi recalibrada (0,075 de dia, 0,040 à noite).
- **Pixel inválido:** NaN e infinito são trocados por zero antes do histórico; um só bastava para apagar a tela.
- **Feixes de sol só onde há desenho:** apenas na direção do sol, sem lua, e subtraindo a claridade média em volta. Claridade uniforme virava véu bege.
- **Folga do histórico proporcional à luz** (0,008 da luminância): fixa, deixava rastro do morcego na caverna.
- **Abertura:** a tela "Preparando a mata" espera modelos, texturas e materiais, para o jogo não engasgar nos primeiros segundos.
- **Pessoa** (`veste.js`): barro na barra, manchas e tecido molhado, poros, barba por fazer e fios de cabelo, tudo por código sobre os modelos existentes.
- **Caverna:** foto de rocha projetada de três lados, estalactites escorridas, cristais em prisma e um arco de pedras na emenda entre túnel e salão.

## 27/12: nada some na frente do jogador

O raphael viu coisas sumindo enquanto andava. Eram duas causas, as duas de propósito no código:

- **Recorte da vista:** toda planta com raiz no corredor entre a câmera e o personagem era apagada inteira. Saiu. Agora a câmera fica mais perto (7 m, antes 10 m) e se aproxima quando um tronco grosso ou penhasco tapa a vista. Só a folha a menos de 1,6 m da lente se desfaz. O recorte continua valendo para bichos.
- **Troca de detalhe seca:** planta do chão virava foto a 13 m e sumia a 35 m, de um quadro para o outro. Agora cada instância traz `aTroca` (`vista.js`, `props3d.js`), e uma versão entra pixel a pixel enquanto a outra sai, nos últimos 15% da distância. O modelo inteiro vai até 17 m e a foto até 46 m.
- **Qualidade automática** muda a distância do detalhe aos poucos (4% por segundo) e encurta menos.

## 27/12: pessoas andam por biomecânica

Andar, trotar e correr não vêm mais de clipe. Saem de uma ficha com fontes, com pé preso no chão e limites nas juntas. Ver `docs/13-locomocao.md`. A prova `tools/estudio/anda.mjs` roda sem navegador e falha se o pé deslizar, a junta saltar ou o ciclo não emendar.

## 2026-12-27: a arma não atravessa mais o corpo

O raphael viu a espada passando por dentro do personagem. Medido: correndo, a lâmina entrava 8 cm na coxa em 27% dos quadros, e o machado entrava 15 cm no peito durante o golpe.

- `src/empunha.js` roda depois da marcha. A ponta vai para a frente e para fora, baixa quando parado, e é afastada do tronco, da cabeça, das pernas e do outro braço. Vale para facão, espada, machado e arco.
- O machado passou a usar o golpe diagonal da espada: o clipe próprio dele passava o cabo pelo peito.
- `tools/estudio/arma.mjs` prova isso em 11 situações nos dois corpos (o arco não tem golpe) e falha acima de 1,5 cm ou de 25° de giro por quadro fora do golpe. O corpo é aproximado por cápsulas com o raio mediano da malha, então dobras soltas da roupa podem encostar.
- Fica em aberto: em alguns golpes a arma gira bastante dentro da mão, sem os dedos acompanharem.

## 2026-12-27: o começo do jogo refeito para lembrar o Green Hell

O raphael disse que o jogo não estava "nada parecido com green hell". Foco num trecho só: do ponto inicial até a beira do rio.

- **Hora e clima:** o jogo abre às 7,9 h, logo depois da chuva, com o sol entrando de frente pela mata. Antes abria numa chuva cinza. T continua mudando o tempo.
- **Cor:** contraste 1,72 e cor 1,18; céu e reflexos sem azul debaixo da copa; névoa dourada e verde de manhã. Tons no ponto inicial: preto (5%) 14, mediana 53, saturação 0,56. Faixa medida no Green Hell: 13 a 21, 49 a 62, 0,33 a 0,54.
- **Trilha:** de 1,8 a 2,7 m de largura (era de 2,6 a 3,9), com folhas cobrindo o barro. Árvore jovem fica afastada para o galho não atravessar a câmera.
- **Cachoeira:** cortina larga no meio e fios dos lados. Nenhum dinossauro nasce num cone de 28 graus para cada lado da vista inicial.
- **Fogueira:** menor, sem tronco caído por cima.
- **Crítico separado:** a cena nova está mais perto que a antiga, nota 6 no ponto inicial (antes das últimas correções). Falta fechar a margem do rio, melhorar a pele dos dinossauros, a pose do personagem e o chão molhado. A comparação foi feita sem capturas do Green Hell abertas: a rede da nuvem bloqueia a loja da Steam.

## 2026-12-28: cachoeira refeita como as de Presidente Figueiredo (águas)

Referência: fotos reais do Santuário e de outras quedas da região, só vistas, nada baixado para o jogo.

- **Queda:** uma massa larga de um lado, outra média e dois fios finos no meio. A água sai lisa e cor de chá na beirada, abre vãos e clareia ao descer.
- **Beirada:** irregular, com pedras no fio. O vale faz curva atrás, para não aparecer céu por cima da água.
- **Pé:** a água cai dentro do poço, não na margem. A ponta some na espuma em vez de terminar em linha.
- **Respingo:** nuvem baixa e densa no impacto. As plumas altas de antes pareciam capim.
- **Profundidade:** o miolo da queda grava profundidade (ver a segunda rodada, abaixo). Sem isso, a sombra de contato da rocha era pintada por cima da água.
- **Rocha molhada:** escura, com menos relevo e brilho mais largo. Com brilho fino ela parecia metal e mostrava quadradinhos.
- **Rio:** o reflexo se dissolve na vertical, e a espuma usa menos sol direto, para a sombra do paredão não cortá-la em duas cores.
- **Peixes pequenos:** nadam mais fundo e têm dorso escuro. De cima pareciam folhas laranja.
- **Revisor separado:** nota 4,5 de 10 contra o Green Hell, de memória, antes das correções da beirada, do respingo, do pé e da rocha.

## 2026-12-28: terreno e mata, rodada de qualidade

- **Árvores grandes por código** (`src/copas.js`): tufos em massas irregulares, galhos que crescem até eles, sapopemas e epífitas. As fotos de longe saem dos mesmos modelos, com `tools/foto-longe.js` e `tools/foto-longe.py`. Mudou uma árvore, refaça a folha `tex/longe.webp`.
- **Pedra por código** (`src/pedras.js`): boca da caverna e penhascos, com textura projetada dos três lados, musgo e raízes.
- **Encosta íngreme tem plantio próprio** (`ENCOSTA` e `PAREDE` em `flora.js`): as camadas comuns recusam inclinação alta, e o morro ao lado da cachoeira aparecia pelado.
- **Brilho das poças miúdas tem teto** (`terrain3d.js`): sem ele, o barro ao sol virava papel picado branco.
- **Folha rente à câmera se abaixa** em vez de ficar pontilhada (`vento` em `flora.js`).
- **Feixes de sol na caverna** (`pos.js`, `VISTA.uBoca`): o breu de dentro baixava a média de ar aberto e o buraco acendia inteiro. As amostras de dentro e logo na frente da boca não contam mais.
- **Pontes** (`physics3d.js`): o pé não cai na fresta entre as tábuas; árvore e pedra não nascem na chegada.
- **Folhiço e capim em blocos de 2 por 2 células**: menos triângulos com o mesmo desenho.
- **Críticas independentes:** 6,0 no meio da rodada e 5,7 numa segunda, de outro revisor. As correções feitas depois da segunda não receberam nota nova.
- **Em aberto:** margem sem erosão de verdade, estipes de palmeira achatados, caverna que ainda lembra um domo, trilha com 1,55 a 1,59 milhão de triângulos (meta 1,3).

## 2026-12-28: fogueira refeita e céu de temporal

Pedido do raphael: nível que surpreenda profissionais, com referências reais, conferência quadro a quadro e revisão independente.

- **Fogueira (`src/fogueira.js`):** a chama é um volume percorrido raio a raio, com passo que encurta dentro do fogo (passo fixo desenhava curvas de nível). Ela pulsa 1,75 vez por segundo e sobe mais depressa com a altura, como em chama livre. Pedras, lenha, cinza e brasas são feitas por código. Nenhum arquivo de fora foi usado.
- **Luz do fogo:** mais clara perto e com queda mais rápida. Na tempestade ela volta a aparecer no chão.
- **Fogo sem perder a cor:** à noite o `pos.js` tira cor da imagem; a luz quente agora escapa de 70% dessa perda. Sem isso o fogo saía bege.
- **Chão pisado** de cerca de 1,5 a 2,5 m em volta da fogueira (`trilha.js`), combinado com a frente de terreno.
- **Céu:** crepúsculo com azul em cima e brasa no poente; na chuva o teto é cinza, com barriga de nuvem escura; à noite o horizonte é mais claro que o morro.
- **Chuva:** véu de riscos ao longe e respingos menores, que somem com a distância. O sorteio das gotas usa `flat varying`, senão o respingo quebra em listras.
- **Brilho da noite:** as 28 capturas oficiais do Green Hell têm mediana de 21 a 59 nas cenas de noite com fogo. As nossas ficam perto de 27 a 37, então o brilho geral não mudou.
### Terreno: segunda rodada, no mesmo dia

- **Palmeiras por código** (`src/palmeiras.js`): estipe redondo com anéis, palmito, folhas de idades diferentes. A folha do atlas e a casca são pintadas por `tools/palma.py`. O buriti ainda é o modelo antigo.
- **Barranco do rio em degraus** (`amazonia.js`): só muda a altura acima da linha d'água, então o contorno do rio fica igual.
- **Caverna em lajedo** (`pedras.js`, `naRocha`): largura limitada, porque mais larga ela invadia a margem e a câmera cortava a pedra.
- **Copas**: menos cartas, tufos afastados e ramos soltos na borda; o reforço de opacidade ao longe caiu de 0,28 para 0,19, porque fechava os furos de céu.
- **Pontes**: passo maior só no meio do tabuleiro (ajuste da frente de animais) e corpo mantido no tabuleiro sobre o vão. Quem pula ainda passa. Na entrada, quem chega rente ao corrimão é levado para o meio enquanto avança; parado, não desliza. Simulação com 480 travessias: 479 passam (antes, 433). A que falha, na ponte@8,-1 a 22 do eixo, já falhava.
- **Terceira crítica independente:** 5,8, antes da correção das copas, das raízes e da pedra que cortava a tela.

### Segunda rodada das águas (28/12, madrugada)

- **Grão da queda:** gotas e riscos curtos ficam numa malha à parte, desenhada depois do antisserrilhado temporal. Dentro dele viravam borrão, e a queda parecia pano.
- **Profundidade da queda:** agora só uma faixa lisa no miolo de cada fio grava profundidade, depois da névoa. Gravar pelos furos da água desenhava um contorno em volta de cada um.
- **Forma da queda:** quase reta, sem a ondulação fixa da malha. As linhas são divididas metade por tempo e metade por altura.
- **Espuma:** escorre em línguas correnteza abaixo e se rasga em renda longe do pé. De perto tem bolhas.
- **Pedra:** mais escura e com mais relevo quando molhada, e só a face de trás faz sombra. A da frente sombreava a si mesma e saía granulada.
- **Rio:** na água turva a sombra das árvores chega desbotada. A luz se desvia na medida física.
- **Peixes pequenos:** a 22–34 de profundidade e com menos cor.
- **Água que bate na pedra:** logo depois da batida é espuma miúda, sem torção, e o lençol some nas bordas. Torcida devagar, parecia veio de mármore.
- **Salto dos peixes:** caiu de 4% para 0,6% de chance por segundo por peixe. Antes havia quase sempre um no ar, e nas fotos parecia parado.
- **Medir cintilação:** repetir com a câmera andando mais devagar. Se cai junto com a velocidade, é detalhe passando pelo pixel, não defeito.
- **Revisor separado:** notas de 3,5 a 6 antes das correções acima. Não houve nova nota depois delas.

- **Planta que virava foto perto demais:** com a qualidade automática baixa, a distância de troca encurta para 65% e a foto da ubim aparece ampliada e verde-escura na beira da cachoeira. A frente de águas viu um tufo parecido também na qualidade 4: esse caso não foi reproduzido, e falta ela confirmar se sumiu. A ubim (120 faces) agora fica como modelo até 1150, e a foto das plantas baixas ganhou a cor do modelo. Testar mata sempre também com `qualidade.n = 0`.

- **Sombra do fogo:** só o personagem, a lenha e as pedras projetam, em um mapa próprio refeito quadro sim, quadro não (`ligaSombra` em `fogueira.js`). Com a mata inteira seriam seis desenhos dela por quadro; por isso troncos e bichos ainda não fazem sombra do fogo.
- **Camada de chuva, chama e fumaça (`pos.js`):** desenhada sem o deslocamento de câmera do temporal, com média dos vizinhos na borda, e a chama entra na conta do brilho.
- **Relâmpago:** ganhou uma luz direcional do lado do raio, sem sombra. Forte demais ela pinta o chão molhado de branco; 1,1 é o limite que ficou bom.
- **Véu de chuva ao longe:** some antes de tocar o chão ou a água, porque o corte desenhava um arco no rio.
- **Fica em aberto:** os anéis da chuva no rio são discretos; os feixes de sol do amanhecer parecem fumaça laranja (`pos.js`).

- **Planta que virava foto perto demais:** com a qualidade automática baixa, a distância de troca encurta para 65% e a foto da ubim aparece ampliada e verde-escura na beira da cachoeira. Na qualidade 4 acontecia igual logo depois dos 720 de distância: oito ubins em foto, empilhadas entre 717 e 807, formavam o tufo que a frente de águas viu. A ubim (120 faces) agora fica como modelo até 1150, e a foto das plantas baixas ganhou a cor do modelo. Testar mata sempre também com `qualidade.n = 0`.
- **Plantas cedem à passagem** (`src/rastro.js`): grade de 64 por 64 casas em volta do jogador, com mola por casa, lida como textura por folhas, capim e brotos. Só cede o que está na altura do corpo; árvores não se mexem, e cipó, raiz e ramo do barranco cedem só onde encosta. Para um bicho também abrir a mata, chamar `encosta(bicho, x, y, z, meiaLargura)` a cada quadro, antes de `grass.update`. Cada folha se dobra inteira a partir do cabo e acompanha o seu talo (`prende`, na carga da flora): afastar vértice por vértice fazia folha e flor incharem. A sombra no chão não acompanha a folha empurrada.

### 2026-12-28 · Contato, golpes e ar da mata

- **Lança na tecla 5:** clique estoca, F ou botão direito arremessa, e ela fica cravada até ser recolhida. C faz outra com uma madeira. Motivo: pedido do Raphael ("usar lança").
- **Tronco no caminho se atravessa andando ou correndo**, com a mão apoiada. Descartado: só pular com espaço, porque o jogador batia no tronco e parava.
- **Oxalaia e Pycnonemosaurus saem de cena** (`GUARDADOS`, em `src/dinos.js`) até terem modelo novo. A escultura deles não aguenta ser vista de perto e estragava a primeira vista do jogo. Para voltar, basta tirar o nome da lista.
- **A névoa sob as copas é azul-esverdeada e escura**, como nas capturas do Green Hell; antes era clara e amarelada. Dourado, só com o sol baixo. A folha voltou a brilhar com o sol forte; com a lua, não.
- **Cristais da caverna viraram quartzo turvo**, com pouca luz própria. Os antigos pareciam plástico aceso.

### 2026-12-28 · Segunda rodada, depois de uma revisão independente

Um avaliador que não fez nada do jogo filmou 19 cenas e deu 5,5 de 10 contra o Green Hell. O que mudou por causa dele:

- **O golpe vai para a árvore que a mira escolheu** (`attack.alvo`). Antes, um tronco fino ao lado ganhava do grosso à frente, e as lascas saíam das costas do personagem.
- **Trocar de arma no meio do golpe cancela o golpe.** Antes a pose quebrava e o jogo parava. `arma.mjs` agora testa as trocas.
- **Facão e machado feitos por código** (`src/ferramentas.js`), com fio gasto, ferrugem e madeira escurecida na pega. Os modelos antigos ficam no arquivo para a espada e o arco.
- **Cabelo:** 1.500 fios soltos por cima da casca, raiz que desbota na testa, borda desfeita no pontilhado temporal. Pálpebra 2,6 mm mais baixa e pele menos laranja.
- **O rio molha a roupa** até onde a água chegou, e ela seca em cerca de dois minutos.
- **Troca de detalhe das árvores:** a faixa de transição só existe com a câmera andando. Parado, cada árvore fica inteira.
- **Água de longe:** menos barro e mais reflexo. Espuma de margem só onde o terreno é raso.
- **Luz:** sol mais forte em relação ao céu e curva final que abre a luz sem levantar o meio-tom. Medido na trilha às 10h e às 15h: preto 11 a 13, mediana 47 a 58, 1% mais claro 162 a 175 (capturas do Green Hell: 12 a 19, 47 a 56, 153 a 205).
- **Câmera mais perto** (5,6 m em vez de 7 m). A roda do mouse continua mudando.

- **Sombra do sol:** mapa de 3072 em vez de 2048 e filtro próprio (`src/sombra.js`). O de fábrica soma 17 leituras sem interpolar e desenhava uma grade de quadradinhos nas manchas de sol; o novo usa 16 leituras com peso contínuo.
- **Medido na RTX 4050 (d9cd210, 1080p, qualidade 4):** 82 a 86 FPS andando, com uma queda a 69 a 76 que não se repetiu, contra 77 a 84 da web-integracao. O mapa de 3072 custou 0,2 a 0,4 ms na placa. O filtro novo ainda não foi medido lá.

**Fica em aberto:** calça simples demais, chão pobre na trilha e no barranco (com a frente de terreno), Oxalaia e Pycnonemosaurus sem modelo, causa da queda de FPS que apareceu uma vez.

### 2026-12-28 · Chão da trilha e do barranco

- **Raízes são malha do chão, não planta solta** (`src/raizes.js`). Uma malha por pedaço do mapa, montada em fatias sobre os mesmos triângulos do terreno de perto. Com a altura exata do campo a raiz boiava ou sumia no meio do triângulo. As raízes antigas do barranco, que pareciam arames, saíram de `mudas.js`.
- **Pegadas são um mapa de altura em volta do jogador** (`src/pegadas.js`, 1024 × 1024, 0,8 unidade por ponto) lido pelo material do chão. As antigas da trilha são sempre as mesmas para o mesmo mapa; as do jogador saem dos pés de `passo.js` e as últimas 500 ficam guardadas. Só aparecem em barro e areia.
- **Meia encosta também recebe a foto projetada de cima.** Só de lado, a textura esticava em riscos.
- **Na sombra, o barro escurece nas frestas pela própria cor**, porque sem sol o relevo não aparece.
- **Plantas saem do tronco e depois de cada pé.** Escolher o maior empurrão parecia certo e piorava: medido, o tronco ia de 14% para 29% de planta dentro dele. Saindo de um corpo por vez, andando, o tronco ficou em 2% e os pés em 15% (antes, 24%).
- **Revisão independente:** trilha de 4,5 para 5,5 e barranco de 4 para 4,5, antes das correções abaixo; a versão final não recebeu nota nova. O que ela achou e foi corrigido: faces das raízes viradas do avesso, raiz cortada em toco na beira da poça, pegada carimbada embaixo de ponte e guardada ao trocar de mapa, marcas amontoadas, riscos na meia encosta. As raízes só são desenhadas nos pedaços de detalhe máximo.

**Fica em aberto:** barranco ainda sem blocos de terra com volume de verdade; pegadas discretas na sombra e na chuva; raiz não procura árvore do outro lado da borda do pedaço; a sombra no chão não acompanha a folha que cede; só o jogador empurra plantas e deixa pegada nova.

### 2026-12-28 · Mata fechada não esconde mais o personagem

Fora da trilha, as folhas entre a câmera e o personagem o tapavam por inteiro. Apagar planta está fora de questão (reclamação do raphael em 27/12), e chegar a câmera perto piorou, porque as folhas estão em volta dele. A saída foi curvar: na faixa da vista, a planta do chão se deita e o ramo que pende se ergue (`curvaVista` em `src/vista.js`, só no vértice). O movimento é para cima e para baixo, nunca para os lados, para a folha não saltar quando a câmera gira. Tronco, raiz e cipó não se curvam. Medido na RTX 4050 (1080p, qualidade 4): sem custo claro.

O PR 18 (raízes, pegadas, folhas que cedem a cada pé) entrou no mesmo dia.

### 2026-12-28 · Nada novo é preparado com o jogo rodando

Havia travadas isoladas perto da cachoeira (de 82 a 415 ms na placa do raphael), algumas junto de um shader compilado no meio do jogo. Comparando a lista de shaders antes e depois de cada lugar, apareceram quatro causas:

- **Rastro de movimento dos bichos** (`src/movimento.js`): quando o último sumia, o shader era descartado, e o próximo o compilava de novo. Agora dois moldes o seguram.
- **Plantas e modelos ainda não vistos** (`src/props3d.js`): a malha, o material e a sombra só subiam para a placa ao aparecer. Agora a abertura desenha um grão de cada peça (`ensaio`).
- **Sombra da fogueira** (`src/fogueira.js`): às vezes era desenhada dentro de outro passe (onda, céu), e o three compilava uma segunda versão. Agora só entra no desenho da cena.
- **Ondas na água** (`src/ondas.js`): o shader nascia no primeiro toque na água. Agora roda uma vez na abertura.

Conferido na nuvem: 109 shaders ao abrir e os mesmos 109 depois de andar, nadar e ir à cachoeira. O tempo das travadas precisa ser medido na placa; pode haver outra causa além dos shaders.

Também em `src/vista.js`: o ramo erguido agora redistribui a altura toda, em vez de apertar só a parte de baixo. Antes os ramos viravam um teto reto e a folha da borda esticava.

### 2026-12-28 · Abertura em bloco, som pronto antes da primeira tecla

Medido na RTX 4050 depois da mudança anterior: ainda travavam a sombra das raízes (11 a 221 ms na chegada à cachoeira), a da pedra da gruta, a da fogueira, a primeira tecla (0,55 a 0,63 s, montando o som) e o primeiro trovão (170 a 210 ms). A abertura levava 31 s.

- **Nada é desenhado até os shaders ficarem prontos** (`pinta` em `main.js`). Antes, os quadros por trás da tela de abertura compilavam um shader por vez, parando tudo. Agora 91 dos 108 são pedidos juntos, incluindo os passes de imagem (`pos.passes`). Medido na RTX 4050: a abertura caiu de 29 a 32 s para 14 a 15 s, a primeira tecla de 0,6 s para 19 ms e o primeiro trovão de 0,18 s para até 37 ms. Os tempos de cada etapa ficam em `window.__abertura`.
- **Sombra de tudo o que existe na cena, à vista ou não**, desenhada uma vez no ensaio (`ensaia` em `fogueira.js`), com um grão de raiz sempre em cena (`moldeDeRaiz`).
- **Som montado na abertura, com o áudio suspenso**; o primeiro toque só o libera. O Chrome avisa no console que o áudio espera um gesto: é esperado.
- **Galho sobe com as folhas dele** quando sai da frente da câmera, só longe do tronco e acima de uns 2 m. Sem esse limite, raiz-escora e tronco saíam do chão.

### 2026-12-28 · Calça com caimento de verdade

A calça do homem vinha do modelo com 196 pontos (nove por volta da perna) e parecia um cano. `src/calca.js` refina a malha ao carregar (21 mil triângulos, um personagem só) e esculpe as dobras: sobra em cima da bota, vincos atrás do joelho, repuxo da coxa e do gancho, bolso de cargo cheio com aba. `veste.js` desenha costura, pesponto, joelho reforçado, trama e o gasto no lombo das dobras. O jeans da mulher já trazia dobras próprias: recebe só 22% das nossas e nenhuma costura a mais.

Para olhar roupa de perto sem abrir o jogo: `node tools/estudio/roupa.mjs m|f saida '[{"ang":0.5,"dist":80,"alt":36,"mira":29}]'` (5 segundos).

Quem desmaia agora vê a tela escurecer: a mudança de lugar refaz água, capim e mapa num quadro de uns 90 ms, que fica escondido. Testado com uma mordida de onça: a pessoa acordava ainda arrastada pelo empurrão e com a onça na caça; agora acorda parada e o bicho volta para o lugar dele.

### 2026-12-28 · Barranco do rio com volume

- **O volume é malha por cima do terreno** (`src/barranco.js`), não mudança de relevo: a altura em que se anda continua igual. Uma tira segue a linha da água e desenha beirada, vão por baixo, parede em camadas e o pé dentro d'água; torrões caídos entram na mesma malha.
- **Tudo sai da posição no mundo**, nunca do comprimento da linha, para dois pedaços vizinhos se encontrarem sem emenda.
- **Usa o material do próprio chão**, então não há shader novo para preparar na abertura, e chuva, faixa molhada e textura já combinam.
- **De longe entra uma versão com um quarto das faces.** Só de perto, a margem aparecia de repente a 36 m.
- **As plantas da margem abrem vãos** onde a beirada avança mais (`barrancoNu`). Sem isso o barranco ficava escondido.
- **Raízes passam pela beirada e pendem**, afinando, em vez de colar na parede.
- **Revisão independente:** barranco de 3,5 para 5,5, antes das correções; a versão final não recebeu nota nova.
- **Medido na RTX 4050 (1080p, qualidade 4), parado na beira:** 9,8 e 10,3 ms em média nos dois lugares, contra 9,5 e 9,9 ms antes.

**Fica em aberto:** o pé do jogador entra um pouco na beirada ao descer para a água (a altura não muda); torrões ainda com cara de pedra bem de perto; tronco grosso na margem entra reto na terra, sem raiz alargada; barranco sem colisão própria.

### 2026-12-28 · Barranco (PR 19) e bote da onça (PR 20) juntos, com ajustes

- **Bote com aviso.** Com a mira corrigida, a onça passou a acertar sempre, até quem corria. O raphael não pediu um jogo mais difícil: agora ela para, se encolhe e rosna por 0,55 s (estado `arma`), e a mira trava quando salta. Na simulação (`tools/estudio/bote.mjs`): parado, acerta 100%; andando, 42%; quem sai de lado ao ver o aviso, 5%; correndo de verdade, 0 de 6 (os outros casos eram o corredor preso num obstáculo).
- **Tronco na beira.** Afunda até o ponto mais baixo do chão em volta dele; antes acabava num corte reto, no ar.
- **Paredão do acampamento.** A face quase a pique era lisa e pelada, vista do rio. As plantas pendentes agora são distribuídas pela área da face, e não pela área no mapa. Montar cada pedaço continua custando o mesmo (cerca de 9 ms em média, na nuvem).

### 2026-12-28 · Depois da medida de 741f1f4 na placa

Medido na RTX 4050 contra ddbac03: andando, 81 contra 88 FPS de média; parado, cerca de 4% abaixo. Bote com teclado: parado, 9 de 9; correndo de lado depois do aviso, 0 de 19; andando de lado, 19 de 19 (escapar só correndo fica como regra).

- **Sombra leve** (`sombraLeve` em `src/sombra.js`): a calça e o barranco projetam sombra com uma versão de menos faces sobre os mesmos pontos, guardada no fim do índice. São cerca de 120 mil triângulos a menos por quadro (conta feita na nuvem); a imagem não mudou.
- **Onça**: não entra no paredão da cachoeira (`world.naRocha`); escalando, ganha 1,3 m de altura por segundo, em vez de quase 3, e começa a subir assim que percebe que não tem saída.
- **Rosnado**: 5 dB mais baixo e mais fraco com a distância.
- **Shader que nascia na caverna**: a abertura só termina depois de três mapas de sombra completos. Não reproduzido na nuvem; confirmar na placa.

### 2026-12-28 · Barranco leve e a sombra da caverna

Medido na RTX 4050 (`docs/medida-f2d84fc.md`): f2d84fc ficou nos mesmos 82 FPS; metade da diferença para ddbac03 é o desenho do barranco.

- **Barranco por distância** (`porDistancia` em `src/sombra.js`): cada pedaço do mapa tem 9 casas, para não desenhar o que está fora da tela, e cada casa troca de detalhe pela distância da câmera, sobre os mesmos pontos: parede inteira até 7 m, parede rala e todos os torrões até 17 m, sem o farelo até 21 m, só torrões grandes depois. No reflexo da água, sempre o mais simples. Na margem são 57 mil triângulos por quadro em vez de 133 mil (nuvem). Fotos do leve e do completo lado a lado, a 5, 8, 11 e 17 m, não mostram diferença de volume.
- **Calça**: a malha cheia só aparece com a câmera a menos de 3,5 m; a de um quarto das faces cobre o resto.
- **Paredão do acampamento**: menos plantas nas faces mais íngremes, um pouco maiores.
- **Shader da caverna, causa provada**: as peças opacas dividem um só material de sombra, e o three só confere a versão dele quando a peça anterior era instanciada e esta não é (ou o contrário). Dependendo da ordem de desenho, a versão das pedras sem foto não nascia na abertura e nascia ao entrar na caverna. O ensaio da abertura agora desenha cada tipo logo depois de um do tipo oposto. Forçando todas as combinações depois da abertura, antes nascia 1 shader (108 para 109), agora nenhum.
- **Onça na pedra da cachoeira (PR 21)**, conferida junto com as mudanças acima, na nuvem: 8 sorteadas em volta da queda, nenhuma na pedra em 20 s; 5 postas lá dentro saíram em 1,2 a 3,7 s. O bote segue igual: parado, acerta 96%; saindo no aviso, 4%. São 109 shaders do começo ao fim, inclusive na caverna.

### 2026-12-29 · Movimento igual em qualquer tela

O raphael pediu três coisas: velocidade igual a 60 e 144 Hz com o tempo do quadro limitado a 0,05 s, diagonal sem ganho, e teclas separadas do cálculo com o jogador preso aos limites. O tempo limitado e a diagonal já existiam. Medido antes e depois com `tools/estudio/ritmo.mjs`, de 20 a 240 quadros por segundo:

| | Antes | Agora |
|---|---|---|
| Correr 2 s | de 448,7 a 444,1 unidades | 443,6 em todas |
| Altura do pulo | de 34,5 a 42,5 | 40,6 a 40,8 |
| Avanço do golpe | de 35,6 a 41,3 | 40,2 em todas |
| Ladeiras em que 60 e 144 Hz chegam a lugares diferentes | 4 de 60 | 0 de 60 |

- **Conta exata em vez de velocidade x tempo**: arranque, avanço do golpe e queda usam a integral da curva. A ladeira é medida pelo menos 2 unidades à frente, porque com quadros curtos a folga deixava subir encosta mais íngreme.
- **`src/controles.js`** é o único arquivo que conhece teclas e botões (tabela `LIGACOES`). **`src/andar.js`** tem as contas (tempo do quadro, direção, limite do mapa). O `Player` recebe só a ordem: direção, corre, pula.
- **Controle de videogame** (mapeamento padrão): direcional esquerdo anda, com meia velocidade a meio curso; apertar o direcional corre; direito gira a câmera; A pula, X interage, Y fabrica, gatilhos golpeiam e arremessam, LB e RB trocam de item, botão de menu esquerdo abre o mapa. Testado só com um controle simulado.
- **Limite do mapa**: 1 km de lado, com o acampamento perto do meio (`LIMITE` em `andar.js`). O mundo era infinito. Quem encosta para de ir para fora, continua andando ao longo dele e vê um aviso; o mapa escurece do lado de fora. O tamanho é escolha nossa.

### 2026-12-29 · Depois da medida de 5018ac9 na placa

`docs/medida-5018ac9.md`: 83,5 FPS andando (ddbac03: 89,4). O barranco leve não aumentou a média; o que pesa em (420, 860) não foi achado. A meta é 60, então paramos aqui com o desempenho.

- **Degrau que surgia rente à água** ao chegar a 7 m da parede, de dentro do rio: a versão rala pulava as camadas de baixo. Como as faces quase não pesam na placa, o detalhe inteiro agora vai até 13 m e a versão do meio (até 23 m) tem todas as camadas, com metade dos passos ao longo da margem. As distâncias da seção "Barranco leve" valiam até aqui. Conferido na nuvem, a 6 e a 13 m, com os dois detalhes no mesmo lugar.

### 2026-12-29 · Plantas que dão passagem à vista sem deformar

Raphael mostrou em vídeo: as folhas entre a câmera e o personagem viravam tiras verticais. A causa era nossa (`curvaVista`, de 2026-12-28): cada vértice subia ou descia conforme a posição dele, então a folha esticava.

- **Regra nova: nenhuma folha muda de forma para abrir a vista.** Todo ponto de um talo e das folhas presas a ele recebe o mesmo giro em volta do pé (`deitaVista` em `src/vista.js`; pé e rumo do talo gravados em `aHaste` e `aRumo` por `src/rastro.js`). As normais giram junto.
- **Árvores**: tronco e raiz ficam no lugar; cada folha sobe inteira, movida pelo centro (`aMeio`). Folha rente à lente se afasta inteira para fora da tela. Nada some.
- **Lado da inclinação**: para fora da vista; no meio, para o lado da câmera. Com a passagem de um lado ao outro em 100 unidades, a ponta da planta anda por quadro 7,5% da altura (percentil 90, câmera girando 90 graus por segundo); com 30 unidades eram 43% e a planta chicoteava.

### 2026-12-29 · Caverna refeita por dentro, com minérios

Raphael pediu "cavernas bem modeladas com minérios". O túnel era um tubo e o salão uma bolha com cones e cristais que brilhavam sozinhos.

- **Uma malha só** (`src/gruta.js`): a caverna é um campo de distância, e dele sai a malha do túnel, do salão e de três galerias com câmara no fundo, sem emenda. Montar custa 1,3 s no processador, dentro da abertura.
- **Referência**: caverna em arenito da região de Presidente Figueiredo (Maroaga). Camadas deitadas que recuam e avançam, teto em degraus, pilares, lajes caídas e areia no piso. Sem estalactites grandes, que são de calcário. A forma é nossa, não é cópia de uma caverna.
- **Luz**: os cristais luminosos saíram. A claridade desce por uma chaminé inclinada e acompanha a hora do dia. A tocha e a chaminé fazem sombra macia andando dentro de uma textura 3D com a distância até a parede, sem mapa de sombra. Eram três luzes de cristal; agora é uma, o que alivia todos os materiais do jogo.
- **Minérios** (`src/minerio.js`): 15 veios, pintados na rocha e com pedaços encaixados num nicho. Hematita (túnel e salão), cassiterita, malaquita, ouro e ametista (galerias). Todos existem na Amazônia, mas não juntos numa caverna de arenito: isso é liberdade do jogo.
- **Extração**: só com a picareta. O pedaço racha, cai, fica no chão e é recolhido com E. O que não cabe na mochila continua lá, e na parede sobra o toco. O inventário recebe tudo por `guardaMinerio`.
- **Picareta** (`src/picareta.js`): pedra lascada, cabo e fibra, como a receita. O golpe é a mistura de uma pose alta e uma baixa conforme a altura do minério.
- **Testes sem navegador**: `gruta.mjs` (anda da boca ao fundo de cada galeria e volta), `picareta.mjs` (altura do bico) e `minerio.mjs` (extrai os 15 veios com corpo e física: 90% das pancadas com o bico a até 1,3 cm do minério no corpo masculino e 5,1 cm no feminino).
- **Lascas dentro da caverna** caíam na altura do morro lá em cima; agora usam o piso da caverna.
- **Entrada vista de fora** (2026-12-30): o túnel desce abaixo do nível do rio, e da boca se via a superfície da água atravessada nele e, atrás, a névoa azul do dia. A água não é mais desenhada debaixo da terra perto da caverna (`uGruta` em `water.js`) e a névoa não entra no túnel (`rochagruta.js`, `pos.js`).
- **Quem salva lá dentro**: céu e água também são preparados na abertura, para a primeira saída não travar.

### 2026-12-29 · Subir em tronco, pedra e barranco

Raphael: "n tem interação para subir/escalar coisas" (parado diante de um tronco alto). Só havia passar por cima, até 1,42 m.

- **O que dá para subir**: de 0,7 a 2,35 m, com lugar plano em cima e altura livre para ficar em pé (`beiraDeSubir` em `src/transpor.js`). Vale tronco caído, pedra e barranco. Acima disso, não.
- **Teclas**: Espaço passa por cima do que é baixo e sobe no que é alto; E sobe também no que é baixo. O aviso aparece ao encostar. Bicho e fruta ao alcance vêm antes no E.
- **Movimento** (`'sobe'` em `src/salto.js`): mãos na beirada, um pé e depois o outro na parede, joelhos abertos, cotovelos viram para cima, corpo passa por cima dos braços, um pé pisa em cima e o outro chega por último. De 1,35 a 2 segundos, conforme a altura. O corpo vai até a mão quando o braço não alcança, porque o peso está nela.
- **Prova**: `node tools/estudio/subida.mjs` (nove formas, dois corpos, cinco armas): mão a no máximo 13 cm da beirada, junta sem tranco acima de 40 graus por quadro, joelho a no máximo 9 cm para dentro da quina, contados com 5 cm de grossura, e pés embaixo do corpo no começo.
- **Câmera**: quando um morro fica entre ela e o personagem, ela sobe por cima do morro em vez de só se aproximar.

### 2026-12-29 · Imagem nítida dentro do aplicativo

Raphael, jogando pelo app do Claude: "parece estar em 480p". Era quase isso: o ajuste automático contava em pontos da janela, sem a escala do Windows (125% no PC dele), e podia cair a 60% em cada lado. Numa janela de 900 x 600 pontos isso dá 540 x 360 pixels. No PC dele, a placa dedicada estava com 0% de uso, então o app pode estar rodando no vídeo integrado (não confirmado).

- **A conta agora é em pixels da tela** (`proporcao` em `src/qualidade.js`). A imagem começa na resolução cheia, até 1920 x 1080. Sob carga, sai primeiro o detalhe de longe, depois os reflexos caros, e só então a resolução, nunca abaixo de 1,3 milhão de pixels ou da resolução cheia da janela, a que for menor.
- **Tecla G**: imagem automática, nítida ou leve. Só a leve borra janela pequena, porque é escolha de quem joga. Fica guardada no navegador.
- **No canto da tela**: resolução desenhada e nome da placa. No vídeo integrado, um aviso diz como escolher a placa dedicada no Windows, porque o pedido `powerPreference` do WebGL não garante a troca.

### 2026-12-29 · Mochila, fabricação e casa peça por peça

O raphael pediu o jogo mais interativo: construções, inventário e cavernas com minério. Esta parte é a mochila e a construção (as cavernas e a fome são de outras frentes).

- **Itens num lugar só** (`src/itens.js`): 30 casas, pilhas, receitas e custos de obra. Quem dá um item chama `recebe(id, n)`, que devolve o que não coube. Nada se perde: a sobra fica no chão (`coleta.larga`).
- **Catar do mundo** (`src/coleta.js`, `src/catados.js`): galhos e pedras saem da semente, sempre no mesmo lugar, e voltam em 10 minutos. Planta colhida fica rala até rebrotar, nunca some. Com o facão a colheita dobra.
- **Árvore derrubada deixa toco e toras**, em vez de a madeira cair direto na barra. O toco fica salvo.
- **Casa de palafita, em módulos de 3 x 3 m** (`src/casa.js` tem as regras, `src/obras.js` o jogo): assoalho sobre esteios, paxiúba amarrada com corda, telhado de palha. É a arquitetura ribeirinha, sem cópia de um povo específico. Os esteios resolvem terreno torto e beira de rio sem mexer no relevo.
- **Clique coloca e gasta na hora**; desmontar devolve tudo. O castigo por errar atrapalharia quem está aprendendo a montar.
- **Peça sem apoio cai** e devolve o material.
- **Desenho pelo PropPool**, como a mata: um material só (`src/obra-material.js`, sete camadas de textura) e duas versões de cada peça. Nenhum shader ou luz nasce depois da abertura. A luz e a fumaça do fogo são uma só e vão para a fogueira mais perto.
- **Corpos de colisão são caixas**, não a malha: ninguém engancha em nó de corda.
- **Progresso salvo no navegador** (`src/salvo.js`), um por semente: mochila, casas, móveis, baús, tocos e o que está largado.
- **Teclas**: Tab ou I mochila, C fabricar, B construir, X segurado desmonta; R ou roda gira a peça, só no modo de construir.
- **Peças** são geradas por `tools/construcao/kit.mjs`; texturas, por `tools/construcao/texturas.py`. Testes: `tools/estudio/itens.mjs`, `casa.mjs` (regras) e `construir.mjs` (no jogo, com teclado e mouse).

Ao juntar com a versão do navegador (mesmo dia):

- **Subir e construir**: dá para subir no assoalho de até 2,35 m pela beira, mas não através de parede. `beiraDeSubir` passou a cruzar as malhas com duas linhas na altura do corpo (`Physics.barra`). Com a casa sem paredes, 33 de 44 pontos em volta deixam subir; com paredes, 2, os do vão da porta.
- **Malha esticada numa foto da frente**: apareceu só com os bichos apagados à força pelo teste. Repetido o mesmo corte aqui, não voltou, e nenhuma pele nem peça repetida estava esticada. Foi fechada uma sobra encontrada na procura: a cópia de um bicho já retirado continuava no cálculo do borrão de movimento por até 40 quadros (`src/movimento.js`). Não está provado que era a causa.

### 2026-12-29 · Fome, sede, cansaço e febre, com caça, pesca e fogueira

Mesmo pedido do raphael (jogo mais interativo). Referência: Green Hell. Regra que guiou tudo: comer, beber, pescar e cozinhar são gestos que se veem no personagem, com a mão chegando na coisa.

- **Contas** (`src/vitais.js`, só números, provadas por `tools/estudio/vitais.mjs`): fome acaba em 25 minutos, sede em 15, descanso em 31. São um primeiro chute para ajustar jogando. A vida só volta com o corpo alimentado. Fraqueza aparece na postura e no passo antes de virar perda de vida.
- **Febre** vem de água barrenta e carne crua, com sorte no meio. Cura com descanso, água fervida e chá de casca de ipê.
- **Gestos** (`src/gestos-vida.js`): a arma vai para a cintura ou as costas, o gesto acontece e a arma volta (`src/maos.js`). A pessoa anda sozinha até o lugar certo antes de começar; mexer cancela.
- **Câmera**: num gesto parado ela desliza para um lado sem tronco na frente e depois volta. Quem mexe no mouse manda.
- **Caça**: a carne sai em quatro cortes de facão, não na hora do abate. O corpo fica até o fim do corte.
- **Pesca com lança**: parado na beira, os peixes chegam; andando na água, fogem. O golpe mira onde o peixe vai estar. Lança arremessada também pega.
- **Fogueira**: espeto fincado onde a mão o deixou; 22 segundos no ponto, 48 começa a queimar. A cuia ferve a água em 24. Vale em qualquer fogueira.
- **Teclas**: E faz o que o lugar oferece, Q come ou bebe o que mais falta, R senta, enche a cuia no rio e, à noite ao pé do fogo, dorme até amanhecer.
- **Ouriços de castanha refeitos por código**: o modelo antigo era laranja e tinha meio metro.
- **Ver sem abrir o jogo**: `tools/estudio/gestos.mjs` desenha um gesto quadro a quadro. No jogo, `tools/estudio/vida.mjs` joga cada parte com o teclado e fotografa.

### 2026-12-29 · O jogo continua de onde parou

O raphael aprovou o item "salvar o jogo: base e mochila continuam lá quando você volta". O PR 24 já guardava mochila, construções e o que está no chão, no navegador.

- **Entram também** lugar, direção do olhar, vida, arma na mão, corpo escolhido, capivara (confiança e domada), hora e tempo. Lança arremessada e não recolhida volta para a mão. Bichos selvagens não são salvos.
- **Dois lugares**: o navegador (a cada 3 segundos, se algo mudou, e ao sair) e o banco da própria página na conta do Claude (a cada 20 segundos e ao sair), na área privada de cada jogador. A documentação da página diz que o navegador guarda dados entre versões, mas que eles podem faltar e não servem para o que precisa durar. Vale o mais recente.
- **Nunca apagar um jogo sem perguntar**: a conta só é escrita depois de lida. Se ela responder tarde, ou outra janela tiver gravado depois, nada é gravado até o jogador escolher.
- **Cada parte cuida do seu estado**: `salvo.parte(nome, { guarda, volta })`, uma linha (explicado em `src/salvo.js`). Save antigo sem a parte vale como jogo novo só nela; parte desconhecida é mantida.
- **Lugar salvo**: o jogador fica seguro ali até tudo carregar, porque antes o chão, a casa e a caverna ainda não existem. Se o mundo mudou e a gruta não está mais ali, acorda no acampamento. No painel há "Voltar ao acampamento".
- **Provas**: `tools/estudio/salvo.mjs` (regras, sem navegador) e `salvo-jogo.mjs` (fecha o navegador, troca a versão, apaga o navegador). A conta, nas duas, é de mentira: a de verdade só existe na página publicada.
- **A conta pode não abrir ou cair no meio do jogo** (visto num print de 2026-12-30: "só neste aparelho"). O jogo procura de novo depois de 20 s, dobrando até 5 minutos, e o canto da tela mostra o motivo entre parênteses. Se a conta recusou a gravação (cheia, sem permissão), não insiste.

### 2026-12-29 · Casa protege dos bichos

O teste de salvar mostrou a onça mordendo quem estava dentro de casa. Bicho não conhecia o que o jogador constrói.

- Chão com construção em cima conta como paredão: nenhum bicho entra, salta por cima ou nasce ali (`barrado` em `src/dinos.js`).
- A mordida precisa de caminho livre até o corpo (`Obras.parede`) e de altura parecida: em cima de casa ou pedra a mais de 2 m a boca não chega. No assoalho sem parede, na beira, ainda morde.
- Prova: `tools/estudio/casa-onca.mjs`, 0 mordidas dentro da casa e 13 do lado de fora, encostado na parede. `bote.mjs` continua com 100% de acerto em quem está parado.

### 2026-12-29 · Avisos de ação no lugar de cada coisa

Raphael: colher deveria aparecer no local da planta ou da árvore, em vez da caixa grande embaixo.

- **`src/avisos.js` é o jeito único**: `avisos.poe('E — colher ubim', { x, y, z })` a cada quadro, com o lugar no mundo. Tecla pequena e texto, sem caixa. Sem lugar, o recado vai para o pé da tela. O que se move leva `anda: true`.
- **Quem oferece uma ação devolve `{ texto, onde, faz }`** (`obras.usa`, `coleta.usa`). Dois avisos podem aparecer juntos, cada um no seu lugar.
- **O aviso não cobre o personagem**: escorrega para o lado dele. Fora da vista, encosta na borda.
- **Bicho perigoso continua no pé da tela**: o aviso em cima dele entregaria onde está escondido.
- **Machado na mão**: "Clique — cortar" aparece no tronco ao alcance.
- **Prova sem placa**: `tools/estudio/avisos.mjs`.

## 2026-12-29 — Peixe inteiro na água e vitória-régia que abre caminho

- O raphael viu peixes "bugados", como folhas rasgadas. O modelo estava certo: a refração em `src/water.js` usava as rugas curtas da onda e a fundura de cada ponto da tela, e isso picava o peixe em tiras. Agora usa só a onda larga e a fundura do leito, com a força de uma água de verdade.
- O dorso do peixe ficou mais escuro (`src/fish.js`): visto de cima, um dorso claro parecia folha pálida.
- A vitória-régia era atravessada pelo corpo. Agora flutua presa por um cabo (`src/regia.js`): quem anda ou nada a empurra para o lado, ela encosta nas vizinhas, afunda se não tem para onde ir e volta ao lugar em poucos segundos. Vale para o jogador, a capivara e os outros bichos. Prova: `tools/estudio/regia.mjs`.

## 2026-12-30 — Noite perigosa

Item 3 da lista aprovada pelo raphael ("prossiga"). Tudo o que muda a dificuldade está em `NOITE`, no alto de `src/noite.js`.

- **Visitas**: das 19h às 5h uma onça vem rondar: a primeira 1 a 1,5 minuto depois de escurecer, depois a cada 1,5 a 3 minutos, mais seguido nas noites seguintes, e duas ao mesmo tempo só da quarta noite em diante. Fica no máximo 110 s e vai embora de manhã ou depois de 3 mordidas.
- **Justo**: antes de atacar quem está desprotegido ela ronda de 9 a 18 s, com esturro, mata em silêncio, olhos que devolvem a luz e recado no pé da tela. É o tempo de correr até o fogo.
- **O que protege**: fogo com lenha (raio de 7 m, menor na chuva), paliçada fechada e casa com paredes e porta fechada. Portão aberto não protege: ela dá a volta e entra. Onça trancada do lado de dentro ataca.
- **Lenha**: a fogueira gasta só de noite, segura a onça por uns 4 minutos e vira brasa, que cozinha mas não protege. Duas madeiras enchem metade. Desmontar não devolve a lenha queimada.
- **Dormir**: em cerca ou casa fechada, até amanhecer. Só com fogo, até ele virar brasa: acorda no escuro com a onça por perto. Em cerca ou casa não precisa de fogueira.
- **Paliçada e portão** (`tools/construcao/kit.mjs`): peças de 3 m que se emendam pela ponta livre e fecham a volta sozinhas.
- **Bicho no escuro**: de noite, longe do fogo, pele e pelo perdem cor (`noBreu` em `src/pele.js`). Antes a onça parecia acesa. De dia nada muda.
- **Provas**: `tools/estudio/noite.mjs` (sem navegador; aceita `cerca`, `aberto`, `presa`, `fogo` ou `noite` para rodar uma parte).

## 2026-12-30 — Sombra do fogo pronta na abertura

- Assar pela primeira vez parava o jogo: a carne na mão entrava na luz da fogueira e a placa compilava a sombra dela na hora. O ensaio da abertura (`pares` em `src/fogueira.js`) só alternava peça instanciada com peça solta, e junto do fogo não há instanciada. Agora alterna também com ossos e sem ossos. Conferido: 126 programas depois da abertura e nenhum novo ao assar, na ronda da onça e na paliçada.

## 2026-12-29 · Harpia voando no jogo

- **Asas aprovadas pelo Raphael** (2026-12-29). A harpia passa a viver no jogo: pousa, observa, decola, circula acima da mata, plana e pousa em outra árvore (`src/harpia.js`).
- **Duas malhas, uma escultura:** pousada (`bicho-harpia-pousada.glb`, asas fechadas) e de voo (`bicho-harpia-voo.glb`). A de voo faz a pose da pousada e recolhe as asas, e a troca acontece com as duas na mesma posição. As duas usam o mesmo material do corpo.
- **Galho seco** (`src/galho-seco.js`): parte das árvores grandes ganha um galho quebrado abaixo da copa. No meio das folhas ela ficava escondida. É uma peça da árvore com a casca do tronco; `pool.enfeita` (`props3d.js`) a acrescenta.
- **Quando decola:** gente a menos de 8 m, gente correndo a menos de 14 m, trovão forte, árvore cortada ou depois de 25 a 75 s. Na chuva fica mais tempo no galho. Não ataca e não pode ser caçada.
- **Sons:** as duas gravações já usadas no Unity (`harpia_1`, `harpia_2`).
- **Provas:** `node tools/estudio/harpia-voo.mjs` (sem navegador: pousos, saltos de posição, troncos), `harpia.mjs` (folha de poses) e as cenas `harpia`, `harpia-provas` (trovão, árvore cortada, chuva, noite, caverna) e `harpia-filme` do `jogo.mjs`.
- Atravessa folhas ao entrar e sair da copa; tronco ela desvia. É uma harpia só.

## 2026-12-30 · Arco e flecha refeitos

- **Pedidos do Raphael:** "flechas bugando e n lança" e "o ideal da flecha é segurar e lançar".
- **Causas:** dentro da caverna, flecha e lança comparavam a altura com o chão da mata, 14 m acima, e travavam ao sair da mão. Fora dela, só o chão e os bichos as paravam: atravessavam parede de casa, pedra e tronco. A flecha saía paralela à câmera, e não para o ponto sob a mira.
- **Uma resposta só** para "o que há no caminho" (`noCaminho`, em `src/projetil.js`), usada pela flecha e pela lança: pedra, caverna, casa, ponte, tronco, bicho, terreno e água, sempre o mais perto. Bicho atrás de parede não é acertado.
- **Onde param:** cravam em terra, madeira e bicho; na pedra batem, giram e caem; na água funda voltam à tona. Quem passa perto recolhe. Flecha parada some depois de 3 minutos, e ficam no máximo 40.
- **Segurar puxa, soltar lança** (`src/arco.js`): 0,3 s para encaixar, 0,6 s para puxar tudo. Meia corda sai mais fraca; clique curto baixa o arco sem gastar flecha; botão direito, F, mordida ou mochila aberta cancelam. Com o arco puxado o corpo olha para a mira, o passo é curto e a câmera chega um pouco mais perto. O círculo da mira fecha com a força.
- **Corpo:** o clipe do arco já existia, mas o arco ficava deitado como um bastão. Agora tronco e braço seguem a mira, a mão direita segura a corda de verdade, a corda dobra, as pontas do arco cedem e a flecha fica encaixada.
- **Provas:** `tools/estudio/arco.mjs` (mira, mão na corda, punho, arco no corpo) e `projetil.mjs` (onde crava, a 20 e a 144 quadros por segundo).
- **Falta:** flecha cravada não volta ao reabrir o jogo; som de corda próprio (usa vento e madeira).

## 2026-12-30 · Paredes invisíveis e sólidos que se atravessavam

- **Pedido do Raphael:** "caçe bugs de paredes invisiveis e etc".
- **Causas:** cada árvore era um círculo só. Na sumaúma ele fechava o vão entre as raízes (parede no vazio); no angelim, no açaí e na paxiúba era menor que o tronco (dava para entrar nele). E as árvores de cima da caverna seguravam quem andava lá dentro.
- **Tronco com a forma real** (`src/troncos.js`): círculos por faixa de altura, medidos na malha de cada espécie por `node tools/estudio/paredes.mjs tools/estudio/troncos.js > src/troncos.js`. **Trocou o modelo de uma árvore, gere de novo.** Nenhuma planta foi apagada.
- **Na caverna** as árvores da superfície não contam.
- **Fenda sem saída** (`src/destrava.js`): no paredão da cachoeira, quem caía numa fenda não saía mais. Depois de 1,2 s tentando, o jogo prova 16 rumos com um corpo de mentira; se nenhum sai, a tela pisca e a pessoa volta ao último lugar aberto, com aviso. Se dá para subir com Espaço, espera mais 4 s antes.
- **Provas:** `tools/estudio/paredes.mjs` roda o mundo de verdade sem desenhar; `casa-solida.js` testa casa, porta, árvore cortada e toco.
- **Falta:** a face do barranco do rio ainda cruza o corpo de quem sai da água (sólida, prenderia o nadador); torrões da margem e hastes finas da mamorana não seguram; os bichos ainda usam o círculo antigo das árvores.

## 2026-12-30: domar e montar a capivara

- **Tamanho.** A capivara de hoje (cerca de 50 a 60 cm no lombo) não leva um adulto. A do jogo passou a ter o porte de um parente extinto, o *Neochoerus*: 1,7 m de comprimento e lombo a 86 cm (`PORTE` em `src/capivara3d.js`). Medidas de base: redalyc 94366149003. Para voltar ao tamanho atual, basta esse número, mas aí não se monta.
- **Sem sela.** As mãos seguram o pelo da nuca e as coxas abraçam o corpo. Sela pode entrar depois como item fabricado.
- **Domar.** A fruta é oferecida na palma, com a pessoa agachada; ela só come quando a mão chega ao focinho. Três camu-camus, com calma.
- **Montar.** `src/montaria.js` tem as regras (chegar ao lado, subir, cavalgar, descer) e `src/montado.js`, a pose. Assento, nuca e focinho são pontos da pele do bicho medidos a cada quadro, então o corpo acompanha o lombo de verdade. Os ângulos do corpo são estimativa nossa, sem captura de movimento.
- **Tecla E.** Olhando para a capivara domada, E monta. Olhando para outra coisa ao alcance, vale a coisa. No lombo, E desce, Shift galopa e Espaço salta.
- **Velocidades** (unidades por segundo, a pessoa corre a 230): trote 135, galope 290, nado 72 e 108. Na ladeira forte e na água rasa ela perde embalo.
- **No lombo não se usa arma.** A da cintura fica por fora da anca. Mordida tira vida e freia, mas não derruba; desmaiar solta, e a capivara reaparece perto.
- **Corpo da capivara contra a mata:** dois círculos, no meio e na cabeça, para o focinho não entrar no tronco. A pé, a pessoa não atravessa o bicho; a domada dá licença.
- **Provas:** `tools/estudio/montar.mjs` (contato, alcance e trancos, sem navegador), `montado.mjs` (fotos) e `cavalga.mjs` (o jogo de verdade, quadro a quadro).
- **Na caverna** ela entra com gente no lombo, na velocidade de fora, e dá para descer lá dentro (a profundidade da caverna contava como água).

## 2026-12-30: subir com corda e cipó

- **Para que serve.** O jogador vê cedo um lugar alto que não alcança e volta depois com a ferramenta. São três pedras altas (`src/mirante.js`): a **Pedra do Cipó**, 3,5 m, tem um cipó pendurado e ensina a subir; a **Pedra da Mata**, perto do começo e da cachoeira, cerca de 6 m, e a **Pedra Alta**, longe, cerca de 8 m, pedem a corda com gancho. O lugar de cada uma é procurado no relevo, longe da trilha o bastante para não fechar o caminho e fora da vista da queda; vale para qualquer semente.
- **Corda com gancho.** Feita na mão com 4 cordas, 2 madeiras e 1 pedra. De frente para qualquer paredão de pedra de 2,4 a 9,7 m, E lança, inclusive fora das três pedras, se a beirada em cima servir. Ela fica no lugar, entra no jogo salvo e X recolhe.
- **Subir.** W sobe, S desce, Shift vai mais depressa, Espaço solta. Subir gasta fôlego (3,2 por segundo; correr gasta 5,5); sem fôlego, ele para e descansa pendurado. Mordida derruba. Na corda não se usa arma.
- **No alto.** Trouxas de material, uma vez só, e a vista: caverna, cachoeira e as outras pedras passam a aparecer no mapa (M). Chegar perto de uma pedra já a marca, para saber aonde voltar.
- **Pose.** Mão sobre mão, pés na pedra e corpo para trás, como em descida e subida com corda em parede. Um modo só; o de enrolar o pé numa corda solta no ar ficou de fora. Detalhes em `docs/13-locomocao.md`.
- **Gancho.** Três forquilhas de galho amarradas numa haste. Objeto genérico de sobrevivência, sem copiar artefato de nenhum povo.
- **Peças.** `src/escalada.js` (regras e estados), `src/linha.js` (por onde a corda passa e o desenho dela), `src/pendura.js` (pose), `src/gancho.js`. A passagem pela beirada é a de subir em pedra (`transpor.js` e `salto.js`), e descer por ela é a mesma conta ao contrário.
- **Provas:** `node tools/estudio/escalada.mjs` (contato, escorregão, limites e trancos nas duas pessoas, em quatro paredes).
- **Falta:** subir em tronco de árvore; corda pendurada em galho; cair não machuca (o jogo ainda não tem dano de queda); sons da corda são provisórios.
- **Vista do alto.** Da Pedra da Mata abre-se um corredor sem copas altas na direção da cachoeira (nas fotos de prova se vê o rio e a mata aberta; a queda em si ficou escondida na névoa) e, da Pedra Alta, na direção da Pedra do Cipó. Na primeira chegada ao alto a câmera se vira devagar para lá; quem mexe no mouse manda.
- **Jogo salvo de antes das pedras** (2026-12-31): o que ele já tinha manda na pedra. Se uma delas cairia em cima de casa, baú, coisa no chão, canoa, capivara ou jogador, ela nasce em outro lugar (`acertaPedras` em `src/main.js`, `ocupados` e `mudaMirantes` em `src/mirante.js`); sem outro lugar, não nasce naquele jogo. O lugar de cada pedra passa a ficar no salvo (`escalada.pedras`), então ela não muda mais. Num salvo de quando a pedra já existia, casa encostada nela ou gente no topo é do jogo: só conta o que está dentro da rocha, a corda presa volta para a mochila e o que estava no topo desce para o chão. Descartado: mover ou apagar o que ele construiu.
- **Tecla E.** Corda e cipó ganham da planta ao lado (há mato em volta de toda pedra) e perdem do que está solto no chão. O aviso e a ação seguem a mesma ordem.
- **Cheia.** A frente das pedras, onde se lança e se sobe, só nasce em chão que a cheia não alcança (4 unidades acima dela). As costas da Pedra da Mata ficam no rio, de propósito.
- **Interromper.** Mordida, desmaio, voo livre e a volta ao acampamento soltam a corda em qualquer momento da subida. Corda em pleno voo também entra no jogo salvo.
- **E e logo W.** Quem aperta E na corda, no cipó ou na canoa costuma já segurar W: isso não desiste mais do caminho até ela (`firme` em `chega`, `src/sobrevive.js`). Na canoa, andar para o outro lado ainda desiste.
- **Bicho na várzea alagada** (junção dos dois trabalhos): só a paca pisava o fundo no raso; a onça andava por cima da água. Agora todo bicho que não nada pisa o fundo, até 63 cm (caça pequena, 17 cm). `leito` em `src/dinos.js`.

## 2026-12-30 · Bote da onça anunciado e guarda aberta

A onça já parava e rosnava por 0,55 s antes de saltar, mas quase na mesma pose de quando rodeia, e de perto (menos de 2 m) mordia sem aviso nenhum.

- **Aviso (0,85 s, `aviso` em `SPECIES.onca`).** Peito no chão, anca e cauda erguidas, orelhas para trás, a ponta da cauda chicoteia e as patas de trás pisam no lugar, uma de cada vez. Um instante antes do salto ela para de se mexer. O sapateado antes do bote é de felino de verdade: leões e tigres também fazem (sciencefocus.com, "cats wiggle before pounce").
- **A onça só morde no salto.** Encostada em você ela também se encolhe primeiro. Os bichos da caverna seguem como estavam.
- **A mira trava 0,13 s antes do salto** (`TRAVA`). Já correndo de lado, escapa; parado, não.
- **Sem fôlego (1,5 s, `folego`).** Quem escapa vê a onça derrapar e ofegar de cabeça baixa. Nesse tempo ela não revida e o golpe vale 1,5 vez (`ABERTA`). Se ela acerta, não se cansa. Base: a onça ataca em corrida curta, de 7 a 30 m, e perde o fôlego depressa (San Diego Zoo, ficha da onça).
- **Golpe durante o aviso desmancha o bote**, como antes.
- **Som** (`src/voz-onca.js`), criado na hora: rosnado que cresce e corta, urro no salto, ofegar. Vem do lado em que ela está, e a mata se cala. Montado, a capivara late.
- **No escuro** os olhos dela não piscam e brilham mais enquanto mira.
- **Recado do pé da tela** diz de que lado ela vem e tira os outros avisos da frente.
- **Orelhas** ganharam ossos próprios, criados ao carregar o modelo (`poeOrelhas` em `src/pesos.js`). O olho esquerdo estava fora do lugar, atrás do olho pintado: corrigido.
- **Provas:** `tools/estudio/bote-aviso.mjs` (sem navegador, segundos), `bote.mjs` (muitos lugares do mapa) e `bote-jogo.mjs` (o jogo de verdade, com teclado).
- **Árvore derrubada sem travar** (`Combat.ensaia`): a que tomba é malha comum, com outra sombra; a primeira derrubada compilava um programa depois da abertura. Agora a abertura já prepara: 134 programas, iguais depois de derrubar as 16 espécies perto do acampamento.

## 2026-12-30: fogo, chuva e vento se misturam

- **Fogo no mato** (`fogo-mato.js` a regra, `incendio.js` a tela, `queima.js` o mapa do queimado): células de 0,67 m que acendem as vizinhas conforme secura, vento, ladeira e carga. Capim seco anda 0,2 a 0,6 m/s com o vento; a mata em pé só arde no folhiço, com chama baixa, e só em seca forte. Barro, praia, várzea e água não queimam. Motivo: Pedido do raphael (fogo queima mato seco, chuva apaga, vento espalha, bichos fogem). Medidas de campo: capim perto de 0,25 m/s e mata madura perto de 0,001 a 0,01 m/s; o folhiço da mata só pega abaixo de uns 23% de umidade. Descartado: Fogo por área de efeito, sem regra de espalhar.
- **Nada some no fogo**: o capim encolhe até um toco preto à vista do jogador, as plantas chamuscam e murcham inteiras, os troncos ficam marcados, o chão fica preto com cinza e depois brota verde-claro (16 a 70 h de jogo). Motivo: O que mais incomoda o raphael é planta que some. Descartado: Apagar a planta queimada.
- **Construção não queima**: em volta de tudo o que foi construído (1,25 m) e da fogueira do acampamento (2 m) o terreiro é limpo e segura as chamas; quando o fogo se aproxima da base, um aviso diz isso. Fogo aceso num jogo salvo volta já apagado, só com o chão queimado. Motivo: Um incêndio não pode destruir sem aviso a base de um jogo salvo. Descartado: Casa de madeira que pega fogo (fica como ideia, se ele pedir).
- **Tocha** (1 madeira e 3 fibras, 4 minutos): acende em fogueira ou no próprio mato em chamas; o clique encosta a ponta no chão; apaga na chuva e na água. Raio em tempestade ainda seca também pode acender o mato. Motivo: Quem joga precisa de um jeito de usar o sistema, e a tocha é o mais natural. Descartado: Pôr fogo por menu.
- Bicho que foge do fogo não culpa o jogador, nem perde a confiança (capivara). A secura do capim vem do sol, da chuva e de `CLIMA.estiagem` (0 cheia, 1 seca; 0,5 enquanto não houver estações). Motivo: Encaixe com as estações, feitas em outra frente.
- A tocha acesa afasta quem teme fogo até uns 3,5 m, menos que a fogueira: a onça ronda, mas não chega andando; o bote continua valendo. Trocar de arma não apaga a tocha na hora (25 s guardada).
- Do queimado não se colhe fibra nem fruta até a mata cobrir. Mato queimado há mais de 104 h de jogo sai da conta.
- **Provas:** `tools/estudio/incendio.mjs` (a regra, sem navegador) e `incendio-jogo.mjs` (cenas `tocha`, `bichos`, `base` e `chuva` no jogo de verdade). Ao adiantar o jogo sem desenhar, `renderer.render` precisa ficar mudo, senão o céu enche a fila da placa simulada e cada foto leva minutos.

## 2026-12-30: canoa, cheia e seca

- **O rio tem um ano de três dias** (72 horas do relógio do jogo; `HORAS` em `src/nivel.js`). Ele sobe 54 cm e desce 56 cm em volta do nível em que o mapa foi feito. Dormir também conta. Num jogo novo ou salvo antes disto, começa no nível de sempre, subindo. Na Amazônia a variação real é de 4 a 15 m (aguasamazonicas.org); aqui é menor para o mapa de 1 km continuar jogável.
- **O chão não muda, só a água.** `field.H(x, y)` é a altura fixa do chão; `field.A(x, y)` é a altura contada a partir da água de agora; `RIO.z` é o nível. **Código novo que pergunta "é água?" usa `A` ou `RIO.z`, nunca `H < 0`.** Os shaders leem o mesmo número em `uNivel`. Nenhuma planta, pedra ou construção some por causa do rio.
- **Na cheia** a várzea alaga, a fogueira no baixo apaga e a canoa entra na mata. **Na seca** aparecem praias. O canal ficou mais fundo para continuar havendo rio. Oito das 23 pontes ficam com água por cima do tabuleiro na cheia, e ainda dá para atravessá-las a pé.
- **Casa de palafita:** a fundação sempre nasceu 75 cm acima da água, então o piso fica seco no auge da cheia. Quem põe móvel ou fogueira em lugar baixo recebe o aviso "Na cheia a água chega até aqui".
- **A boca da caverna** ganhou um terraço 13 unidades acima da cheia, e a primeira descida ficou um pouco mais íngreme para o interior continuar quase igual.
- **`CLIMA.estiagem`** vai de 0 (cheia) a 1 (seca). É para o fogo no mato.
- **A canoa** é de um tronco só, aberto a fogo, como descreveu o padre João Daniel no século 18 (periodicos.ufpa.br, Amazônica, 16595). Tem 4,2 m por 74 cm; as medidas são estimativa nossa. Custa 20 madeiras, 4 carvões e 2 cordas, e se faz perto da água. Não copia o casco de nenhum povo em particular.
- **Como se usa:** E na ponta empurra pela areia; boiando, E entra. W rema para onde a câmera olha, A e D viram, S volta, Shift força e cansa. E sai: no raso, de pé; no fundo, nadando. Largada, ela fica onde está e sobe e desce com o rio. Não se usa arma a bordo.
- **Remada:** um lado por vez, com troca de lado no alto; para virar, rema-se por fora da curva. Tempos da puxada e giro do tronco partem de medidas de canoagem (PMC3737920), suavizados para um passeio. 1,8 m/s no calmo e cerca de 3 m/s forçando (nadar: 1 a 1,6).
- **Proa na margem:** ao bater na areia, a quilha inteira fica por cima do chão (marca no máximo uns 5 cm, por um instante mais num degrau vivo do barranco). Rampa de até 35° ela sobe; mais que isso é parede. Antes só o meio do casco era seguro, e a proa chegava a entrar 48 cm na areia, em qualquer FPS.
- **Planta debaixo do casco** se deita inteira para fora, presa ao pé, e se levanta quando a canoa passa (`deitaCasco` em `src/vista.js`; o capim se amassa). Nenhuma some.
- **Pontes** ficam baixas demais para a canoa passar por baixo com alguém sentado. O jogo avisa; dá para descer e empurrar pela margem.
- **Fogo no mato e rio:** onde a cheia chegou nada pega, e o que ardia ali se apaga. O leito que aparece na seca é barro e também não queima. A tocha guardada na canoa se apaga em 25 s, como na bolsa.
- **Fogueira alagada** devolve a cuia e o assado que estavam nela, e não se usa até secar.
- **Canoa guardada debaixo da casa ou da ponte:** quando o rio sobe, ela não atravessa as tábuas; escorrega para fora.
- **Arquivos:** `src/canoa.js` (contas e teclas), `canoa-corpo.js` (forma), `remada.js` (corpo de quem rema, entra, sai e empurra). O shader da água não desenha dentro das duas canoas mais perto.
- **Provas:** `paredes.mjs rio.js`, `paredes.mjs canoa-jogo.js`, `paredes.mjs canoa-cantos.js` (casa, ponte, capivara, fogueira, tecla E), `canoa-foto.mjs` (provador) e `aberto.mjs` (deixa o jogo de verdade aberto e roda cenas nele).
- **Falta:** FPS na RTX; ninguém ouviu ainda os sons do remo e do casco na areia (feitos por código); bicho não sobe nem vira a canoa; não dá para pescar a bordo.
| 2026-12-31 | **Lendas da mata como encontros raros** (`game3d/src/lendas.js`), uma por vez, sempre com aviso antes e um jeito de resolver tirado da tradição. Nenhuma morre | Pedido do Raphael ("prossiga", 29/12). O detalhe é decisão nossa, reversível: tudo o que se ajusta está em `LENDAS`, no alto do arquivo | Chefes em arena, lenda como bicho comum que se abate |
| 2026-12-31 | **Curupira**: derrubar, caçar e queimar cria uma dívida com a mata (árvore 10, bicho 6 a 14; some 40 por dia; cobra em 100, avisa em 60). Cobrada, a mata se cala, a névoa sobe e o mapa deixa de mostrar onde se está, por 3 min e meio. Resolve-se deixando um **nó de cipó** no chão (item novo, 6 fibras), seguindo as pegadas **para o lado do calcanhar** ou esperando. Não se ataca nem se fere | Na tradição ele protege a caça, engana com os pés virados e o assobio, e para para desatar um cipó trançado | Dano ao jogador, luta contra ele |
| 2026-12-31 | **Boitatá**: vem à noite quando há mais de 25 células de mato ardendo, come o fogo e procura quem acendeu. Olhar nos olhos cega por 6 s; quem fica parado sem olhar deixa de ser visto; correr atrai; a água despista. Fogo de raio: come e vai embora | "Protege os campos de quem põe fogo", "quem olha fica cego", "ficar parado, de olhos fechados" | Chefe com barra de vida |
| 2026-12-31 | **Mapinguari**: do terceiro dia em diante, na terra firme longe da base, em média uma vez a cada três dias ou mais. Fedor, silêncio e urro avisam. O couro não sente nada; só a boca da barriga, quando ele se ergue e grita. O grito deixa lento até 8 m. Não entra na água nem em cerca fechada. Vencido, cai de joelhos, levanta e vai embora; fica a **garra**, que faz a onça demorar mais para atacar | Relatos de seringueiros do Acre: um olho, boca no umbigo, fedor que tonteia, pele que bala não fura; hipótese da preguiça-gigante (David Oren) | Matar a lenda, ponto fraco no olho |
| 2026-12-31 | O golpe do Mapinguari e o toque do Boitatá não passam por parede, paliçada, porta fechada nem pedra (`tapado` em `lendas.js`), a mesma regra dos bichos | O Raphael já tinha reclamado da onça que acertava através da parede | Só fugir quando o abrigo está todo fechado |
| 2026-12-31 | O Boitatá sobe por cima de tora caída e pedra baixa: a altura se mede uma vez por ponto do rastro (`boitata.js`), com subida em rampa | A cabeça aparecia atravessada numa tora | Desviar de toda tora |
| 2026-12-31 | **Cuidado cultural**: o Curupira é um ser antigo coberto de pelo, sem idade de criança, sem pintura, penas ou adorno de povo nenhum; usa-se a versão contada em todo o país, sem atribuir rito a um povo. Tabaco e cachaça como oferenda aparecem na tradição e ficaram de fora (jogo para todas as idades). **Dúvida aberta:** ouvir alguém da região ou pesquisador antes do lançamento, sobretudo sobre o Mapinguari, que para alguns povos não é personagem de história | CLAUDE.md, "Cuidado cultural" | Traje indígena genérico |
| 2026-12-31 | Corpo das lendas: volume esculpido por script com ossos próprios (`game3d/tools/bichos/lendas.py`) e movimento por cinemática inversa em `corpo-lenda.js`; pelo comprido em fitas (`mechas.js`), porque a pelagem em camadas não faz silhueta | Sem crédito para gerar modelo; a forma precisa ser nossa | Modelo pronto da internet |
| 2026-12-31 | Pegadas do Curupira são marcas do próprio barro (`pegadas.js`, forma `descalco`), não figuras coladas no chão; enquanto ele está por perto, as marcas também abrem o folhiço: fundo de lama úmida e borda de barro claro, para lerem na sombra (`uMarcaForte`), e um aviso pequeno, "pegada", fica sobre a mais próxima | Figura colada sumia dentro do chão ondulado e parecia adesivo | Decalque com malha própria |
| 2026-12-31 | **Ver o Mapinguari na mata fechada**: a câmera passa por cima do ombro enquanto ele caça (`gameCam.porOmbro`), as plantas entre a câmera e ele se inclinam inteiras (`uLenda` em `vista.js`, a mesma conta que já abria a vista do personagem) e ele só grita de perto, até uns 7 m, de onde a boca aparece: com tronco na frente, anda de lado antes, no máximo 6 s. A vista fecha 13% no grito | Visto da câmera do jogo, a 10 m, as costas do personagem, as folhas e os troncos escondiam o bicho inteiro, e o aviso mandava acertar uma boca que não se via. Medido em 4 lugares (`tools/estudio/lendas-vista.js`): da boca aparecia 16, 100, 12 e 9%; agora 89, 100, 97 e 70% | Contorno aceso em volta dele ou mata transparente (quebram o realismo e a regra de nunca apagar planta) |
| 2026-12-31 | **Curupira velho**: rugas, bolsas, bochecha funda e nariz caído esculpidos na malha (`envelhece` em `lendas.py`), sobrancelha comprida, fios brancos no cabelo e no queixo | O rosto lia como o de um rapaz; ele é antigo como a mata | Textura de rugas pintada (some de perto) |
| 2026-12-31 | De perto (até 3 m) e no golpe, o Mapinguari vai reto em quem ataca, sem contornar tronco (`anda(..., reto)`) | Ao lado de uma árvore ele girava para desviar e errava em 8 de 10 direções: encostar num tronco deixava imune | Aumentar o alcance do golpe |
| 2026-12-31 | **Golpes com peso**: uma tabela só (`game3d/src/pancada.js`) diz quanto cada arma segura no acerto (até 0,12 s), quanto a câmera leva e quantas lascas saem; abater, derrubar ou acertar em cheio pesa mais. O bicho cede para longe de quem bateu, com as patas no lugar (`rigs.js`) | Pedido de "extrair algo" das skills `gamedev-skills/awesome-gamedev-agent-skills` (Apache 2.0). Só ideias, nenhum código copiado. O jogo já tinha parada no acerto, tranco e clique guardado; faltava o peso mudar com a arma | Instalar o pacote inteiro; tranco igual para tudo |
| 2026-12-31 | **A lâmina desce até o bicho** (`golpeBaixo` em `golpes.js`): joelho, tronco e mão descem conforme a altura do alvo | No instante do acerto, facão, espada e machado passavam uns 50 cm acima da onça e quase 1 m acima da paca. Prova: `game3d/tools/estudio/alcance.mjs` | Aumentar o alcance invisível; animação própria por bicho |
| 2026-12-31 | Peixe encurralado entre quem nada e o raso escorrega rente à margem; peixe novo não nasce em cima de quem nada nem à vista da câmera (`fish.js`) | A prova falhava em 4 de 18 rodadas: o pirarucu travava no raso, e às vezes um peixe surgia dentro da pessoa | Afrouxar a prova |
| 2026-12-31 | Lutando, a planta na frente se abaixa até o joelho e a que tem o pé junto do corpo também se inclina (`uVista.w` de 1 a 2, em `vista.js`); andando ela fica de pé. O ubim passou a abrir folha por folha (`prende`, em `rastro.js`) | Uma palmeira tapava o personagem e o Mapinguari durante o golpe: ela girava como uma peça só e as folhas de trás ficavam em pé | Inclinar sempre (a mata inteira se mexeria a cada passo); apagar a planta |
| 2026-12-31 | Com a câmera por cima do ombro, ela também confere a linha até o personagem (`camera3d.js`) | Num dos 8 rumos testados um tronco grosso tapava a luta inteira | Tirar a câmera do ombro perto de árvore |
| 2026-12-31 | Lâmina no couro do Mapinguari solta casca e soa seca, como na madeira; sangue, som de carne e pancada cheia só na boca da barriga (`apanha` em `lendas.js` diz qual foi) | O texto dizia "o couro não sente" e o golpe sangrava; as flechas já faziam certo | Só o texto |
| 2026-12-31 | **Sons de golpe por arma e material**, com variações que não se repetem em seguida, voz de dor e de morte por família de bicho, árvore que range e tomba, passo na pedra e na tábua (`voz-golpes.js`, sintetizados na abertura) | Era um som para cada material, igual em toda arma, e bicho ferido ficava mudo. Sintetizar evita licença e arquivo novo | Baixar gravações; gerar som pago |
| 2026-12-31 | Som em dois grupos, **golpes/passos/bichos** e **mata/água/chuva**, cada um com seu volume; opção de **tremor nas pancadas** (zero desliga) | Quem enjoa com câmera tremendo precisa poder desligar | Um volume só |
| 2027-01-01 | **Uma hora de jogo** por um jogador automático (`tools/estudio/joga.mjs` e `joga-lib.js`): só teclado e mouse de verdade na partida normal, com um vigia a cada quadro (salto de lugar, corpo enterrado, bicho que anda parado, programa novo, tecla que não responde) | Cada prova olha uma peça; os defeitos daqui só aparecem com tudo junto e com fome, sede e bicho por perto | Jogar trechos soltos; confiar só nas provas sem navegador |
| 2027-01-01 | A capivara arisca só fica com a tecla **E** se quem joga tem fruta e olha para ela, ou se não há mais nada à mão | Num raio de quase 2 m ela tomava o E de tudo (colher, porta, fogo) e só dizia "você precisa de camu-camu" | Diminuir o raio |
| 2027-01-01 | Bicho de pé no chão **dá a volta na tora caída**; o Amazonssauro passa por cima no passo. O empurrão de um bicho contra outro ou contra tronco vem aos poucos (`EMPURRA`) | A onça e a cutia andavam por dentro da tora; no esbarrão o corpo aparecia até 1,8 m adiante de um quadro para o outro | Colisão pela malha em todo bicho |
| 2027-01-01 | De **arco puxado a câmera passa para cima do ombro** (`gameCam.porOmbro`), menos na caverna, na canoa e no lombo | A cabeça de quem joga ficava exatamente em cima da mira | Afastar a câmera; mira fora do centro |
| 2027-01-01 | Não se constrói com **bicho no lugar** ("Tem um bicho no caminho") | A fundação nasceu com um Amazonssauro dentro, e ele ficou preso andando no lugar | Empurrar o bicho |
| 2027-01-01 | Com sede ou fome no zero, o jogo **diz que é isso que tira a vida** e repete a cada 30 s; na pesca, diz quando a margem não tem peixe | O aviso saía uma vez, bem antes, e a morte parecia sem causa; "os peixes estão chegando" aparecia mesmo sem peixe por perto | Barra piscando |
| 2027-01-01 | "Herbívoro, só ataca se for atacado" e os outros cartões de bicho aparecem só nos **primeiros encontros** (14 s somados; 24 s para carnívoro) | O mesmo texto ocupava o pé da tela a partida inteira e escondia os avisos que mudam | Tirar o cartão |
| 2027-01-01 | Arco e lança com **ícone desenhado por código** na barra (como espada e tocha); a madeira da ponte é escurecida e dessaturada na própria imagem | As fotos viravam um fio invisível em 40 px; a ponte era laranja de brinquedo no meio da mata | Gerar ícones novos; outro material para a ponte |
| 2027-01-01 | A **escada também desce do piso de cima** para o assoalho de baixo (mesma peça, esticada até 2,8 m); o vão por onde ela passa não aceita piso nem telhado | Jogando: não havia nenhum jeito de chegar ao segundo andar (escada só no térreo, e o boneco escala até 2,35 m) | Escada de mão (outra peça e outra animação) |
| 2027-01-01 | **Calma de 4 minutos em jogo novo** (`CALMA` em main.js): bicho de fora da caverna não ataca quem não o feriu. Não vale para jogo salvo | Na partida de uma hora a onça derrubou a personagem aos 27 s, antes de existir arma ou fogueira | Nascer sem onça por perto (o mundo pareceria vazio); dano menor |
| 2027-01-01 | O **galope desvia** sozinho de árvore, pedra e tora: torce até 1,4 rad o rumo pedido enquanto algo segurar um corpo de mentira à frente (`desvio` em montaria.js, prova `galope.mjs`) | O galope parava seco em 32 de 43 árvores | Escorregar pela casca, que freia a cada toque; torcer até 2 rad, que fazia ir e vir no canto entre pedra e tora (ali quem monta é que vira) |
| 2027-01-01 | Câmera não entra em **bicho grande** (`bichoNaFrente` em main.js), e a pele do Amazonssauro não se desenha por dentro (rigs.js); punho da arma a 38 graus e cotovelo mais dobrado com lança e tocha; brilho da folha ao sol com teto de 1,3 | Câmera dentro do Amazonssauro; dedos abertos no cabo; folhas lavadas | Bicho transparente quando perto |
| 2027-01-01 | Movimentos do **Ajian Motion** (MIT) entram como **trechos por cima da nossa marcha** (`src/reacao.js`, dados em `src/ajian-dados.js`): mordida, arrancada, freada, pulos, pegar do chão e parado. Andar, correr, nadar, escalar e golpes continuam os nossos | Comparados lado a lado no mesmo corpo. A nossa marcha já prende o pé no chão e segue o terreno; o que faltava era o corpo inteiro reagir | Trocar tudo pelos clipes (perderia ladeira, degrau e arma na mão); rodar o motor deles no navegador (pesado, é Python) |
| 2027-01-01 | **Mordida em pé faz cambalear:** a mesma distância de antes (92 cm), em 1,1 s e com passos que seguram o corpo. Parado, a ordem de andar volta entre 0,55 e 0,9 s; apanhando de novo em menos de 2,6 s, entre 0,3 e 0,55 s; correndo, não prende. Ele continua de frente para quem mordeu | O empurrão andava tudo em 0,2 s com os pés patinando e virava o corpo de costas para o bicho | Prender sempre o mesmo tempo (dois bichos não deixariam fugir) |
| 2027-01-01 | **Onça não ronda durante a calma** do começo (`ronda()` em noite.js) | Num jogo novo ela entrava em ronda nos primeiros quadros e mordia aos 25 s | Tirar a onça do mapa no começo |
| 2027-01-01 | **Junta da perna gira no máximo 28 graus por quadro de 1/60 s** enquanto o pé está no chão há mais de 0,25 s (passo.js); pulos de altura do alvo do pé são absorvidos aos poucos | Joelho e pé saltavam até 127 graus num quadro em pedra, raiz e barranco a pique | Limitar sempre (o pouso do pulo precisa dobrar as pernas de uma vez) |
| 2027-01-01 | Guardar e sacar **arma das costas** e colher **fruta alta** movem o braço por ângulos de ombro e cotovelo, não pela posição da mão (gesto.js, reacao.js; prova `tranco-gesto.mjs`) | Com a mão perto do ombro a conta pela posição vira o braço do avesso (até 180 graus num quadro) | Desviar a mão do ombro; afrouxar o limite do cotovelo |
| 2027-01-01 | O galope **contorna tora e canto**: procura rumo até 2,2 rad, olha mais longe nos desvios largos, sai pelo outro lado em beco e conta a altura de quem monta (sem isso mirava por baixo de tora caída e travava) (montaria.js, prova `galope.mjs`) | A capivara parava diante de tora atravessada (11 de 18) e em canto (0 de 18); agora 18 de 18 nos dois | Deixar para quem monta, como antes |
| 2027-01-01 | **Controle de videogame nos menus**: abas, fabricar, construir e fechar com B, e os avisos na tela mostram o botão do controle quando é ele que está em uso | Com controle não dava para fabricar nem construir, e os avisos só falavam de teclas | Cursor movido pelo analógico |
| 2027-01-01 | **Limite final de giro nas juntas do braço**: 32 graus por quadro de 1/60 s, 46 durante golpe (`amacia` em passo.js); o arco largado no meio da mira entrega os braços de onde estavam (arco.js) | Gesto cortado por andar, mordida ou troca de arma caía em poses opostas e o braço virava até 180 graus num quadro. Achado com ações ao acaso (prova `acaso.mjs`) | Consertar só os casos um a um, sem rede |
| 2027-01-01 | A mão apoiada na árvore **segue o tronco a no máximo 600 graus/s** e só troca de árvore depois de descer; pega mais depressa, larga quando o ombro passa 14 cm do ponto e a palma é empurrada para fora do tronco (contato.js, prova `apoio.mjs`); mirando com o arco, não apoia | Em quase toda árvore ao passar rente o braço dava um salto de 44 a 168 graus e a mão entrava até 22 cm no tronco | Tirar o apoio |
| 2027-01-01 | **Arremesso da lança** com cotovelo mais baixo e mão um pouco mais longe do ombro (golpes.js) | Emendado em outro golpe, trotando, o braço virava do avesso ao lançar (159 graus) | Proibir emendar o arremesso |
