import * as THREE from 'three';
import { PAI, gira } from './esqueleto.js';
import { TRECHOS, TRONCO, TODOS } from './ajian-dados.js';

// O corpo inteiro responde: perde o equilíbrio com a mordida e dá os passos que o seguram, joga o tronco para trás ao
// frear, mergulha na arrancada, salta e cai com braços e joelhos, abaixa para pegar e muda o peso de perna parado.
// As poses são trechos do Ajian Motion (ajian-dados.js); quem prende o pé no chão continua sendo passo.js.
// Unidade daqui: metros e o espaço do corpo (x esquerda, y cima, z frente).

const { Quaternion: Q, Vector3: V, MathUtils: U } = THREE, G = 180 / Math.PI;
const outro = (n) => (n.startsWith('Left') ? 'Right' + n.slice(4) : n.startsWith('Right') ? 'Left' + n.slice(5) : n);
const suave = (t, a, b) => U.smootherstep(t, a, b);

const abertos = {};
/** Um trecho aberto: quadros de números prontos. */
function abre(nome) {
  if (abertos[nome]) return abertos[nome];
  const T = TRECHOS[nome], s = atob(T.b), u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return (abertos[nome] = { ...T, v: new Int16Array(u.buffer), ossos: T.tronco ? TRONCO : TODOS, dura: (T.n - 1) / T.hz });
}

const _a = new Q(), _b = new Q(), _x = new V(1, 0, 0);
/** Pose no instante t (s): { D: postura de cada osso, y: altura da bacia em pernas, x, z: caminho andado em pernas, toca: [esq, dir] }. */
export function pose(nome, t, espelha = false, alvo = { D: {} }) {
  const T = abre(nome), x = U.clamp(t * T.hz, 0, T.n - 1), i = Math.floor(x), j = Math.min(T.n - 1, i + 1), k = x - i, N = T.ossos.length * 4 + 1, v = T.v;
  T.ossos.forEach((n, o) => {
    const p = i * N + o * 4, q = j * N + o * 4;
    _a.set(v[p], v[p + 1], v[p + 2], v[p + 3]).normalize(); _b.set(v[q], v[q + 1], v[q + 2], v[q + 3]).normalize(); _a.slerp(_b, k);
    if (espelha) _a.set(_a.x, -_a.y, -_a.z, _a.w);
    (alvo.D[espelha ? outro(n) : n] ||= new Q()).copy(_a);
  });
  alvo.y = U.lerp(v[i * N + N - 1], v[j * N + N - 1], k) / 16384;
  alvo.x = alvo.z = 0; alvo.toca = null;
  if (T.caminho) {
    const c = T.caminho; alvo.x = U.lerp(c[i][0], c[j][0], k) * (espelha ? -1 : 1); alvo.z = U.lerp(c[i][1], c[j][1], k);
    const falta = (bit) => { let f = Math.round(x); while (f < T.n && !(T.toca[f] & bit)) f++; return Math.max(0, f / T.hz - t); }, f = [falta(1), falta(2)];
    alvo.falta = espelha ? f.reverse() : f; // segundos até cada pé tocar
    const b = T.toca[Math.round(x)]; alvo.toca = espelha ? [!!(b & 2), !!(b & 1)] : [!!(b & 1), !!(b & 2)];
  }
  return alvo;
}
export const dura = (nome) => abre(nome).dura;

// fôlego de cada trecho: peso ao longo do tempo
const ENTRA = { cai: 0.1, freia: 0.13, arranca: 0.12 }, SAI = { cai: 0.5, freia: 0.34, arranca: 0.4 };

/** Trecho e espelho para um empurrão na direção (x esquerda, z frente) do corpo. */
export function queda(x, z) {
  const a = Math.atan2(x, z) * G, d = Math.round(Math.abs(a) / 45) * 45;
  return { nome: 'cai' + d, espelha: a < 0 && d > 0 && d < 180 };
}

export class Reacao {
  constructor(e) {
    this.e = e;
    this.nome = null; this.t = 0; this.peso = 0; this.pernas = 0; this.P = { D: {} }; this.A = { D: {} };
    this.ar = 0; this.tAr = 0; this.modo = null; this.quieto = 0; this.tQuieto = 0; this.agacha = 0;
    this.de = null;
  }

  /** nome: trecho; pernas: o trecho também manda nos pés; forca: 0 a 1. */
  toca(nome, { espelha = false, pernas = false, forca = 1, soltaEm = 0.6 } = {}) {
    if (this.peso > 0.05) { this.de = {}; for (const n of TODOS) this.de[n] = this.e.D[n].clone(); this.deY = this.P.y; this.tDe = 0; }
    Object.assign(this, { nome, t: 0, espelha, comPernas: pernas, forca, soltaEm, tipo: nome.replace(/\d+/, '') }); this.peso = 0; this.id = (this.id || 0) + 1;
  }
  larga() { this.nome = null; this.peso = this.pernas = 0; }

  /** Conta do tempo e dos pesos. est: { solo, anda (0 a 1), ocupado, livre (chão firme, sem nada nas mãos do corpo) } */
  avanca(dt, est) {
    if (this.nome) {
      this.t += dt;
      const T = dura(this.nome), q = this.tipo;
      if (this.t >= T) this.larga();
      else {
        this.peso = this.forca * Math.max(this.de ? 1 : 0, suave(this.t, 0, ENTRA[q])) * (1 - suave(this.t, T - SAI[q], T));
        // os passos que seguram o corpo já foram dados; quem quer andar, anda
        this.pernas = this.comPernas ? (q === 'cai' ? +(this.t < 1.03) : this.peso) : 0; // equilibrado, os pés voltam para baixo do corpo
        if (q === 'cai' && this.comPernas && this.t > this.soltaEm && est.quer) { this.comPernas = false; this.pernas = 0; }
        pose(this.nome, this.t, this.espelha, this.P);
        if (this.de) { const s = suave(this.tDe + dt, 0, 0.16); for (const n in this.P.D) this.P.D[n].copy(_b.copy(this.de[n]).slerp(this.P.D[n], s)); this.P.y = U.lerp(this.deY, this.P.y, s); } // nova pancada no meio da outra
        if (q === 'freia') for (const [n, g] of [['Spine', 10], ['Spine1', 11], ['Spine2', 13]]) this.P.D[n].premultiply(_a.setFromAxisAngle(_x, -g / G)); // o jogo para em um quarto do espaço do original: o corpo se joga mais para trás
      }
    }
    this.kPes = U.clamp((this.kPes || 0) + (this.comPernas && this.nome ? dt / 0.1 : -dt / 0.25), 0, 1); // largar as pernas não solta a bacia de estalo
    if (this.de && (this.tDe += dt) > 0.16) this.de = null;
    // parado de verdade: o peso passa de uma perna para a outra e a cabeça olha em volta
    const calmo = est.calmo && !this.nome && !this.modo;
    this.quieto = U.clamp(this.quieto + (calmo ? dt / 1.6 : -dt / 0.3), 0, 1);
    this.tQuieto = this.quieto > 0 ? (this.tQuieto + dt) % dura('parado') : 0;
  }

  mistura(D, w, so = null) {
    const e = this.e;
    for (const n of so || TODOS) {
      if (!D[n] || /Leg|Foot|Toe/.test(n)) continue;
      const k = typeof w === 'function' ? w(n) : w;
      if (k > 0) { e.poe(n, _a.copy(e.D[n]).slerp(D[n], k).clone()); if (PAI[n]) e.limita(n); }
    }
    e.anda();
  }

  /** Tronco, braços e bacia por cima da marcha. arma: lado que segura (-1 direita, 1 esquerda, 0 nenhum). */
  aplica(anda, arma) {
    const e = this.e, perna = e.pernaToda;
    if (this.quieto > 0) { // só a diferença para a primeira pose: a respiração e a guarda da arma continuam
      const w = suave(this.quieto, 0, 1), A = pose('parado', this.tQuieto, false, this.A), Z = (this.zero ||= pose('parado', 0, false, { D: {} })), D = {};
      for (const n of TRONCO) D[n] = A.D[n].clone().multiply(_b.copy(Z.D[n]).invert()).multiply(e.D[n]);
      e.posBacia.x += A.x * perna * w; e.posBacia.z += A.z * perna * w; e.posBacia.y += (A.y - Z.y) * perna * w; e.anda();
      this.mistura(D, w);
    }
    if (!this.nome) return;
    const w = this.peso, P = this.P;
    if (this.tipo === 'arranca') { this.mistura(P.D, (n) => w * (n === 'Hips' ? 0.45 : /Neck|Head/.test(n) ? 0.5 : 0.85)); return; }
    const k = this.kPes, bacia = w * U.lerp(0.25 * (1 - anda), this.tipo === 'freia' ? 0.6 : 1, k); // freando, a perna de trás já está no fim do curso: a bacia quase não gira nem desce
    e.posBacia.y += P.y * perna * bacia; e.anda();
    const mao = { Left: arma === 1 ? 0.65 : 1, Right: arma === -1 ? 0.65 : 1 };
    this.mistura(P.D, (n) => (n === 'Hips' ? w * U.lerp(0.3, this.tipo === 'freia' ? 0.1 : 1, k) : w * (mao[n.slice(0, 4) === 'Left' ? 'Left' : n.startsWith('Right') ? 'Right' : ''] ?? 1) * U.lerp(0.7, 1, k)));
  }

  /** Onde o trecho quer o tornozelo de um lado, a partir da bacia de agora: { p, D, dedo }. */
  pe(L, D = this.P.D) {
    const e = this.e, p = e.posBacia.clone(), desce = (pai, filho, d) => p.add(_v.copy(e.desvio[filho]).applyQuaternion(_a.copy(d).multiply(e.N[pai])));
    desce('Hips', L + 'UpLeg', e.D.Hips); desce(L + 'UpLeg', L + 'Leg', D[L + 'UpLeg']); desce(L + 'Leg', L + 'Foot', D[L + 'Leg']);
    return { p, D: D[L + 'Foot'], dedo: Math.max(0, -2 * G * Math.asin(U.clamp(_a.copy(D[L + 'Foot']).invert().multiply(D[L + 'ToeBase']).x, -1, 1))) };
  }

  /** Abaixa e leva a mão direita ao que vai pegar. w: 0 a 1; ponto no espaço do corpo; pes: o que passo.js vai pisar. */
  colhe(w, ponto, anda, pes) {
    const e = this.e, l = (this.lColhe = w < 0.03 || this.lColhe === undefined ? ponto.x > 0.12 : this.lColhe), D = pose('agacha', 0, l, this.A).D, fundo = U.clamp((1.05 - ponto.y) / 0.75, 0.25, 1) * (1 - anda), y = this.A.y * e.pernaToda;
    const b = w * fundo;
    e.posBacia.y += y * b; e.anda();
    this.mistura(D, (n) => (n === 'Hips' ? b : /Arm|Hand|Shoulder/.test(n) ? b * 0.6 : w * Math.max(fundo, 0.45)));
    for (const c of pes) { const q = this.pe(c.L, D); c.c.pos.lerp(q.p.setY(Math.max(q.p.y, e.tornozelo)), b); c.c.D.slerp(q.D, b); }
    // o braço não chega: as costas dobram mais (o joelho já está no fim do curso)
    const onde = _v.copy(ponto); onde.y += 0.08;
    const braco = (e.desvio.RightForeArm.length() + e.desvio.RightHand.length()) * 0.97, longe = U.clamp(e.P.RightArm.distanceTo(onde) - braco, 0, 0.45) * (1 - anda);
    this.longe = w < 0.05 ? longe / 0.45 : U.lerp(this.longe ?? 0, 1, 0.12 * Math.min(1, longe * 8));
    const mais = w * this.longe * (1 - anda);
    if (mais > 0) {
      for (const [n, g] of [['Spine', 12], ['Spine1', 20], ['Spine2', 26]]) e.poe(n, gira(g * 1.7 * mais).multiply(e.D[n]));
      for (const n of ['Spine', 'Spine1', 'Spine2']) e.limita(n); e.anda();
    }
    // a mão vai até onde o braço alcança, com a palma para baixo, e volta trazendo
    const k = U.smoothstep(w, 0.2, 1), nomes = ['RightArm', 'RightForeArm', 'RightHand'], antes = nomes.map((n) => e.local[n].clone());
    const alvo = ponto.clone(); alvo.y += 0.1; alvo.x = U.clamp(alvo.x, -0.55, 0.3);
    if (w < 0.05 || this.alto === undefined) this.alto = ponto.y > 0.72;
    if (this.alto) this.alcanca(alvo, w, nomes, antes); // misturar as juntas com o braço de agora, abaixado, virava o braço do avesso: do chão ao alto são quase 180 graus
    else {
      e.braco('Right', alvo, null, 60); e.poe('RightHand', e.D.RightForeArm.clone().multiply(gira(-10))); e.limita('RightHand');
      nomes.forEach((n, i) => { e.local[n].copy(antes[i].slerp(e.local[n], k)); e.anda([n]); });
    }
    const vira = U.clamp(Math.atan2(ponto.x, Math.max(0.35, ponto.z)) * G, -35, 35) * U.smoothstep(ponto.z, 0.1, 0.5); this.olha = w < 0.05 ? vira : U.lerp(this.olha ?? vira, vira, 0.15);
    e.poe('Head', e.D.Head.clone().slerp(gira(38, this.olha, 0), 0.6 * w)); e.limita('Head'); e.anda();
  }

  /** Fruta do peito para cima: o braço sobe pela frente, por três ângulos (ombro, rumo e cotovelo), e volta pelo mesmo caminho. Os ângulos já saem dentro do que o ombro faz; o limite geral, medido pelo giro do osso, não vale com o braço erguido. */
  alcanca(alvo, w, nomes, antes) {
    const e = this.e, l1 = e.desvio.RightForeArm.length(), l2 = e.desvio.RightHand.length(), d = _v.copy(alvo).sub(e.P.RightArm), L = U.clamp(d.length(), 0.3, (l1 + l2) * 0.97), plano = Math.hypot(d.x, d.z);
    const rumo = U.clamp(Math.atan2(d.x, Math.max(0.15, d.z)) * G, -55, 30), sobe = Math.atan2(plano, -d.y) * G, cot = 180 - Math.acos(U.clamp((l1 * l1 + l2 * l2 - L * L) / (2 * l1 * l2), -1, 1)) * G, A = Math.acos(U.clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1)) * G;
    const k = U.smoothstep(w, 0.02, 1), f = (a, b) => U.lerp(a, b, k), braco = gira(0, f(0, rumo), 0).multiply(gira(-f(4, Math.min(165, sobe - A))));
    e.poe('RightArm', braco); e.poe('RightForeArm', e.D.RightArm.clone().multiply(gira(-f(14, cot), f(0, 35), 0))); e.limita('RightForeArm'); e.poe('RightHand', e.D.RightForeArm.clone().multiply(gira(-10))); e.limita('RightHand');
    nomes.forEach((n, i) => { e.local[n].copy(antes[i].slerp(e.local[n], U.smoothstep(k, 0, 0.12))); e.anda([n]); });
  }

  /** No ar: pose do salto pelo andamento do voo (vz em m/s) e, depois do toque, a queda. Devolve { D, w } ou null. */
  voo(dt, noAr, vz, correndo, frente) {
    if (noAr) {
      if (!this.modo) { this.modo = correndo ? 'salta' : 'pula'; this.ar = 0; this.vSai = Math.max(3, vz); this.espAr = correndo && frente === 'Right'; this.pousou = null; }
      this.ar = Math.min(1, this.ar + dt / 0.11);
      const T = abre(this.modo), alvo = T.ar * U.clamp(0.5 - vz / (2 * 7.5), 0, 1);
      this.tAr = Math.max(this.tAr || 0, alvo); this.pousou = null;
      return { D: pose(this.modo, this.tAr, this.espAr, this.A).D, w: suave(this.ar, 0, 1) };
    }
    if (!this.modo) return null;
    const T = abre(this.modo); this.pousou ??= 0; this.pousou += dt;
    const fim = Math.min(T.dura - T.ar, this.modo === 'salta' ? 0.3 : 0.45), w = suave(this.ar, 0, 1) * (1 - suave(this.pousou, fim * 0.25, fim));
    if (this.pousou >= fim) { this.modo = null; this.tAr = 0; this.ar = 0; return null; }
    return { D: pose(this.modo, Math.max(this.tAr, T.ar) + this.pousou, this.espAr, this.A).D, w };
  }
}
const _v = new V();

// O empurrão da mordida: a mesma distância de antes, no tempo que o corpo leva para dar os passos. Uso em main.js:
// comeca() na pancada e passo() antes de player.update(), que freia a velocidade em 14 por segundo.
const FREIO = 14, LONGE = 620 / FREIO; // unidades do jogo que uma pancada de força 1 empurra
export class Cambaleio {
  constructor() { this.t = -1; this.sobra = [0, 0]; this.relogio = 0; this.ultima = -9; this.curto = false; }
  get movendo() { return this.t >= 0 || this.sobra[0] !== 0 || this.sobra[1] !== 0; }
  /** (kx, ky): direção no mundo, comprimento 1. */
  comeca(p, kx, ky, forca = 1) {
    this.firme = Math.hypot(p.vx, p.vy) < 58; // correndo, a pancada não prende: o corpo só cede
    const agora = this.relogio; this.curto = agora - this.ultima < 2.6; this.ultima = agora; // cercado, quem apanha de novo se solta mais cedo: ninguém fica preso apanhando
    const c = Math.cos(p.angle), s = Math.sin(p.angle), lado = kx * s - ky * c, frente = kx * c + ky * s; // esquerda de quem olha para (c, s) com y para o sul
    this.q = queda(lado, frente); this.dir = [kx, ky]; this.longe = LONGE * forca; this.t = 0; this.dura = dura(this.q.nome); this.andou = 0;
    const T = abre(this.q.nome); this.total = Math.hypot(...T.caminho.at(-1)) || 1;
    return this.q;
  }
  /** Quanto as pernas já obedecem a quem joga: os dois primeiros passos são do tombo. */
  get trava() { return this.t < 0 || !this.firme ? 1 : 0.1 + 0.9 * (this.curto ? suave(this.t, 0.3, 0.55) : suave(this.t, 0.55, 0.9)); }
  get soltaEm() { return this.curto ? 0.35 : 0.6; }
  para() { this.t = -1; this.sobra = [0, 0]; }
  passo(p, dt) {
    this.relogio += dt;
    const fim = Math.exp(-FREIO * dt), S = this.sobra;
    if (this.t < 0 && Math.hypot(...S) < 0.5) { S[0] = S[1] = 0; return; }
    let v = 0;
    if (this.t >= 0) {
      this.t += dt;
      const c = pose(this.q.nome, this.t, false, _pose), s = Math.min(1.03, Math.hypot(c.x, c.z) / this.total) * this.longe;
      v = (s - this.andou) / dt; this.andou = s;
      if (this.t >= this.dura) this.t = -1;
    }
    const quer = (v * dt * FREIO) / (1 - fim); // velocidade que, freando durante o quadro, anda v * dt
    for (const i of [0, 1]) { const q = quer * this.dir[i]; p[i ? 'vy' : 'vx'] += q - S[i]; S[i] = q * fim; }
  }
}
const _pose = { D: {} };
