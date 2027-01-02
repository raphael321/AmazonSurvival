import * as THREE from 'three';
import { trecho, descida } from './flora.js';
import { smooth } from './amazonia.js';

// Trilha de barro do ponto inicial até a beira d'água diante da cachoeira, com uma bifurcação
// para o lado da caverna, poças em depressões de verdade e a mata encostando nas margens.
// O caminho é achado no próprio relevo (menor esforço: contorna barranco e água), então vale
// para qualquer seed. Só mexe no mundo perto dela: uma grade de 64 unidades diz, sem conta
// nenhuma, se um ponto está longe da trilha (H é chamado centenas de milhares de vezes).
// Unidades do jogo: 48 = 1 m; x leste, y sul, z cima.

const CEL = 64; // célula da grade de busca rápida
const PASSO = 40; // distância entre os pontos da linha central
const BORDA = 72; // faixa em que o chão da trilha se funde no relevo
const ALCANCE = 210; // além disso (da linha central) a trilha não muda o chão
const MALHA = 1024 / 48; // passo da malha do terreno perto (terrain3d.js)
const FOLGA = 1.3; // a água fica um fio acima do nível: a beira segue o contorno, não os triângulos do chão

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
function hash(i, s) {
  let h = Math.imul(i, 374761393) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
function escolhe(tab, r) {
  let t = 0;
  for (const k in tab) t += tab[k];
  r *= t;
  for (const k in tab) if ((r -= tab[k]) <= 0) return k;
  return Object.keys(tab)[0];
}

// cipós, raízes e copas baixas que pendem longe do tronco (unidades): não podem cair na trilha
const PENDE = { sumauma: 385, matamata: 215, matamata2: 215, igapo: 145, arvoreta: 105, arvoreta2: 115, arvoreta3: 115, arvoreta4: 115 };

// lista de poças da trilha em uso: { x, y, r, nivel }
export const pocas = [];

// ---------- caminho de menor esforço numa grade de 40 unidades ----------
// alvo(x, y, custo) devolve uma nota (menor = melhor) para terminar ali, ou null
function caminho(H, x0, y0, caixa, alvo) {
  const G = 40, nx = Math.ceil((caixa[2] - caixa[0]) / G) + 1, ny = Math.ceil((caixa[3] - caixa[1]) / G) + 1, n = nx * ny;
  const alt = new Float32Array(n), custo = new Float32Array(n).fill(Infinity), de = new Int32Array(n).fill(-1);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) alt[j * nx + i] = H(caixa[0] + i * G, caixa[1] + j * G);
  // fila de prioridade em baldes de custo (passos curtos: baldes de 20)
  const baldes = [], poe = (k) => { const b = Math.min(4000, (custo[k] / 20) | 0); (baldes[b] ||= []).push(k); };
  const ini = clamp(Math.round((y0 - caixa[1]) / G), 0, ny - 1) * nx + clamp(Math.round((x0 - caixa[0]) / G), 0, nx - 1);
  custo[ini] = 0; poe(ini);
  let fim = -1, nota = Infinity;
  const visto = new Uint8Array(n);
  for (let b = 0; b < baldes.length; b++) for (let q = 0; baldes[b] && q < baldes[b].length; q++) {
    const k = baldes[b][q];
    if (visto[k]) continue;
    visto[k] = 1;
    const i = k % nx, j = (k / nx) | 0, v = alvo(caixa[0] + i * G, caixa[1] + j * G, custo[k]);
    if (v !== null && v < nota) { nota = v; fim = k; }
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const a = i + di, c = j + dj;
      if ((!di && !dj) || a < 1 || c < 1 || a >= nx - 1 || c >= ny - 1) continue;
      const m = c * nx + a, h = alt[m];
      // longe da água: a trilha precisa de margem seca dos dois lados
      if (h < 9 || alt[m - 1] < 3 || alt[m + 1] < 3 || alt[m - nx] < 3 || alt[m + nx] < 3) continue;
      const L = G * Math.hypot(di, dj), rampa = Math.abs(h - alt[k]) / L;
      if (rampa > 0.9) continue;
      const lado = Math.abs((alt[m + 1] - alt[m - 1]) * dj - (alt[m + nx] - alt[m - nx]) * di) / (2 * L);
      const novo = custo[k] + L * (1 + 26 * rampa * rampa + 14 * lado * lado);
      if (novo < custo[m]) { custo[m] = novo; de[m] = k; poe(m); }
    }
  }
  if (fim < 0) return [];
  const pts = [];
  for (let k = fim; k >= 0; k = de[k]) pts.push([caixa[0] + (k % nx) * G, caixa[1] + ((k / nx) | 0) * G]);
  return pts.reverse();
}

// curva suave (Catmull-Rom) pelos pontos, reamostrada a cada PASSO
function curva(ctl) {
  const den = [], N = 14, P = (i) => ctl[clamp(i, 0, ctl.length - 1)];
  for (let i = 0; i < ctl.length - 1; i++) for (let k = 0; k < N; k++) {
    const t = k / N, a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2), v = [0, 0];
    for (let e = 0; e < 2; e++) v[e] = 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t * t * t);
    den.push(v);
  }
  den.push(ctl[ctl.length - 1]);
  const out = [den[0]];
  let falta = PASSO;
  for (let i = 1; i < den.length; i++) {
    let [ax, ay] = den[i - 1];
    const [bx, by] = den[i];
    let L = Math.hypot(bx - ax, by - ay);
    while (L >= falta) { const u = falta / L; ax += (bx - ax) * u; ay += (by - ay) * u; out.push([ax, ay]); L -= falta; falta = PASSO; }
    falta -= L;
  }
  return out;
}

export class Trilha {
  // inicio, olhar: ponto inicial e para onde o jogador olha; queda: pé da cachoeira; caverna: boca (ou null)
  constructor(field, { inicio, olhar, queda, caverna = null, fogueira = null }) {
    this.f = field;
    this.ruido = field.amz.n2;
    this.inicio = inicio;
    this.fogueira = fogueira;
    const H = (x, y) => field.amz.at(x, y).h, [sx, sy] = inicio;
    const l = Math.hypot(olhar[0] - sx, olhar[1] - sy) || 1, dx = (olhar[0] - sx) / l, dy = (olhar[1] - sy) / l;
    this.dir = [dx, dy];
    this.ramos = [];
    this.plantas = new Map();
    this.pocas = [];

    // ---- linha central: passa pelo início já apontada para a cachoeira e vem de trás dele ----
    // (a câmera fica atrás do jogador: o primeiro plano da tela também é trilha)
    const lado = [-dy, dx], em = (a, b) => [sx + dx * a + lado[0] * b, sy + dy * a + lado[1] * b];
    const tras = [em(-860, -150), em(-640, -90), em(-420, 14), em(-210, 26)].filter(([x, y]) => H(x, y) > 9);
    const frente = [[sx, sy], ...[em(130, -22), em(235, 4)].filter(([x, y]) => H(x, y) > 9)];
    const p1 = frente[frente.length - 1], M = 900;
    const caixa = [Math.min(sx, queda[0]) - M, Math.min(sy, queda[1]) - M, Math.max(sx, queda[0]) + M, Math.max(sy, queda[1]) + M];
    // termina o mais perto possível da queda, sem dar uma volta enorme por alguns passos
    const rota = caminho(H, p1[0], p1[1], caixa, (x, y, c) => { const d = Math.hypot(x - queda[0], y - queda[1]); return d < 260 ? null : d + c * 0.1; });
    const meio = [];
    for (let i = 4; i < rota.length; i += 5) {
      if (rota.length - i < 4) break;
      // bamboleio: nenhum trecho fica reto
      const a = rota[i - 3], b = rota[Math.min(rota.length - 1, i + 3)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, o = (meio.length % 2 ? 1 : -1) * (16 + 22 * hash(i, 5));
      const q = [rota[i][0] - ((b[1] - a[1]) / L) * o, rota[i][1] + ((b[0] - a[0]) / L) * o];
      meio.push(H(...q) > 9 ? q : rota[i]);
    }
    if (rota.length > 4) meio.push(rota[rota.length - 1]);
    this.poeRamo([...tras, ...frente, ...meio], 1, false);
    const eixo = this.ramos[0].p;
    this.sInicio = eixo.reduce((m, p, i) => (Math.hypot(p.x - sx, p.y - sy) < Math.hypot(eixo[m].x - sx, eixo[m].y - sy) ? i : m), 0);

    // ---- bifurcação curta para o lado da caverna: vai estreitando até sumir na mata ----
    if (caverna) {
      const o = eixo[Math.min(eixo.length - 1, this.sInicio + 4)];
      const cx = [Math.min(o.x, caverna.x) - 600, Math.min(o.y, caverna.y) - 600, Math.max(o.x, caverna.x) + 600, Math.max(o.y, caverna.y) + 600];
      const r2 = caminho(H, o.x, o.y, cx, (x, y, c) => Math.hypot(x - caverna.x, y - caverna.y) + c * 0.02).slice(0, 18);
      const ctl = [[o.x, o.y]];
      for (let i = 3; i < r2.length; i += 4) ctl.push([r2[i][0] + (hash(i, 9) - 0.5) * 50, r2[i][1] + (hash(i, 10) - 0.5) * 50]);
      if (ctl.length > 2) this.poeRamo(ctl, 0.72, true);
    }
    this.montaGrade();
    this.escolhePocas();
    this.montaGrade(); // de novo, agora com as poças
    this.queda = queda;
    this.plantaBeira(olhar, queda);
  }

  poeRamo(ctl, larg, some) {
    const pts = curva(ctl), H = (x, y) => this.f.amz.at(x, y).h, n = pts.length;
    const h = pts.map(([x, y]) => H(x, y));
    this.ramos.push({
      some,
      p: pts.map(([x, y], i) => {
        // altura do eixo alisada ao longo do caminho (±3 pontos): tira calombos
        let s = 0, t = 0;
        for (let k = -3; k <= 3; k++) { const w = 4 - Math.abs(k); s += h[clamp(i + k, 0, n - 1)] * w; t += w; }
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        // pontas afinam; no resto a largura respira entre ~1,8 e 2,7 m
        const ponta = some ? smooth(0, 7, n - 1 - i) : smooth(-1, 5, n - 1 - i) * smooth(-2, 4, i);
        return { x, y, z: s / t, w: (44 + 20 * hash(i >> 2, 21)) * larg * (0.25 + 0.75 * ponta), f: ponta, tx: (b[0] - a[0]) / L, ty: (b[1] - a[1]) / L };
      }),
    });
    // largura sem degraus
    const p = this.ramos[this.ramos.length - 1].p;
    for (let v = 0; v < 2; v++) for (let i = 1; i < n - 1; i++) p[i].w = (p[i - 1].w + 2 * p[i].w + p[i + 1].w) / 4;
  }

  // grade: por célula, os trechos de cada ramo e as poças que alcançam aquele quadrado
  montaGrade() {
    const T = this.ramos.flatMap((r) => r.p);
    this.x0 = Math.floor((Math.min(...T.map((p) => p.x)) - 330) / CEL) * CEL;
    this.y0 = Math.floor((Math.min(...T.map((p) => p.y)) - 330) / CEL) * CEL;
    this.nx = Math.ceil((Math.max(...T.map((p) => p.x)) + 330 - this.x0) / CEL);
    this.ny = Math.ceil((Math.max(...T.map((p) => p.y)) + 330 - this.y0) / CEL);
    this.x1 = this.x0 + this.nx * CEL;
    this.y1 = this.y0 + this.ny * CEL;
    this.grade = new Array(this.nx * this.ny).fill(null);
    const diag = CEL * 0.71;
    for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nx; i++) {
      const x = this.x0 + (i + 0.5) * CEL, y = this.y0 + (j + 0.5) * CEL;
      const segs = this.ramos.map(({ p }) => { const s = []; for (let k = 0; k < p.length - 1; k++) if (distSeg(x, y, p[k], p[k + 1]) < ALCANCE + diag) s.push(k); return s; });
      const po = this.pocas.filter((q) => Math.hypot(x - q.x, y - q.y) < q.alcance + diag);
      if (po.length || segs.some((s) => s.length)) this.grade[j * this.nx + i] = { segs, po };
    }
  }

  celula(x, y) {
    if (x < this.x0 || y < this.y0 || x >= this.x1 || y >= this.y1) return null;
    return this.grade[(((y - this.y0) / CEL) | 0) * this.nx + (((x - this.x0) / CEL) | 0)];
  }

  // ponto mais próximo no ramo: distância, lado (com sinal), altura do eixo e meia-largura
  perto(ramo, segs, x, y) {
    let bd = Infinity, bk = -1, bt = 0;
    for (const k of segs) {
      const a = ramo[k], b = ramo[k + 1], ex = b.x - a.x, ey = b.y - a.y;
      const t = clamp(((x - a.x) * ex + (y - a.y) * ey) / (ex * ex + ey * ey), 0, 1), dx = x - a.x - ex * t, dy = y - a.y - ey * t, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; bk = k; bt = t; }
    }
    const a = ramo[bk], b = ramo[bk + 1], o = _perto;
    o.d = Math.sqrt(bd);
    o.lat = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) > 0 ? o.d : -o.d;
    o.z = a.z + (b.z - a.z) * bt;
    o.w = a.w + (b.w - a.w) * bt;
    o.f = a.f + (b.f - a.f) * bt;
    return o;
  }

  // altura do chão (h = relevo natural no ponto)
  altura(x, y, h) {
    const c = this.celula(x, y);
    if (c === null) return h;
    return c.po.length ? this.comPocas(c, x, y, this.semPocas(c, x, y, h)) : this.semPocas(c, x, y, h);
  }

  semPocas(c, x, y, h) {
    const N = this.ruido;
    let usado = 0, r = -1;
    for (const s of c.segs) {
      r++;
      if (!s.length) continue;
      const o = this.perto(this.ramos[r].p, s, x, y);
      if (o.d > ALCANCE) continue;
      const w = o.w + N.noise(x / 66, y / 66) * 26, k = smooth(w + BORDA, w - 18, o.d) * Math.min(1, o.f * 2) * (1 - usado);
      if (k <= 0) continue;
      // piso batido, dois sulcos de passagem que serpenteiam e marcas de pé
      const u = o.lat - N.noise(x / 210, y / 210 + 40) * 22, g = o.w * 0.4;
      const sulco = Math.exp(-(((u - g) / 17) ** 2)) + 0.8 * Math.exp(-(((u + g) / 17) ** 2));
      const piso = o.z - 5 * smooth(w + 8, w * 0.35, o.d) - 3.4 * sulco * o.f + N.noise(x / 31, y / 31) * 2.2;
      h += (piso - h) * k;
      usado = Math.max(usado, k);
    }
    return h;
  }

  // distância normalizada à poça: 1 = contorno da água (irregular)
  qPoca(p, x, y) {
    const dx = x - p.x, dy = y - p.y, a = (dx * p.tx + dy * p.ty) / p.al, b = (-dx * p.ty + dy * p.tx) * p.al;
    const N = this.ruido, q = Math.sqrt(a * a + b * b) / p.r;
    return q + (N.noise(x / 47 + 3.3, y / 47) * 0.36 + N.noise(x / 31, y / 31 + 8.1) * 0.08) * smooth(0.15, 0.7, q);
  }

  comPocas(c, x, y, h) {
    for (const p of c.po) {
      const q = this.qPoca(p, x, y);
      if (q >= 1.9) continue;
      const alvo = q < 1 ? p.nivel - p.fundo * (1 - q * q) : p.nivel + p.fundo * 1.5 * (q - 1);
      h = alvo + (h - alvo) * smooth(1, 1.9, q);
    }
    return h;
  }

  // peso do barro (0..1): cheio no meio, comido por folhas nas bordas; poça = 1
  peso(x, y) {
    const N = this.ruido, F = this.fogueira;
    // em volta da fogueira o chão é pisado: sem capim nem folha seca perto do fogo
    let roda = 0;
    if (F && Math.abs(x - F[0]) < 160 && Math.abs(y - F[1]) < 160) roda = smooth(118, 74, Math.hypot(x - F[0], y - F[1]) + N.noise(x / 40, y / 40) * 30);
    const c = this.celula(x, y);
    if (c === null) return roda;
    let m = 0, r = -1;
    for (const s of c.segs) {
      r++;
      if (!s.length) continue;
      const o = this.perto(this.ramos[r].p, s, x, y);
      const w = o.w + N.noise(x / 66, y / 66) * 26 + N.noise(x / 24, y / 24 + 5) * 16;
      m = Math.max(m, smooth(w + 20, w - 26, o.d) * (0.35 + 0.65 * o.f));
    }
    // folha caída cobre o barro em manchas; na poça e nos sulcos ele aparece
    m *= 1 - 0.75 * smooth(0.0, 0.42, N.noise(x / 58 + 11, y / 58) + 0.5 * N.noise(x / 19, y / 19 + 7));
    for (const p of c.po) m = Math.max(m, smooth(1.5, 1.05, this.qPoca(p, x, y)));
    return Math.max(m, roda);
  }

  // distância até a margem da trilha (negativa = dentro); aceita pontos longe, sem grade
  margem(x, y) {
    if (x < this.x0 - 500 || y < this.y0 - 500 || x > this.x1 + 500 || y > this.y1 + 500) return 1e9;
    let m = 1e9;
    for (const { p } of this.ramos) for (let i = 0; i < p.length; i++) { const d = Math.hypot(x - p[i].x, y - p[i].y) - p[i].w; if (d < m) m = d; }
    return m;
  }

  // o objeto (com raio de colisão ou de folhas) invade a trilha ou uma poça?
  ocupa(x, y, o) {
    const c = this.celula(x, y), sp = o && o.sp;
    if (c === null && !(o && o.kind === 'tree' && PENDE[sp] > 200)) return false;
    const m = this.margem(x, y);
    let folga = 22; // folhas podem encostar e cair por cima da borda
    if (!o || o.kind === 'bush' || o.kind === 'deco') folga = 45;
    else if (o.kind === 'cliff') folga = o.foot + 60;
    else if (o.kind === 'tree') folga = sp.startsWith('arvoreta') ? 45 + 150 * o.s : Math.max((o.collider || 10) + 36, (PENDE[sp] || 0) * o.s); // galho de árvore jovem não atravessa a câmera
    else if (sp.startsWith('tronco')) folga = o.folga || 180;
    else if (sp === 'matacao' || sp.startsWith('pedra')) folga = 34;
    else if (sp === 'capim') folga = 10;
    else if (sp === 'muda' || sp === 'muda2' || sp === 'ubim') folga = 62;
    if (m < folga) return true;
    return c !== null && c.po.some((p) => this.qPoca(p, x, y) < 1.12 + (folga - 10) / p.r);
  }

  // ---------- poças ----------
  escolhePocas() {
    const p = this.ramos[0].p, s0 = this.sInicio, n = p.length, base = (x, y) => { const h = this.f.amz.at(x, y).h, c = this.celula(x, y); return c ? this.semPocas(c, x, y, h) : h; };
    const tenta = (i, lat, r, al, fundo) => {
      const e = p[i];
      if (!e || this.pocas.length >= 13) return;
      // o centro cai num vértice da malha do chão: até a poça pequena tem fundo
      const x = Math.round((e.x - e.ty * lat) / MALHA) * MALHA, y = Math.round((e.y + e.tx * lat) / MALHA) * MALHA;
      const q = { x, y, r, al, tx: e.tx, ty: e.ty, fundo, nivel: 0, alcance: r * al * 2.25 };
      if (this.pocas.some((o) => Math.hypot(o.x - x, o.y - y) < (o.r * o.al + r * al) * 1.55)) return;
      // água parada: o nível fica abaixo do ponto mais baixo em volta (nada de poça escorrendo)
      let min = Infinity, max = -Infinity;
      for (let a = 0; a < 24; a++) for (const k of [0.6, 1.1, 1.5, 1.9]) {
        const c = Math.cos((a / 24) * 6.283) * r * al * k, s = (Math.sin((a / 24) * 6.283) * r * k) / al;
        const h = base(x + c * e.tx - s * e.ty, y + c * e.ty + s * e.tx);
        min = Math.min(min, h); max = Math.max(max, h);
      }
      if (max - min > 11 + r * 0.42 || min < 6) return;
      q.nivel = min - 0.8;
      this.pocas.push(q);
    };
    // duas grandes no caminho do olhar: uma entre a câmera e o jogador, outra logo adiante
    tenta(s0 + 4, -10, 74, 1.22, 9);
    tenta(s0 - 5, -34, 62, 1.25, 8);
    // o resto se espalha: no sulco, no meio e na beira
    for (let i = 3; i < n - 3; i++) {
      const r1 = hash(i, 31), r2 = hash(i, 32), r = 21 + 42 * r1 * r1;
      tenta(i, (r2 - 0.5) * 2 * (p[i].w * 0.95), r, 1 + 0.4 * hash(i, 33), 4.5 + r * 0.055);
    }
    // e uma na bifurcação
    const b = this.ramos[1];
    if (b && b.p[6]) { const g = p[0]; p[0] = b.p[6]; tenta(0, 12, 27, 1.2, 6); p[0] = g; }
    pocas.length = 0;
    pocas.push(...this.pocas);
  }

  // ---------- a mata que fecha o corredor ----------
  poe(o) {
    const h = this.f.H(o.x, o.y);
    if (h < 4 || this.f.slope(o.x, o.y) > (o.ingreme || 0.8) || this.ocupa(o.x, o.y, o)) return false;
    if (this.fogueira && Math.hypot(o.x - this.fogueira[0], o.y - this.fogueira[1]) < (o.sp.startsWith('tronco') ? 230 : 75) + (o.collider || 0)) return false; // tronco caído é comprido
    o.z = h - (o.funda ?? 2);
    const k = Math.floor(o.x / 1024) + ',' + Math.floor(o.y / 1024);
    if (!this.plantas.has(k)) this.plantas.set(k, []);
    this.plantas.get(k).push(o);
    return true;
  }

  plantaBeira(topo, pe) {
    let id = 0;
    const FOLHA = { taja: 3, heliconia: 1.5, calateia: 1.8, anturio: 2.2, feto: 3.2 }, varz = { taja: 4, heliconia: 2.4, feto: 1.6, anturio: 1.4 };
    const planta = (sp, x, y, s, extra) => this.poe({ id: 'tr' + id++, kind: 'planta', sp, x, y, s, rot: hash(id, 71) * 12.566, ...extra });
    const arvore = (sp, x, y, s, raio) => this.poe({ id: 'tr' + id++, kind: 'tree', sp, x, y, s, rot: hash(id, 72) * 6.283, collider: raio * s, funda: 6 });
    // barranco da cachoeira: samambaias e folhas largas pendem da beira, palmeiras e árvores jovens em cima
    const cx = topo[0] - pe[0], cy = topo[1] - pe[1], cl = Math.hypot(cx, cy) || 1, ux = cx / cl, uy = cy / cl;
    for (let k = 0; k < 900; k++) {
      const lat = (hash(k, 201) * 2 - 1) * 1000, fr = -120 + hash(k, 202) * 620, x = pe[0] + ux * fr - uy * lat, y = pe[1] + uy * fr + ux * lat;
      if (Math.abs(lat) < 130) continue; // a queda e a vista ficam livres
      if (Math.abs(lat) > 380) { // fora da rocha: um dono por trecho, com vãos escuros, para não virar cerca viva
        const t = trecho(this.f, x, y), r = hash(k, 206), jov = Object.keys(t.jovem).length;
        if (hash(k, 210) > t.dens) continue;
        if (jov && r < 0.16) { const sp = escolhe(t.jovem, hash(k, 204)); arvore(sp, x, y, (sp.startsWith('arvoreta') ? 0.6 : 0.8) + 0.5 * hash(k, 205), sp.startsWith('arvoreta') ? 6 : 12); }
        else if (jov || r < 0.7) { const sp = escolhe(t.meio, hash(k, 207)), d = descida(this.f, x, y), v = hash(k, 211); planta(sp, x, y, 0.8 + 0.6 * hash(k, 208), { ingreme: 2.2, funda: 6, forma: /^(cortina|debruca|capim|sororoca|muda)$/.test(sp) && v > 0.5 ? sp + '2' : null, ...(sp === 'debruca' ? { rot: d.rot + (v - 0.5) * 0.9, inc: d.inc * 0.3 } : {}) }); }
        continue;
      }
      if (hash(k, 203) < 0.10 && fr > cl * 0.8 && Math.abs(lat) > 230) { const sp = escolhe({ acai: 1.4, paxiuba: 1, arvoreta: 2, arvoreta2: 2 }, hash(k, 204)); arvore(sp, x, y, 0.8 + 0.4 * hash(k, 205), 10); }
      else if (hash(k, 206) < 0.34) this.poe({ id: 'tr' + id++, kind: 'tree', sp: hash(k, 207) < 0.5 ? 'arvoreta' : 'arvoreta2', x, y, s: 0.28 + 0.3 * hash(k, 208), rot: hash(k, 209) * 6.283, collider: 4, funda: 10, ingreme: 2.2 });
      else planta(escolhe({ feto: 1, heliconia: 2, muda: 3, ubim: 2 }, hash(k, 207)), x, y, 1 + 0.8 * hash(k, 208), { ingreme: 2.2, funda: 6 });
    }
    this.ramos.forEach(({ p, some }, r) => {
      const no = (i, lat, k = 0) => { const a = p[clamp(i, 0, p.length - 1)]; return [a.x - a.ty * lat + a.tx * k, a.y + a.tx * lat + a.ty * k]; };
      const s0 = r ? -99 : this.sInicio;
      // ---- gigantes emoldurando a vista: [passos à frente do início, lado, folga até a margem, espécie] ----
      if (!r) for (const [i, l, folga, sp, s, raio] of [[7, -1, 400, 'sumauma', 1, 96], [3, 1, 105, 'castanheira', 1, 34], [-3, -1, 165, 'castanheira', 0.9, 34], [-7, 1, 390, 'sumauma', 0.95, 96],
        [11, -1, 95, 'acai', 1.05, 30], [8, 1, 85, 'paxiuba', 1.1, 30], [14, 1, 395, 'sumauma', 1, 96], [19, -1, 100, 'castanheira', 1.05, 34], [25, 1, 90, 'acai', 1, 30], [29, -1, 385, 'sumauma', 0.95, 96]]) {
        const e = p[s0 + i];
        if (e) arvore(sp, ...no(s0 + i, l * (e.w + folga)), s, raio);
      }
      for (let i = 0; i < p.length; i++) {
        const varzea = this.f.habitat(p[i].x, p[i].y) !== 'terra' && this.f.amz.at(p[i].x, p[i].y).terra < 0.5, K = r * 1000 + i;
        for (const l of [-1, 1]) {
          const q = K * 2 + (l > 0 ? 1 : 0), w = p[i].w;
          // borda: folha larga e samambaia caindo sobre a trilha, em touceiras (não em fila)
          const touceira = 0.5 + 0.9 * this.ruido.noise(p[i].x / 130 + l * 9, p[i].y / 130);
          for (let k = 0; k < 3; k++) if (hash(q, 40 + k) < 0.45 + 0.6 * touceira) {
            const sp = escolhe(varzea ? varz : FOLHA, hash(q, 44 + k)), v = hash(q, 52 + k);
            planta((sp === 'feto' || sp === 'anturio') && v > 0.5 ? sp + '2' : sp, ...no(i, l * (w + 26 + 62 * hash(q, 48 + k) ** 1.4 + (sp === 'heliconia' ? 34 : 0)), (hash(q, 56 + k) - 0.5) * PASSO), 0.72 + 0.6 * v);
          }
          // segunda fila: arbustos que fecham a vista
          for (let k = 0; k < 2; k++) if (hash(q, 60 + k) < 0.5) planta(escolhe({ muda: 2.4, ubim: 2.4, heliconia: 2.2, feto: 1.2 }, hash(q, 62 + k)), ...no(i, l * (w + 105 + 130 * hash(q, 64 + k)), (hash(q, 66 + k) - 0.5) * PASSO), 0.85 + 0.45 * hash(q, 68 + k));
          // andar do meio: árvores jovens e palmeiras
          if (hash(q, 80) < 0.3) { const sp = escolhe({ arvoreta: 2.2, arvoreta2: 2, acai: 0.9, paxiuba: 0.9 }, hash(q, 81)), pal = sp === 'acai' || sp === 'paxiuba'; arvore(sp, ...no(i, l * (w + 120 + 240 * hash(q, 82))), 0.8 + 0.45 * hash(q, 83), pal ? 30 : 8); }
          // pedras com musgo e troncos caídos na beira
          if (hash(q, 90) < 0.11) { const s = 0.4 + 0.5 * hash(q, 91); planta(['pedra_a', 'pedra_b', 'pedra_c', 'matacao'][(hash(q, 92) * 4) | 0], ...no(i, l * (w + 40 + 45 * s)), s, { funda: 7 + 15 * s }); }
          if (hash(q, 95) < 0.055 && !some) planta(hash(q, 96) < 0.55 ? 'tronco_a' : 'tronco_b', ...no(i, l * (w + 135)), 0.85 + 0.3 * hash(q, 97), { funda: 4, folga: 100, rot: -Math.atan2(p[i].ty, p[i].tx) + (hash(q, 98) - 0.5) * 0.7 });
        }
      }
    });
  }

  plantasEm(ci, cj) {
    return this.plantas.get(ci + ',' + cj) || [];
  }
}

const _perto = { d: 0, lat: 0, z: 0, w: 0, f: 0 };
function distSeg(x, y, a, b) {
  const ex = b.x - a.x, ey = b.y - a.y, t = clamp(((x - a.x) * ex + (y - a.y) * ey) / (ex * ex + ey * ey || 1), 0, 1);
  return Math.hypot(x - a.x - ex * t, y - a.y - ey * t);
}

// ---------- malha da água das poças (uma geometria só) ----------
// atributo aProf = nível − altura do chão (negativo fora do contorno da água). Devolve null se não há poça.
export function criaPocas(scene, world, material = new THREE.MeshBasicMaterial({ color: '#1b1d18' })) {
  const f = world.field, N = 24, pos = [], nor = [], uv = [], prof = [], idx = [];
  if (!f.trilha || !pocas.length) return null;
  for (const p of pocas) {
    const R = p.r * p.al * 1.6, base = pos.length / 3, a = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const x = p.x + (i / N - 0.5) * 2 * R, y = p.y + (j / N - 0.5) * 2 * R, q = f.trilha.qPoca(p, x, y);
      // fora do contorno é sempre seco, mesmo que o chão volte a descer mais longe
      const d = q < 1 ? p.nivel - f.H(x, y) : Math.min(p.nivel - f.H(x, y), (1 - q) * p.fundo * 1.5);
      pos.push(x, p.nivel + FOLGA, y);
      nor.push(0, 1, 0);
      uv.push(i / N, j / N);
      prof.push(d);
      a.push(d);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * (N + 1) + i, m = k + 1, n = k + N + 1, o = n + 1;
      if (a[k] > 0 || a[n] > 0 || a[m] > 0) idx.push(base + k, base + n, base + m);
      if (a[m] > 0 || a[n] > 0 || a[o] > 0) idx.push(base + m, base + n, base + o);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aProf', new THREE.Float32BufferAttribute(prof, 1));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'pocas';
  mesh.receiveShadow = true;
  scene.add(mesh);
  world.malhaPocas = mesh;
  return mesh;
}
