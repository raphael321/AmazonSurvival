# 13. Locomoção das pessoas

Como o personagem anda, trota, corre, para, pula, nada e golpeia no `game3d/`, de onde vieram os números e como a máquina confere o resultado.

| Arquivo | Papel |
|---|---|
| `game3d/src/marcha.js` | A ficha de cada velocidade e as curvas de um ciclo. Só conta, sem Three.js |
| `game3d/src/esqueleto.js` | Eixos do corpo, limites das juntas e a conta da perna (IK) |
| `game3d/src/passo.js` | Junta a ficha com o chão de verdade: pé plantado, degrau, ladeira, pulo, água |
| `game3d/tools/estudio/verifica.mjs` | As três medidas automáticas. Servem para gente e para bicho |
| `game3d/tools/estudio/anda.mjs` | A prova das pessoas: 23 situações em dois corpos |
| `game3d/src/empunha.js` | Arma na mão: ponta para a frente e para fora, sem entrar no corpo |
| `game3d/tools/estudio/arma.mjs` | A prova das armas: mede quanto a lâmina entra no corpo e se ela dá tranco |

Andar, trotar e correr **não vêm mais de clipe**. Os clipes seguem valendo para golpe, arco, coleta e braços do nado, com os limites das juntas por cima.

## Ficha de cada movimento

O jogo tem 48 unidades por metro. A tecla de andar leva o personagem a 115 unidades/s, ou **2,4 m/s, que no corpo humano já é trote**. Com Shift são 4,8 m/s. Entre uma linha e outra, os valores são misturados. A troca de passo para trote fica em 2,05 m/s.

| Velocidade (m/s) | Passada, dois passos (m) | Cadência (passos/min) | Pé no chão (% do ciclo) | Tronco à frente | Joelho na recuperação | Bacia / ombros (para cada lado) | Cotovelo médio |
|---|---|---|---|---|---|---|---|
| Andar 0,7 | 1,00 | 84 | 66 | 2° | 52° | 3° / 3° | 14° |
| Andar 1,3 | 1,40 | 111 | 62 | 3° | 62° | 4,5° / 4° | 18° |
| Andar 2,0 | 1,76 | 136 | 58 | 5° | 68° | 7° / 6° | 26° |
| Trote 2,4 | 1,84 | 157 | 37 | 6° | 92° | 5° / 9° | 82° |
| Corrida 3,5 | 2,46 | 171 | 31,5 | 8° | 107° | 6° / 11° | 88° |
| Corrida 4,8 | 3,12 | 185 | 27 | 10° | 119° | 7° / 13° | 92° |

A ficha vale para 0,89 m de perna. Corpo menor usa a mesma ficha em escala, pela velocidade relativa ao tamanho (número de Froude).

## De onde vieram os números

- **Corrida, passada, cadência e ângulos de quadril, joelho e tornozelo a 2,5, 3,5 e 4,5 m/s:** 28 corredores, [PMC5426356](https://pmc.ncbi.nlm.nih.gov/articles/PMC5426356).
- **Tempo de pé no chão na corrida:** [PMC10690510](https://pmc.ncbi.nlm.nih.gov/articles/PMC10690510/) e [PMC8131362](https://pmc.ncbi.nlm.nih.gov/articles/PMC8131362).
- **Passo e cadência andando:** [PMC5430280](https://pmc.ncbi.nlm.nih.gov/articles/PMC5430280).
- **Fases da marcha e ângulos andando:** [Universidade do Missouri](https://medicine.missouri.edu/sites/default/files/pm-r/Normal_Gait.pdf). **Sobe e desce e balanço lateral do corpo:** [OUHSC](https://ouhsc.edu/bserdac/dthompso/web/gait/KNMATICS/gait.htm).
- **Giro de ombros e cabeça e oposição com a bacia:** [tese de Harvard](https://dash.harvard.edu/server/api/core/bitstreams/7312037c-83b3-6bd4-e053-0100007fdf3b/content) e [PMC7877281](https://pmc.ncbi.nlm.nih.gov/articles/PMC7877281).
- **Cotovelo, cerca de 35° andando e 92° correndo:** [Yegian, Harvard](https://dash.harvard.edu/server/api/core/bitstreams/e0b446bc-6e94-458d-a283-10bf68bd1c31/content). **Ombro, cotovelo e punho andando:** [PMC6935151](https://pmc.ncbi.nlm.nih.gov/articles/PMC6935151).
- **Limites das juntas:** [tabela 3.5.1 do DVA, Austrália](https://clik.dva.gov.au/revocation-garp-4/medical-impairment/part-system-specific-assessment/chapter-3-impairment-spine-and-limbs/part-35-ranges-joint-movement/table-351-average-ranges-joint-movements).

### O que é estimativa nossa

- **Inclinação do tronco (2 a 10°):** não achamos medida por velocidade nas fontes lidas.
- **Atraso entre ombro, cotovelo e punho:** o cotovelo vem 6% do ciclo depois do ombro e o punho 11%. É escolha de animação. A tese do cotovelo mostra que na corrida ele tem ritmo próprio, não só um atraso.
- **Cotovelo andando:** usamos menos flexão média (14 a 26°) do que os 35° da fonte, porque o braço do modelo parecia preso.
- **Linha de 0,7 m/s:** extrapolada das velocidades maiores.

## Limites das juntas

| Junta | Limite no jogo |
|---|---|
| Quadril | flexão 122° (com o joelho dobrado), extensão 30°, abre 40°, fecha 20° |
| Joelho | 0 a 145°, só dobra para trás |
| Tornozelo | ponta para cima 32°, para baixo 45° |
| Dedos do pé | 65° para cima |
| Cotovelo | 0 a 150° |
| Punho | desvio radial 20° e ulnar 30°, dobra 70°, estende 60° |
| Ombro | 170° à frente, 50° para trás |
| Coluna (três vértebras somadas) | 90° à frente, 36° para trás, 36° de giro |

Nos 5° finais a junta endurece aos poucos em vez de bater no limite.

Alguns valores passam da tabela do DVA de propósito. O quadril vai a 122°, porque a tabela dá 100° e agachado não cabe. O tornozelo sobe até 32° (tabela: 20°), porque sob o peso do corpo ele dobra mais que solto, e desce até 45° (tabela: 40°). O ombro vai a 170° à frente e 50° para trás (tabela: 150° e 40°), porque no jogo ele soma a escápula. A coluna vai a 36° para trás e de giro (tabela: 30°). Dedos do pé não estão na tabela; 65° é referência geral.

## Como o corpo se mexe

1. **Pé no chão:** fica preso num ponto do mundo. Só rola no calcanhar e depois na junta dos dedos.
2. **Pé no ar:** a coxa puxa a perna a partir do quadril. No fim do balanço, o pé chega com a velocidade do chão, para não patinar ao tocar.
3. **Bacia e ombros** giram em sentidos opostos. A cabeça acompanha só 10% da inclinação e 20% do giro.
4. **Virou ou freou de repente:** o pé que ficou longe se levanta e volta para baixo do corpo.
5. **Parado:** o pé só sai do lugar dando um passo. Agachado, fica plantado pelos dedos.
6. **Pulo:** a passada da corrida continua no ar e as pernas partem de onde estavam ao tocar o chão.
7. **Morro:** o pé no ar acompanha o chão que passa embaixo. Em morro forte o passo encurta até 30% e a bacia desce um pouco.
8. **Nado:** batida de pernas alternada que nasce no quadril. O clipe deixava as pernas paradas.

## Reações do corpo inteiro

`src/reacao.js` toca trechos do Ajian Motion por cima da marcha. Quem prende o pé no chão continua sendo `passo.js` (`segue`): o trecho diz quando e para onde cada pé vai, e o chão de verdade diz a altura.

| Trecho | Quando entra | O que manda |
|---|---|---|
| `cai0` a `cai180` | mordida ou pancada com a pessoa em pé (`player.dor.cai`) | corpo inteiro, com os passos; correndo, só tronco e braços |
| `arranca` | começou a correr vindo de parado | tronco e braços |
| `freia` | soltou a corrida | tronco, braços e joelhos dobrando |
| `pula`, `salta` | pulo parado e pulo correndo | corpo inteiro no ar e na queda |
| `agacha` | pegar algo (`playerMesh.faz('coletar', lugar)`) | joelhos e tronco conforme a altura; a mão direita vai até a coisa |
| `parado` | sem fazer nada | troca o peso de perna e olha em volta |

`Cambaleio` (mesmo arquivo) move o jogador durante a mordida no ritmo dos passos. Para gerar os dados de novo: `node tools/ajian/extrai.mjs <repositório do Ajian> <pasta com as quedas geradas>`. As cinco quedas saem do motor deles, com `--preset balance/SaveLeft --set direction=<0, 45, 90, 135 ou 180> --set peak=1.43 --set seed=7`; o parado, de `tools/ajian/parado-cena.json`.

## Prova automática

```
cd game3d
node tools/estudio/anda.mjs                # tudo, homem e mulher
node tools/estudio/anda.mjs m --so=corrida # só um corpo e uma situação
```

Sai com erro se algo passar do teto. Tetos nas marchas constantes:

| Medida | Teto |
|---|---|
| Pé deslizando no meio do apoio | 0,3 cm |
| Pé deslizando, contando toque e saída | 2,5 cm (3 cm a 4,8 m/s) |
| Pé dentro do chão | 1,5 cm |
| Mudança brusca de giro de uma junta entre quadros de 1/60 s | 12° (14° a 4,8 m/s) |
| Emenda do ciclo | 0,5° |
| Junta fora do limite | 0,5° |

Situações com partida, freada, golpe, degrau, pulo ou nado têm tetos mais largos, escritos em `anda.mjs`. O mais largo é o pulo (45°), que cai a 7 m/s. As mordidas (por trás, pela frente, de lado, na diagonal, repetidas, na ladeira, fugindo e correndo), o pegar do chão e o pegar com a mão apoiada na árvore também têm cena própria. Virando parado, o pé gira sobre a sola, e isso conta como até 8 cm.

Provas irmãs, no mesmo estilo: `arma.mjs` (nenhuma arma entra no corpo e nenhum golpe vira tranco) e `salto.mjs` (passar por cima de tronco: a sola não entra na casca, a mão de apoio não solta antes da hora). Rode `node tools/estudio/salto.mjs m f` depois de mexer em `salto.js`.

### O que ainda não está bom

- **Morro de 31°:** o calcanhar ou a ponta entra até 7 cm no barro, e o joelho ainda dá um tranco de até 40° ao tocar o chão. Antes da correção eram 40 cm e 290°.
- **Inverter a corrida a cada 0,4 s:** o pé entra até 10 cm no chão por alguns quadros.

### Usar com bichos

`verifica.mjs` não sabe o que é uma pessoa. Recebe quadros `{ juntas: { nome: [x, y, z, w] }, pes: [{ pontos: [[x, y, z]], chao: [altura] }] }`, em metros:

- `deslize(quadros, { perto })`: quanto cada pata anda enquanto está no chão. Quatro patas são quatro itens em `pes`.
- `tranco(quadros, dt)`: a maior mudança brusca de cada junta.
- `emenda(quadros, porCiclo)`: a diferença entre o fim e o começo do ciclo.

Se `deslize` devolver zero apoios, a pata nunca encostou no chão. Isso é defeito, não acerto.

## Água, tronco e golpes

| Movimento | O que as fontes dizem | O que o jogo faz |
|---|---|---|
| Andar com água no peito | 0,62 m/s contra 0,88 no seco; passada de 0,90 contra 1,23 m; quadril dobra 23,5° contra 17,4° ([PMC4723164](https://pmc.ncbi.nlm.nih.gov/articles/PMC4723164/)) | Anda no fundo, cada vez mais devagar e com o joelho mais alto, até perder o pé |
| Boiar parado | Pernas em pedalada alternada e mãos remando para os lados ([PMC10690517](https://pmc.ncbi.nlm.nih.gov/articles/PMC10690517/)) | Só depois de perder o pé; nadando, peito devagar e crawl depressa |
| Passar por cima de tronco | Uma mão e um pé no obstáculo, a outra perna passa por cima e cai já andando ([MovNat](https://www.movnat.com/definitive-guide-to-vaulting/)) | `salto.js`: três jeitos (correndo, andando e pulando), escolhidos pela velocidade |

- `transpor.js` decide **se** dá para passar (altura, largura, lugar para cair) e leva o corpo; `salto.js` cuida de **como**: caminho de cada pé, bacia e mão, e afasta a sola da casca medindo o próprio tronco.
- Correndo, passa sozinho. Andando, precisa insistir um instante ou apertar espaço, para ninguém subir em tronco sem querer.
- `golpes.js`: cada golpe é uma lista de poses com armação, corte, parada e volta. O peso passa para o pé da frente e o tronco gira antes do braço. A lâmina para no ponto da madeira em que encosta.
- `contato.js`: joelho que amortece a queda, tronco que sente a mordida, mão que apoia na árvore. Antes de tocar o chão o pé já recolhe 8 cm, porque perna esticada não amortece.

## Corda e cipó

A pessoa sobe encostada na pedra: mãos na corda, uma acima da outra, pés na parede e quadril a 58 cm do prumo da corda.

- **O movimento é contado pela fase, não pelo tempo.** Cada mão e cada pé tem pontos marcados na parede. A mão fechada nunca corre na corda, o pé apoiado nunca corre na pedra, e descer é a mesma conta ao contrário.
- **Uma volta sobe 48 cm.** Mão direita, pé esquerdo, mão esquerda, pé direito. Mão no ar 34% da volta, pé no ar 37%. O corpo sobe em dois impulsos, com as mãos firmes. Ritmo: 0,9 volta por segundo (1,25 com Shift).
- **O corpo cede.** Se um braço ou uma perna não alcança, a bacia vai até lá; o cotovelo e o ombro acertam o que o limite do punho tirou do lugar.
- **A corda também cede:** com o peso, afasta da pedra até 17 cm.
- **Prova:** `tools/estudio/escalada.mjs [m|f]`. Tetos: mão fora da corda 2 cm, mão ou pé que corre 1,5 cm, pé longe da pedra 3 cm, giro de 20 graus por quadro, nada dentro da parede. Medido em 2026-12-30: 0,2, 0,5, 0,0 e 17,3.
- As proporções da volta são estimativa nossa a partir de vídeos e manuais de subida em corda; não há captura de movimento.
