import { raizesDoPedaco } from './raizes.js';
import { Chao, barrancoDoPedaco } from './barranco.js';
import { porDistancia } from './sombra.js';
import { smooth } from './amazonia.js';
import { pegadasUniforms, PEGADAS_GLSL } from './pegadas.js';
import * as THREE from 'three';
import { TEX, CHAO_NR } from './texturas.js';
import { T, BLOCK } from './field.js';
import { buildProps } from './props3d.js';
import { REFLEXO_GLSL, uniformesReflexo } from './reflexo.js';
import { windUniforms } from './wind.js';
import { CEU_REFLETIDO } from './materia.js';
import { queimaUniforms, QUEIMA_GLSL } from './queima.js';
import { BEIRA_GLSL } from './beira.js';
import { RIO } from './nivel.js';

// Terreno 3D em chunks (um chunk = um bloco do gerador = 16×16 tiles = 1024 unidades).
// Coordenadas: jogo (x, y sul, z cima) -> three (x, z, y).
export const CHUNK = BLOCK * T;
// detalhe da malha por distância (em chunks): perto 80, média 32, longe 12
// boca da caverna: ali não há chão para a raiz se apoiar
const noBuraco = (x, y) => {
  const A = terrainHole.value, B = terrainHoleB.value, ex = B.x - A.x, ey = B.y - A.y;
  if (!(A.z > 0)) return false;
  const t = Math.max(0, Math.min(1, ((x - A.x) * ex + (y - A.y) * ey) / Math.max(1, ex * ex + ey * ey)));
  return Math.hypot(x - A.x - ex * t, y - A.y - ey * t) < A.z + 25;
};
const LOD_SEG = [80, 32, 12];
const lodFor = (d) => (d <= 1.7 ? 0 : d <= 3.5 ? 1 : 2); // do jogador ao centro do pedaço

// Chão com texturas fotográficas misturadas por ambiente (folhiço, musgo, capim, lama, areia, rocha)
const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
// buraco no terreno (boca da caverna): corredor do ponto A (x, z, raio) ao ponto B (x, z);
// raio 0 = sem buraco. Só onde o túnel ainda está raso, embaixo da boca.
export const terrainHole = { value: new THREE.Vector3(0, 0, 0) };
export const terrainHoleB = { value: new THREE.Vector2(0, 0) };
/** Quanto o chão em (x, y) entra no ar da caverna (cave.js liga); acima de zero ele não é desenhado. Vai por vértice: sobra só o
 *  que está mesmo por cima do túnel. O corredor de largura fixa de antes abria um vazio dos dois lados do tubo. */
export const corte = { em: null };
terrainMat.onBeforeCompile = (sh) => {
  Object.assign(sh.uniforms, uniformesReflexo, pegadasUniforms, queimaUniforms, {
    uTime: windUniforms.uTime, uNivel: RIO.u,
    tFolhas: { value: TEX.chao_folhas }, tMusgo: { value: TEX.chao_musgo }, tLama: { value: TEX.chao_lama }, tAreia: { value: TEX.chao_areia },
    tRocha: { value: TEX.chao_rocha }, tCapim: { value: TEX.chao_capim }, tNR: { value: CHAO_NR },
  });
  sh.vertexShader = 'attribute vec4 aSolo;\nattribute float aSombra, aCorte;\nvarying float vCorte;\nvarying vec3 vW, vWN;\nvarying vec4 vSolo;\nvarying float vSombra;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
vW = (modelMatrix * vec4(position, 1.0)).xyz; vWN = normal; vSolo = aSolo; vSombra = aSombra; vCorte = aCorte;`);
  sh.fragmentShader = `varying float vCorte;
uniform sampler2D tFolhas, tMusgo, tLama, tAreia, tRocha, tCapim;
uniform highp sampler2DArray tNR; // folhas 0, musgo 1, capim 2, lama 3, areia 4, rocha 5
${REFLEXO_GLSL}
uniform float uTime;
${BEIRA_GLSL}
${PEGADAS_GLSL}
${QUEIMA_GLSL}
vec4 gMarca;
vec3 gQ; // queimado, brasa, clarão
float gAgua, gCorte;
vec2 gDx, gDy;
// relevo (xy) e aspereza (z) de uma camada; as derivadas vão junto para poder pular as camadas sem peso
vec3 relevo(float cam, vec2 p, vec2 dx, vec2 dy, float k) { vec3 t = textureGrad(tNR, vec3(p / k, cam), dx / k, dy / k).xyz; return vec3(t.xy * 2.0 - 1.0, t.z); }
varying vec3 vW, vWN;
varying vec4 vSolo;
varying float vSombra;
// encosta: mistura as duas projeções laterais em vez de escolher uma (sem emenda nem foto esticada)
// meia encosta: de lado a foto esticava em riscos, então entra também a projeção de cima
vec3 gX, gY; // derivadas da posição: as leituras abaixo ficam dentro de desvios
vec3 deTudo(sampler2D t, float k, float m, float c) {
  vec3 r = vec3(0.0);
  if (c < 0.99) r = mix(textureGrad(t, vW.xy / k, gX.xy / k, gY.xy / k).rgb, textureGrad(t, vW.zy / k, gX.zy / k, gY.zy / k).rgb, m) * (1.0 - c);
  if (c > 0.01) r += textureGrad(t, vW.xz / k, gX.xz / k, gY.xz / k).rgb * c;
  return r;
}
vec3 deLado(sampler2D t, float k, float m) { return mix(texture2D(t, vW.xy / k).rgb, texture2D(t, vW.zy / k).rgb, m); }
` + sh.fragmentShader.replace('void main() {', `void main() {
  if (vCorte > 0.001) discard; // a caverna passa por aqui`).replace('#include <map_fragment>', `
  vec2 P = vW.xz;
  gX = dFdx(vW); gY = dFdy(vW);
  float dist = length(vViewPosition), longe = smoothstep(350.0, 2400.0, dist);
  // manchas largas quebram a repetição das texturas
  float macro = texture2D(tMusgo, P / 2300.0).g * 0.6 + texture2D(tFolhas, P.yx / 5100.0).g * 0.4;
  float man = smoothstep(0.10, 0.26, macro);
  vec3 an = abs(normalize(vWN));
  vec2 PL = an.x > an.z ? vW.zy : vW.xy;
  float mL = smoothstep(0.38, 0.62, an.x / max(an.x + an.z, 1e-4));
  float lado = smoothstep(0.78, 0.60, an.y); // encosta: projeta de lado, sem esticar a foto
  vec3 folhas = mix(texture2D(tFolhas, P / 118.0).rgb, deLado(tFolhas, 118.0, mL), lado);
  folhas = mix(folhas, texture2D(tFolhas, P.yx / 410.0 + 0.37).rgb, 0.12 + 0.55 * longe);
  folhas = mix(vec3(dot(folhas, vec3(0.3, 0.55, 0.15))), folhas, 0.72) * vec3(0.92, 0.86, 0.78);
  vec3 musgo = texture2D(tMusgo, P / 150.0).rgb * vec3(0.92, 1.0, 0.82);
  folhas = mix(folhas, musgo, man * 0.9);
  // barranco: terra exposta projetada de lado (sem textura esticada)
  float cimaL = smoothstep(0.60, 0.80, an.y), torrao = 0.15;
  if (an.y < 0.87) {
  vec3 terraNua = mix(deTudo(tLama, 230.0, mL, smoothstep(0.60, 0.80, an.y)) * vec3(1.45, 1.12, 0.82), deTudo(tMusgo, 170.0, mL, smoothstep(0.60, 0.80, an.y)) * vec3(0.85, 1.12, 0.7), 0.25 + 0.6 * man);
  // torrões e folhas presas: segunda escala, fina, para o barranco não virar borrão de perto
  torrao = dot(deTudo(tFolhas, 62.0, mL, cimaL), vec3(0.3, 0.55, 0.15));
  terraNua *= 0.45 + 4.2 * torrao;
  terraNua = mix(terraNua, folhas, 0.55 * smoothstep(0.10, 0.24, torrao));
  // de longe o barranco é visto pela vegetação que o cobre, não pela terra
  terraNua = mix(terraNua, deLado(tMusgo, 300.0, mL) * vec3(0.62, 0.86, 0.50), 0.8 * smoothstep(800.0, 2000.0, dist));
  folhas = mix(folhas, terraNua, smoothstep(0.74, 0.54, an.y));
  }
  vec3 capim = texture2D(tCapim, P / 150.0).rgb * vec3(0.88, 1.0, 0.72), lamaT = texture2D(tLama, P / 190.0).rgb, lama = mix(lamaT, texture2D(tLama, P.yx / 71.0).rgb, 0.4) * vec3(1.34, 1.08, 0.80);
  // na sombra não há sol para mostrar o relevo: a fresta entre os torrões de barro é escura por si
  float grao = dot(texture2D(tLama, P / 83.0 + 0.31).rgb, vec3(0.3, 0.6, 0.1)) + 0.6 * dot(texture2D(tRocha, P / 137.0).rgb, vec3(0.3, 0.6, 0.1));
  lama *= mix(1.0, mix(0.64, 1.14, smoothstep(0.10, 0.34, grao)), 1.0 - 0.7 * longe);
  // placas de dois palmos: crosta seca e clara, barro escuro e úmido entre elas
  float placa = dot(texture2D(tRocha, P.yx / 390.0 + 0.17).rgb, vec3(0.3, 0.6, 0.1));
  lama *= mix(vec3(0.84, 0.81, 0.78), vec3(1.08, 1.06, 1.02), smoothstep(0.14, 0.27, placa + 0.25 * (grao - 0.22)));
  // praia de rio barrento: areia fina e escura, com lodo e folhiço que a cheia deixou em manchas
  vec3 areia = texture2D(tAreia, P / 330.0).rgb * vec3(0.66, 0.56, 0.42);
  float lodo = texture2D(tMusgo, P / 520.0 + 0.47).g + 0.6 * texture2D(tFolhas, P / 190.0).g;
  areia = mix(areia, lama * 0.9, 0.80 * smoothstep(0.10, 0.24, lodo));
  areia = mix(areia, folhas, 0.75 * smoothstep(0.20, 0.30, lodo + 0.05 * an.y));
  vec3 rocha = texture2D(tRocha, an.y > 0.62 ? P / 420.0 : PL / 420.0).rgb;
  // mistura pela "altura" da textura (o claro fica por cima): transição recortada, não esfumada
  float w0 = max(0.0, 1.0 - vSolo.x - vSolo.y - vSolo.z - vSolo.w);
  vec4 w = vSolo; vec3 lum = vec3(0.3, 0.55, 0.15);
  float f0 = w0 * (0.25 + 2.4 * dot(folhas, lum));
  w *= vec4(0.25 + 2.4 * dot(capim, lum), 0.35 + 2.4 * dot(lama, lum), 0.4 + dot(areia, lum), 0.3 + 2.0 * dot(rocha, lum));
  f0 = f0 * f0; w = w * w;
  vec3 solo = (folhas * f0 + capim * w.x + lama * w.y + areia * w.z + rocha * w.w) / max(1e-4, f0 + w.x + w.y + w.z + w.w);
  // barranco do rio: camadas de barro expostas, húmus escuro no alto e a faixa que a água deixou molhada embaixo
  float corte = smoothstep(0.86, 0.66, an.y) * smoothstep(1.0, 5.0, vW.y) * smoothstep(58.0, 40.0, vW.y);
  gCorte = corte;
  if (corte > 0.0) {
    float ond = vW.y + 5.0 * (texture2D(tMusgo, P / 210.0).g - 0.2) * 8.0, cam = 0.5 + 0.5 * sin(ond * 0.95 + 2.0 * sin(ond * 0.37));
    vec3 barro = deTudo(tLama, 120.0, mL, cimaL) * mix(vec3(0.92, 0.70, 0.50), vec3(1.42, 1.04, 0.70), cam) * (0.55 + 2.6 * torrao);
    barro = mix(barro, deTudo(tFolhas, 90.0, mL, cimaL) * vec3(0.55, 0.47, 0.38), 0.75 * smoothstep(20.0, 30.0, ond));
    // raízes e raminhos que escorrem da beirada, limo nas saliências: quebram o bloco liso visto do outro lado do rio
    float fio = texture2D(tFolhas, vec2((vW.x + vW.z) / 47.0, vW.y / 420.0)).g, pano = texture2D(tMusgo, vec2((vW.x - vW.z) / 210.0, vW.y / 330.0 + 0.3)).g;
    barro *= mix(1.0, mix(0.62, 1.0, smoothstep(0.07, 0.17, fio)), 1.0 - cimaL);
    // torrões: a terra cai em blocos, com frestas escuras entre eles
    float bloco = dot(deTudo(tRocha, 105.0, mL, cimaL), vec3(0.3, 0.6, 0.1));
    barro *= mix(0.55, 1.28, smoothstep(0.10, 0.34, bloco));
    barro = mix(barro, deLado(tMusgo, 140.0, mL) * vec3(0.60, 0.82, 0.42), 0.85 * smoothstep(0.17, 0.27, pano + 0.006 * (vW.y - 14.0)));
    solo = mix(solo, barro * 0.80, 0.90 * corte);
  }
  // no barranco as três sombras (cheia, beira, dobra) se somavam e o barro virava carvão
  solo *= mix(1.0, mix(0.58, 0.82, lado), smoothstep(8.5, 3.0, vW.y + 9.0 * (macro - 0.18))); // marca da cheia: terra escura rente ao rio
  // barranco da outra margem: o capim e as moitas que o cobrem são miúdos demais para desenhar de longe
  solo = mix(solo, deLado(tMusgo, 260.0, mL) * vec3(0.55, 0.78, 0.42), 0.8 * smoothstep(550.0, 1500.0, dist) * smoothstep(5.0, 13.0, vW.y + 14.0 * (macro - 0.18)) * smoothstep(0.995, 0.96, an.y));
  solo *= 0.78 + 0.5 * macro / 0.35 * 0.55;
  // terra úmida e escura nas dobras, clara e seca nos altos: manchas de poucos metros
  float mancha = texture2D(tMusgo, P / 640.0 + 0.21).g;
  solo *= mix(vec3(0.70, 0.66, 0.62), vec3(1.12, 1.08, 1.0), smoothstep(0.06, 0.30, mancha));
  float alturaSolo = dot(solo, vec3(0.3, 0.55, 0.15));
  float molhado = molhaBeira(vW, uTime); // onde a água acabou de passar
  solo *= mix(vec3(1.0), mix(vec3(0.52), vec3(0.74, 0.66, 0.58), lado), molhado);
  // chuva: terra encharcada escurece; no barro a água junta nos pontos baixos da textura
  float plano = smoothstep(0.90, 0.985, an.y), barroso = clamp(vSolo.y * 1.3, 0.0, 1.0), alt = dot(texture2D(tLama, P / 190.0, 3.5).rgb, vec3(0.4, 0.5, 0.1)); // média de um palmo: a água junta em manchas, não em pontinhos
  float manchaA = texture2D(tMusgo, P / 260.0 + 0.3).g + 0.5 * texture2D(tFolhas, P / 83.0, 3.0).g;
  gAgua = uMolhado * barroso * plano * smoothstep(0.112, 0.088, alt + 0.45 * (manchaA - 0.075));
  // pegadas: só ficam no barro e na areia molhada; afundam, escurecem e juntam água na chuva
  gMarca = marcaChao(P, dist) * max(clamp(vSolo.y * 1.5 + 0.8 * vSolo.z - 0.15, 0.0, 1.0) * plano, uMarcaForte * smoothstep(0.55, 0.80, an.y)); // no folhiço, só com o Curupira por perto
  // com o Curupira por perto o pé afasta a folha: fundo de lama escura com um dedo d'água, que espelha o céu, e em volta o
  // barro claro que ele empurrou. É esse contraste que se lê na sombra; só barro claro se confundia com a folha seca
  solo = mix(solo, vec3(0.115, 0.060, 0.032) * (0.7 + 1.6 * torrao), smoothstep(0.12, 0.5, gMarca.z) * uMarcaForte);
  solo = mix(solo, vec3(0.54, 0.34, 0.19) * (0.8 + 1.0 * torrao), smoothstep(0.03, 0.26, gMarca.w) * uMarcaForte);
  solo *= (1.0 - 0.60 * gMarca.z * (1.0 - 0.8 * uMarcaForte)) * (1.0 + 0.45 * gMarca.w);
  gAgua = max(gAgua, max(uMolhado, 0.30 * uMarcaForte) * smoothstep(0.30, 0.60, gMarca.z));
  vec3 encharca = mix(vec3(0.66, 0.64, 0.62), vec3(0.52, 0.48, 0.44), max(barroso, 0.8 * vSolo.z)); // a areia escurece quase como o barro
  solo *= mix(vec3(1.0), encharca, uMolhado * (1.0 - 0.7 * molhado));
  // sob o dossel, além do alcance da sombra em tempo real
  solo *= mix(1.0, 0.32, vSombra * smoothstep(650.0, 1150.0, dist));
  // onde o fogo passou: terra preta, com a cinza clara juntada nas manchas que a textura já tem
  vec4 qm = queima(P);
  gQ = vec3(0.0, 0.0, qm.w);
  if (qm.x > 0.004) {
    float rq = clamp((grao - 0.10) * 2.6, 0.0, 1.0), lq = clamp((lodo - 0.08) * 4.0, 0.0, 1.0), kq = smoothstep(0.22, 0.70, qm.x + (rq - 0.5) * 0.35 + (lq - 0.5) * 0.25);
    float cz = smoothstep(0.42, 0.95, 0.55 * lq + 0.7 * rq) * (1.0 - 0.75 * uMolhado);
    // brasa só em ninhos espalhados, nas frestas do grão; o resto é carvão frio
    float ninho = smoothstep(0.42, 0.90, sin(P.x * 0.093 + 2.1 * sin(P.y * 0.061)) * sin(P.y * 0.107 + 1.8 * sin(P.x * 0.071)) + 0.45 * qm.y);
    gQ.xy = vec2(kq, qm.y * ninho * smoothstep(0.80, 1.0, 1.0 - rq) * 0.8);
    vec3 preto = mix(vec3(0.021, 0.0185, 0.017) * (0.6 + 0.9 * rq) + solo * 0.10, vec3(0.25, 0.243, 0.23) * (0.55 + 0.7 * rq), cz * 0.62);
    solo = mix(solo, preto, kq * (1.0 - 0.72 * qm.z));
  }
  diffuseColor.rgb *= solo;`).replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
  totalEmissiveRadiance += diffuseColor.rgb * uQLuz.rgb * gQ.z + vec3(1.0, 0.20, 0.022) * uQLuz.w * gQ.x * gQ.y;`).replace('#include <roughnessmap_fragment>', `
  // relevo e aspereza de cada camada, com o mesmo peso da cor
  vec3 rel = vec3(0.0), wn = normalize(vWN), dx3 = dFdx(vW), dy3 = dFdy(vW);
  float asp = 0.88, somaW = max(1e-4, f0 + w.x + w.y + w.z + w.w), pertoN = 1.0 - smoothstep(1100.0, 1900.0, dist);
  if (pertoN > 0.0) {
    vec2 dx = dx3.xz, dy = dy3.xz;
    vec4 p = w / somaW;
    float pF = f0 / somaW, pM = pF * man * 0.9, chao = 1.0 - lado; pF -= pM;
    if (chao > 0.01) {
      vec3 r = vec3(0.0);
      if (pF > 0.02) r += pF * relevo(0.0, P, dx, dy, 118.0);
      if (pM > 0.02) r += pM * relevo(1.0, P, dx, dy, 150.0);
      if (p.x > 0.02) r += p.x * relevo(2.0, P, dx, dy, 150.0);
      if (p.y > 0.02) r += p.y * (0.65 * relevo(3.0, P, dx, dy, 190.0) + 0.35 * relevo(3.0, P.yx, dx.yx, dy.yx, 71.0).yxz * vec3(-1.0, -1.0, 1.0));
      if (p.z > 0.02) r += p.z * relevo(4.0, P, dx, dy, 330.0) * vec3(0.38, 0.38, 1.0);
      if (p.w > 0.02) r += p.w * relevo(5.0, P, dx, dy, 420.0) * vec3(1.3, 1.3, 1.0);
      wn += vec3(r.x, 0.0, -r.y) * chao * pertoN * 1.05;
      rel += r * chao;
    }
    if (lado > 0.01) { // barranco: o relevo também é projetado de lado
      vec3 a = relevo(p.w > 0.5 ? 5.0 : 3.0, vW.xy, dx3.xy, dy3.xy, 230.0), b = relevo(p.w > 0.5 ? 5.0 : 3.0, vW.zy, dx3.zy, dy3.zy, 230.0);
      wn += mix(vec3(a.x, -a.y, 0.0), vec3(0.0, -b.y, b.x), mL) * lado * pertoN * 1.2;
      rel += mix(a, b, mL) * lado;
      if (gCorte > 0.05 && dist < 900.0) { // torrões do barranco
        vec3 c = relevo(5.0, vW.xy, dx3.xy, dy3.xy, 105.0), d = relevo(5.0, vW.zy, dx3.zy, dy3.zy, 105.0), t = relevo(5.0, P, dx, dy, 105.0);
        wn += mix(mix(vec3(c.x, -c.y, 0.0), vec3(0.0, -d.y, d.x), mL), vec3(t.x, 0.0, -t.y), smoothstep(0.60, 0.80, an.y)) * gCorte * 1.5 * smoothstep(900.0, 500.0, dist);
      }
    }
    asp = mix(asp, clamp(rel.z, 0.3, 1.0), pertoN);
  }
  wn.xz -= gMarca.xy;
  wn = normalize(wn);
  // encharcado: a terra alisa, mais no barro plano; na poça vira espelho
  asp *= mix(1.0, mix(mix(0.62, 0.5, vSolo.z), 0.40, barroso * plano), uMolhado) * mix(1.0, mix(0.45, 0.72, lado), molhado * (1.0 - uMolhado));
  float roughnessFactor = clamp(mix(asp, 0.07, gAgua), 0.07, 1.0);`).replace('#include <normal_fragment_maps>', `
  wn = normalize(mix(wn, vec3(0.0, 1.0, 0.0), gAgua * 0.93));
  if (gAgua > 0.05 && dist < 900.0) wn = normalize(wn + vec3(aneis(P, 17.0, uTime * 1.6) * 0.09 * gAgua * uChuva * smoothstep(900.0, 250.0, dist), 0.0).xzy);
  normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
  // relevo tirado da própria foto (lama, areia, barranco): o claro sobe, o escuro afunda
  {
    vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
    float a = alturaSolo * mix(6.0, 18.0, lado) * (1.0 - 0.7 * vSolo.z) * (1.0 - gAgua) * exp(-dist / 380.0), ax = dFdx(a), ay = dFdy(a);
    vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1);
    vec3 nr = abs(det) * normal - sign(det) * clamp(vec2(ax, ay), -abs(det), abs(det)).x * r1 - sign(det) * clamp(ay, -abs(det), abs(det)) * r2;
    float nl = dot(nr, nr); if (nl > 1e-20) normal = nr * inversesqrt(nl); // visto de quina a conta dá zero; dividir por ele deixava um ponto inválido no espelho, que virava um bloco preto na água
  }`)
    // grão molhado não é espelho: o brilho do sol não passa de parte da luz que o chão recebe (a areia virava chuvisco branco)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  { float dD = dot(reflectedLight.directDiffuse, vec3(0.3, 0.6, 0.1)), dS = dot(reflectedLight.directSpecular, vec3(0.3, 0.6, 0.1));
    reflectedLight.directSpecular *= min(1.0, mix(0.35, 1.1, gAgua * gAgua) * dD / max(dS, 1e-5)); } // poça miúda ao sol também tem teto: virava papel picado branco`)
    // o céu só chega onde a copa deixa; na poça quem reflete é o bloco abaixo, com a mata de verdade
    .replace('#include <lights_fragment_maps>', CEU_REFLETIDO('mix(0.42, 0.20, vSombra) * (1.0 - gAgua)'))
    .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= mix(1.0, 0.58, vSombra) * (1.0 - 0.72 * gMarca.z) * (1.0 + 0.45 * gMarca.w) * (1.0 + clamp(gMarca.y * 0.5 + gMarca.x * 0.3, -0.55, 0.7)); // a copa fecha o céu').replace('#include <opaque_fragment>', `
  if (gAgua > 0.01) {
    vec3 VW = normalize(cameraPosition - vW), RW = reflect(-VW, wn);
    RW = normalize(vec3(RW.x, max(RW.y, 0.03), RW.z));
    float fr = mix(0.04, 0.13, gAgua) + 0.85 * pow(1.0 - max(0.0, dot(wn, VW)), mix(4.6, 2.8, gAgua));
    vec3 rf = reflexoMata(RW);
    if (dist < 1300.0 && gAgua > 0.12) { vec4 ce = reflexoCena(vW + wn * 2.0, RW, granulado(gl_FragCoord.xy + 5.588238 * mod(uQuadro, 64.0))); rf = mix(rf, ce.rgb, ce.a * smoothstep(0.12, 0.45, gAgua)); }
    outgoingLight = mix(outgoingLight, rf, clamp(fr * smoothstep(0.0, 0.6, gAgua) * smoothstep(3200.0, 900.0, dist), 0.0, 0.9));
  }
  #include <opaque_fragment>`);
};

// gerador: para a cada fileira de pontos, e quem chama decide se continua neste quadro
function* geometriaChunk(field, cx, cy, SEG) {
  const n = SEG + 1, step = CHUNK / SEG;
  const pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), solo = new Float32Array(n * n * 4), som = new Float32Array(n * n);
  const g0 = {};
  // amostra uma faixa a mais em volta para derivadas sem costura entre chunks
  const hs = new Float32Array((n + 2) * (n + 2));
  for (let j = -1; j <= n; j++) {
    for (let i = -1; i <= n; i++) hs[(j + 1) * (n + 2) + (i + 1)] = field.H(cx + i * step, cy + j * step);
    yield;
  }
  const Hs = (i, j) => hs[(j + 1) * (n + 2) + (i + 1)];
  for (let j = 0; j < n; j++) {
    yield;
    for (let i = 0; i < n; i++) {
      const k = j * n + i, x = cx + i * step, y = cy + j * step, h = Hs(i, j);
      pos[k * 3] = x;
      pos[k * 3 + 1] = h;
      pos[k * 3 + 2] = y;
      const dx = (Hs(i + 1, j) - Hs(i - 1, j)) / (2 * step), dy = (Hs(i, j + 1) - Hs(i, j - 1)) / (2 * step);
      const l = Math.hypot(dx, 1, dy);
      nor[k * 3] = -dx / l;
      nor[k * 3 + 1] = 1 / l;
      nor[k * 3 + 2] = -dy / l;
      const g = field.ground(x, y, Math.hypot(dx, dy), g0);
      solo[k * 4] = g.capim; solo[k * 4 + 1] = g.lama; solo[k * 4 + 2] = g.areia; solo[k * 4 + 3] = g.rocha;
      som[k] = g.sombra;
      // laterita: barranco de terra avermelhada
      col[k * 3] = 1 + 0.30 * g.laterita;
      col[k * 3 + 1] = 1 + 0.02 * g.laterita;
      col[k * 3 + 2] = 1 - 0.20 * g.laterita;
    }
  }
  // saias: uma borda vertical abaixo dos quatro lados esconde frestas entre níveis de detalhe
  const edge = [];
  for (let i = 0; i < n; i++) edge.push(i); // norte
  for (let j = 1; j < n; j++) edge.push(j * n + n - 1); // leste
  for (let i = n - 2; i >= 0; i--) edge.push((n - 1) * n + i); // sul
  for (let j = n - 2; j >= 1; j--) edge.push(j * n); // oeste
  const base = n * n, ne = edge.length;
  const ext = (a, k) => { const b = new Float32Array((base + ne) * k); b.set(a); edge.forEach((v, q) => { for (let c = 0; c < k; c++) b[(base + q) * k + c] = a[v * k + c]; }); return b; };
  const P = ext(pos, 3);
  for (let q = 0; q < ne; q++) P[(base + q) * 3 + 1] -= 60;
  const idx = new Uint16Array(SEG * SEG * 6 + ne * 6);
  let t = 0;
  for (let k = 0; k < ne; k++) {
    const a = edge[k], b = edge[(k + 1) % ne], a2 = base + k, b2 = base + ((k + 1) % ne);
    idx[t++] = a; idx[t++] = b; idx[t++] = a2;
    idx[t++] = b; idx[t++] = b2; idx[t++] = a2;
  }
  for (let j = 0; j < SEG; j++)
    for (let i = 0; i < SEG; i++) {
      const a = j * n + i, b = a + 1, d = a + n, e = d + 1;
      // ordem que deixa a face virada para cima no three (y para cima)
      idx[t++] = a; idx[t++] = d; idx[t++] = b;
      idx[t++] = b; idx[t++] = d; idx[t++] = e;
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(ext(nor, 3), 3));
  g.setAttribute('color', new THREE.BufferAttribute(ext(col, 3), 3));
  g.setAttribute('aSolo', new THREE.BufferAttribute(ext(solo, 4), 4));
  g.setAttribute('aSombra', new THREE.BufferAttribute(ext(som, 1), 1));
  if (corte.em) { const c = new Float32Array(P.length / 3); let tem = false; for (let v = 0; v < base; v++) { c[v] = corte.em(P[v * 3], P[v * 3 + 2]); if (c[v] > -50) tem = true; } if (tem) { edge.forEach((v, q) => { c[base + q] = c[v]; if (c[v] > -59) P[(base + q) * 3 + 1] = P[v * 3 + 1]; }); /* a saia do pedaço pendurava uma tábua dentro do túnel */ g.setAttribute('aCorte', new THREE.BufferAttribute(c, 1)); } }
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}

// Streaming: chunks dentro do raio existem; os mais próximos são gerados primeiro,
// com orçamento de milissegundos por quadro; os que ficam longe são descartados.
export class TerrainStreamer {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.chunks = new Map();
    this.obra = null; // o pedaço que está sendo montado aos poucos
    this.radius = 7; // enxerga longe (terceira pessoa); detalhe cai com a distância
    this.stats = { built: 0, disposed: 0, ms: 0, queue: 0 };
  }

  key(i, j) {
    return i + ',' + j;
  }

  // Um pedaço de perto custa uns 25 ms: montado de uma vez, parava o jogo (e ao cruzar a borda vinham quatro).
  // Agora ele é montado em fatias, e o pedaço velho fica na tela até o novo estar inteiro. A distância é
  // medida do jogador, não da casa em que ele está: os pedidos chegam um a um, e antes de fazer falta.
  update(x, y, budgetMs = 4) {
    const ci = Math.floor(x / CHUNK), cj = Math.floor(y / CHUNK), R = this.radius;
    const longe = (i, j) => Math.hypot(i + 0.5 - x / CHUNK, j + 0.5 - y / CHUNK);
    const want = [];
    let falta = 0;
    for (let j = cj - R - 1; j <= cj + R + 1; j++)
      for (let i = ci - R - 1; i <= ci + R + 1; i++) {
        const d = longe(i, j);
        if (d > R + 0.7) continue;
        const have = this.chunks.get(this.key(i, j));
        // falta, ou está com menos detalhe do que a distância pede (o jogador chegou perto)
        if (have && have.lod <= lodFor(d)) continue;
        if (!have) falta++;
        want.push({ i, j, d, have });
      }
    // buraco perto vem antes de qualquer melhora
    want.sort((a, b) => (a.have ? 2.5 : 0) + a.d - (b.have ? 2.5 : 0) - b.d);
    const t0 = performance.now(), limite = falta > 25 ? budgetMs * 2 : budgetMs; // chegando num lugar novo: mais pressa
    // chão que não existe em volta do jogador (início, salto de lugar) sai na hora, inteiro
    for (const w of want) if (!w.have && w.d < 1.3) this.build(w.i, w.j, lodFor(w.d));
    for (let k = 0; k < want.length && performance.now() - t0 < limite;) {
      const o = this.obra;
      if (!o) {
        const w = want[k++], ja = this.chunks.get(this.key(w.i, w.j)), lod = lodFor(w.d);
        if (!ja || ja.lod > lod) this.obra = { i: w.i, j: w.j, lod, passos: this.monta(w.i, w.j, lod) };
        continue;
      }
      const ja = this.chunks.get(this.key(o.i, o.j));
      if ((ja && ja.lod <= o.lod) || longe(o.i, o.j) > R + 1.6) { this.obra = null; continue; } // já não serve
      let p;
      do p = o.passos.next(); while (!p.done && !p.value && performance.now() - t0 < limite);
      if (p.value) break; // o passo seguinte é pesado e não se divide: começa o próximo quadro
      if (ja !== this.chunks.get(this.key(o.i, o.j))) this.obra = null; // ficou pronto e entrou no lugar
    }
    this.stats.queue = want.length;
    this.gasto = performance.now() - t0;
    if (want.length) this.stats.ms = this.stats.ms * 0.8 + (performance.now() - t0) * 0.2;
    for (const [k, c] of this.chunks) {
      if (Math.hypot(c.i - ci, c.j - cj) > R + 1.6) this.dispose(k);
    }
  }

  build(i, j, lod = 0) {
    for (const _ of this.monta(i, j, lod));
  }

  *monta(i, j, lod) {
    const field = this.world.field, k = this.key(i, j), antes = this.chunks.get(k);
    const geo = yield* geometriaChunk(field, i * CHUNK, j * CHUNK, LOD_SEG[lod]);
    if (lod < 2) this.world.bridges.forChunk(i, j); // ponte do trecho
    yield true;
    // de média para perto só a malha do chão muda: as plantas são as mesmas
    const mesmas = antes && antes.lod < 2 && lod < 2 && this.chunks.get(k) === antes;
    const props = mesmas ? antes.props : buildProps(this.world, i, j, lod);
    if (!mesmas && lod < 2) { // raízes no chão da trilha e no barranco: malha do pedaço, em fatias
      const chao = new Chao(field), tr = field.trilha, soltas = [];
      // a cachoeira, a chegada da trilha e a boca da caverna ficam como estão
      const livre = (x, y) => (noBuraco(x, y) ? 0 : !tr ? 1 : smooth(440, 540, Math.hypot(x - tr.queda[0], y - tr.queda[1])) * smooth(20, 90, tr.margem(x, y)));
      const bar = yield* barrancoDoPedaco(field, i, j, CHUNK, chao, livre);
      if (bar) for (const q of [...bar.malhas, bar.longe]) { const { geo: g, faixas, sombra } = q, b = new THREE.Mesh(g, terrainMat); b.name = sombra ? 'barranco' : 'barranco-longe'; b.castShadow = !!sombra; b.receiveShadow = true; b.renderOrder = -1; /* antes do chão que ele tapa: o material é caro */ porDistancia(b, faixas, sombra); soltas.push(b); }
      const m = yield* raizesDoPedaco(field, i, j, CHUNK, props.list, noBuraco, chao, bar ? bar.beiras : []);
      if (m) soltas.push(m);
      if (soltas.length) { props.group.add(...soltas); props.dispose = () => { for (const s of soltas) s.geometry.dispose(); }; }
    }
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(geo, terrainMat);
    mesh.receiveShadow = lod < 2;
    group.add(mesh);
    group.add(props.group);
    for (const m of props.group.children) { if (m.name === 'raizes' || m.name === 'barranco') m.visible = lod === 0; if (m.name === 'barranco-longe') m.visible = lod === 1; } // de longe, o pedaço numa malha só // seguem os triângulos de perto
    if (this.chunks.has(k)) this.dispose(k, mesmas); // troca de nível de detalhe
    this.scene.add(group);
    this.chunks.set(k, { i, j, group, mesh, props, lod });
    this.stats.built++;
    if (!mesmas) this.world.pool.velho = true;
  }

  dispose(k, ficam = false) {
    const c = this.chunks.get(k);
    this.scene.remove(c.group);
    c.mesh.geometry.dispose();
    this.chunks.delete(k);
    this.stats.disposed++;
    if (ficam) return;
    c.props.dispose();
    this.world.pool.velho = true;
  }

  clear() {
    this.obra = null;
    for (const k of [...this.chunks.keys()]) this.dispose(k);
  }

  propsNear(x, y, r) {
    const out = [];
    const ci = Math.floor(x / CHUNK), cj = Math.floor(y / CHUNK);
    for (let j = cj - 1; j <= cj + 1; j++)
      for (let i = ci - 1; i <= ci + 1; i++) {
        const c = this.chunks.get(this.key(i, j));
        if (!c) continue;
        // cada pedaço dividido em 8 x 8 casas: só se olham as plantas das casas em volta
        const L = c.props.list, D = CHUNK / 8, ox = i * CHUNK, oy = j * CHUNK, casa = (v) => Math.max(0, Math.min(7, Math.floor(v / D)));
        if (c.props.contadas !== L.length) {
          c.props.casas = Array.from({ length: 64 }, () => []); c.props.contadas = L.length;
          for (const p of L) c.props.casas[casa(p.y - oy) * 8 + casa(p.x - ox)].push(p);
        }
        for (let b = casa(y - r - oy); b <= casa(y + r - oy); b++) for (let a = casa(x - r - ox); a <= casa(x + r - ox); a++)
          for (const p of c.props.casas[b * 8 + a]) if (Math.abs(p.x - x) < r && Math.abs(p.y - y) < r) out.push(p);
      }
    return out;
  }
}
