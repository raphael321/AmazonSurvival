import * as THREE from 'three';

// Recorte da vista: um BICHO entre a câmera e o personagem some em pontilhado, num círculo em volta
// dele na tela. uAlvo = x, y, raio (px) e profundidade. Planta não some mais (a câmera é que desvia).
// uQuadro muda a cada quadro: somado ao pontilhado, o antisserrilhado temporal o desfaz.
export const VISTA = { uAlvo: { value: new THREE.Vector4(0, 0, 0, 1) }, uQuadro: { value: 0 }, uBoca: { value: new THREE.Vector4(1e9, 1e9, 1, 0) }, uBocaAlto: { value: -1e9 }, uCascos: { value: [new THREE.Vector4(1e9, 1e9, 0, 1), new THREE.Vector4(1e9, 1e9, 0, 1)] }, uCascosZ: { value: [0, 0] },  uVista: { value: new THREE.Vector4(0, 0, 0, 0) }, uLenda: { value: new THREE.Vector4(0, 0, 0, 0) } }; // uBoca: boca da caverna e para onde ela olha

// Mata entre a câmera e o personagem. Nenhuma folha muda de forma: a planta do chão se inclina inteira a partir do pé
// (cada talo com as suas folhas), para o lado de fora da vista; na árvore, o galho se ergue e cada folha vai com ele,
// movida pelo centro. Mover vértice por vértice esticava as folhas em tiras.
export const CURVA_GLSL = /* glsl */ `
uniform vec4 uVista; // xyz = quem joga; w = força, e de 1 a 2 o quanto está lutando
// bicho grande que se ergue na frente de quem joga (Mapinguari): a mata se curva entre a câmera e ele. xyz = barriga, w = força
uniform vec4 uLenda;
// quanto sobe o que pende da árvore no ponto p. alto: folga acima da linha da vista, no olho e no alvo
float ergueAte(vec3 p, vec4 alvo, vec2 alto, vec2 larg) {
  if (alvo.w <= 0.0) return 0.0;
  vec3 eixo = alvo.xyz - cameraPosition; float L = length(eixo); eixo /= L;
  vec3 q = p - cameraPosition; vec2 h = normalize(eixo.xz);
  float t = dot(q.xz, h) / max(length(eixo.xz), 0.2), lado = abs(q.x * h.y - q.z * h.x);
  // a altura toda se redistribui: apertar só o que estava baixo fazia dos ramos um teto reto
  float k = min(alvo.w, 1.0) * (1.0 - smoothstep(larg.x, larg.y, lado)) * smoothstep(-90.0, 10.0, t) * (1.0 - smoothstep(L - 60.0, L + 40.0, t));
  float y = p.y - (cameraPosition.y + eixo.y * t) - alto.x - alto.y * clamp(t / L, 0.0, 1.0); // acima (+) ou abaixo (-) do que precisa ficar livre
  return k * (y > -110.0 ? 110.0 * (1.0 - smoothstep(-110.0, 260.0, y)) : 110.0 * smoothstep(-290.0, -110.0, y));
}
float ergueVista(vec3 p) { return max(ergueAte(p, uVista, vec2(26.0, 22.0), vec2(25.0, 150.0)), ergueAte(p, uLenda, vec2(26.0, 70.0), vec2(60.0, 190.0))); }
// giro da planta do chão: xyz = eixo, w = ângulo. pe: onde o talo sai da terra; rumo: do pé até o alto dele
// larg: meia largura livre e onde acaba; fim: até onde vale, a partir do alvo; baixa: quanto a mais ela se abaixa perto dele
vec4 deitaAte(vec3 pe, vec3 rumo, vec4 alvo, vec2 larg, vec2 fim, float baixa) {
  if (alvo.w <= 0.0 || rumo.y < 8.0) return vec4(1.0, 0.0, 0.0, 0.0);
  vec3 E = alvo.xyz - cameraPosition; float Lh = max(length(E.xz), 1.0); vec2 h = E.xz / Lh, n = vec2(-h.y, h.x), q = pe.xz - cameraPosition.xz;
  float t = dot(q, h), ld = dot(q, n), alto = ld + dot(rumo.xz, n), lat = ld * alto < 0.0 ? 0.0 : min(abs(ld), abs(alto));
  float k = min(alvo.w, 1.0) * (1.0 - smoothstep(larg.x, larg.y, lat)) * smoothstep(-120.0, -20.0, t) * (1.0 - smoothstep(Lh + fim.x, Lh + fim.y, t));
  if (k <= 0.0) return vec4(1.0, 0.0, 0.0, 0.0);
  float perto = clamp(t / Lh, 0.0, 1.0), livre = cameraPosition.y + E.y * perto - pe.y - 18.0 - (40.0 + baixa) * perto; // altura até onde a planta não tapa ninguém
  // abre como cortina, para fora da vista de cada lado; no meio, para o lado da câmera. A passagem de um lado ao outro é
  // larga e o peso do talo fica abaixo do resto: com a câmera girando, a planta não chicoteia
  float s = clamp(ld / 100.0, -1.0, 1.0); vec2 pende = rumo.xz / rumo.y;
  vec2 az = normalize(0.6 * pende / max(1.0, length(pende)) + n * s - h * (1.0 - abs(s)) + vec2(1e-4));
  float a = dot(rumo.xz, az), L = length(vec2(a, rumo.y));
  return vec4(az.y, 0.0, -az.x, max(0.0, atan(rumo.y, a) - asin(clamp(livre / L, 0.24, 1.0))) * k);
}
vec4 deitaVista(vec3 pe, vec3 rumo) {
  // lutando, a palmeira na frente se abaixa até o joelho (antes, até a cintura) e a que tem o pé junto do corpo se inclina também; andando ela fica de pé, senão a mata inteira se mexeria a cada passo
  float luta = clamp(uVista.w - 1.0, 0.0, 1.0);
  vec4 a = deitaAte(pe, rumo, uVista, vec2(30.0, 140.0), mix(vec2(-60.0, -14.0), vec2(-14.0, 22.0), luta), 36.0 * luta), b = deitaAte(pe, rumo, uLenda, vec2(62.0, 180.0), vec2(-25.0, 25.0), 0.0);
  // as duas se misturam: escolher a maior fazia a planta trocar de lado de um quadro para o outro
  float S = a.w + b.w; if (S < 1e-4) return a;
  vec3 v = (a.xyz * a.w * a.w + b.xyz * b.w * b.w) / S; float g = length(v); return g < 1e-4 ? vec4(1.0, 0.0, 0.0, 0.0) : vec4(v / g, g);
}
// a canoa passa por cima do mato: o talo debaixo do casco se deita para fora, rente à quilha, e se levanta depois.
// uCascos: as duas canoas mais perto (x, z, rumo da proa); uCascosZ: altura da quilha
uniform vec4 uCascos[2];
uniform float uCascosZ[2];
vec4 deitaCasco(vec3 pe, vec3 rumo) {
  vec4 r = vec4(1.0, 0.0, 0.0, 0.0);
  for (int i = 0; i < 2; i++) {
    vec2 d = pe.xz - uCascos[i].xy, f = uCascos[i].zw, n = vec2(f.y, -f.x);
    float s = dot(d, f), ld = dot(d, n), lt = ld + dot(rumo.xz, n), lat = ld * lt < 0.0 ? 0.0 : min(abs(ld), abs(lt)), livre = uCascosZ[i] - pe.y;
    if (abs(s) > 135.0 || lat > 60.0 || rumo.y < livre) continue; // longe, ou toda debaixo d'água
    float t = min(1.0, abs(s) / 100.8), w = 5.0 + 17.0 * pow(1.0 - pow(t, 2.5), 0.85), k = (1.0 - smoothstep(w, w + 24.0, lat)) * (1.0 - smoothstep(100.0, 128.0, abs(s)));
    if (k <= 0.0) continue;
    float sd = clamp(ld / 9.0, -1.0, 1.0); vec2 az = normalize(n * sd - f * (1.0 - abs(sd)) + vec2(1e-4));
    float e = mix(max(w - abs(ld), 3.0), 90.0, 1.0 - abs(sd)), ergue = mix(atan(max(livre, 2.0), e), 0.85, smoothstep(-3.0, 8.0, abs(ld) - w));
    float a = dot(rumo.xz, az), g = max(0.0, atan(rumo.y, a) - ergue) * k;
    if (g > r.w) r = vec4(az.y, 0.0, -az.x, g);
  }
  return r;
}
vec3 giraVista(vec3 v, vec4 g) { float c = cos(g.w), s = sin(g.w); return v * c + cross(g.xyz, v) * s + g.xyz * dot(g.xyz, v) * (1.0 - c); }
`;

/** Capim: 1 debaixo do casco de uma canoa, 0 fora dele. */
export const SOB_CASCO = /* glsl */ `
uniform vec4 uCascos[2];
float sobCasco(vec2 p) {
  float k = 0.0;
  for (int i = 0; i < 2; i++) { vec2 d = p - uCascos[i].xy, f = uCascos[i].zw; float s = abs(dot(d, f)), l = abs(dot(d, vec2(f.y, -f.x))), t = min(1.0, s / 100.8); k = max(k, (1.0 - smoothstep(0.0, 12.0, l - 3.0 - 16.0 * pow(1.0 - pow(t, 2.5), 0.85))) * (1.0 - smoothstep(98.0, 110.0, s))); }
  return k;
}
`;

// Troca de detalhe sem salto: cada instância traz aTroca = quanto dela já deu lugar à outra versão.
// 0 = inteira · positivo t = saindo (perde a fração t dos pixels) · negativo t = entrando (ganha essa mesma fração).
const TROCA_V = 'attribute float aTroca;\nvarying float vTroca;\n';
const TROCA_F = 'uniform float uQuadro;\nvarying float vTroca;\n';
export const TROCA_CORTA = `
  if (vTroca != 0.0) {
    float gT = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uQuadro * 5.588238, vec2(0.06711056, 0.00583715))));
    if (vTroca > 0.0 ? gT < vTroca : gT >= -vTroca) discard;
  }`;
/** Prepara um material instanciado do PropPool para a troca suave; encadeia com o shader que já houver. */
export function trocavel(m) {
  if (m.userData.trocavel) return m;
  m.userData.trocavel = true;
  const antes = m.onBeforeCompile, chave = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    antes.call(m, sh, r);
    sh.uniforms.uQuadro = VISTA.uQuadro;
    sh.vertexShader = TROCA_V + sh.vertexShader.replace('void main() {', 'void main() {\n  vTroca = aTroca;');
    sh.fragmentShader = TROCA_F + sh.fragmentShader.replace(/uniform float uQuadro;|uniform float uTemCena, uQuadro;/, (t) => (t.includes('uTemCena') ? 'uniform float uTemCena;' : ''))
      .replace('void main() {', 'void main() {' + TROCA_CORTA);
  };
  m.customProgramCacheKey = () => chave() + '|troca';
  return m;
}

// aplica o recorte a um material comum do three (animais); encadeia com o shader que já houver
export function recorta(m) {
  const antes = m.onBeforeCompile, chave = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    antes.call(m, sh, r);
    sh.uniforms.uAlvo = VISTA.uAlvo; sh.uniforms.uQuadro = VISTA.uQuadro;
    sh.fragmentShader = 'uniform vec4 uAlvo;\nuniform float uQuadro;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  if (vViewPosition.z < uAlvo.w - 25.0) {
    float corte = smoothstep(0.55, 1.15, distance(gl_FragCoord.xy, uAlvo.xy) / uAlvo.z) + 0.06;
    if (fract(52.9829189 * fract(dot(gl_FragCoord.xy + uQuadro * 5.588238, vec2(0.06711056, 0.00583715)))) > corte) discard;
  }`);
  };
  m.customProgramCacheKey = () => chave() + '|vista';
  return m;
}
