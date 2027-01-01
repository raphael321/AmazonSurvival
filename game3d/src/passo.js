import * as THREE from 'three';
import { ficha, perna, bacia, tronco, rolamento, PE, PERNA_REF, TROCA } from './marcha.js';
import { Gesto } from './gesto.js';
import { Contato } from './contato.js';
import { Nado } from './nado.js';
import { Salto, planeja } from './salto.js';
import { Remada } from './remada.js';
import { Montado } from './montado.js';
import { Pendura } from './pendura.js';
import { Reacao, queda } from './reacao.js';
import { LADOS, LIMITES, OSSOS, PAI, angulos, gira, ladoDoOsso } from './esqueleto.js';

// Locomoção em cima do esqueleto: junta a ficha da marcha (marcha.js) com o chão de verdade.
// Pé no chão fica preso num ponto do mundo e só rola no calcanhar e na bola; no ar, a perna segue o quadril.
// Parado, o pé só sai do lugar dando um passo. Unidade daqui: metros. O mundo do jogo entra e sai por 'METRO'.

const { Quaternion: Q, Vector3: V, MathUtils: U } = THREE, G = Math.PI / 180;
const clamp = U.clamp, lerp = U.lerp, suave = (a, b, v) => U.smoothstep(v, a, b), aprox = (dt, vel) => 1 - Math.exp(-dt * vel);
const angulo = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const CIMA = OSSOS.filter((n) => !/Leg|Foot|Toe|Hips/.test(n)), PERNAS = OSSOS.filter((n) => /Leg|Foot|Toe/.test(n)), BRACOS = OSSOS.filter((n) => /Shoulder|Arm|Hand/.test(n));
const PRONTO = 0.08; // m que o pé recolhe antes de tocar o chão
const PARA_FORA = 6 * G; // ponta do pé virada para fora

export class Passo {
  constructor(esq, METRO, sola) {
    this.e = esq;
    this.METRO = METRO;
    this.k = esq.pernaToda / PERNA_REF;
    this.pe = { alto: sola.alto / this.k, calcanhar: sola.calcanhar / this.k, bola: esq.bola / this.k, junta: (sola.alto - esq.tornozelo + esq.alturaDedo) / this.k };
    this.fase = 0; this.corre = 0; this.anda = 0; this.baixa = 0; this.alta = 0; this.v = 0;
    this.u = new V(0, 0, 1); this.rumo = 0; // direção do passo, vista do corpo
    this.degrau = 0; // o que falta o corpo subir ou descer depois de um degrau (m)
    this.pes = LADOS.map((L) => ({ L, lado: ladoDoOsso(L), ancora: new V(), giro: 0, inclina: 0, cor: new V(), modo: 'novo', t: 0, rampa: 0, rampaDe: 0, de: new V(), giroDe: 0, onde: new V(), dedo: 0, noChao: false }));
    this.voa = 0; this.nado = new Nado(esq); this.salto = new Salto(esq); this.montado = new Montado(esq); this.remada = new Remada(esq); this.pendura = new Pendura(esq); this.contato = new Contato(esq); this.gesto = new Gesto(esq); this.reacao = new Reacao(esq);
    this.solta = 0; this.ultima = {}; // no ar: quanto a perna já é a do clipe, e a última pose no chão
    for (const n of PERNAS) this.ultima[n] = new Q();
    this.passou = {}; // maior excesso de limite por junta, para o verificador
    this.clipe = {};
    for (const n of OSSOS) this.clipe[n] = new Q();
  }

  /** est: { x, y, z, angulo, dt, chao(x, y, z), peso: { chao, cima, baixo }, arma, nada, pressa } nas unidades do jogo. rio: a altura da água, que sobe na cheia. */
  atualiza(est) {
    const { dt, peso } = est, e = this.e, M = this.METRO;
    // de onde veio e para onde vai: a passada anda com o deslocamento real, então parede não faz patinar
    const pos = new V(est.x / M, est.z / M, est.y / M), giro = Math.PI / 2 - est.angulo;
    const d = this.pos ? pos.clone().sub(this.pos).setY(0) : new V(), salto = d.length() > 1.5;
    if (!this.pos || salto) { d.set(0, 0, 0); for (const p of this.pes) p.modo = 'novo'; }
    this.pos = pos; this.giro = giro;
    const v = dt > 0 ? d.length() / dt : 0;
    this.v = lerp(this.v, v, aprox(dt, 30));
    this.corre = lerp(this.corre, suave(TROCA - 0.15, TROCA + 0.15, this.v), aprox(dt, 9));
    const andava = this.andando, R = this.reacao, livre0 = est.solo && !est.nada && !est.monta && !est.escalada && !est.salta;
    if (!livre0) R.larga();
    else if (est.dor?.cai && est.dor !== this.dorVista) { // empurrado: os passos que seguram o corpo, para o lado do empurrão
      const c = new V(est.dor.x, 0, est.dor.y).applyAxisAngle(V_Y, -giro), q = queda(c.x, c.z);
      R.toca(q.nome, { ...q, pernas: (est.dor.firme ?? this.v < 1.2) && est.chao !== undefined, forca: 1, soltaEm: est.dor.soltaEm });
    } else this.embalo(est, dt);
    R.avanca(dt, { quer: est.quer, calmo: livre0 && !est.ataque && !est.semGesto && !est.abatido && !est.empurra && this.v < 0.1 && this.gesto.peso < 0.05 });
    this.andando = est.solo && !est.monta && !est.escalada && !(R.pernas > 0 && R.tipo === 'cai') && this.v > (andava ? 0.12 : 0.25);
    if (est.solo && this.solta > 0 && R.modo === 'salta') this.fase = R.espAr ? 0.5 : 0; // cai no pé que ia à frente
    const pulo = !est.solo && !est.agua; // pulando na corrida, o corpo leva a passada para o ar
    this.anda = lerp(this.anda, this.andando || pulo ? suave(0.1, 0.6, this.v) : 0, aprox(dt, 13));
    if (v > 0.05) {
      this.rumo += angulo(Math.atan2(d.x, d.z) - giro - this.rumo) * aprox(dt, 12);
      this.u.set(Math.sin(this.rumo), 0, Math.cos(this.rumo));
    }
    // degrau: o corpo do jogo sobe de uma vez; aqui a bacia sobe devagar e as pernas dobram para acompanhar
    const subiu = this.yAntes === undefined || salto || !est.solo || !this.eraSolo ? 0 : /* a queda do pulo não é degrau */ pos.y - this.yAntes, cabe = 0.6 * d.length() + 0.002;
    this.yAntes = pos.y; this.eraSolo = est.solo;
    this.degrau = clamp((this.degrau - subiu + clamp(subiu, -cabe, cabe)) * Math.exp(-dt * 9), -0.22, 0.22);
    const f = (this.f = ficha(this.v, this.corre, e.pernaToda));
    const curto = 1 - 0.3 * suave(12, 34, this.morro || 0); // em morro forte o passo encurta e fica mais ligeiro
    f.passada *= curto; f.pisa *= curto;
    f.quadril += Math.min(0, rolamento(f.toque, this.pe).y - rolamento(f.toque, PE).y) * 2; // calcanhar mais baixo que o da ficha: o quadril baixa junto

    e.le();
    for (const n of OSSOS) this.clipe[n].copy(e.local[n]);
    this.bacia0 = e.o.Hips.position.clone();
    const pesClipe = this.pes.map((p) => ({ pos: e.P[p.L + 'Foot'].clone(), D: e.D[p.L + 'Foot'].clone(), dedo: e.junta(p.L + 'ToeBase') }));
    // começou a andar: entra no ciclo com um pé embaixo do corpo e o de trás já passando
    if (this.andando && !andava && this.anda < 0.6) { // voltando de um pulo, a passada continua de onde estava
      const meio = f.pisa / f.passada, [a, b] = this.pes.map((p, i) => (p.modo === 'novo' ? pesClipe[i].pos : this.paraCorpo(p.onde)).dot(this.u));
      this.fase = a <= b ? 0.5 + meio : meio;
      const ar = this.pes.findIndex((p) => p.segue && p.modo === 'passo'); // saindo de um tombo com um pé já à frente, é esse que pisa primeiro
      if (ar >= 0 && (ar ? b - a : a - b) > 0.1) this.fase = ar ? 0.45 : 0.95;
    } else if (this.andando) this.fase = (this.fase + d.length() / (f.passada * this.k)) % 1;

    const b = bacia(f, this.fase), t = tronco(f, this.fase);
    if (est.abatido) { t.inclina += 11 * est.abatido; f.passada *= 1 - 0.12 * est.abatido; } // cansado ou com febre: ombros caídos e passo curto
    this.corpo(f, b, t, peso, est.arma);
    if (est.monta) { (est.monta.canoa ? this.emCanoa : this.emMonta).call(this, est, dt); return; }
    this.emp = clamp((this.emp || 0) + (est.empurra ? dt : -dt) / 0.35, 0, 1); const emp = est.empurra || this.empAntes ? U.smootherstep(this.emp, 0, 1) : 0; if (est.empurra) this.empAntes = est.empurra; else if (!this.emp) this.empAntes = null;
    if (emp) this.remada.abaixa(emp);
    if (this.montou) { this.montou = null; this.sai = { t: 0, molhado: est.agua }; for (const p of this.pes) p.modo = 'novo'; }
    this.montou = null;
    if (est.escalada) { this.emEscalada(est, dt); return; }
    if (est.salta) { this.emSalto(est, dt); return; }
    if (this.subiu) { this.subiu = null; this.sai = { t: 0, molhado: !est.solo }; for (const p of this.pes) p.modo = 'novo'; } // largou a corda
    this.plano = null;
    this.gesto.avanca(dt, est.ataque, est.armaNome, this.anda);
    this.gesto.cabo = 0;
    const wg = this.gesto.peso * (1 - (est.nada || 0)) * (est.semGesto ? 0 : 1);
    if (wg > 0) {
      const parado = wg * (1 - this.anda);
      const al = est.ataque?.ponto, mira = est.ataque?.mira; // lugar e direção de verdade que o gesto tem de acertar (sobrevive.js)
      this.gesto.aplica(wg, this.anda, al ? this.paraCorpo(new V(al.x / M, al.z / M, al.y / M)) : null, mira ? new V(...mira).applyAxisAngle(V_Y, -this.giro) : null);
      this.pes.forEach((p, i) => { // o golpe escolhe onde cada pé fica; quem dá o passo até lá é parado()
        const c = pesClipe[i], [x, z, g] = this.gesto.pe(p.L);
        c.pos.lerp(new V(x, e.tornozelo, z), parado); c.D.slerp(gira(0, p.lado * g, 0), parado);
      });
    }
    const wc = est.colhe ? est.colhe.w : 0; if (est.colhe) this.ondeColhe = est.colhe.ponto;
    this.wColhe = clamp(wc, (this.wColhe || 0) - dt / 0.3, (this.wColhe || 0) + dt / 0.22); // saiu andando no meio: o corpo se endireita, sem estalo
    if (this.wColhe > 0) { const w = U.smoothstep(this.wColhe, 0, 1); R.colhe(w, this.paraCorpo(this.ondeColhe.clone()), this.anda, this.pes.map((p, i) => ({ L: p.L, c: pesClipe[i] }))); }
    R.aplica(this.anda, est.arma);
    this.salta = est.agua || est.nada || est.ataque ? (R.modo = null) : R.voo(dt, !est.solo, (est.vz || 0) / M, this.v > 2, this.fase < 0.5 ? 'Right' : 'Left');
    if (this.salta) R.mistura(this.salta.D, (n) => this.salta.w * (n === 'Hips' ? 0.8 : n.startsWith(est.arma === 1 ? 'Left' : 'Right') && est.arma ? 0.6 : 0.95));
    const ct = this.contato;
    if (est.solo && this.quedaV > 2.2 && !est.nada) ct.pouso(this.quedaV);
    this.quedaV = est.solo || est.nada ? 0 : Math.max(0, -(est.vz || 0) / this.METRO);
    if (est.dor && est.dor !== this.dorVista) { this.dorVista = est.dor; ct.pancada(new V(est.dor.x, 0, est.dor.y).applyAxisAngle(V_Y, -this.giro).multiplyScalar(-1), est.dor.forca * (est.dor.cai ? 0.4 : 1)); }
    ct.tronco(dt);
    this.pernas(est, f, pesClipe, dt);
    const sup = est.seco ? -1 : (est.rio || 0) / this.METRO - this.pos.y, fundo = est.solo ? suave(0.5, 0.9, sup) * peso.cima : 0; // sup = quanta água há acima dos pés
    if (fundo > 0) this.nado.vadeia(fundo, sup, this.fase, dt);
    const ap = est.apoio, livre = ap && wg < 0.05 && !est.colhe && est.solo && !est.nada && !fundo;
    ct.mao(dt, est.arma === 1 ? 'Right' : 'Left', livre ? { ponto: this.paraCorpo(ap.ponto), normal: ap.normal.clone().applyAxisAngle(V_Y, -this.giro), id: ap.id } : null);
    if (emp) this.remada.empurra(dt, emp, this.empAntes.maos.map((w) => this.paraCorpo(w.clone().multiplyScalar(1 / M))), this.empAntes.esforco);
    for (const n of CIMA) if (n !== 'RightArm' || !(R.alto && this.wColhe > 0)) this.nota(n, e.limita(n));
    if (est.nada > 0.001) this.nado.mistura(est.nada, dt, sup, this.v, est.pressa);
    e.grava();
  }

  /** Arrancou ou freou de repente: o tronco vai junto com a aceleração. */
  embalo(est, dt) {
    const R = this.reacao, v = this.v, alto = (this.vAlta = Math.max(v, (this.vAlta || 0) - dt * 6)), baixo = (this.vBaixa = Math.min(v, (this.vBaixa ?? v) + dt * 6));
    if (alto > 3.4 && v < 1.9 && !est.ataque && !est.pressa) { this.vAlta = v; R.toca('freia', { pernas: true, espelha: this.fase < 0.5, forca: 0.9 }); }
    else if (est.pressa && baixo < 0.6 && v > 1 && R.nome !== 'arranca') { this.vBaixa = v; R.toca('arranca', { espelha: this.fase < 0.5 }); }
    else if (R.nome === 'freia' && (v > 2.2 || est.pressa)) R.larga();
  }

  /** Passando por cima de um tronco. est.salta (do jogo, em metros): { modo, t (0 a 1), dura, s, s0, perto, longe, topo, chao0, chao1, fim, mao, livre }. */
  emSalto(est, dt) {
    const e = this.e, S = est.salta;
    this.gesto.avanca(dt, null, est.armaNome, 1); this.gesto.cabo = 0;
    if (this.plano?.de !== S.id) {
      const pes = {};
      for (const p of this.pes) { const c = this.paraCorpo(p.modo === 'novo' ? this.paraMundo(e.P[p.L + 'Foot']) : p.onde); pes[p.L] = { s: c.z + S.s, x: c.x, y: c.y + this.pos.y }; }
      let coxa0 = this.pos.y + e.P.LeftUpLeg.y;
      if (S.volta) { const H = S.volta, h = this.quadrilEm; for (const L of ['Left', 'Right']) { const q = this.pendura.pe(L + 'Foot', { ...H, h }).p; pes[L] = { s: H.s0 - q.z, x: q.x, y: q.y }; } coxa0 = S.chao0 + h + e.P.LeftUpLeg.y - e.posBacia.y; } // descendo, a conta toda parte de como ele vai ficar pendurado
      let maoDe = null; // punhos na corda: a mão de baixo vai primeiro para a beirada
      if (S.maoDe) { const H = S.maoDe, h = this.quadrilEm, q = {}; for (const L of ['Left', 'Right']) q[L] = this.pendura.mao(L + 'Hand', { ...H, h }).p; const um = q.Left.y < q.Right.y ? 'Left' : 'Right'; maoDe = Object.fromEntries(['Left', 'Right'].map((L) => [L, { x: q[L].x, y: q[L].y, s: H.s0 - q[L].z, dir: new V(0, 0.12, H.corda(q[L].y) - H.corda(q[L].y + 0.12)).normalize(), t: L === um ? 0.25 : 0.34 }])); }
      this.plano = planeja({ ...S, de: S.id, pes, coxa0, maoDe }, e.tornozelo, e);
      this.plano.saiu = Object.fromEntries(PERNAS.map((n) => [n, this.ultima[n].clone()])); this.faseSai = this.fase; e.dobra = {}; this.emendar(S.corda && this.subiu && this.ultimoSalto); this.subiu = null;
    }
    this.baixa = lerp(this.baixa, 0, aprox(dt, 14)); this.alta = 0; this.degrau = 0;
    e.posBacia.y -= this.baixa; e.anda();
    this.salto.aplica(this.plano, S.t, dt, S.s, this.pos.y);
    this.emendado(dt, 0.3); if (S.corda) this.ultimoSalto = this.retrato();
    for (const n of PERNAS) this.ultima[n].copy(e.local[n]);
    this.guardaPes(); this.solta = 1; this.voa = 0;
    // sai com o primeiro pé já no chão e o outro passando
    const meio = ficha(this.v, this.corre, e.pernaToda), k = meio.pisa / meio.passada, apoio = S.modo === 'anda' ? this.plano.fica : this.plano.passa;
    this.fase = S.t < 0.5 ? this.faseSai : apoio === 'Right' ? 0.5 + k : k;
    e.grava();
  }

  /** Na corda ou no cipó. est.escalada (de escalada.js, em metros): { fase, L, base, topo, chao, s0, k, vai, olha, corda, parede, chegou }. */
  emEscalada(est, dt) {
    const e = this.e, E = est.escalada;
    this.gesto.avanca(dt, null, est.armaNome, 1); this.gesto.cabo = 0;
    this.baixa = lerp(this.baixa, 0, aprox(dt, 14)); this.alta = 0; this.degrau = 0;
    if (!this.subiu) { this.subiu = { planta: E.k < 0.5 ? this.pes.map((p) => (p.modo === 'novo' ? this.paraMundo(e.P[p.L + 'Foot']) : p.onde.clone())) : null }; e.dobra = {}; this.emendar(this.plano && this.ultimoSalto); this.plano = null; }
    if (E.k >= 1) this.subiu.planta = null;
    // entrando, o pé sai de onde estava; voltando ao chão, desce para baixo do corpo
    const planta = {}; this.pes.forEach((p, i) => { const w = this.subiu.planta ? this.subiu.planta[i] : this.paraMundo(e.P[p.L + 'Foot']); if (!this.subiu.planta) w.y = E.chao + e.tornozelo; planta[p.L] = { p: this.paraCorpo(w), D: e.D[p.L + 'Foot'].clone() }; });
    this.pendura.pose(dt, { ...E, y0: this.pos.y, h: this.quadrilEm, planta });
    this.emendado(dt, 0.3);
    for (const n of CIMA) this.nota(n, e.limita(n));
    for (const n of PERNAS) this.ultima[n].copy(e.local[n]);
    this.guardaPes(); this.solta = 1; this.voa = 0;
    this.ultimoSalto = this.retrato();
    e.grava();
  }
  /** Altura do quadril pendurado, acima da raiz. */
  get quadrilEm() { return this.e.pernaToda + this.e.tornozelo - 0.06; }
  /** Da corda para a beirada e da beirada para a corda são duas contas diferentes: a pose passa de uma à outra sem salto. */
  retrato() { const e = this.e, w = this.paraMundo(e.posBacia); return { bacia: w, local: Object.fromEntries(OSSOS.map((n) => [n, e.local[n].clone()])) }; }
  emendar(de) { this.emenda = de ? { ...de, t: 0 } : null; }
  emendado(dt, dura) {
    const S = this.emenda, e = this.e; if (!S) return;
    const k = U.smootherstep((S.t += dt), 0, dura); if (k >= 1) { this.emenda = null; return; }
    e.posBacia.copy(this.paraCorpo(S.bacia).lerp(e.posBacia, k)); for (const n of OSSOS) e.local[n].copy(S.local[n].clone().slerp(e.local[n], k)); e.anda();
  }
  /** Na canoa: entrando, sentado ou saindo. est.monta vem de canoa.js; a pose é de remada.js. */
  emCanoa(est, dt) {
    const e = this.e, m = est.monta, _w = new V(), M = this.METRO;
    this.gesto.avanca(dt, null, est.armaNome, 1); this.gesto.cabo = 0; this.baixa = lerp(this.baixa, 0, aprox(dt, 14)); this.alta = 0; this.degrau = 0;
    if (!this.montou) {
      this.montou = { t: 0, antes: Object.fromEntries(OSSOS.map((n) => [n, e.local[n].clone()])), bacia: e.posBacia.clone(), planta: m.u < 0.5 && !m.de?.nada ? this.pes.map((p) => (p.modo === 'novo' ? this.paraMundo(e.P[p.L + 'Foot']) : p.onde.clone())) : null };
      this.remada.zera(); e.dobra = {};
    }
    const B = this.montou; B.t += dt; if (m.desce) B.planta = null;
    const no = (v) => this.paraCorpo(v.applyMatrix4(m.matriz).multiplyScalar(1 / M)), vira = (d) => d.transformDirection(m.matriz).applyAxisAngle(V_Y, -this.giro);
    const planta = {}; this.pes.forEach((p, i) => { const D = m.de; planta[p.L] = B.planta ? this.paraCorpo(B.planta[i].clone()) : D ? this.paraCorpo(_w.set(D.x, D.y, D.z).clone()).add(new V(p.lado * e.meia * 1.1, e.tornozelo, D.nada ? -0.12 : 0.02)) : no(new V(p.lado * 0.12, 0.2, 0)); });
    this.remada.pose(dt, { ...m, no, vira, volta: (v) => this.paraMundo(v).multiplyScalar(M).applyMatrix4(new THREE.Matrix4().copy(m.matriz).invert()), planta, nada: m.de?.nada, h: (planta.Left.y + planta.Right.y) / 2 - e.tornozelo + e.pernaToda + e.tornozelo - 0.02 });
    const w = B.t < 0.3 && m.u < 0.9 ? U.smootherstep(B.t, 0, 0.3) : 1;
    if (w < 1) { const alvo = e.posBacia.clone(), pisa = LADOS.map((L) => e.P[L + 'Foot'].clone()); for (const n of OSSOS) e.local[n].copy(B.antes[n].clone().slerp(e.local[n], w)); e.posBacia.copy(B.bacia).lerp(alvo, w); e.anda();
      if (B.planta) LADOS.forEach((L, i) => e.perna(L, pisa[i], new V(ladoDoOsso(L) * 0.12, 0, 1).normalize(), e.D[L + 'Foot'].clone(), 0)); }
    for (const n of PERNAS) this.ultima[n].copy(e.local[n]);
    this.guardaPes(); this.solta = 1; this.voa = 0;
    e.grava();
  }

  /** Montado, subindo ou descendo de um bicho. est.monta (de montaria.js, em metros): { u, lado, assento, nuca, v, galope, curva, olha }. */
  emMonta(est, dt) {
    const e = this.e, M = est.monta, no = (w) => this.paraCorpo(w), vira = (d) => d.clone().applyAxisAngle(V_Y, -this.giro);
    this.gesto.avanca(dt, null, est.armaNome, 1); this.gesto.cabo = 0;
    this.baixa = lerp(this.baixa, 0, aprox(dt, 14)); this.alta = 0; this.degrau = 0;
    if (!this.montou) { // de onde o corpo saiu: os pés ficam onde estavam
      this.montou = { t: 0, antes: Object.fromEntries(OSSOS.map((n) => [n, e.local[n].clone()])), bacia: e.posBacia.clone(), planta: M.u < 0.5 ? this.pes.map((p) => (p.modo === 'novo' ? this.paraMundo(e.P[p.L + 'Foot']) : p.onde.clone())) : null, aponta: M.u < 0.5 ? LADOS.map((L) => { const d = e.P[L + 'ToeBase'].clone().sub(e.P[L + 'Foot']); return U.clamp(Math.atan2(d.x, d.z) * 180 / Math.PI, -30, 30); }) : null };
      this.montado.zera(); e.dobra = {};
    }
    const B = this.montou; B.t += dt;
    if (M.desce && !B.desce) { B.desce = true; B.planta = null; }
    // descendo (ou jogo salvo no lombo): os pés vão para o chão ao lado, na altura dele
    const planta = {}; this.pes.forEach((p, i) => { const w = B.planta ? B.planta[i] : this.paraMundo(new V(no(M.assento.p).x + M.lado * M.longe + p.lado * e.meia * 1.1, 0, 0.02)); if (!B.planta) w.y = this.altura(est, w) + e.tornozelo; planta[p.L] = no(w); });
    this.montado.z0 = no(M.assento.p).z;
    const nuca = {}; for (const L of LADOS) nuca[L] = { p: no(M.nuca[L].p), n: vira(M.nuca[L].n) };
    const chao = (planta.Left.y + planta.Right.y) / 2 - e.tornozelo;
    this.montado.pose(dt, { ...M, base: this.pos.y, aponta: B.planta && B.aponta, assento: { p: no(M.assento.p), frente: vira(M.assento.frente), cima: vira(M.assento.cima) }, nuca, planta, h: chao + this.k * PERNA_REF * 0.985 + e.tornozelo * 0 + (e.pernaToda + e.tornozelo - this.k * PERNA_REF) });
    const w = B.planta && B.t < 0.22 ? U.smootherstep(B.t, 0, 0.22) : 1;
    if (w < 1) { const alvo = e.posBacia.clone(), pisa = LADOS.map((L) => e.P[L + 'Foot'].clone()); for (const n of OSSOS) e.local[n].copy(B.antes[n].clone().slerp(e.local[n], w)); e.posBacia.copy(B.bacia).lerp(alvo, w); e.anda();
      if (B.planta && M.u < 0.5) LADOS.forEach((L, i) => { const pe = e.D[L + 'Foot'].clone(), dedo = e.D[L + 'ToeBase'].clone(); e.perna(L, pisa[i], new V(ladoDoOsso(L) * 0.12, 0, 1).normalize(), pe, 0); e.poe(L + 'ToeBase', dedo); }); } // os pés não saem do lugar na emenda
    for (const n of PERNAS) this.ultima[n].copy(e.local[n]);
    this.guardaPes(); this.solta = 1; this.voa = 0;
    e.grava();
  }

  /** Última conta: a mão esquerda vai para onde o cabo ficou de verdade. ponto e dir no espaço do corpo. */
  seguraCabo(ponto, dir) {
    const e = this.e, g = this.gesto, w = g.cabo, nomes = ['LeftArm', 'LeftForeArm', 'LeftHand'];
    e.le();
    const antes = nomes.map((n) => e.local[n].clone());
    e.agarra('Left', ponto.clone().addScaledVector(dir, g.pega('k', 1)), dir, g.arma === 'machado' || g.arma === 'picareta' ? null : _polo, null, g.arma === 'lanca' ? -1 : 1);
    nomes.forEach((n, i) => { e.local[n].copy(antes[i].slerp(e.local[n], w)); e.anda([n]); e.limita(n); e.o[n].quaternion.copy(e.local[n]); });
  }

  /** Trocou de arma: os braços saem de onde estavam e chegam à pose nova em um quarto de segundo. Roda por último. */
  amacia(dt, arma, livre = false, golpe = false, deArco = null) {
    // saiu do lombo: o corpo vai daquela pose para a de agora em vez de saltar; em chão firme as pernas já estão no lugar
    if (this.sai) {
      const S = this.sai, e = this.e, k = 1 - U.smootherstep((S.t += dt), 0, S.molhado ? 0.45 : 0.3);
      if (k > 0 && this.ultimaMonta) { for (const n of OSSOS) if (S.molhado || (!PERNAS.includes(n) && n !== 'Hips')) e.o[n].quaternion.slerp(this.ultimaMonta[n], k); } else this.sai = null;
    }
    if (this.montou || this.subiu) { this.ultimaMonta ||= {}; for (const n of OSSOS) (this.ultimaMonta[n] ||= new Q()).copy(this.e.o[n].quaternion); }
    const f = (this.finais ||= BRACOS.map((n) => this.e.o[n].quaternion.clone()));
    if (deArco) BRACOS.forEach((n, i) => { if (deArco[n]) f[i].copy(deArco[n]); }); // largou o arco no meio da mira: os braços saem de onde a mira os tinha posto
    // guarda quanto o braço de antes difere do de agora e apaga essa diferença; misturar com a pose de antes, parada, trocava de lado quando as duas passavam por opostas
    const desvio = () => f.map((q, i) => { const d = q.clone().multiply(_qa.copy(this.e.o[BRACOS[i]].quaternion).invert()); return d.w < 0 ? d.set(-d.x, -d.y, -d.z, -d.w) : d; });
    if (this.eraLivre && !livre) { this.troca = 1; this.deTroca = desvio(); } // acabou um gesto de mãos livres: os braços voltam à guarda da arma, sem estalo
    this.eraLivre = livre;
    if (arma !== this.armaFinal) { this.troca = this.armaFinal === undefined ? 0 : 1; this.armaFinal = arma; this.deTroca = desvio(); }
    const erguido = !arma && !!this.reacao.alto && this.wColhe > 0; // colhendo no alto o braço já sai de onde estava; misturá-lo com o de antes, quase oposto, o viraria do avesso
    if (this.eraErguido && !erguido) { this.troca = 1; this.deTroca = desvio(); }
    this.eraErguido = erguido;
    if (this.troca > 0) {
      this.troca = Math.max(0, this.troca - dt / 0.28);
      BRACOS.forEach((n, i) => this.e.o[n].quaternion.premultiply(_qa.identity().slerp(this.deTroca[i], U.smootherstep(this.troca, 0, 1) * (erguido && n.startsWith('Right') ? 1 - U.smoothstep(this.wColhe, 0.05, 0.45) : 1))));
    }
    // rede de segurança: gesto cortado no meio (andar, levar mordida, trocar de arma) pode cair em duas poses opostas. Nenhuma junta do braço gira mais do que um golpe de verdade gira
    const max = (golpe && !livre ? 46 : 32) * G * Math.max(0.25, Math.min(dt, 0.05) * 60);
    BRACOS.forEach((n, i) => { const q = this.e.o[n].quaternion, d = f[i].angleTo(q); if (d > max) q.copy(_qa.copy(f[i]).slerp(q, max / d)); f[i].copy(q); });
  }

  /** Devolve aos ossos a pose do clipe. O mixer só escreve o que mudou desde o quadro anterior; sem isto ele deixaria a nossa pose lá. */
  devolve() {
    if (!this.bacia0) return;
    for (const n of OSSOS) this.e.o[n].quaternion.copy(this.clipe[n]);
    this.e.o.Hips.position.copy(this.bacia0);
  }
  nota(n, passa) { if (passa > (this.passou[n] || 0)) this.passou[n] = passa; }
  paraCorpo(w) { return w.clone().sub(this.pos).applyAxisAngle(V_Y, -this.giro); }
  paraMundo(c) { return c.clone().applyAxisAngle(V_Y, this.giro).add(this.pos); }

  corpo(f, b, t, peso, arma) {
    const e = this.e, D = {}, wb = this.anda * peso.baixo, wc = this.anda * peso.cima;
    // bacia
    D.Hips = gira(b.bascula, b.giro, b.queda);
    const centro = new V(b.x, b.y, 0).multiplyScalar(this.k).sub(e.desvioQuadril().applyQuaternion(D.Hips));
    e.posBacia.lerp(centro, wb);
    e.posBacia.y += this.degrau;
    // coluna: reparte entre as três vértebras a diferença entre bacia e ombros, que giram em sentidos opostos
    const S = gira(t.inclina, t.giro, t.lado);
    D.Spine = D.Hips.clone().slerp(S, 0.34); D.Spine1 = D.Hips.clone().slerp(S, 0.67); D.Spine2 = S;
    // cabeça quase parada: não acompanha a inclinação nem o giro dos ombros
    D.Head = gira(t.inclina * 0.1, t.giro * 0.2, 0);
    D.Neck = S.clone().slerp(D.Head, 0.55);
    for (const L of LADOS) {
      const l = ladoDoOsso(L), a = l > 0 ? t.esq : t.dir, armado = l === arma ? 1 : 0, am = armado ? 0.72 : 1;
      D[L + 'Shoulder'] = S.clone().multiply(gira(0, -l * a.clavicula, 0));
      const ombro = f.braco[0] + (a.ombro - f.braco[0]) * am, cot = f.cotovelo[0] * (armado ? 0.68 : 1) + 7 * armado + (a.cotovelo - f.cotovelo[0]) * am; // com arma o braço vai mais estendido, lâmina longe do rosto
      D[L + 'Arm'] = S.clone().multiply(gira(-ombro)).multiply(gira(0, 0, l * (a.abre + 3 * armado))).multiply(gira(0, -l * a.dentro * (armado ? 0.4 : 1)));
      D[L + 'ForeArm'] = D[L + 'Arm'].clone().multiply(gira(-cot));
      D[L + 'Hand'] = D[L + 'ForeArm'].clone().multiply(gira(-a.desvio * am + 10 * armado * this.corre, 0, -l * a.punho * am));
    }
    const base = {};
    for (const n of ['Hips', ...CIMA]) {
      base[n] = D[n].clone().multiply(e.N[n]);
      const local = (PAI[n] ? base[PAI[n]] : e.pQ).clone().invert().multiply(base[n]);
      e.local[n].slerp(local, n === 'Hips' ? wb : wc);
    }
    e.anda();
  }

  /** Chão debaixo do pé que assenta em w virado para 'giro': altura no tornozelo e subida em graus. Quina de degrau não vira ladeira. */
  assento(est, w, giro) {
    const k = this.k, g = giro, em = (s) => this.altura(est, new V(w.x + Math.sin(g) * s, 0, w.z + Math.cos(g) * s));
    const a = this.pe.calcanhar * k, b = this.pe.bola * k, tras = em(-a), frente = em(b), meio = em(0), sobe = Math.atan2(frente - tras, a + b) / G;
    if (Math.abs(sobe) > 42 || Math.abs(meio - (tras + ((frente - tras) * a) / (a + b))) > 0.03) return { y: Math.max(tras, meio, frente), rampa: 0 };
    return { y: tras + ((frente - tras) * a) / (a + b), rampa: sobe };
  }
  /** Deslocamento do tornozelo ao rolar o pé 'graus' num chão com a subida 'rampa'. */
  rola(graus, giro, lado, rampa) {
    const q = rolamento(graus, this.pe), c = Math.cos(rampa * G), n = Math.sin(rampa * G), s = (q.s * c - q.y * n) * this.k, y = (q.s * n + q.y * c) * this.k, g = giro + lado * PARA_FORA;
    return new V(Math.sin(g) * s, y, Math.cos(g) * s);
  }

  /** Altura do chão num ponto do mundo (metros). */
  altura(est, w) {
    const y = est.chao ? est.chao(w.x * this.METRO, w.z * this.METRO, est.z) / this.METRO : this.pos.y;
    return Math.abs(y - this.pos.y) < 40 ? y : this.pos.y; // dentro da parede da caverna não há chão nenhum (-Infinito)
  }

  pernas(est, f, clipe, dt) {
    const e = this.e, k = this.k, pes = this.pes, c0 = { meia: e.meia / k, l1: e.coxa / k, l2: e.canela / k, pe: this.pe };
    const alvo = [];
    pes.forEach((p, i) => {
      const c = clipe[i], frenteClipe = new V(0, 0, 1).applyQuaternion(c.D), giroClipe = this.giro + Math.atan2(frenteClipe.x, frenteClipe.z);
      if (p.modo === 'novo') { // nasceu, caiu ou mudou de lugar: assenta onde o clipe manda
        p.ancora.copy(this.paraMundo(c.pos)); const piso = this.assento(est, p.ancora, giroClipe); p.ancora.y = piso.y;
        p.onde.copy(p.ancora).setY(p.ancora.y + this.pe.alto * k);
        p.giro = giroClipe - p.lado * PARA_FORA; p.inclina = 0; p.rampa = piso.rampa; p.dedo = 0; p.modo = 'solo'; p.cor.set(0, 0, 0);
      }
      if (!est.solo) { p.noChao = false; p.voo = 1; p.erguido = 0; alvo[i] = null; return; } // no ar e na água a perna é do clipe
      if (this.solta > 0) this.pousa(p);
      const segue = this.reacao.pernas > 0 && this.reacao.tipo === 'cai';
      if (!segue && p.segue) this.soltaPe(p);
      const r = segue ? this.segue(est, p, i, dt) : this.andando ? this.marcha(est, p, perna(f, this.fase, { ...c0, lado: p.lado }), f, dt) : this.parado(est, p, c, giroClipe, pes[1 - i], dt);
      if (!segue) this.semSalto(p, r, dt); else p.cruY = undefined;
      // saindo de uma pose agachada (pegar, levantar) a marcha pede a ponta do pé já dobrada: os dedos chegam lá em alguns quadros
      const max = lerp(900, 4000, this.corre) * dt; if (p.dedoAntes !== undefined) r.dedo = p.dedo = clamp(r.dedo, p.dedoAntes - max, p.dedoAntes + max); p.dedoAntes = r.dedo;
      p.onde.copy(r.pos);
      alvo[i] = r;
    });
    if (!est.solo) { this.emVoo(est, dt); this.noSolo = 0; return; }
    this.solta = 0;
    // bacia desce o que faltar para os dois pés alcançarem o chão
    const alcance = e.pernaToda * lerp(0.9945, 0.985, this.corre);
    let falta = 0;
    pes.forEach((p, i) => {
      const a = this.paraCorpo(alvo[i].pos), h = e.P[p.L + 'UpLeg'], dx = a.x - h.x, dz = a.z - h.z, plano = Math.min(alcance * 0.98, Math.hypot(dx, dz));
      falta = Math.max(falta, h.y - (a.y + Math.sqrt(alcance * alcance - plano * plano)) - (p.noChao || p.solto ? 0 : 0.05 * (p.voo || 0)));
    });
    // morro forte: anda mais agachado, com os joelhos prontos para a subida ou a descida
    this.morro = lerp(this.morro || 0, this.anda * Math.max(...pes.map((p) => Math.abs(p.rampa))), aprox(dt, 6));
    falta = clamp(Math.max(falta, 0.075 * suave(14, 36, this.morro)), 0, 0.32);
    this.baixa = lerp(this.baixa, falta, aprox(dt, falta > this.baixa ? (this.gesto.peso > 0 ? 90 : 28) : 9));
    // agachado: a bacia não desce além do que o joelho dobra
    const minimo = Math.sqrt(e.coxa ** 2 + e.canela ** 2 + 2 * e.coxa * e.canela * Math.cos((LIMITES.Leg.x[1] - 9) * G));
    let sobra = 0;
    pes.forEach((p, i) => {
      const a = this.paraCorpo(alvo[i].ergue ? alvo[i].ergue(p.erguido || 0).pos : alvo[i].pos), h = e.P[p.L + 'UpLeg'], plano = Math.hypot(a.x - h.x, a.z - h.z);
      if (plano < minimo) sobra = Math.max(sobra, a.y + Math.sqrt(minimo * minimo - plano * plano) - (h.y - this.baixa));
    });
    this.alta = lerp(this.alta, clamp(sobra, 0, 0.25), aprox(dt, 28));
    e.posBacia.y += this.alta - this.baixa;
    e.anda();
    const q = new Q(), frenteBacia = new V(0, 0, 1).applyQuaternion(e.D.Hips).setY(0).normalize();
    pes.forEach((p, i) => {
      const a = alvo[i], ponta = angulo(a.giro - this.giro) + p.lado * PARA_FORA, D = gira(-a.inclina, ponta / G, 0); // ponta do pé; o joelho aponta entre ela e a bacia
      const frente = new V(Math.sin(ponta), 0, Math.cos(ponta)).lerp(frenteBacia, 0.5).normalize();
      const onde = this.paraCorpo(a.pos);
      if (this.gesto.peso > 0) { const h = e.P[p.L + 'UpLeg']; frente.y += 2 * this.gesto.peso * suave(0.6, 0.95, (onde.z - h.z) / onde.distanceTo(h)); } // sentado, a perna vai deitada para a frente: o joelho aponta para cima
      if (!p.noChao) this.folga(onde, e.P[p.L + 'UpLeg'], Math.min(1, 3 * (p.voo || 0)));
      e.perna(p.L, onde, frente, D, a.dedo);
      // tornozelo no fim do curso com o pé no chão: quem cede é o calcanhar, que sobe rodando na junta dos dedos
      if (a.ergue) {
        const poe = (graus) => {
          const b = a.ergue(graus);
          e.perna(p.L, this.paraCorpo(b.pos), frente, gira(-b.inclina, (a.giro - this.giro + p.lado * PARA_FORA) / G, 0), b.dedo);
          return LIMITES.Foot.x[0] + 5 - angulos(e.junta(p.L + 'Foot', q), p.lado).x;
        };
        let quer = Math.max(0, poe(0));
        if (quer > 0.1) quer += Math.max(0, poe(quer));
        const max = dt * (this.gesto.peso > 0 ? 600 : 260);
        p.erguido = clamp(quer, (p.erguido || 0) - max, (p.erguido || 0) + max);
        if (p.erguido > 0.05 || quer > 0.05) poe(p.erguido);
        p.onde.copy(a.ergue(p.erguido).pos);
      } else p.erguido = 0;
      for (const n of ['UpLeg', 'Leg', 'Foot', 'ToeBase']) this.nota(p.L + n, e.limita(p.L + n));
    });
    // barranco a pique e pedra alta: o chão foge do pé mais depressa do que uma perna se mexe. A junta gira até 28 graus por quadro de 1/60 s e o resto vem nos seguintes
    const max = 28 * G * 60 * Math.min(dt, 0.05);
    if (this.noSolo > 0.25) for (const n of PERNAS) { const d = this.ultima[n].angleTo(e.local[n]); if (d > max) { e.local[n].copy(_qa.copy(this.ultima[n]).slerp(e.local[n], max / d)); } }
    e.anda(); this.noSolo = (this.noSolo || 0) + dt; // no pouso as pernas dobram mesmo de uma vez
    for (const n of PERNAS) this.ultima[n].copy(e.local[n]);
  }

  /** No ar e na água: da última pose no chão até a do clipe, em 0,24 s, dentro dos limites. */
  emVoo(est, dt) {
    const e = this.e;
    this.voa = this.solta ? this.voa + dt : 0;
    this.solta = Math.min(1, (this.solta || 0) + dt / 0.24);
    this.baixa = lerp(this.baixa, 0, aprox(dt, 14));
    e.posBacia.y -= this.baixa;
    const t = U.smootherstep(this.solta, 0, 1) * (est.agua ? 1 : 1 - 0.5 * this.anda * (1 - suave(0.2, 0.42, this.voa)));
    if (this.salta) { const s = U.smootherstep(Math.min(1, this.solta * 1.5), 0, 1); for (const n of PERNAS) { e.local[n].copy(this.ultima[n]).slerp(e.paraLocal(n, this.salta.D[n]), s); e.anda([n]); } }
    else for (const n of PERNAS) e.local[n].copy(this.ultima[n]).slerp(this.clipe[n], t);
    e.anda();
    if (!est.agua) for (const p of this.pes) { // perto do chão o pé não atravessa (na água não vale: o chão do jogo ali não é o fundo do rio): a perna dobra
      const z = new V(0, 0, 1).applyQuaternion(e.D[p.L + 'Foot']), pos = this.paraMundo(e.P[p.L + 'Foot']), y = pos.y;
      p.dedo = -angulos(e.junta(p.L + 'ToeBase', new Q()), p.lado).x; p.quina = false; p.u = 1;
      const cai = Math.max(0, -(est.vz || 0) / this.METRO); // caindo, o joelho já espera o chão um pouco dobrado: perna esticada não amortece
      if (cai > 1) pos.y += PRONTO * (1 - suave(0.02, 0.13, Math.max(0, pos.y - e.tornozelo - this.altura(est, pos)) / cai));
      this.livra(est, p, pos, Math.asin(clamp(z.y, -1, 1)) / G, 0);
      if (pos.y > y + 0.001) e.perna(p.L, this.paraCorpo(pos), new V(0, 0, 1).applyQuaternion(e.D.Hips).setY(0).normalize(), e.D[p.L + 'Foot'].clone(), p.dedo);
    }
    for (const n of PERNAS) this.nota(n, e.limita(n));
    this.guardaPes();
  }
  /** Guarda onde cada pé está, para o pouso partir daqui. */
  guardaPes() {
    const e = this.e;
    for (const p of this.pes) {
      // rumo do pé tirado também do peito dele: com a ponta para baixo (nadando), a sola sozinha apontaria para trás
      const z = new V(0, 0, 1).applyQuaternion(e.D[p.L + 'Foot']), h = new V(0, 1, 0).applyQuaternion(e.D[p.L + 'Foot']).multiplyScalar(Math.max(0, -z.y)).add(z).setY(0).normalize();
      p.onde.copy(this.paraMundo(e.P[p.L + 'Foot']));
      p.giro = this.giro + Math.atan2(h.x, h.z) - p.lado * PARA_FORA;
      p.inclina = Math.atan2(z.y, z.dot(h)) / G; p.dedo = clamp(-angulos(e.junta(p.L + 'ToeBase', new Q()), p.lado).x, -20, 60); p.dedoAntes = p.cruY = undefined;
    }
  }
  /** Tocou o chão: o pé sai de onde estava no ar e vai para o lugar dele. */
  pousa(p) {
    p.ancora.copy(p.onde).sub(this.rola(p.inclina, p.giro, p.lado, 0)); // o ponto da sola que, rolado como o pé está, dá na posição de agora
    p.modo = this.andando ? 'solo' : 'ar'; p.solto = this.andando ? 1 : 0; p.sobra = true; p.parado = true; p.rampa = 0; p.erguido = 0; p.quina = false;
  }

  /**
   * Em pedra e raiz o chão embaixo do pé pula de altura e de inclinação de um quadro para o outro. O alvo continua o certo;
   * o pé é que chega nele em uns 0,15 s: o que saltou vira uma sobra que se apaga.
   */
  semSalto(p, r, dt) {
    if (p.cruY === undefined) Object.assign(p, { cruY: r.pos.y, cruI: r.inclina, vY: 0, vI: 0, restoY: 0, restoI: 0 });
    const passou = (d, v, folga) => d - clamp(d, Math.min(0, v) - folga, Math.max(0, v) + folga); // só o que passa do que o pé já vinha andando
    const y = passou(r.pos.y - p.cruY, p.vY, 0.03 * this.k), i = passou(r.inclina - p.cruI, p.vI, 11), apaga = 1 - aprox(dt, 16);
    p.restoY *= apaga; p.restoI *= apaga;
    if (Math.abs(y) < 0.6) { p.restoY -= y; p.cruY += y; }
    p.restoI -= i; p.cruI += i;
    p.vY = r.pos.y - p.cruY; p.vI = r.inclina - p.cruI; p.cruY = r.pos.y; p.cruI = r.inclina;
    if (Math.abs(p.restoY) < 0.001 && Math.abs(p.restoI) < 0.2) return;
    const Y = p.restoY, I = p.restoI, ergue = r.ergue;
    r.pos.y += Y; r.inclina += I;
    if (ergue) r.ergue = (g) => { const b = ergue(g); b.pos.y += Y; b.inclina += I; return b; };
  }

  marcha(est, p, r, f, dt) {
    const k = this.k, giroPe = this.giro;
    // o ponto da ficha, no mundo: s segue a direção do passo; o rolamento segue a ponta do pé
    const doPlano = (s) => this.paraMundo(this.u.clone().multiplyScalar(s * k).add(new V(p.lado * f.largura * k, 0, 0)));
    const cru = doPlano(r.s).setY(this.pos.y + r.y * k); // o ponto da ficha em chão plano
    const assenta = () => { const c = this.assento(est, p.ancora, p.giro + p.lado * PARA_FORA); p.ancora.y = c.y; p.rampa = c.rampa; };
    if (r.apoio) {
      const ideal = doPlano(r.chao);
      if (p.modo === 'ar') { // tocou: prende o pé aqui
        p.ancora.copy(ideal).add(p.cor); assenta();
        p.modo = 'solo'; p.solto = 0;
      }
      if (p.modo === 'passo') { p.modo = 'solo'; p.ancora.copy(p.onde); assenta(); }
      const erro = p.ancora.clone().sub(ideal).setY(0);
      // virou o corpo ou freou de repente: o pé ficou longe demais, então ele se levanta e volta para baixo do corpo
      if (!p.solto && (erro.length() > 0.17 * k || Math.abs(angulo(p.giro - giroPe)) > 0.75)) p.solto = 1;
      let sobe = 0;
      if (p.solto) {
        if (p.solto === 1) { p.solto = 2; p.salto = p.sobra ? 0.015 : 0.07; // chegando do ar o pé já vem de cima
          p.t = 0; p.de.copy(p.ancora); p.giroDe = p.giro; }
        p.t = Math.min(1, p.t + dt / (p.sobra ? 0.24 : 0.17));
        const q = U.smootherstep(p.t, 0, 1), y = this.assento(est, ideal, giroPe + p.lado * PARA_FORA);
        p.ancora.lerpVectors(p.de, ideal.setY(y.y), q); p.rampa = lerp(p.rampa, y.rampa, q);
        p.giro = giroPe - clamp(angulo(giroPe - p.giroDe) * (1 - q), -0.75, 0.75);
        sobe = p.salto * k * Math.sin(Math.PI * p.t);
        if (p.t >= 1) p.solto = 0;
      }
      p.inclina = lerp(p.inclina, r.pe, p.sobra ? aprox(dt, 13) : 1);
      const dedo = Math.max(0, -p.inclina);
      p.dedo = p.sobra ? lerp(p.dedo, dedo, aprox(dt, 13)) : dedo;
      p.sobra = p.sobra && (p.solto > 0 || Math.abs(p.inclina - r.pe) > 0.5 || Math.abs(p.dedo - dedo) > 1);
      p.corIncl = p.inclina - r.pe; p.giroSai = p.giro; p.noChao = !p.solto; p.voo = p.solto ? 1 : 0;
      const pos = p.ancora.clone().add(this.rola(p.inclina, p.giro, p.lado, p.rampa)); pos.y += sobe;
      if (p.solto) { p.quina = false; p.u = 1; this.livra(est, p, pos, p.inclina + p.rampa, 0); }
      p.cor.copy(pos).sub(cru);
      return { pos, giro: p.giro, inclina: p.inclina + p.rampa, dedo: p.dedo, ergue: this.ergue(p, sobe) };
    }
    // no ar: caminho da perna puxada pelo quadril + o que faltava corrigir na saída, que se apaga até o toque
    if (p.modo !== 'ar') {
      if (p.modo === 'passo' || this.arranca(p) || p.erguido > 0.05) { p.cor.copy(p.onde).sub(cru); p.corIncl = p.inclina - (p.erguido || 0) - r.pe; p.giroSai = p.giro; p.dedo += p.erguido || 0; }
      p.modo = 'ar'; p.escada = undefined; p.u0 = r.u; p.quina = false; p.cor0 = p.cor.clone(); p.incl0 = p.corIncl || 0; p.dedo0 = p.dedo; p.rampaDe = p.rampa; p.y0 = this.pos.y + p.cor.y;
    }
    const x = clamp((r.u - p.u0) / Math.max(0.15, 0.85 - p.u0), 0, 1), some = 1 - U.smootherstep(x, 0, 1);
    // chão onde o pé vai pisar, para subir e descer degrau sem tropeçar
    const falta = (1 - r.u) * (1 - f.apoio) * f.passada * k, pisa = doPlano(f.pisa).add(this.u.clone().applyAxisAngle(V_Y, this.giro).multiplyScalar(falta));
    const solo1 = this.assento(est, pisa, giroPe + p.lado * PARA_FORA), sobeOuDesce = solo1.y - p.y0;
    // subindo, o pé se levanta logo; descendo, só abaixa depois de passar da quina
    const desde = clamp((r.u - p.u0) / Math.max(0.1, 1 - p.u0), 0, 1);
    const chega = sobeOuDesce > 0.06 ? U.smootherstep(desde, 0, 0.55) : sobeOuDesce < -0.06 ? U.smootherstep(desde, 0.45, 1) : U.smootherstep(desde, 0.1, 0.9), torce = this.rola(r.pe, giroPe, p.lado, solo1.rampa).sub(this.rola(r.pe, giroPe, p.lado, 0));
    p.cor.set(p.cor0.x * some, lerp(p.y0, solo1.y, chega) - this.pos.y, p.cor0.z * some);
    if (desde === 0 || p.escada === undefined) p.escada = this.temQuina(est, p.ancora, pisa);
    const plano = r.y * k + p.cor.y, pos = cru.add(p.cor).addScaledVector(torce, chega);
    if (!p.escada) { // ladeira: o pé acompanha o chão que passa embaixo dele, em vez de esperar a quina de um degrau
      const solo = this.altura(est, pos), alto = Math.max(0, solo - this.pos.y);
      if (desde === 0) p.solo0 = p.y0 - solo;
      // descendo, o chão atrás do corpo está mais alto: a perna recolhe menos, senão o calcanhar bateria no quadril
      const sobra = r.y * k - this.pe.alto * k;
      pos.y += solo + p.solo0 * some + r.y * k - Math.max(0, Math.min(alto, sobra)) * 0.7 * Math.sin(Math.PI * desde) - (this.pos.y + plano);
    }
    p.rampa = lerp(p.rampaDe, Math.min(solo1.rampa, 25), chega); // no ar o tornozelo não sobe mais que isso; no chão quem cede é o calcanhar
    p.cor.y = 0;
    p.giro = giroPe + clamp(angulo(p.giroSai - giroPe) * some, -0.75, 0.75);
    p.inclina = r.pe + p.incl0 * some; p.sobra = false; p.noChao = false;
    p.dedo = r.dedo + (p.dedo0 - r.dedo) * (1 - U.smootherstep(r.u, 0, 0.45));
    p.voo = Math.sin(Math.PI * r.u);
    const incl = p.inclina + p.rampa; p.u = r.u;
    const resta = ((1 - r.u) * (1 - f.apoio) * f.passada) / Math.max(0.3, f.v); // segundos até tocar
    this.livra(est, p, pos, incl, k * Math.min(0.024 * suave(0, 0.1, r.u - Math.min(p.u0, 0.8)), 0.8 * f.desce * resta));
    return { pos, giro: p.giro, inclina: incl, dedo: p.dedo };
  }
  /** Passo de um trecho gravado (reacao.js): no chão o pé fica preso onde tocou; no ar vai com o trecho. */
  segue(est, p, i, dt) {
    const R = this.reacao, k = this.k, q = R.pe(p.L), z = new V(0, 0, 1).applyQuaternion(q.D), desce = p.segue === R.id && p.assenta > 0, noChao = R.P.toca[i] && !desce && !(p.segue !== R.id && p.modo !== 'solo');
    const incl = Math.asin(clamp(z.y, -1, 1)) / G, giro = this.giro + clamp(Math.atan2(z.x, z.z), -0.55, 0.55) - p.lado * PARA_FORA, cru = this.paraMundo(q.p);
    if (p.assenta > 0) p.assenta -= dt;
    if (p.segue !== R.id) { p.segue = R.id; p.assenta = p.modo === 'solo' ? 0 : 0.15; // pego com o pé no ar: ele primeiro desce
      p.cor.set(0, 0, 0); p.giroCor = 0; if (p.modo !== 'solo') { p.modo = 'passo'; p.de.copy(p.onde); Object.assign(p, { inclDe: p.inclina, dedoDe: p.dedo, rampaDe: p.rampa }); } p.desceu = false; p.inclCor = p.inclina - incl; p.erguido = 0; p.parado = false; }
    p.inclCor *= Math.exp(-dt * 12);
    if (noChao) {
      if (p.modo !== 'solo') { const c = this.assento(est, p.onde, p.giro + p.lado * PARA_FORA); p.ancora.copy(p.onde).sub(this.rola(p.inclina - (p.erguido || 0), p.giro, p.lado, 0).setY(0)).setY(c.y); p.rampa = c.rampa; p.modo = 'solo'; }
      p.noChao = true; p.voo = 0; p.inclina = lerp(p.inclina, Math.min(8, incl), aprox(dt, 16)); p.dedo = Math.max(0, -p.inclina);
      return { pos: p.ancora.clone().add(this.rola(p.inclina, p.giro, p.lado, p.rampa)), giro: p.giro, inclina: p.inclina + p.rampa, dedo: p.dedo, ergue: this.ergue(p, 0) };
    }
    if (p.assenta > 0) { // desce reto, sem correr atrás do trecho
      const q = 1 - p.assenta / 0.15, c = this.assento(est, p.de, p.giro + p.lado * PARA_FORA), s = p.de.clone().setY(c.y).add(this.rola(0, p.giro, p.lado, c.rampa)), pos = p.de.clone().lerp(s, U.smootherstep(q, 0, 1));
      p.inclina = lerp(p.inclDe, 0, q); p.dedo = lerp(p.dedoDe, 0, q); p.rampa = lerp(p.rampaDe, c.rampa, q); p.noChao = false; p.voo = 1 - q; p.u = 1; p.cor.set(0, 0, 0); p.desceu = true;
      return { pos, giro: p.giro, inclina: p.inclina + p.rampa, dedo: p.dedo };
    }
    if (p.modo === 'solo' || p.desceu) { p.desceu = false; p.modo = 'passo'; p.cor.copy(p.onde).sub(cru); p.cor.y = 0; p.giroCor = angulo(p.giro - giro); p.inclCor = p.inclina - (p.erguido || 0) - incl; p.dedo += p.erguido || 0; p.tv = 0; p.erguido = 0; p.quina = false; }
    p.tv = (p.tv || 0) + dt;
    const s = 1 - U.smootherstep(p.tv, 0, 0.24), pos = cru.addScaledVector(p.cor, s), solo = this.altura(est, pos);
    pos.y += solo - this.pos.y; // em ladeira o passo desce ou sobe com o chão
    p.giro = giro + p.giroCor * s; p.inclina = incl + p.inclCor; p.dedo = lerp(p.dedo, q.dedo, aprox(dt, 18)); p.noChao = false; p.voo = 1; p.u = 1; p.rampa = lerp(p.rampa, clamp(this.assento(est, pos, p.giro + p.lado * PARA_FORA).rampa, -25, 25), aprox(dt, 16));
    this.livra(est, p, pos, p.inclina, 0.028 * k * Math.min(1, p.tv / 0.06, R.P.falta[i] / 0.07)); // a folga é medida em relação à ladeira, com o pé paralelo a ela
    const r = { pos, giro: p.giro, inclina: p.inclina + p.rampa, dedo: p.dedo };
    if (R.P.falta[i] < 0.13) { // chegando: o calcanhar que a ladeira vai pedir já sobe antes do toque
      const { inclina, dedo } = p, base = this.rola(inclina, p.giro, p.lado, p.rampa);
      r.ergue = (graus) => ({ pos: pos.clone().sub(base).add(this.rola(inclina - graus, p.giro, p.lado, p.rampa)), inclina: inclina - graus + p.rampa, dedo: dedo + graus });
    }
    return r;
  }
  /** Acabou o trecho: o pé volta para quem manda nele, de onde estiver. */
  soltaPe(p) {
    p.segue = 0; p.parado = true; p.quina = false; p.sobra = false; p.solto = 0; p.assenta = 0;
    if (p.modo === 'passo') Object.assign(p, { t: 0, giroDe: p.giro, inclDe: p.inclina - (p.erguido || 0), dedoDe: p.dedo + (p.erguido || 0), rampaDe: p.rampa, dura: 0.2, erguido: 0 }), p.de.copy(p.onde);
  }
  /** Há quina (degrau, tábua, borda) entre os dois pontos? Subida contínua, mesmo forte, não é quina. */
  temQuina(est, a, b) {
    const L = Math.hypot(b.x - a.x, b.z - a.z) || 1, f = 0.2 / L; // com folga para o comprimento do pé
    a = { x: a.x - (b.x - a.x) * f, z: a.z - (b.z - a.z) * f }; b = { x: b.x + (b.x - a.x) * f, z: b.z + (b.z - a.z) * f };
    const n = Math.min(50, Math.ceil((L + 0.4) / 0.06)), passo = (L + 0.4) / n;
    let antes = this.altura(est, a);
    for (let i = 1; i <= n; i++) {
      const y = this.altura(est, { x: lerp(a.x, b.x, i / n), z: lerp(a.z, b.z, i / n) });
      if (Math.abs(y - antes) > 1.3 * passo + 0.02) return true;
      antes = y;
    }
    return false;
  }
  /** Devolve a função que sobe o calcanhar mais 'graus' sem tirar os dedos do lugar. */
  ergue(p, sobe) {
    return (graus) => {
      const a = p.inclina - graus;
      const pos = p.ancora.clone().add(this.rola(a, p.giro, p.lado, p.rampa)); pos.y += sobe;
      return { pos, inclina: a + p.rampa, dedo: p.sobra ? Math.max(0, p.dedo + graus) : Math.max(0, -a) };
    };
  }
  /** Perna no ar nunca estica de tranco: perto do comprimento todo, o alcance vai acabando aos poucos. */
  folga(onde, quadril, quanto) {
    const L = this.e.pernaToda, a = 0.955 * L, b = 0.99 * L, d = onde.distanceTo(quadril);
    if (d <= a) return;
    onde.sub(quadril).multiplyScalar(lerp(1, (a + (b - a) * (1 - Math.exp(-(d - a) / (b - a)))) / d, quanto)).add(quadril);
  }
  /** Não deixa a sola entrar no chão no meio do caminho: sobe o pé até sobrar 'quer' entre a sola e o chão. */
  livra(est, p, pos, incl, quer) {
    const { calcanhar, bola, alto, junta } = this.pe, g = incl * G, td = g + p.dedo * G, ty = bola * Math.sin(g) - (alto - junta) * Math.cos(g);
    const fundo = Math.min(-calcanhar * Math.sin(g) - alto * Math.cos(g), ty - junta * Math.cos(td) + Math.min(0, 0.07 * Math.sin(td))) * this.k;
    const k = this.k, solo = this.altura(est, pos);
    // quina de degrau à frente da ponta do pé: ele já vem subindo; perto do toque isso para de valer
    let alto1 = 0;
    const vale = 1 - suave(0.45, 0.75, p.u);
    if (vale > 0) {
      const a = p.giro + p.lado * PARA_FORA, x = Math.sin(a), z = Math.cos(a), sobe = Math.tan(clamp(p.rampa, -42, 42) * G);
      const em = (s) => this.altura(est, { x: pos.x + x * s * k, z: pos.z + z * s * k }) - solo - s * sobe * k;
      if (Math.max(em(0.2), em(0.4)) > 0.06) for (let s = 0.04; s < 0.42; s += 0.03) alto1 = Math.max(alto1, em(s) * (1 - suave(0.14, 0.42, s)));
    }
    const falta = Math.max(0, quer + alto1 * vale - (pos.y + fundo - solo));
    if (alto1 > 0) p.quina = true;
    // passando por uma quina, sobe em curva; em chão contínuo, sobe exatamente o que falta
    p.alca = p.quina ? lerp(p.alca || 0, falta, 0.4) * (1 - suave(0.85, 1, p.u)) : falta;
    pos.y += p.alca;
  }
  /** Saindo do repouso o pé pode estar em qualquer ponto; no meio da marcha, a sobra já está em p.cor. */
  arranca(p) { return p.parado === true && !(p.parado = false); }

  parado(est, p, c, giroClipe, outro, dt) {
    p.parado = true;
    // calcanhar alto com os dedos no chão (agachado): o pé fica plantado pelos dedos, inclinado como no clipe
    const cai = Math.asin(clamp(new V(0, 0, 1).applyQuaternion(c.D).y, -1, 1)) / G, sobra0 = c.pos.y - this.e.tornozelo, alto = Math.min(0, cai) * suave(8, 25, -cai) * suave(0.01, 0.06, sobra0);
    const alvo = this.paraMundo(c.pos).sub(this.rola(alto, giroClipe, 0, 0).setY(0)), erguido = alto < -8 ? 0 : sobra0;
    if (p.modo === 'ar') { p.modo = 'passo'; p.t = 0; p.de.copy(p.onde); p.giroDe = p.giro; p.quina = false; p.inclDe = p.inclina - (p.erguido || 0); p.dedoDe = p.dedo + (p.erguido || 0); p.erguido = 0; p.rampaDe = p.rampa; p.dura = 0.2; }
    if (p.modo === 'solo') {
      p.inclina = lerp(p.inclina, alto, aprox(dt, 14)); p.dedo = Math.max(0, -p.inclina);
      const longe = Math.hypot(alvo.x - p.ancora.x, alvo.z - p.ancora.z), torto = Math.abs(angulo(giroClipe - p.giro - p.lado * PARA_FORA));
      // corpo virou muito depressa: o pé gira no lugar até caber no quadril
      const sobra = angulo(giroClipe - p.lado * PARA_FORA - p.giro), cabe = this.gesto.peso > 0 ? 1.1 : 0.6;
      if (Math.abs(sobra) > cabe) p.giro += sobra - Math.sign(sobra) * cabe;
      if ((longe > 0.05 || torto > 0.3 || erguido > 0.05) && outro.modo !== 'passo') {
        p.modo = 'passo'; p.t = 0; p.de.copy(p.onde); p.giroDe = p.giro; p.quina = false; p.inclDe = p.inclina - (p.erguido || 0); p.dedoDe = p.dedo + (p.erguido || 0); p.erguido = 0; p.rampaDe = p.rampa; p.dura = 0.24;
      } else {
        p.noChao = true; p.voo = 0;
        return { pos: p.ancora.clone().add(this.rola(p.inclina, p.giro, p.lado, p.rampa)), giro: p.giro, inclina: p.inclina + p.rampa, dedo: p.dedo, ergue: this.ergue(p, 0) };
      }
    }
    // um passo curto até o lugar
    p.noChao = false;
    p.t = Math.min(1, p.t + dt / p.dura);
    const s = U.smootherstep(p.t, 0, 1), c1 = this.assento(est, alvo, giroClipe);
    const destino = alvo.clone().setY(c1.y).add(this.rola(alto, giroClipe, 0, c1.rampa)); destino.y += Math.max(0, erguido);
    p.rampa = lerp(p.rampaDe, c1.rampa, s);
    const pos = p.de.clone().lerp(destino, s);
    pos.y += (0.03 + 0.1 * Math.min(0.5, p.de.distanceTo(destino))) * Math.sin(Math.PI * s);
    const reto = giroClipe - p.lado * PARA_FORA; p.giro = reto - clamp(angulo(reto - p.giroDe) * (1 - s), -0.6, 0.6);
    p.inclina = lerp(p.inclDe, alto, s) - 14 * Math.sin(Math.PI * s); p.dedo = lerp(p.dedoDe, Math.max(0, -alto), s); p.voo = Math.sin(Math.PI * s); p.u = p.t;
    this.livra(est, p, pos, p.inclina + p.rampa, 0.02 * this.k * Math.sin(Math.PI * p.t));
    const inclina = p.inclina, dedo = p.dedo, base = this.rola(inclina, p.giro, p.lado, p.rampa);
    const ergue = (graus) => ({ pos: pos.clone().sub(base).add(this.rola(inclina - graus, p.giro, p.lado, p.rampa)), inclina: inclina - graus + p.rampa, dedo: dedo + graus });
    if (p.t >= 1 && erguido < 0.05) { p.modo = 'solo'; p.ancora.copy(alvo).setY(c1.y); p.inclina = alto; }
    return { pos, giro: p.giro, inclina: p.inclina + p.rampa, dedo: p.dedo, ergue };
  }
}
const V_Y = new V(0, 1, 0), _qa = new Q(), _polo = new V(0.55, -0.45, -0.7).normalize();
