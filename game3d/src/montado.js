import * as THREE from 'three';
import { LADOS, OSSOS, gira, ladoDoOsso } from './esqueleto.js';
import { curva } from './gesto.js';

// Pessoa montada num bicho, em cima do esqueleto. O assento e a nuca são pontos da pele do bicho, medidos a cada quadro
// (capivara3d.js): a bacia fica presa a um, as mãos seguram o pelo do outro e as coxas abraçam o corpo. O tronco não
// copia o lombo: ele se equilibra, chega atrasado e a cabeça fica quase parada.
// Subir é o mesmo caminho de descer, ao contrário: u vai de 0 (em pé ao lado) a 1 (sentado).
// Metros, no espaço do corpo (x esquerda, y cima, z frente), que aqui é também o rumo do bicho.

const { Vector3: V, Quaternion: Q, MathUtils: U } = THREE, G = Math.PI / 180;
const linha = (chaves) => { const f = curva(chaves.map(([t, ...v]) => [t, v])); return f; };
const suave = (a, b, v) => U.smoothstep(v, a, b), aprox = (dt, vel) => 1 - Math.exp(-dt * vel);

/** Medidas do assento, em metros. */
export const SENTA = { bacia: 0.095, abre: 0.268, frente: 0.255, canela: [-0.02, -0.95, -0.24], longe: 0.56 };

// Subir pela esquerda do bicho (x positivo); pela direita é espelhado. H = altura do lombo, h = altura do quadril em pé.
const BACIA = (H, h, b) => linha([[0, SENTA.longe, h, 0], [0.2, SENTA.longe - 0.02, h - 0.11, 0.05], [0.42, 0.47, Math.max(h + 0.01, H + 0.1), 0.12], [0.58, 0.285, H + 0.2, 0.10], [0.7, 0.1, H + b + 0.1, 0.02], [0.84, 0.01, H + b + 0.03, 0], [1, 0, H + b, 0]]);
// bacia: para a frente, giro, queda para o lado do pé que fica; tronco: idem
const GIROS = linha([[0, 0, 0, 0, 4, 0, 0], [0.2, 16, 4, -2, 34, -24, -6], [0.42, 40, -8, -24, 48, -48, -12], [0.62, 36, 4, -30, 46, -48, -8], [0.72, 24, 8, -27, 38, -32, -8], [0.86, 8, 3, -7, 24, -12, 0], [1, 0, 0, 0, 8, 0, 0]]);

/** Quanto o corpo ainda está ao lado do bicho: 1 em pé no chão, 0 no lombo. */
export const fora = (u) => 1 - U.smootherstep(u, 0.15, 0.8);

export class Montado {
  constructor(e) { this.e = e; this.bacia = SENTA.bacia - Math.max(0, 0.9 - e.pernaToda) * 0.1; this.zera(); }
  zera() { this.tronco = null; this.vT = new V(); this.balanca = 0; this.vB = 0; this.olha = 0; this.erro = {}; this.bracos = null; this.deb = null; this.pegou = {}; this.yA = undefined; this.ay = 0; }

  /** m: { u, lado, assento: {p, frente, cima}, nuca: {Left: {p, n}, Right}, planta: {Left, Right}, h, chao0, v, galope, curva, olha, sobe } no espaço do corpo; pontos em metros. */
  pose(dt, m) {
    const e = this.e, u = m.u, S = m.assento, l0 = m.lado, senta = U.smootherstep(u, 0.7, 1);
    const esq = new V().crossVectors(S.cima, S.frente).normalize(), pitch = Math.asin(U.clamp(S.frente.y, -1, 1)) / G, rola = Math.asin(U.clamp(esq.y, -1, 1)) / G;
    // tronco: mola em volta da postura de cada passo; ladeira acima inclina para a frente, abaixo para trás
    const quer = new V(U.lerp(5, 24, m.galope) + U.clamp(pitch, -30, 30) * 0.55, 0, U.clamp(m.curva, -2.5, 2.5) * U.clamp(m.v, 0, 5) * 1.3 + rola * 0.25);
    this.tronco ||= quer.clone();
    // o lombo que sobe depressa empurra a coluna: ela cede e volta
    const y = S.p.y + (m.base || 0); // altura no mundo
    const vy = this.yA === undefined || dt <= 0 ? 0 : U.clamp((y - this.yA) / dt, -2.5, 2.5), ay = dt > 0 ? U.clamp((vy - (this.vyA || 0)) / dt, -25, 25) : 0;
    this.yA = y; this.vyA = vy; this.ay = (this.ay || 0) + (ay - (this.ay || 0)) * aprox(dt, 30);
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.vT.addScaledVector(quer.clone().sub(this.tronco), 70 * h).multiplyScalar(1 - 13 * h); this.tronco.addScaledVector(this.vT, h);
      this.vB += (this.ay * 13 - 160 * this.balanca - 18 * this.vB) * h; this.balanca = U.clamp(this.balanca + this.vB * h, -7, 9);
    }
    const [bx, bg, bz, tx, tg, tz] = GIROS(u), [qx, qy, qz] = BACIA(S.p.y, m.h, this.bacia)(u);
    // bacia: sentada, vai com o lombo; subindo, segue as chaves
    const Ds = gira(-pitch * 0.85 + U.lerp(-5, 9, m.galope) - this.balanca * 0.5, 0, rola * 0.85), Dh = gira(bx, l0 * bg, l0 * bz).slerp(Ds, senta);
    const centro = new V(S.p.x + l0 * qx, qy, (S.p.z + qz) * suave(0, 0.42, u)), sentado = S.p.clone().addScaledVector(S.cima, this.bacia); centro.lerp(sentado, senta);
    e.poe('Hips', Dh); e.posBacia.copy(centro).sub(e.desvioQuadril().applyQuaternion(Dh)); e.anda();
    const T = this.tronco, kMao = senta;
    // quem tem o braço mais curto se debruça o que faltar: a mão nunca segura o ar
    for (let i = this.deb === null ? 0 : 7; i < 8; i++) {
      const mais = this.deb ||= 0, Dt = gira(tx + mais, l0 * tg, l0 * tz).slerp(gira(T.x + this.balanca + mais, 0, T.z), senta);
      for (const [o, k] of [['Spine', 0.34], ['Spine1', 0.67], ['Spine2', 1]]) { e.poe(o, Dh.clone().slerp(Dt, k)); e.limita(o); }
      const falta = Math.max(...LADOS.map((L) => this.falta(L, m))) - 0.04;
      this.deb = U.clamp(U.lerp(0, mais + falta * 100 * (i < 7 ? 1 : aprox(dt, 12)), kMao), 0, 38);
    }
    // olha para onde vai; subindo, para o lombo
    this.olha += (U.clamp(m.olha / G, -55, 55) * senta - this.olha) * aprox(dt, 5);
    const olha = gira(U.lerp(24, 4 - U.clamp(pitch, -20, 20) * 0.3, senta), this.olha, l0 * tz * 0.4 * (1 - senta));
    e.poe('Neck', e.D.Spine2.clone().slerp(olha, 0.55)); e.limita('Neck'); e.poe('Head', olha); e.limita('Head');
    this.pitch = pitch; this.pernas(dt, m, Dh, esq, senta);
    this.maos(dt, m, esq, u);
  }

  /** Onde a perna sentada fica: coxa em volta do corpo do bicho e canela solta. */
  sentada(L, m, esq) {
    const e = this.e, l = ladoDoOsso(L), S = m.assento, q = e.P[L + 'UpLeg'], no = (x, y, z) => new V().addScaledVector(esq, x * l).addScaledVector(S.cima, y).addScaledVector(S.frente, z);
    const frente = Math.min(SENTA.frente, 0.56 * e.coxa), coxa = no(SENTA.abre, -Math.sqrt(Math.max(0.01, e.coxa ** 2 - SENTA.abre ** 2 - frente ** 2)), frente).normalize();
    const canela = no(...SENTA.canela).normalize(); canela.z -= 0.1 * m.galope + 0.018 * U.clamp(this.ay, -12, 12); canela.normalize();
    return { onde: q.clone().addScaledVector(coxa, e.coxa).addScaledVector(canela, e.canela), frente: coxa.clone(), pe: gira(16, l * 13, 0) };
  }

  pernas(dt, m, Dh, esq, senta) {
    const e = this.e, S = m.assento, u = m.u, H = m.assento.p.y, l0 = m.lado, z0 = m.assento.p.z, fica = l0 > 0 ? 'Left' : 'Right';
    for (const L of LADOS) {
      const l = ladoDoOsso(L), s = this.sentada(L, m, esq), p = m.planta[L];
      let { onde, frente, pe } = s, dedo = 0, solto = 1;
      if (u < 1) {
        const giro = m.aponta ? m.aponta[LADOS.indexOf(L)] : l * 7;
        if (L === fica) { // o pé de baixo fica no chão, sobe na ponta e só sai quando o peso já está no lombo
          const k = U.smootherstep(u, 0.66, 1), desce = 1 - suave(0.72, 0.9, u), q = e.P[L + 'UpLeg'], chao = new V(), t = e.tornozelo * 0.8; let ponta = 26 * suave(0.28, 0.5, u) * desce;
          // a bacia subiu mais do que a perna alcança: o calcanhar sobe o que faltar, a ponta do pé não sai do lugar
          for (let i = 0; i < 14; i++) { const r = ponta * G; chao.copy(p).add(new V(0, e.bola * Math.sin(r) + t * (Math.cos(r) - 1), e.bola * (1 - Math.cos(r)) + t * Math.sin(r))); if (k > 0 || ponta > 48 || chao.distanceTo(q) < e.pernaToda * 0.986) break; ponta += 2.5; }
          onde = chao.lerp(onde, k); onde.x += l0 * 0.1 * Math.sin(Math.PI * k);
          frente = new V(l * (0.12 + 0.58 * suave(0.45, 0.65, u)), 0, 1).lerp(frente, k); pe = gira(ponta - this.pitch, giro, 0).slerp(pe, k); dedo = ponta * (1 - k); solto = k;
        } else { // o outro sai para trás, passa por cima da garupa quase esticado e desce do lado de lá
          const c = this.passa(H, l0, p, S.p.x)(u), k = U.smootherstep(u, 0.76, 1);
          onde = new V(S.p.x + c[0], c[1], z0 + c[2]).lerp(onde, k);
          frente = new V(l0 * c[3], c[4], c[5]).lerp(frente, k); solto = suave(0.08, 0.2, u); pe = gira(-this.pitch, giro, 0);
        }
      }
      const q = e.P[L + 'UpLeg'], max = e.pernaToda * 0.988, d = q.distanceTo(onde);
      if (d > max) onde = onde.clone().sub(q).multiplyScalar(max / d).add(q);
      e.perna(L, onde, frente.normalize(), pe, dedo);
      if (solto) { e.poe(L + 'Foot', pe.clone().slerp(e.D[L + 'Leg'].clone().multiply(gira(22 - 17 * senta + 0.6 * U.clamp(this.ay, -14, 14) * senta, -l * 8 * senta, 0)), solto)); e.poe(L + 'ToeBase', e.D[L + 'ToeBase'].clone().slerp(e.D[L + 'Foot'], solto)); } // no ar o pé pende da canela
      for (const n of ['UpLeg', 'Leg', 'Foot', 'ToeBase']) { const x = e.limita(L + n); if (x > (this.erro[L + n] || 0)) this.erro[L + n] = x; }
    }
  }
  passa(H, l0, p, x0) {
    const t = this.e.tornozelo;
    // x, altura, frente · joelho (x para o lado de quem sobe, cima, frente)
    return linha([[0, p.x - x0, p.y, p.z - this.z0, 0, 0, 1], [0.12, p.x - x0, p.y + 0.06, p.z - this.z0 - 0.1, 0, -0.1, 1], [0.28, l0 * 0.5, t + 0.42, -0.46, -0.05, -0.6, 0.8], [0.44, l0 * 0.4, H + 0.22, -0.6, -0.3, -0.85, 0.4], [0.56, l0 * 0.02, H + 0.27, -0.58, -0.5, -0.6, 0.55], [0.7, -l0 * 0.44, H + 0.14, -0.4, -0.55, 0.1, 0.8], [0.84, -l0 * 0.52, H - 0.28, -0.14, -0.6, 0.1, 0.8], [1, -l0 * 0.34, H - 0.5, 0, -0.6, 0, 0.8]]);
  }

  pegaDe(L, m) { const l = ladoDoOsso(L), N = m.nuca[L]; return { ponto: N.p.clone().addScaledVector(N.n, 0.008).addScaledVector(m.assento.frente, -0.07 * (1 - U.smoothstep(m.u, 0.6, 1))), dir: new V(-l, 0.12, 0.28).normalize(), gume: new V(l * 0.75, -0.55, -0.5).normalize() }; }
  /** Quanto falta de braço, em metros, para a mão chegar ao pelo com o ombro onde está. */
  falta(L, m) {
    const e = this.e, r = e.pega[L]; if (!r) return 0;
    const { ponto, dir, gume } = this.pegaDe(L, m), z = gume.addScaledVector(dir, -gume.dot(dir)).normalize(), W = new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V().crossVectors(dir, z), dir, z)).multiply(r.q.clone().invert());
    return ponto.sub(r.p.clone().applyQuaternion(W)).distanceTo(e.P[L + 'Arm']) - (e.desvio[L + 'ForeArm'].length() + e.desvio[L + 'Hand'].length()) * 0.97;
  }

  maos(dt, m, esq, u) {
    const e = this.e, k = U.smootherstep(u, 0, 0.31);
    for (const L of LADOS) {
      const l = ladoDoOsso(L), { ponto, dir, gume } = this.pegaDe(L, m);
      const arco = Math.sin(Math.PI * k ** 0.55), perto = l === -m.lado ? 1 : 0; // a mão do lado do bicho sobe rente ao próprio corpo antes de ir ao pelo
      if (k < 1) ponto.lerp(e.P[L + 'Arm'].clone().add(new V(l * 0.1, -0.48, 0.16)), 1 - k); ponto.y += arco * (0.16 + 0.15 * perto); ponto.x += m.lado * 0.27 * arco * perto;
      const longe = ponto.distanceTo(e.P[L + 'Arm']);
      e.poe(L + 'Shoulder', e.D.Spine2.clone().multiply(gira(0, -l * U.clamp((longe - 0.45) * 70, 0, 14), 0))); e.limita(L + 'Shoulder');
      // punho fechado no pelo: o polegar para dentro, as costas da mão para cima e para a frente
      e.agarra(L, ponto, dir, gume);
      const r = e.pega[L]; if (r) this.pegou[L] = r.p.clone().applyQuaternion(e.W[L + 'Hand']).add(e.P[L + 'Hand']).distanceTo(ponto);
    }
    // a caminho do lombo nenhuma junta do braço vira de estalo
    this.bracos ||= {};
    for (const L of LADOS) for (const n of ['Arm', 'ForeArm', 'Hand']) {
      const q = e.local[L + n], a = this.bracos[L + n], g = a && u < 0.45 ? a.angleTo(q) : 0, max = 15 * dt;
      if (g > max && max > 0) { q.copy(a.clone().slerp(q, max / g)); e.anda([L + n]); }
      this.bracos[L + n] = q.clone();
    }
    e.anda();
    this.pega = k;
  }
}
