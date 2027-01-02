// Locomoção humana: a ficha de cada movimento e as curvas de um ciclo. Só conta, sem tela nem malha.
// Fontes e números em docs/13-locomocao.md.
//
// Convenções: metros e graus. fase 0 = o pé esquerdo toca o chão; o direito vem meio ciclo depois.
// s = para a frente, y = para cima. Coxa e joelho positivos = flexão; tornozelo positivo = ponta para cima.
// O personagem de referência tem 0,891 m de coxa + perna; os outros usam a mesma ficha em escala.

export const PERNA_REF = 0.891;
const { cos, sin, PI, sqrt, acos, atan2, min, max } = Math, G = PI / 180;
const lerp = (a, b, t) => a + (b - a) * t;
const cl = (v, a, b) => min(b, max(a, v));
const mod1 = (v) => v - Math.floor(v);

// Passada: comprimento de dois passos (m); cadência = 120 · v / passada, em passos por minuto.
// apoio: fração do ciclo com o pé no chão · pisa: distância do pé à frente do quadril no toque (m)
// quadril: altura média da articulação (m) · sobe: metade do sobe e desce (m) · baixo: fase do ponto mais baixo
// tronco: inclinação para a frente · bacia: báscula · bacia/ombros: giro para cada lado · oposicao: atraso do tórax (fração do ciclo)
// queda: bacia que cede do lado sem apoio · lado: balanço lateral (m) · largura: do eixo até cada pé (m)
// coxa e joelho: pico da flexão na recuperação e quando ele acontece (fração do balanço)
// desce: velocidade do pé para baixo no toque (m/s)
// toque / sai: inclinação do pé ao tocar e ao sair · chato / calcanhar: fração do apoio em que assenta e em que o calcanhar sobe
// braco: [média, amplitude] do ombro · cotovelo: [média, amplitude] · abre: braço afastado do corpo · dentro: mão puxada para o meio
const F = (o) => o;
export const FICHAS = {
  andar: [
    F({ v: 0.7, desce: 0.25, passada: 1.0, apoio: 0.66, pisa: 0.27, quadril: 0.955, sobe: 0.008, baixo: 0.07, tronco: 2, bascula: 1, bacia: 3, ombros: 3, oposicao: 0.25, queda: 2.5, lado: 0.026, largura: 0.07, coxa: [19, 0.72], joelho: [52, 0.36], tornozelo: 2, toque: 12, sai: -48, chato: 0.13, calcanhar: 0.52, braco: [2, 8], cotovelo: [14, 6], abre: 7, dentro: 2 }),
    F({ v: 1.3, desce: 0.4, passada: 1.4, apoio: 0.62, pisa: 0.38, quadril: 0.94, sobe: 0.02, baixo: 0.05, tronco: 3, bascula: 2, bacia: 4.5, ombros: 4, oposicao: 0.41, queda: 4, lado: 0.022, largura: 0.06, coxa: [25, 0.74], joelho: [62, 0.38], tornozelo: 2, toque: 20, sai: -57, chato: 0.14, calcanhar: 0.54, braco: [4, 13], cotovelo: [18, 11], abre: 7, dentro: 3 }),
    F({ v: 2.0, desce: 0.55, passada: 1.76, apoio: 0.58, pisa: 0.44, quadril: 0.93, sobe: 0.029, baixo: 0.04, tronco: 5, bascula: 4, bacia: 7, ombros: 6, oposicao: 0.42, queda: 5, lado: 0.018, largura: 0.05, coxa: [31, 0.76], joelho: [68, 0.4], tornozelo: 2, toque: 24, sai: -60, chato: 0.14, calcanhar: 0.46, braco: [4, 21], cotovelo: [26, 14], abre: 8, dentro: 4 }),
  ],
  correr: [
    F({ v: 2.4, desce: 0.7, passada: 1.84, apoio: 0.37, pisa: 0.205, quadril: 0.93, sobe: 0.035, baixo: 0.185, tronco: 6, bascula: 5, bacia: 5, ombros: 9, oposicao: 0.33, queda: 4, lado: 0.008, largura: 0.04, coxa: [36, 0.72], joelho: [92, 0.42], tornozelo: 4, toque: 8, sai: -58, chato: 0.14, calcanhar: 0.42, braco: [-10, 20], cotovelo: [82, 9], abre: 11, dentro: 14 }),
    F({ v: 3.5, desce: 0.9, passada: 2.46, apoio: 0.315, pisa: 0.255, quadril: 0.905, sobe: 0.035, baixo: 0.158, tronco: 8, bascula: 6, bacia: 6, ombros: 11, oposicao: 0.3, queda: 5, lado: 0.006, largura: 0.03, coxa: [45, 0.74], joelho: [107, 0.47], tornozelo: 4, toque: 7, sai: -60, chato: 0.13, calcanhar: 0.36, braco: [-12, 27], cotovelo: [88, 11], abre: 12, dentro: 16 }),
    F({ v: 4.8, desce: 1.1, passada: 3.12, apoio: 0.27, pisa: 0.3, quadril: 0.895, sobe: 0.032, baixo: 0.135, tronco: 10, bascula: 8, bacia: 7, ombros: 13, oposicao: 0.28, queda: 5, lado: 0.005, largura: 0.02, coxa: [54, 0.76], joelho: [119, 0.48], tornozelo: 4, toque: 5, sai: -60, chato: 0.12, calcanhar: 0.34, braco: [-14, 34], cotovelo: [92, 13], abre: 13, dentro: 18 }),
  ],
};
// acima de 2,05 m/s o corpo troca de marcha: o passo vira trote (transição medida em torno de 2 m/s)
export const TROCA = 2.05;
// atraso de cada junta do braço em relação ao ombro, em fração do ciclo (cadeia de cima para baixo)
export const ATRASO = { clavicula: -0.02, ombro: 0, cotovelo: 0.06, punho: 0.11, dedos: 0.15 };

const mistura = (a, b, t) => {
  const o = {};
  for (const k in a) o[k] = Array.isArray(a[k]) ? a[k].map((x, i) => lerp(x, b[k][i], t)) : lerp(a[k], b[k], t);
  return o;
};
function naVelocidade(L, v) {
  if (v <= L[0].v) return { ...L[0] };
  for (let i = 1; i < L.length; i++) if (v <= L[i].v) return mistura(L[i - 1], L[i], (v - L[i - 1].v) / (L[i].v - L[i - 1].v));
  return { ...L[L.length - 1] };
}
/** Ficha para a velocidade v (m/s), com 'corre' de 0 (andando) a 1 (trote e corrida). perna = coxa + perna, em metros. */
export function ficha(v, corre, perna = PERNA_REF) {
  const vr = v * sqrt(PERNA_REF / perna); // mesma velocidade relativa ao tamanho (número de Froude)
  const f = corre <= 0 ? naVelocidade(FICHAS.andar, vr) : corre >= 1 ? naVelocidade(FICHAS.correr, vr) : mistura(naVelocidade(FICHAS.andar, vr), naVelocidade(FICHAS.correr, vr), corre);
  f.v = vr;
  return f;
}

// curva por pontos [t, valor, inclinação]
function curva(P, t) {
  let i = 0;
  while (i < P.length - 2 && t > P[i + 1][0]) i++;
  const [a, va, ma] = P[i], [b, vb, mb] = P[i + 1], h = b - a, x = cl((t - a) / h, 0, 1), x2 = x * x, x3 = x2 * x;
  return va * (2 * x3 - 3 * x2 + 1) + ma * h * (x3 - 2 * x2 + x) + vb * (3 * x2 - 2 * x3) + mb * h * (x3 - x2);
}
const suave = (a, b, v) => { const x = cl((v - a) / (b - a), 0, 1); return x * x * x * (x * (6 * x - 15) + 10); };

/** Bacia no ciclo: altura, balanço lateral, giro, queda e inclinação. */
export function bacia(f, fase) {
  return {
    y: f.quadril - f.sobe * cos(4 * PI * (fase - f.baixo)),
    x: f.lado * cos(2 * PI * (fase - f.apoio / 2)),
    giro: -f.bacia * cos(2 * PI * (fase + 0.03)), // negativo = lado esquerdo à frente
    queda: f.queda * cos(2 * PI * (fase - f.apoio * 0.42)), // positivo = lado esquerdo mais alto
    bascula: f.bascula,
  };
}

// pé medido no modelo: altura do tornozelo, do tornozelo ao calcanhar e à bola do pé, e altura da junta dos dedos
export const PE = { alto: 0.085, calcanhar: 0.075, bola: 0.125, junta: 0.02 };

/** Inclinação do pé no apoio, u de 0 a 1. */
function rola(f, u) {
  if (u < f.chato) { const x = u / f.chato; return f.toque * (1 - x) * (1 - x) * (1 + x * 0.5); }
  if (u < f.calcanhar) return 0;
  const x = (u - f.calcanhar) / (1 - f.calcanhar);
  return f.sai * x * x * (1.75 - 0.75 * x);
}
/** Tornozelo em relação ao ponto em que o pé assentou: roda no calcanhar e depois na junta dos dedos, que ficam parados no chão. */
export function rolamento(graus, pe = PE) {
  const p = graus * G, c = cos(p), s = sin(p);
  if (p >= 0) return { s: -pe.calcanhar + pe.calcanhar * c - pe.alto * s, y: pe.calcanhar * s + pe.alto * c };
  return { s: pe.bola - pe.bola * c - (pe.alto - pe.junta) * s, y: pe.junta - pe.bola * s + (pe.alto - pe.junta) * c };
}
function apoio(f, u, pe) {
  const g = rola(f, u), r = rolamento(g, pe), chao = f.pisa - u * f.apoio * f.passada;
  return { s: chao + r.s, y: r.y, pe: g, chao };
}
// flexão da coxa e do joelho que levam o tornozelo ao ponto (no plano da passada)
function dobra(hs, hy, s, y, l1, l2) {
  const ds = s - hs, dy = hy - y, d = min(sqrt(ds * ds + dy * dy), (l1 + l2) * 0.9995);
  const k = PI - acos(cl((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
  return [(atan2(ds, dy) + acos(cl((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1))) / G, k / G];
}
/** Quadril de um lado (+1 esquerdo) no plano da passada. */
function articulacao(f, fase, lado, meia) {
  const b = bacia(f, fase);
  return [-lado * meia * sin(b.giro * G), b.y + lado * meia * sin(b.queda * G)];
}

const SAI = 0.14, CHEGA = 0.74; // fração do balanço: antes e depois disso a perna solta se casa com o apoio
/**
 * Uma perna no ciclo. c = { lado, meia (metade da distância entre os quadris), l1, l2, pe }, tudo na escala de referência.
 * No apoio quem manda é o pé; no balanço, a coxa puxa a perna, com a chegada e a saída casadas em posição e velocidade.
 */
export function perna(f, fase, c) {
  const fp = mod1(fase + (c.lado > 0 ? 0 : 0.5)), pe = c.pe || PE;
  const angulos = (q) => { // no apoio, em função da fase da perna
    const a = apoio(f, q / f.apoio, pe), [hs, hy] = articulacao(f, q + (c.lado > 0 ? 0 : 0.5), c.lado, c.meia), [H, K] = dobra(hs, hy, a.s, a.y, c.l1, c.l2);
    return [H, K, a.pe - (H - K), a];
  };
  if (fp < f.apoio) {
    const [H, K, A, a] = angulos(fp);
    return { apoio: true, u: fp / f.apoio, coxa: H, joelho: K, tornozelo: A, s: a.s, y: a.y, pe: a.pe, chao: a.chao, dedo: max(0, -a.pe) };
  }
  const e = 0.002, T = 1 - f.apoio, w = (fp - f.apoio) / T;
  const p0 = angulos(f.apoio), p0a = angulos(f.apoio - e), p1 = angulos(0), p1a = angulos(e);
  const v0 = (i) => ((p0[i] - p0a[i]) / e) * T, v1 = (i) => ((p1a[i] - p1[i]) / e) * T;
  // logo depois de sair do chão a junta freia e inverte: o ponto extra limita o quanto ela passa do ponto
  const freio = (i, q, m) => [q, p0[i] + max(m, v0(i) * q * 0.36), 0], ini = (i, q, m) => [0, p0[i], max(v0(i), (3 * m) / q)];
  const solta = (w) => { // perna puxada pelo quadril: coxa, joelho e tornozelo por ângulo
    const H = curva([ini(0, 0.12, -6), freio(0, 0.12, -6), [f.coxa[1], max(f.coxa[0], p1[0] + 2), 0], [1, p1[0], v1(0)]], w);
    const K = curva([ini(1, 0.08, -8), freio(1, 0.08, -8), [f.joelho[1], f.joelho[0], 0], [1, p1[1], 0]], w);
    const P = H - K + curva([[0, p0[2], cl(v0(2), -60, 60)], [0.5, f.tornozelo, 0], [1, p1[2], v1(2)]], w);
    const [hs, hy] = articulacao(f, f.apoio + w * T + (c.lado > 0 ? 0 : 0.5), c.lado, c.meia);
    return { s: hs + c.l1 * sin(H * G) + c.l2 * sin((H - K) * G), y: hy - c.l1 * cos(H * G) - c.l2 * cos((H - K) * G), pe: P, H, K };
  };
  const dedo = max(0, -f.sai) * (1 - suave(0, 0.45, w));
  if (w >= SAI && w <= CHEGA) { const r = solta(w); return { apoio: false, u: w, coxa: r.H, joelho: r.K, tornozelo: r.pe - r.H + r.K, pe: r.pe, chao: null, dedo, s: r.s, y: r.y }; }
  // saída: o pé parte com a velocidade que tinha no chão · chegada: freia e toca já parado em relação ao chão, vindo de cima
  const sai = w < SAI, m = solta(sai ? SAI : CHEGA), n = solta((sai ? SAI : CHEGA) - e), r = {};
  for (const k of ['s', 'y', 'pe']) {
    const meio = [sai ? SAI : CHEGA, m[k], (m[k] - n[k]) / e];
    if (sai) r[k] = curva([[0, p0[3][k], ((p0[3][k] - p0a[3][k]) / e) * T], meio], w);
    else r[k] = curva([meio, [1, p1[3][k], k === 'y' ? (-f.desce * T * f.passada) / f.v : ((p1a[3][k] - p1[3][k]) / e) * T]], w);
  }
  const [hs, hy] = articulacao(f, fase, c.lado, c.meia), [H, K] = dobra(hs, hy, r.s, r.y, c.l1, c.l2);
  return { apoio: false, u: w, coxa: H, joelho: K, tornozelo: r.pe - H + K, pe: r.pe, chao: null, dedo, s: r.s, y: r.y };
}

/** Tronco e braços no ciclo. Cada junta do braço segue a de cima com o atraso de ATRASO. */
export function tronco(f, fase) {
  const onda = (d) => cos(2 * PI * (fase - d));
  const braco = (lado) => {
    const d = lado > 0 ? 0 : 0.5, para = (a) => -onda(d + a); // para trás quando a perna do mesmo lado vai à frente
    return {
      clavicula: 3 * para(ATRASO.clavicula) * (f.braco[1] / 20),
      ombro: f.braco[0] + f.braco[1] * para(ATRASO.ombro),
      cotovelo: f.cotovelo[0] + f.cotovelo[1] * para(ATRASO.cotovelo),
      punho: -5 + 4.5 * para(ATRASO.punho),
      desvio: 2.5 * para(ATRASO.punho),
      abre: f.abre, dentro: f.dentro,
    };
  };
  return {
    giro: -f.ombros * onda(-0.03 + f.oposicao), // ombros contra a bacia
    lado: -f.queda * 0.3 * onda(f.apoio * 0.42),
    inclina: f.tronco + 0.8 * cos(4 * PI * (fase - f.baixo - 0.05)),
    esq: braco(1), dir: braco(-1),
  };
}
