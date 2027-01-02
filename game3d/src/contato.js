import * as THREE from 'three';
import { gira, ladoDoOsso } from './esqueleto.js';

// O corpo responde ao que encosta nele: a mão livre apoia no tronco ao passar perto, os joelhos amortecem a queda
// e uma pancada balança o tronco. Tudo por cima da marcha. Metros, espaço do corpo (x esquerda, y cima, z frente).

const { Vector3: V, MathUtils: U } = THREE, G = Math.PI / 180;

export class Contato {
  constructor(e) {
    this.e = e;
    this.cai = 0; this.vCai = 0; // quanto a bacia afunda ao pousar
    this.dor = new V(); this.vDor = new V(); // giro do tronco (rad): frente/trás, torção, lado
    this.apoio = null; this.k = 0;
  }

  /** Pousou com v m/s. */
  pouso(v) { this.vCai = Math.max(this.vCai, Math.min(2.6, 0.1 + v * 0.36)); }

  /** Levou uma pancada vinda da direção d (espaço do corpo). */
  pancada(d, forca) { const l = Math.hypot(d.x, d.z) || 1; this.vDor.add(new V((-d.z / l) * 7, (d.x / l) * 5, (d.x / l) * 6).multiplyScalar(forca)); }

  /** Antes das pernas. Mexe bacia, tronco e cabeça. */
  tronco(dt) {
    const e = this.e, n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.vCai += (-190 * this.cai - 21 * this.vCai) * h; this.cai += this.vCai * h;
      this.vDor.addScaledVector(this.dor, -150 * h).multiplyScalar(1 - 15 * h); this.dor.addScaledVector(this.vDor, h);
    }
    this.cai = U.clamp(this.cai, -0.03, 0.26);
    if (Math.abs(this.cai) < 1e-4 && this.dor.lengthSq() < 1e-7) return;
    e.posBacia.y -= this.cai;
    const D = {}, q = (k) => gira((this.dor.x / G + this.cai * 70) * k, (this.dor.y / G) * k, (this.dor.z / G) * k);
    for (const [o, k] of [['Spine', 0.35], ['Spine1', 0.7], ['Spine2', 1], ['Neck', 0.75], ['Head', 0.45]]) D[o] = q(k).multiply(e.D[o]);
    e.anda();
    for (const o in D) { e.poe(o, D[o]); e.limita(o); }
    e.anda();
  }

  /**
   * Mão no tronco. ponto e normal no espaço do corpo, ou null. A mão só vai se o lugar estiver ao alcance dela;
   * fica presa ali enquanto o braço alcança e larga quando o corpo passa.
   */
  mao(dt, L, alvo) {
    const e = this.e;
    let quer = 0;
    if (alvo) {
      const l = ladoDoOsso(L), o = e.P[L + 'Arm'], d = alvo.ponto.clone().sub(o), longe = d.length(),
      fundo = -alvo.normal.dot(d), pegou = this.apoio?.id === alvo.id;
      // larga quando o ombro passa do ponto: segurando até mais atrás, o braço não alcançava e a mão entrava no tronco. Rente demais o cotovelo não cabe: nem começa
      quer = longe < 0.6 && d.z > (pegou ? -0.14 : 0) && d.x * l > -0.16 && fundo > (pegou ? 0.1 : 0.2) && !(pegou && this.apoio.largou) ? 1 : 0;
      // outra árvore, ou outro ponto da mesma, só depois de o braço descer da primeira: trocar no meio fazia a mão saltar de um tronco para o outro
      if (quer && this.apoio && this.k > 0 && (this.apoio.id !== alvo.id || this.apoio.L !== L)) quer = 0;
      else if (quer) this.apoio = { braco: this.apoio?.braco, sai: this.apoio?.sai, L, ponto: alvo.ponto.clone(), normal: alvo.normal.clone(), id: alvo.id };
      else if (this.apoio && this.apoio.L === L && this.apoio.id === alvo.id) this.apoio.ponto.copy(alvo.ponto);
    }
    this.k = U.clamp(this.k + (quer ? dt / 0.17 : -dt / 0.3), 0, 1);
    if (this.k <= 0 || !this.apoio) { this.apoio = null; return 0; }
    const w = U.smootherstep(this.k, 0, 1), a = this.apoio, l = ladoDoOsso(a.L), nomes = [a.L + 'Arm', a.L + 'ForeArm', a.L + 'Hand'], antes = nomes.map((n) => e.local[n].clone());
    // palma na casca, dedos para cima e um pouco para fora; o punho fica atrás da palma
    const nx = a.normal, cima = new V(l * 0.35, 1, 0).addScaledVector(nx, -new V(l * 0.35, 1, 0).dot(nx)).normalize(), punho = a.ponto.clone().addScaledVector(cima, -0.085).addScaledVector(nx, 0.045);
    if (this.apoio.id !== alvo?.id) alvo = null;
    if (!quer && this.k < 1) { this.apoio.largou = true; alvo = null; }
    // largou (abaixou para pegar, por exemplo): o braço sai de onde estava, sem seguir um ponto que o corpo já deixou
    if (!alvo && a.braco) { nomes.forEach((n, i) => { e.local[n].copy(antes[i].slerp(a.braco[i], w)); e.anda([n]); }); this.foraDaCasca(a, dt); return w; }
    e.braco(a.L, punho, new V(l * 0.75, -0.65, -0.25).normalize(), 60);
    // osso da mão: -Y aponta para os dedos; a palma (lado de dentro na pose neutra) olha para a casca
    const y = cima.clone().negate(), x = nx.clone().multiplyScalar(l), z = new V().crossVectors(x, y).normalize();
    e.poe(a.L + 'Hand', new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V().crossVectors(y, z), y, z))); e.limita(a.L + 'Hand');
    // quem vira o corpo rente ao tronco leva o ponto para trás do ombro: o braço vai atrás dele a 600 graus/s, sem virar do avesso num quadro
    const max = 600 * G * Math.min(dt, 0.05);
    a.braco = nomes.map((n, i) => { const q = e.local[n].clone(), b = a.braco?.[i], d = b ? b.angleTo(q) : 0; return d > max ? b.clone().slerp(q, max / d) : q; });
    nomes.forEach((n, i) => e.local[n].copy(a.braco[i]));
    nomes.forEach((n, i) => { e.local[n].copy(antes[i].slerp(e.local[n], w)); e.anda([n]); });
    this.foraDaCasca(a, dt);
    return w;
  }

  /** Indo e voltando a mão corta caminho por dentro do tronco: sai o que entrou, com o cotovelo no mesmo rumo. */
  foraDaCasca(a, dt) {
    const { L, ponto, normal } = a;
    const e = this.e, palma = e.P[L + 'Hand'].clone().add(new V(0, -0.09, 0).applyQuaternion(e.D[L + 'Hand'])).sub(ponto), dentro = 0.015 - palma.dot(normal), lado = Math.hypot(palma.x - normal.x * palma.dot(normal), palma.z - normal.z * palma.dot(normal));
    const quer = Math.max(0, dentro * (1 - U.smoothstep(lado, 0.18, 0.4))), v = 0.9 * dt, sai = (a.sai = U.clamp(quer, (a.sai || 0) - v, (a.sai || 0) + v)); if (sai <= 1e-4) return;
    // giros mínimos de ombro e cotovelo a partir da pose que já está: refazer a conta do braço inteiro trocaria a torção de estalo
    const A = e.P[L + 'Arm'].clone(), B = e.P[L + 'ForeArm'].clone(), C = e.P[L + 'Hand'].clone(), alvo = C.clone().addScaledVector(normal, sai), l1 = A.distanceTo(B), l2 = B.distanceTo(C), q = new THREE.Quaternion();
    const d = alvo.clone().sub(A), r = U.clamp(d.length(), Math.abs(l1 - l2) + 0.06, (l1 + l2) * 0.995); d.normalize();
    const polo = B.clone().sub(A); polo.addScaledVector(d, -polo.dot(d)); if (polo.lengthSq() < 1e-5) return; polo.normalize();
    const c = (l1 * l1 + r * r - l2 * l2) / (2 * l1 * r), E = A.clone().addScaledVector(d, l1 * c).addScaledVector(polo, l1 * Math.sqrt(Math.max(0, 1 - c * c))), F = A.clone().addScaledVector(d, r);
    const D = ['Arm', 'ForeArm', 'Hand'].map((n) => e.D[L + n].clone());
    e.poe(L + 'Arm', q.setFromUnitVectors(B.clone().sub(A).normalize(), E.clone().sub(A).normalize()).multiply(D[0]).clone());
    e.poe(L + 'ForeArm', q.setFromUnitVectors(C.sub(B).normalize(), F.sub(E).normalize()).multiply(D[1]).clone());
    e.poe(L + 'Hand', D[2]); e.limita(L + 'Hand');
  }
}
