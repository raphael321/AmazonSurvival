import * as THREE from 'three';
import { windUniforms, WIND_GLSL } from './wind.js';
import { TEX } from './texturas.js';
import { LUZ, LUZ_GLSL } from './luz.js';
import { SKY, SKY_GLSL } from './sky.js';
import { VISTA } from './vista.js';
import { climaUniforms, CLIMA_GLSL } from './clima.js';
import { mapaOndas, Contato } from './ondas.js';
import { Respingos } from './respingos.js';
import { tocaAgua, respingaAgua, recolheToques } from './toque-agua.js';
import { CANOA_GLSL, uCanoas } from './canoa.js';
import { RIO, MAPA } from './nivel.js';

// Água realista dos dois tipos amazônicos: branca (barrenta, tipo Solimões) e clara/azulada
// (tipo Tapajós). O que o shader junta:
//   reflexo   a cena espelhada, desenhada em meia resolução (mata, bichos, personagem) + céu
//   fundo     a tela já pintada, entortada pela onda e escurecida pela profundidade
//   corrente  ondulação que corre rio abaixo (flowmap de duas fases)
//   contato   ondas e espuma de quem entra (ondas.js) · anéis de chuva · turbilhão da cachoeira
// Dois mapas em volta do jogador guardam R = altura do chão, G/B = correnteza, A = tipo de água:
// um largo (rio até o horizonte) e um fino (margem perto). São refeitos aos poucos.

const { topo: TOPO, faixa: FAIXA } = MAPA; // o canal R do mapa guarda a altura do chão, de TOPO (0) para baixo (1): o rio sobe e desce sem refazer o mapa
const FUNDURA = (m) => `(uNivel - ${TOPO}.0 + ${m} * ${FAIXA}.0)`; // no shader

// o céu pode já declarar uChuva; declarar duas vezes não compila
const TEMPO_GLSL = /uniform[^;]*uChuva/.test(SKY_GLSL) ? CLIMA_GLSL.replace('uChuva, ', '') : CLIMA_GLSL;

const VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
#include <shadowmap_pars_vertex>
varying vec3 vP;
void main() {
  vec3 transformedNormal = normalMatrix * vec3(0.0, 1.0, 0.0);
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vP = worldPosition.xyz;
  vec4 mvPosition = viewMatrix * worldPosition;
  gl_Position = projectionMatrix * mvPosition;
  #include <shadowmap_vertex>
  #include <fog_vertex>
}`;

const FRAG = /* glsl */ `
#include <common>
#include <packing>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
${WIND_GLSL}
${LUZ_GLSL}
${SKY_GLSL}
${TEMPO_GLSL}
${CANOA_GLSL}
uniform float uNivel; // altura da água agora
uniform sampler2D uMap, uPerto, uOndas, uTela, uTelaP, uEspelho, uContato;
// bolhas: anéis finos de tamanhos variados
float bolhas(vec2 p) {
  vec2 i = floor(p), f = fract(p); float d = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), q = i + g;
    vec3 k = fract(sin(vec3(dot(q, vec2(127.1, 311.7)), dot(q, vec2(269.5, 183.3)), dot(q, vec2(74.7, 246.1)))) * 43758.5453);
    float raio = 0.22 + 0.40 * k.z * k.z, e = length(g + k.xy * 0.8 + 0.1 - f) / raio;
    d = max(d, smoothstep(0.55, 0.92, e) * smoothstep(1.12, 0.96, e) + 0.35 * smoothstep(0.30, 0.0, length(g + k.xy * 0.8 + 0.1 - f + vec2(0.3, 0.3) * raio) / raio));
  }
  return d;
}
uniform vec2 uNF; // perto e longe da câmera
uniform vec3 uOrigin, uPertoO, uContatoO; // x, z do canto e tamanho
uniform mat4 uEspelhoM;
uniform vec2 uTelaT; // tamanho da tela em pixels
uniform vec3 uClara, uBarro;
uniform float uFiel; // 1 = bacias barrentas e azuis alternadas, 0 = tudo azul
uniform float uTemEspelho, uTemTela, uTemProf;
uniform vec4 uQueda; // pé da cachoeira: x, z, raio, força
uniform vec2 uQuedaDir; // para onde a água da queda corre
uniform vec3 uGruta; // boca da caverna: x, z, raio
varying vec3 vP;

// a mesma onda sem as rugas curtas: é a que entorta o que se vê através da água
vec2 ondaLisa(vec2 p) { return textureLod(uOndas, p, 4.0).xy * 2.0 - 1.0; }
vec2 onda(vec2 p) { return texture2D(uOndas, p).xy * 2.0 - 1.0; }
float zTela(vec2 p) { return uNF.x * uNF.y / (uNF.y - texture2D(uTelaP, p).r * (uNF.y - uNF.x)); }
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// leva a cor para o espaço da tela (onde o fundo já está pintado)
vec3 naTela(vec3 c) {
  #ifdef TONE_MAPPING
    c = toneMapping(c);
  #endif
  return linearToOutputTexel(vec4(c, 1.0)).rgb;
}
vec3 ceuNaTela(vec3 c) {
  #ifdef TONE_MAPPING
    return c;
  #else
    return linearToOutputTexel(vec4(pow(c, vec3(2.2)), 1.0)).rgb;
  #endif
}
// anéis de pingo: cada casa de uma grade recebe um pingo por ciclo, em hora e lugar próprios
vec3 pingos(vec2 p, float casa, float semente) {
  vec2 c = floor(p / casa), f = p - c * casa;
  float a = h21(c + semente), t = uTime * (1.1 + 0.5 * a) + a * 17.0, ciclo = floor(t), k = fract(t);
  float vez = h21(c + ciclo * 1.7 + semente * 3.1);
  if (vez > uChuva * 1.15) return vec3(0.0);
  vec2 o = casa * (0.3 + 0.4 * vec2(h21(c + ciclo + 5.1), h21(c - ciclo + 9.7)));
  vec2 d = f - o; float r = length(d) + 1e-3, frente = k * casa * 0.30, q = r - frente;
  float s = sin(q * 1.9) * exp(-q * q * 0.35) * (1.0 - k) * (1.0 - k);
  float coroa = smoothstep(1.6, 0.2, r) * smoothstep(0.10, 0.0, k);
  return vec3(d / r * s, coroa);
}

void main() {
  if (noCasco(vP.xz)) discard; // dentro da canoa não há água
  vec2 xz = vP.xz, uv = (xz - uOrigin.xy) / uOrigin.z, uvp = (xz - uPertoO.xy) / uPertoO.z;
  bool fora = uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0;
  vec4 m = fora ? vec4(1.0, 0.5, 0.5, texture2D(uMap, clamp(uv, 0.002, 0.998)).a) : texture2D(uMap, uv);
  vec2 bq = min(uvp, 1.0 - uvp);
  float fino = smoothstep(0.0, 0.08, min(bq.x, bq.y));
  if (fino > 0.0) m = mix(m, texture2D(uPerto, clamp(uvp, 0.0, 1.0)), fino);
  float funda = ${FUNDURA('m.r')};
  if (funda < -3.0 && (uTemProf < 0.5 || distance(xz, uGruta.xy) < uGruta.z)) discard; // o túnel desce abaixo do rio: sob a terra não há água
  vec2 flow = m.gb * 2.0 - 1.0;
  float clara = mix(1.0, m.a, uFiel);
  vec3 Vv = cameraPosition - vP;
  float dist = length(Vv);
  vec3 V = Vv / dist;

  // turbilhão da cachoeira: a água sai do pé em leque
  float queda = 0.0, dq = 1e5;
  if (uQueda.w > 0.0) {
    vec2 q = xz - uQueda.xy; 
    // a espuma escorre em línguas correnteza abaixo e quase não sobe
    float al = dot(q, uQuedaDir), la = dot(q, vec2(-uQuedaDir.y, uQuedaDir.x));
    dq = length(vec2(la, al > 0.0 ? al * 0.60 : al * 1.25)) / uQueda.z;
    dq = max(0.0, dq + (texture2D(uOndas, vec2(la / 310.0, al / 1500.0 - uTime * 0.004)).b - 0.5) * 1.3 * smoothstep(0.35, 1.2, dq));
    queda = uQueda.w * exp(-dq * dq * 1.4);
    flow = mix(flow, 0.30 * normalize(q / (length(q) + 1.0) + uQuedaDir * 0.6), clamp(1.6 * exp(-dq * 0.9), 0.0, 1.0) * step(dq, 5.0));
  }
  float veloz = length(flow);

  // ---- forma da superfície ----
  // duas fases defasadas misturadas em triângulo: a ondulação corre rio abaixo sem "pulo"
  float ph0 = fract(uTime * 0.16), ph1 = fract(uTime * 0.16 + 0.5), mk = abs(ph0 * 2.0 - 1.0);
  vec2 dv = uWindDeslF;
  vec2 a = xz - flow * 300.0 * ph0, b = xz - flow * 300.0 * ph1 + 171.0;
  float perto = smoothstep(1900.0, 250.0, dist);
  vec2 n = mix(onda(a / 520.0) + onda(a.yx / 173.0).yx, onda(b / 520.0) + onda(b.yx / 173.0).yx, mk) * (0.35 + 0.65 * veloz);
  n += onda(xz / 1310.0 + dv * 0.008) * 0.55 + onda(xz / 340.0 - dv * 0.035) * 0.45 * uWindStr;
  // ondinhas curtas que a correnteza e a brisa levantam: dão a textura da superfície a meia distância
  n += mix(onda(a / 118.0), onda(b / 118.0), mk) * (0.25 + 0.50 * smoothstep(1500.0, 250.0, dist));
  n += onda(xz.yx / 71.0 + dv.yx * 0.10).yx * 0.35 * perto;
  float forca = 0.072 + 0.036 * veloz + 0.035 * uWindStr * uWindStr + 0.05 * uChuva;
  vec2 incl = n * forca + queda * 0.22 * (onda(a / 120.0) + onda(b / 67.0 + uTime * 0.21));
  vec2 lente = (mix(ondaLisa(a / 520.0), ondaLisa(b / 520.0), mk) * (0.35 + 0.65 * veloz) + ondaLisa(xz / 1310.0 + dv * 0.008) * 0.55 + ondaLisa(xz / 340.0 - dv * 0.035) * 0.45 * uWindStr) * forca;
  float coroa = 0.0;
  if (uChuva > 0.01 && dist < 1500.0) {
    vec3 p = pingos(xz, 21.0, 0.0) + pingos(xz * 1.03 + 11.0, 29.0, 7.0);
    float lp = smoothstep(1500.0, 500.0, dist);
    incl += p.xy * 0.42 * lp; coroa = p.z * lp;
  }
  // ondas de quem anda ou nada
  float rastro = 0.0;
  vec2 uc = (xz - uContatoO.xy) / uContatoO.z;
  if (uc.x > 0.0 && uc.y > 0.0 && uc.x < 1.0 && uc.y < 1.0) {
    float e = 1.0 / 256.0;
    vec3 c = texture2D(uContato, uc).rgb;
    incl += vec2(texture2D(uContato, uc - vec2(e, 0.0)).r - texture2D(uContato, uc + vec2(e, 0.0)).r, texture2D(uContato, uc - vec2(0.0, e)).r - texture2D(uContato, uc + vec2(0.0, e)).r) * 0.55;
    lente += vec2(texture2D(uContato, uc - vec2(e, 0.0)).r - texture2D(uContato, uc + vec2(e, 0.0)).r, texture2D(uContato, uc - vec2(0.0, e)).r - texture2D(uContato, uc + vec2(0.0, e)).r) * 0.35;
    rastro = c.b;
  }
  float alisa = 1.0 / (1.0 + dist / 2400.0);
  incl *= alisa;
  vec3 nn = normalize(vec3(-incl.x, 1.0, -incl.y));

  // ---- fundo visto através da água ----
  float marola = onda(xz / 260.0 + vec2(uTime * 0.05, -uTime * 0.04)).x * 1.3 + sin(uTime * 0.9 + xz.x * 0.013 + xz.y * 0.017) * 0.7;
  float prof = max(0.0, funda + marola);
  float profT = prof; // fundura do terreno: braço e arma na água não contam como margem
  float cosr = sqrt(1.0 - (1.0 - V.y * V.y) * 0.565), caminho = prof / cosr;
  vec2 suv = gl_FragCoord.xy / uTelaT, des = incl * clamp(prof / 22.0, 0.0, 1.0) * min(0.10, 42.0 / dist);
  if (uTemProf > 0.5) {
    // com a profundidade da tela, a margem, a pedra e a perna de quem nada entram na conta
    prof = max(0.0, dist * (zTela(suv) / vFogDepth - 1.0) * V.y + marola * 0.5);
    // refração de verdade: um quarto da inclinação vezes a fundura. A fundura é a do leito, igual dentro e fora do
    // peixe: com a do próprio pixel, e com as rugas curtas, ele saía picado em tiras
    des = lente * min(profT, 36.0) * 0.36 / dist;
    float z = zTela(clamp(suv + des, 0.001, 0.999));
    if (z < vFogDepth) { des = vec2(0.0); z = zTela(suv); } // não puxa para dentro d'água o que está fora dela
    caminho = max(0.0, dist * (z / vFogDepth - 1.0)) * V.y / cosr;
  }
  vec3 turva = mix(vec3(0.058, 0.072, 0.108), vec3(0.040, 0.025, 0.043), clara);
  // a luz já chega filtrada ao que está fundo (desce) e é filtrada de novo até o olho (sobe):
  // o peixe a um palmo da superfície toma a cor da água em vez de parecer colado nela
  vec3 passa = exp(-turva * (caminho + 0.35 * caminho * cosr));
  float sombra = getShadowMask();
  vec3 ceuLuz = uSkyCol * 0.318309886, solLuz = uSunCol * max(0.0, uSunDir.y) * 0.318309886 * sombra;
  vec3 luz = ceuLuz + solLuz;
  vec3 corpo = mix(uBarro * (1.0 - 0.25 * uChuva), uClara, clara) * (ceuLuz * 0.8 + mix(uSunCol * max(0.0, uSunDir.y) * 0.318309886, solLuz, mix(0.55, 0.85, clara))); // na água turva a luz se espalha e a sombra chega desbotada
  corpo *= mix(1.0, 0.58, smoothstep(250.0, 1300.0, dist)); // de longe a vista rasante mal entra na água: manda o reflexo, não o barro
  // onda contra o sol deixa a luz atravessar a crista
  corpo *= 1.0 + 1.6 * clamp(dot(incl, normalize(uSunDir.xz)) + 0.02, 0.0, 0.25);
  vec3 fundo;
  if (uTemTela > 0.5) {
    fundo = texture2D(uTela, clamp(suv + des, 0.001, 0.999)).rgb;
  } else fundo = naTela(vec3(0.16, 0.12, 0.075) * luz);
  // cáusticas: a renda de luz que dança no fundo raso
  if (dist < 1400.0 && clara > 0.2) {
    float c1 = texture2D(uOndas, xz / 175.0 + vec2(uTime * 0.021, uTime * 0.013)).a, c2 = texture2D(uOndas, xz.yx / 149.0 - vec2(uTime * 0.017, uTime * 0.024)).a;
    fundo *= 1.0 + 1.1 * c1 * (0.35 + c2) * clara * sombra * smoothstep(1.0, 9.0, prof) * exp(-prof * 0.045) * smoothstep(1400.0, 600.0, dist) * (1.0 - uNuvens * 0.8);
  }
  vec3 dentro = fundo * passa + naTela(corpo) * (1.0 - passa);

  // ---- reflexo ----
  float cosv = max(0.0, dot(nn, V));
  // rugosidade = inclinação das ondinhas menores que o pixel; alarga o brilho e segura o Fresnel (Bruneton 2010)
  vec2 dix = dFdx(incl), diy = dFdy(incl);
  float var = 0.0012 + 0.0016 * uWindStr + 0.0030 * uChuva + min(0.012, 0.16 * (dot(dix, dix) + dot(diy, diy))) + 0.004 * (1.0 - alisa);
  float sig = sqrt(var);
  float fres = 0.0204 + 0.9796 * pow(1.0 - cosv, 5.0 * exp(-2.69 * sig)) / (1.0 + 22.7 * pow(sig, 1.5));
  vec3 R = reflect(-V, nn);
  R.y = abs(R.y);
  vec3 cc = corDoCeu(R);
  vec3 refl = ceuNaTela(mix(vec3(dot(cc, vec3(0.3, 0.5, 0.2))), cc, 0.62)); // a água turva não devolve o azul puro
  vec2 vh = normalize(V.xz + 1e-5);
  if (uTemEspelho > 0.5) {
    vec4 pe = uEspelhoM * vec4(vP, 1.0);
    // inclinar a onda no sentido da vista estica o reflexo na vertical; de lado quase não mexe
    // de raspão a onda curta vira faixa: o deslocamento lateral não some e o reflexo é borrado ao longo da vista
    vec2 off = vec2(dot(incl, vec2(-vh.y, vh.x)) * (0.16 + 0.84 * V.y), abs(dot(incl, vh)) * 0.85) * vec2(0.72, 1.25);
    vec2 pu = pe.xy / pe.w + off; float bo = (0.030 + 0.55 * sig) * (1.0 - V.y), lo = clamp(1.1 + 5.0 * length(incl) + 14.0 * sig, 0.0, 3.5);
    vec4 e = textureLod(uEspelho, clamp(pu, 0.002, 0.998), lo) * 0.44 + textureLod(uEspelho, clamp(pu + vec2(off.x * 0.35, bo), 0.002, 0.998), lo) * 0.28 + textureLod(uEspelho, clamp(pu - vec2(off.x * 0.35, bo), 0.002, 0.998), lo) * 0.28;
    refl = mix(refl, naTela(e.rgb / max(e.a, 0.02)), smoothstep(0.02, 0.98, e.a));
  } else {
    float borda = 1.0 - smoothstep(0.20, 0.42, R.y);
    refl = mix(refl, naTela(vec3(0.035, 0.055, 0.03) * luz * 1.4), borda * 0.88 * smoothstep(6500.0, 1500.0, dist));
  }
  // as faces de onda viradas para longe somem de vista e as que sobram refletem mais: ganho sobre o plano liso
  fres = min(0.94, fres * (1.0 + 0.5 * smoothstep(0.0, 0.35, fres) * (1.0 - fres)));
  vec3 col = mix(dentro, refl, fres);

  // brilho do sol quebrado pelas ondas
  // GGX com a mesma rugosidade das ondas
  vec3 Hs = normalize(V + uSunDir);
  float nh = max(0.0, dot(nn, Hs)), nl = max(0.0, dot(nn, uSunDir)), a2 = 2.0 * var;
  float dd = nh * nh * (a2 - 1.0) + 1.0;
  float vis = 0.5 / max(1e-4, nl * sqrt(cosv * cosv * (1.0 - a2) + a2) + cosv * sqrt(nl * nl * (1.0 - a2) + a2));
  float esp = min(14.0, a2 / (3.14159265 * dd * dd) * vis * (0.0204 + 0.9796 * pow(1.0 - max(0.0, dot(V, Hs)), 5.0)) * nl);
  col += naTela(uSunCol * esp / (1.0 + uSunCol * esp / 0.75) * sombra * (1.0 - 0.7 * uNoite)) * step(0.0005, esp);

  // ---- espuma ----
  vec2 ea = a / 210.0, eb = b / 210.0;
  float renda = mix(texture2D(uOndas, ea).a, texture2D(uOndas, eb).a, mk);
  renda = max(renda * 0.75, mix(texture2D(uOndas, ea.yx * 2.7).a, texture2D(uOndas, eb.yx * 2.7).a, mk));
  float grumo = mix(texture2D(uOndas, a / 390.0).b, texture2D(uOndas, b / 390.0).b, mk);
  // fio na beira, onde a marola lambe a margem
  float beira = smoothstep(4.6, 0.8, prof) * smoothstep(16.0, 7.0, profT) * (0.34 + 0.45 * veloz) * smoothstep(0.30, 0.62, grumo);
  // cordões que a correnteza leva
  float cordao = smoothstep(0.66, 0.86, grumo) * veloz * 0.12 * smoothstep(2200.0, 500.0, dist) * smoothstep(120.0, 500.0, dist);
  float ferve = clamp(queda * 1.6 + uQueda.w * exp(-dq * 0.45) * 1.1, 0.0, 1.0);
  float miudo = mix(texture2D(uOndas, a.yx / 61.0).b, texture2D(uOndas, b.yx / 61.0).b, mk) * 0.6 + texture2D(uOndas, xz / 23.0 + dv * 0.03).b * 0.4;
  miudo = mix(miudo, texture2D(uOndas, xz / 47.0 + uTime * vec2(0.031, -0.023)).b * 0.55 + texture2D(uOndas, xz.yx / 29.0 - uTime * vec2(0.027, 0.036)).b * 0.45, exp(-dq * dq * 3.0));
  vec2 torce = (texture2D(uOndas, xz / 97.0 - uTime * 0.017).rg - 0.5) * 0.55;
  float bolha = texture2D(uOndas, xz / 33.0 + torce + dv * 0.02).b * 0.6 + texture2D(uOndas, xz.yx / 14.0 - torce + uTime * 0.03).b * 0.4;
  miudo = clamp(mix(miudo, smoothstep(0.30, 0.70, miudo) * 0.75 + bolha * 0.45, 0.35 + 0.65 * perto), 0.0, 1.0);
  vec2 pe = fwidth(xz); float junto = smoothstep(420.0, 130.0, dist) * (1.0 - smoothstep(0.25, 0.9, max(pe.x, pe.y))), bol = 0.0;
  if (junto > 0.01 && ferve > 0.05) {
    vec2 pa = a + torce * 9.0, pb = b + torce * 9.0;
    bol = mix(max(bolhas(pa / 5.5), bolhas(pa / 12.0) * 0.8), max(bolhas(pb / 5.5), bolhas(pb / 12.0) * 0.8), mk);
    miudo = mix(miudo, clamp(miudo * 0.82 + 0.34 * bol, 0.0, 1.0), junto);
  }
  renda = mix(renda, 0.25 + 0.95 * miudo, ferve * 0.85);
  float quant = clamp(beira + cordao * mix(1.0, 0.4, clara) + min(rastro, 0.75) * 0.42 + queda * 1.45 + 0.42 * uQueda.w * exp(-dq * 0.75) * smoothstep(0.35, 0.65, grumo), 0.0, 1.4);
  float espuma = smoothstep(1.02 - quant, 1.42 - quant, renda * 0.72 + grumo * 0.42) * clamp(quant * 1.7, 0.0, 1.0);
  // longe do impacto a espuma abre vãos por onde aparece a água escura
  espuma *= mix(1.0, smoothstep(0.24, 0.52, miudo), 0.7 * junto * ferve * (1.0 - exp(-dq * dq * 3.0)));
  // fora do fervedouro o tapete se rasga em renda e a água de chá aparece no meio
  espuma *= mix(1.0, smoothstep(0.36, 0.62, grumo * 0.55 + miudo * 0.45), 0.9 * smoothstep(0.30, 0.95, dq) * ferve);
  espuma = max(espuma, coroa * 0.55);
  col = mix(col, naTela(mix(vec3(0.62, 0.56, 0.44), vec3(0.70, 0.65, 0.55) * (0.30 + 1.05 * miudo), max(clara, queda)) * (ceuLuz * mix(1.0, 1.35, queda) + mix(solLuz, uSunCol * max(0.0, uSunDir.y) * 0.318309886, 0.30) * mix(0.9, 0.50, queda))), espuma * 0.86);

  // a água acaba em nada na linha da margem
  float raso = smoothstep(0.0, 1.6, prof);
  gl_FragColor = vec4(uTemTela > 0.5 ? mix(fundo, col, raso) : col, uTemTela > 0.5 ? 1.0 : max(raso * (1.0 - passa.g * 0.7), fres * raso));
  #include <fog_fragment>
}`;

// um mapa em volta do jogador, refeito em fatias quando ele se afasta do centro
class Mapa {
  constructor(n, tam, folga) {
    Object.assign(this, { n, tam, folga, job: null, centro: null, origem: new THREE.Vector3(-1e6, -1e6, tam) });
    this.data = new Uint8Array(n * n * 4);
    this.stage = new Uint8Array(n * n * 4);
    this.tex = new THREE.DataTexture(this.data, n, n, THREE.RGBAFormat);
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter;
    this.tex.needsUpdate = true;
  }

  // um texel: profundidade + direção do rio + tipo de água
  amostra(f, x, y, o) {
    const h = f.H(x, y), a = f.amz.at(x, y), d = this.stage;
    d[o] = Math.max(0, Math.min(255, ((TOPO - h) / FAIXA) * 255));
    if (h > 60) { d[o + 1] = d[o + 2] = 127; d[o + 3] = 255; return; }
    // igarapé de terra firme corre claro; só perto da foz pega a cor do rio
    const claro = a.d1 < 60 ? Math.max(0, Math.min(1, (a.e0 - 60) / 260)) : 0;
    let fx = 0, fy = 0;
    if (h < TOPO) [fx, fy] = f.flow(x, y);
    d[o + 1] = (fx * 0.5 + 0.5) * 255;
    d[o + 2] = (fy * 0.5 + 0.5) * 255;
    d[o + 3] = Math.max(f.waterType(x, y), claro) * 255;
  }

  update(f, px, py, ms) {
    const { n, tam } = this;
    if (!this.job && (!this.centro || Math.hypot(px - this.centro[0], py - this.centro[1]) > this.folga)) {
      const cx = Math.round(px / 64) * 64, cy = Math.round(py / 64) * 64;
      // longe demais do mapa atual (começo do jogo, volta ao acampamento): sai inteiro na hora
      const ja = !this.centro || Math.hypot(px - this.centro[0], py - this.centro[1]) > tam * 0.45;
      this.job = { cx, cy, x0: cx - tam / 2, y0: cy - tam / 2, row: 0, ja };
    }
    const j = this.job;
    if (!j) return;
    const passo = tam / n, t0 = performance.now();
    while (j.row < n && (j.ja || performance.now() - t0 < ms)) {
      for (let i = 0; i < n; i++) this.amostra(f, j.x0 + (i + 0.5) * passo, j.y0 + (j.row + 0.5) * passo, (j.row * n + i) * 4);
      j.row++;
    }
    if (j.row < n) return;
    this.data.set(this.stage);
    this.tex.needsUpdate = true;
    this.origem.set(j.x0, j.y0, tam);
    this.centro = [j.cx, j.cy];
    this.job = null;
  }
}

const _v = new THREE.Vector3(), _t = new THREE.Vector3(), _tam = new THREE.Vector2(), _plano = new THREE.Plane(), _c4 = new THREE.Vector4(), _q4 = new THREE.Vector4(), _cor = new THREE.Color(), _alvoV = new THREE.Vector4();
const _pv = new THREE.Matrix4();

export class Water {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.largo = new Mapa(240, 9600, 2400);
    this.fino = new Mapa(256, 2816, 560);
    this.contato = new Contato();
    this.respingos = new Respingos(scene);
    this.reflexo = 0.34; // resolução do espelho (0 desliga)
    this.refracao = true;
    this.toques = [];
    this.ant = null;
    this.dt = 0;
    this.relogio = performance.now();
    this.uniforms = {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
      ...windUniforms, ...climaUniforms, ...LUZ,
      uCanoas, uNivel: RIO.u, uMap: { value: this.largo.tex }, uOrigin: { value: this.largo.origem },
      uPerto: { value: this.fino.tex }, uPertoO: { value: this.fino.origem },
      uContato: { value: null }, uContatoO: { value: this.contato.origem },
      uCeu: { value: TEX.ceu }, uHorizonte: { value: SKY.horizonSrgb },
      uOndas: { value: mapaOndas() },
      uClara: { value: new THREE.Color('#11241a') },
      uBarro: { value: new THREE.Color('#382d1b') },
      uFiel: { value: 1 },
      uTela: { value: null }, uTelaP: { value: null }, uTemProf: { value: 0 }, uNF: { value: new THREE.Vector2(5, 14000) }, uTelaT: { value: new THREE.Vector2(1, 1) }, uTemTela: { value: 0 },
      uEspelho: { value: null }, uEspelhoM: { value: new THREE.Matrix4() }, uTemEspelho: { value: 0 },
      uQueda: { value: new THREE.Vector4(0, 0, 1, 0) }, uQuedaDir: { value: new THREE.Vector2(1, 0) }, uGruta: { value: new THREE.Vector3() },
    };
    const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, fog: true, lights: true, transparent: true, depthWrite: true }); // a superfície entra na profundidade: névoa, feixes e antisserrilhado param nela
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(17000, 17000, 1, 1).rotateX(-Math.PI / 2), mat);
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = -1; // primeira das transparentes: copia a tela só com os sólidos e o céu
    this.mesh.onBeforeRender = (r, s, c) => this.prepara(r, s, c);
    this.camE = new THREE.PerspectiveCamera(); this.camE.userData.reflexo = true; // só a camada 0: chuva e outros efeitos ficam na 2
    scene.add(this.mesh);
  }

  get job() { return this.largo.job || this.fino.job; }

  reset() {
    for (const m of [this.largo, this.fino]) m.centro = m.job = null;
  }

  // há água na frente da câmera? (evita desenhar o espelho à toa no meio da mata)
  aVista(cam) {
    const m = this.largo, p = m.tam / m.n, f = cam.getWorldDirection(_t);
    const l = Math.hypot(f.x, f.z) || 1, fx = f.x / l, fz = f.z / l, ab = Math.tan((cam.fov * Math.PI) / 360) * cam.aspect * 1.15;
    const lim = ((TOPO - RIO.z + 0.4) / FAIXA) * 255;
    for (let d = 40; d < 4200; d *= 1.18) for (let k = -4; k <= 4; k++) {
      const s = (k / 4) * ab * d, i = Math.floor((cam.position.x + fx * d - fz * s - m.origem.x) / p), j = Math.floor((cam.position.z + fz * d + fx * s - m.origem.y) / p);
      if (i >= 0 && j >= 0 && i < m.n && j < m.n && m.data[(j * m.n + i) * 4] > lim) return true;
    }
    return false;
  }

  // logo antes de pintar a água: ondas de contato, espelho e cópia da tela
  prepara(r, scene, cam) {
    if (this.dentro) return;
    this.dentro = true;
    const u = this.uniforms, alvo = r.getRenderTarget();
    const f = this.fino;
    this.contato.anda(r, this.dt, this.px || 0, this.py || 0, this.toques, f.tex, f.origem);
    this.dt = 0;
    this.toques.length = 0;
    u.uContato.value = this.contato.textura;
    if (!this.contato.centro) this.contato.origem.set(-1e7, -1e7, 1);

    if (alvo) _tam.set(alvo.width, alvo.height); else r.getDrawingBufferSize(_tam);
    // cópia do que já foi pintado (sólidos e céu): é o fundo que se vê através da água
    if (this.refracao) this.copia(r, alvo);
    u.uTemTela.value = this.refracao ? 1 : 0;
    u.uTemProf.value = this.refracao && alvo ? 1 : 0;
    u.uNF.value.set(cam.near, cam.far);
    u.uTelaT.value.copy(_tam);
    const espelha = this.reflexo > 0 && this.aVista(cam);
    // o espelho sai um quadro em cada três: cada ponto da água procura a cor pela câmera em que ele
    // foi feito, então não atrasa ao girar; se a câmera saltou, refaz na hora
    if (espelha) {
      const e = this.camE, salto = !this.rt || this.semEspelho || Math.abs(cam.position.x - e.position.x) + Math.abs(cam.position.z - e.position.z) + Math.abs(cam.position.y + e.position.y - 2 * RIO.z) > 60;
      this.vez = ((this.vez || 0) + 1) % 3;
      if (!this.vez || salto) this.espelha(r, scene, cam, alvo);
    }
    this.semEspelho = !espelha;
    u.uTemEspelho.value = espelha ? 1 : 0;
    this.dentro = false;
  }

  copia(r, alvo) {
    const u = this.uniforms, w = _tam.x, h = _tam.y, serve = this.tela && this.tela.w === w && this.tela.h === h && this.tela.hdr === !!alvo;
    if (!serve) {
      this.tela?.t.dispose();
      this.tela?.t.depthTexture?.dispose();
      if (alvo) {
        const t = new THREE.WebGLRenderTarget(w, h, { type: alvo.texture.type, depthBuffer: true, depthTexture: new THREE.DepthTexture(w, h, alvo.depthTexture ? alvo.depthTexture.type : THREE.UnsignedIntType) });
        r.initRenderTarget(t);
        this.tela = { t, w, h, hdr: true };
      } else {
        const t = new THREE.FramebufferTexture(w, h);
        t.minFilter = t.magFilter = THREE.LinearFilter;
        this.tela = { t, w, h, hdr: false };
      }
    }
    const t = this.tela.t;
    if (!alvo) { r.copyFramebufferToTexture(t); u.uTela.value = t; return; }
    // alvo com MSAA: resolve cor e profundidade de uma vez direto na placa
    const gl = r.getContext(), de = r.properties.get(alvo), para = r.properties.get(t), st = r.state;
    const origem = alvo.samples > 0 ? de.__webglMultisampledFramebuffer : de.__webglFramebuffer;
    st.bindFramebuffer(gl.READ_FRAMEBUFFER, origem);
    st.bindFramebuffer(gl.DRAW_FRAMEBUFFER, para.__webglFramebuffer);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    st.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    st.bindFramebuffer(gl.DRAW_FRAMEBUFFER, origem);
    u.uTela.value = t.texture;
    u.uTelaP.value = t.depthTexture;
  }

  espelha(r, scene, cam, alvo) {
    const w = Math.max(64, Math.round(_tam.x * this.reflexo)), h = Math.max(64, Math.round(_tam.y * this.reflexo));
    if (!this.rt) this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    else if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    // câmera do outro lado do espelho (plano da água), com o corte rente à água
    const e = this.camE;
    cam.getWorldDirection(_t);
    e.position.set(cam.position.x, 2 * RIO.z - cam.position.y, cam.position.z);
    e.up.set(0, 1, 0);
    e.lookAt(_v.set(e.position.x + _t.x, e.position.y - _t.y, e.position.z + _t.z));
    e.near = cam.near; e.far = Math.min(cam.far, 3800); e.aspect = cam.aspect; e.fov = cam.fov + 4; // folga para o giro entre dois quadros
    e.updateProjectionMatrix();
    e.updateMatrixWorld();
    this.uniforms.uEspelhoM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(_pv.multiplyMatrices(e.projectionMatrix, e.matrixWorldInverse));
    _plano.setFromNormalAndCoplanarPoint(_v.set(0, 1, 0), _t.set(0, RIO.z - 1.5, 0)).applyMatrix4(e.matrixWorldInverse);
    const P = e.projectionMatrix.elements;
    _c4.set(_plano.normal.x, _plano.normal.y, _plano.normal.z, _plano.constant);
    _q4.set((Math.sign(_c4.x) + P[8]) / P[0], (Math.sign(_c4.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]);
    _c4.multiplyScalar(2 / _c4.dot(_q4));
    P[2] = _c4.x; P[6] = _c4.y; P[10] = _c4.z + 1; P[14] = _c4.w;
    e.projectionMatrixInverse.copy(e.projectionMatrix).invert();

    // fora do espelho: a própria água, o céu (sai do corDoCeu), peixes, capim fino e partículas
    const some = [];
    for (const o of scene.children) if (o.visible && (o === this.mesh || o.isPoints || o.userData.semReflexo || o.material?.name?.startsWith('peixe') || o.geometry?.isInstancedBufferGeometry || o.material?.depthTest === false || (o.material?.side === THREE.BackSide && o.material.depthWrite === false))) { o.visible = false; some.push(o); }
    const fundo = scene.background, sombra = r.shadowMap.needsUpdate, a0 = r.getClearAlpha();
    r.getClearColor(_cor);
    _alvoV.copy(VISTA.uAlvo.value);
    VISTA.uAlvo.value.set(0, 0, 1e-3, -1e9); // o recorte em volta do personagem é só da tela
    scene.background = null;
    r.shadowMap.needsUpdate = false;
    r.setClearColor(0x000000, 0);
    r.setRenderTarget(this.rt);
    r.clear();
    const auto = scene.matrixWorldAutoUpdate;
    scene.matrixWorldAutoUpdate = false; // as posições já foram calculadas neste quadro
    r.render(scene, e);
    scene.matrixWorldAutoUpdate = auto;
    r.setRenderTarget(alvo);
    r.setClearColor(_cor, a0);
    r.shadowMap.needsUpdate = sombra;
    scene.background = fundo;
    VISTA.uAlvo.value.copy(_alvoV);
    for (const o of some) o.visible = true;
    this.uniforms.uEspelho.value = this.rt.texture;
  }

  // o personagem mexe na água: esteira ao nadar, chapinhar no raso, tombo ao cair
  pessoa(p, dt) {
    const h = this.world.field.A(p.x, p.y), nela = h < 1 && (p.z || 0) < RIO.z + 10 && !p.noclip;
    const a = this.ant, v = a && dt > 0 ? Math.min(600, Math.hypot(p.x - a.x, p.y - a.y) / dt) : 0;
    if (nela) {
      const k = Math.min(1, v / 190);
      if (p.swimming) tocaAgua(p.x, p.y, 17, 0.10 + 0.75 * k);
      else if (k > 0.05) {
        tocaAgua(p.x, p.y, 11, 0.55 * k);
        this.pisada = (this.pisada || 0) + v * dt;
        if (this.pisada > 46) { this.pisada = 0; respingaAgua(p.x + (Math.random() - 0.5) * 14, p.y + (Math.random() - 0.5) * 14, 0.10 + 0.32 * k, 7); }
      }
      // tombo: o respingo cresce com a força da queda; quem entra andando quase não respinga
      const cai = -(p.vz || 0);
      if (a && a.z > RIO.z && cai > 120) respingaAgua(p.x, p.y, Math.min(1, cai / 420), 20);
    }
    this.ant = { x: p.x, y: p.y, z: p.z || 0, nela, nada: p.swimming };
  }

  update(px, py, budgetMs = 2, pessoa = null) {
    const agora = performance.now(), dt = Math.min(0.05, (agora - this.relogio) / 1000);
    this.relogio = agora;
    this.dt = Math.min(0.05, this.dt + dt);
    this.px = px; this.py = py;
    this.mesh.position.set(Math.round(px / 500) * 500, RIO.z, Math.round(py / 500) * 500);
    const f = this.world.field;
    this.fino.update(f, px, py, budgetMs);
    if (!this.fino.job) this.largo.update(f, px, py, budgetMs);
    if (pessoa) this.pessoa(pessoa, dt);
    for (const t of recolheToques()) {
      if (f.A(t.x, t.y) > 1 || Math.hypot(t.x - px, t.y - py) > 1600) continue;
      this.toques.push(t);
      if (t.gotas) this.respingos.solta(t.x, t.y, t.forca, t.raio);
    }
    this.respingos.update(dt, this.uniforms.uTelaT.value.y);
  }

  /** Pé da cachoeira: turbilhão e espuma na superfície. */
  queda(x, y, raio, dx, dy) {
    this.uniforms.uQueda.value.set(x, y, raio, 1);
    this.uniforms.uQuedaDir.value.set(dx, dy);
  }
}
