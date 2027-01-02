import * as THREE from 'three';
import { SPECIES } from './dinos.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { afinaMaterial } from './real.js';
import { recorta } from './vista.js';
import { pelagem, preparo, envolve } from './pelagem.js';
import { pele } from './pele.js';

// Bichos da caverna. Usam a mesma IA dos outros animais (avisar → rodear → bote → recuar),
// presos ao salão da caverna. A sucuri usa o corpo comum (rigs.js); aranha e morcego têm modelo
// próprio (tools/bichos/faz.py) e o movimento deles está aqui.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const giro = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _d = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Vector3();

// corpo com ossos sem rotação própria (tools/bichos/faz.py): +X é a frente e +Y é cima em todos eles
class Boneco {
  constructor(scene, gltf, pelo) {
    this.scene = scene;
    this.root = SkeletonUtils.clone(gltf.scene);
    this.root.updateMatrixWorld(true);
    this.b = {};
    const peles = [];
    this.root.traverse((o) => {
      if (o.isBone) { this.b[o.name] = o; o.userData.p0 = o.getWorldPosition(new THREE.Vector3()); }
      if (o.isSkinnedMesh) peles.push(o);
    });
    for (const o of peles) {
      if (!o.material.userData.afinado) recorta(afinaMaterial(o.material));
      o.castShadow = o.receiveShadow = o.userData.move = true;
      envolve(o, 1);
      if (pelo && o.material.name === pelo.malha) pelagem(o, 1, X, pelo);
      if (o.material.name === 'asa') { o.castShadow = false; pele(o, { ...preparo(o, 1, X), len: 1 }, { tam: 13, forca: 0.45, rugas: 0.35, luz: 'membrana' }); }
      else if (o.material.name !== 'olho') pele(o, { ...preparo(o, 1, X), len: 1 }, { tam: 5, forca: 0.4, rugas: 0.4 });
    }
    this.group = new THREE.Group();
    this.group.rotation.order = 'YZX';
    this.group.add(this.root);
    scene.add(this.group);
  }
  dispose() {
    this.scene.remove(this.group);
    this.root.traverse((o) => { if (o.userData.pelo) { o.geometry.dispose(); o.material.dispose(); } });
  }
  gira(nome, eixo, ang) { const o = this.b[nome]; if (o) o.quaternion.multiply(_q.setFromAxisAngle(eixo, ang)); }
  zera() { for (const n in this.b) this.b[n].quaternion.identity(); }
  // ponto do modelo -> coordenadas do jogo
  ponto(x, y, z) { const p = _v.set(x, y, z).applyMatrix4(this.group.matrixWorld); return [p.x, p.z, p.y]; }
}

// base de um trecho de pata: direção do osso, normal do plano da pata e o terceiro eixo
const base = (dir, n, q) => q.setFromRotationMatrix(_m.makeBasis(dir, n, _c.crossVectors(dir, n)));

// ---------- aranha-caranguejeira gigante ----------
// Cada pé fica plantado no chão até o corpo se afastar demais; aí dá um passo. As oito patas andam
// em dois grupos alternados, como na aranha de verdade. O joelho sai da conta de triângulo.
class SpiderBody extends Boneco {
  constructor(scene, gltf, d) {
    super(scene, gltf, { malha: 'aranha', seco: true, compr: 2.6, fio: 0.34, cai: 0.6, camadas: 0.9 });
    this.patas = [];
    for (const lado of ['Esq', 'Dir']) for (let i = 0; i < 5; i++) {
      const o = [0, 1, 2].map((k) => this.b[`P${i}_${lado}_${k}`]), p = o.map((x) => x.userData.p0);
      const s = lado === 'Esq' ? -1 : 1, palpo = i === 0;
      const r = [10, 8, 4.2, -0.2, -4.2][i];
      const casa = this.pontaDe(gltf, `P${i}_${lado}`, r, s);
      const f = new THREE.Vector3(casa.x - p[0].x, 0, casa.z - p[0].z).normalize(), n = new THREE.Vector3(-f.z, 0, f.x);
      const pts = [...p, casa];
      this.patas.push({
        o, palpo, i, casa, raiz: p[0], L: [0, 1, 2].map((k) => pts[k].distanceTo(pts[k + 1])), grupo: (i + (s > 0 ? 1 : 0)) % 2,
        q0: [0, 1, 2].map((k) => base(_d.subVectors(pts[k + 1], pts[k]).normalize().clone(), n, new THREE.Quaternion()).invert()),
        pe: new THREE.Vector3(NaN, 0, 0), de: new THREE.Vector3(), para: new THREE.Vector3(), t: 1,
      });
    }
    this.pitch = 0;
  }
  // o pé não tem osso: a posição dele é a do desenho (alcance e ângulo de faz.py)
  pontaDe(_g, nome, x, s) {
    const i = +nome[1], a = ([24, 38, 72, 108, 146][i] * Math.PI) / 180, alc = [17.5, 33, 30, 29, 35][i], p = this.b[nome + '_0'].userData.p0;
    return new THREE.Vector3(p.x + Math.cos(a) * alc, 0.7, p.z + Math.sin(a) * alc * s);
  }
  // leva a pata até o pé (ponto no espaço do modelo)
  estende(l, pe) {
    const f = _d.set(pe.x - l.raiz.x, 0, pe.z - l.raiz.z), u = f.length() || 0.01, w = pe.y - l.raiz.y;
    f.divideScalar(u);
    const n = _n.set(-f.z, 0, f.x), [a, b, c] = l.L;
    let inc = 0.42, tx, ty, D;
    for (let k = 0; k < 6; k++, inc += 0.2) { tx = u - Math.sin(inc) * c; ty = w + Math.cos(inc) * c; D = Math.hypot(tx, ty); if (D < (a + b) * 0.99) break; }
    D = clamp(D, Math.abs(a - b) + 0.5, (a + b) * 0.995);
    const ang0 = Math.atan2(ty, tx) + Math.acos(clamp((a * a + D * D - b * b) / (2 * a * D), -1, 1));
    const jx = Math.cos(ang0) * a, jy = Math.sin(ang0) * a, ang1 = Math.atan2(ty - jy, tx - jx), ang2 = Math.atan2(w - ty, u - tx);
    const fx = f.x, fz = f.z;
    let pai = null;
    [ang0, ang1, ang2].forEach((g, k) => {
      const dir = new THREE.Vector3(fx * Math.cos(g), Math.sin(g), fz * Math.cos(g));
      const Q = base(dir, n, new THREE.Quaternion()).multiply(l.q0[k]);
      l.o[k].quaternion.copy(pai ? _q2.copy(pai).invert().multiply(Q) : Q);
      pai = Q;
    });
  }
  update(d, world, visible, dt) {
    this.group.visible = visible;
    if (!visible) return;
    const k = d.scale, v = d.speed, g = this.group;
    const morto = d.dead ? Math.min(1, d.deadT * 1.8) : 0, ameaca = d.state === 'roar' ? 1 : 0, bote = d.jz > 0 ? 1 : 0;
    this.pitch += (ameaca * 0.42 + (bote ? clamp((d.vz || 0) / 1400, -0.35, 0.35) : 0) - this.pitch) * (1 - Math.exp(-dt * 7));
    const balanca = Math.sin(d.t * 1.6 + d.id) * 0.5;
    const alt = (-5.5 * (d.crouch || 0) * (1 - ameaca) + ameaca * 3 + balanca) * k;
    g.position.set(d.x, d.z + (d.jz || 0) + lerp(alt, 24 * k, morto), d.y);
    g.rotation.set(Math.PI * morto, -d.a, this.pitch * (1 - morto));
    g.scale.setScalar(k);
    g.updateMatrixWorld(true);
    this.zera();
    _m.copy(g.matrixWorld).invert();
    const inv = this.inv || (this.inv = new THREE.Matrix4());
    inv.copy(_m);
    const fx = Math.cos(d.a), fy = Math.sin(d.a), dur = clamp((20 * k) / (v + 60), 0.05, 0.18), lim = (5 + Math.min(9, v * 0.05)) * k;
    const ocupado = [0, 0];
    for (const l of this.patas) if (l.t < 1) ocupado[l.grupo]++;
    for (const l of this.patas) {
      const pe = l.local || (l.local = new THREE.Vector3());
      if (morto > 0) { // morta: vira de costas e as patas se fecham
        _c.set(l.raiz.x * 0.9 + (l.casa.x - l.raiz.x) * 0.22, -2, l.raiz.z * 0.9 + (l.casa.z - l.raiz.z) * 0.22);
        pe.lerp(_c, 1 - Math.exp(-dt * 5));
        this.estende(l, pe);
        continue;
      }
      if (l.palpo) { // palpos tateiam o chão à frente
        const s = Math.sign(l.casa.z);
        pe.set(l.casa.x + Math.sin(d.t * 5 + s) * 1.2, 1.5 + Math.max(0, Math.sin(d.t * 6 + s * 1.6)) * 3 + ameaca * 9, l.casa.z);
        this.estende(l, pe);
        continue;
      }
      if (bote) { // no pulo as patas vão para a frente e para fora
        pe.set(l.casa.x + 7, 5, l.casa.z * 0.95);
        l.pe.set(NaN, 0, 0);
        this.estende(l, pe);
        continue;
      }
      // onde o pé gostaria de estar: embaixo do corpo, adiantado pela velocidade
      const cx = l.casa.x * k, cz = l.casa.z * k, lead = v * dur * 0.9 + lim * 0.55 * Math.min(1, v / 20);
      const hx = d.x + fx * (cx + lead) - fy * cz, hz = d.y + fy * (cx + lead) + fx * cz;
      const longe = Math.hypot(hx - l.pe.x, hz - l.pe.z);
      if (!(longe < 90 * k)) { l.pe.set(hx, this.chao(world, hx, hz, d), hz); l.t = 1; } else if (l.t >= 1 && longe > lim && !ocupado[1 - l.grupo]) {
        l.de.copy(l.pe);
        l.para.set(hx, this.chao(world, hx, hz, d), hz);
        l.t = 0;
        ocupado[l.grupo]++;
      }
      if (l.t < 1) {
        l.t = Math.min(1, l.t + dt / dur);
        l.pe.lerpVectors(l.de, l.para, l.t);
        l.pe.y += Math.sin(Math.PI * l.t) * 6 * k;
      }
      pe.copy(l.pe).applyMatrix4(inv);
      pe.y += 0.7;
      if (ameaca && l.i < 3) { // ameaça: ergue as patas da frente, como a caranguejeira faz
        const e = l.i === 1 ? 1 : 0.45, treme = Math.sin(d.t * 22 + l.i) * 0.8;
        _c.set(l.raiz.x + 19, l.raiz.y + 21 + treme, l.raiz.z * 2.4);
        pe.lerp(_c, e * Math.min(1, this.pitch * 2.4));
      }
      this.estende(l, pe);
    }
    this.gira('Abdome', Z, 0.10 * Math.sin(d.t * 1.6 + d.id) * 0.4 - this.pitch * 0.5);
    this.gira('Abdome', Y, Math.sin(d.t * (2 + v * 0.05)) * 0.05 * Math.min(1, v / 20));
    const abre = Math.max(d.jaw || 0, ameaca);
    for (const [n, s] of [['Quel_Esq', -1], ['Quel_Dir', 1]]) { this.gira(n, Z, abre * 0.55 + Math.sin(d.t * 2.3 + s) * 0.03); this.gira(n, Y, -s * abre * 0.25); }
    d.pelvis = this.ponto(-18, 17, 0);
    d.chest = this.ponto(3, 15, 0);
    d.mouth = this.ponto(18, 12, 0);
    d.bodyR = 15 * k;
  }
  chao(world, x, y, d) { const h = world.floorAt(x, y, d.z); return isFinite(h) && Math.abs(h - d.z) < 40 ? h : d.z; }
}

// ---------- morcego ----------
// Descansa pendurado no teto, de asas fechadas; acordado, voa em volta e dá rasantes.
class BatBody extends Boneco {
  constructor(scene, gltf, d) {
    super(scene, gltf, { malha: 'morcego', seco: true, compr: 1.4, fio: 0.24, cai: 0.9, camadas: 0.8 });
    this.alt = 160;
    this.fecha = 0;
    this.rola = 0;
    this.sobe = 0;
    this.fase = d.id * 1.7;
    this.prevA = d.a;
  }
  teto(d, world) {
    if (!world.cave) return 210;
    if (this.tx === undefined || Math.hypot(d.x - this.tx, d.y - this.ty) > 30) {
      this.tx = d.x; this.ty = d.y;
      this.th = world.cave.rayFree(new THREE.Vector3(d.x, d.z + 60, d.y), new THREE.Vector3(0, 1, 0), 900) + 78;
      if (this.th > 700) this.th = 260;
    }
    return this.th;
  }
  // f = 0 aberta, 1 fechada junto ao corpo; ombro e mao = batida
  asa(lado, f, ombro, mao) {
    const s = lado === 'Esq' ? 1 : -1, n = (x) => `${x}_${lado}`;
    this.gira(n('Umero'), X, s * ombro);
    this.gira(n('Umero'), Y, s * 0.95 * f);
    this.gira(n('Antebraco'), Y, -s * 1.85 * f);
    this.gira(n('Antebraco'), X, s * mao * 0.35);
    for (const [dd, a, c] of [['D3', 2.23, -2.75], ['D4', 1.67, -2.3], ['D5', 1.09, -0.9]]) {
      this.gira(n(dd + 'a'), Y, s * a * f);
      this.gira(n(dd + 'a'), X, s * mao * 0.45);
      this.gira(n(dd + 'b'), Y, s * c * f);
      this.gira(n(dd + 'b'), X, s * (mao * 0.5 - 0.12));
    }
  }
  update(d, world, visible, dt) {
    this.group.visible = visible;
    if (!visible) return;
    const g = this.group, k = d.scale, morto = d.dead ? 1 : 0, dorme = d.state === 'rest' && !morto ? 1 : 0;
    const teto = dorme || this.fecha > 0.02 ? this.teto(d, world) : 0;
    const alvo = morto ? 5 * k : d.state === 'charge' || d.state === 'leap' ? 58 : dorme ? teto - 15 * k : 150 + Math.sin(d.t * 1.3 + d.id) * 30;
    const antes = this.alt;
    this.alt += (alvo - this.alt) * (1 - Math.exp(-dt * (morto ? 5 : dorme ? 2 : 3)));
    const chegou = dorme && Math.abs(alvo - this.alt) < 12 ? 1 : 0;
    this.fecha += ((morto ? 0.75 : chegou) - this.fecha) * (1 - Math.exp(-dt * 5));
    const f = this.fecha;
    const vira = giro(this.prevA, d.a) / Math.max(dt, 1e-3);
    this.prevA = d.a;
    this.rola += (clamp(vira * 0.35, -0.9, 0.9) - this.rola) * (1 - Math.exp(-dt * 6));
    this.sobe += (clamp((this.alt - antes) / Math.max(dt, 1e-3) / 260, -0.7, 0.7) - this.sobe) * (1 - Math.exp(-dt * 6));
    // bate mais rápido subindo ou perseguindo; a descida da asa é mais forte que a subida
    this.fase += dt * (30 + 14 * Math.max(0, this.sobe) + 8 * Math.min(1, d.speed / 300));
    const b = Math.sin(this.fase), forca = (1 - f) * (1 - morto);
    g.position.set(d.x, d.z + this.alt - b * 2.2 * k * forca, d.y);
    g.rotation.set(lerp(this.rola, 0, f) + (morto ? 2.6 : 0), -d.a, lerp(this.sobe + 0.12, morto ? 0 : -Math.PI / 2, f));
    g.scale.setScalar(k);
    this.zera();
    const respira = Math.sin(d.t * 2.2 + d.id) * 0.03 * f;
    for (const lado of ['Esq', 'Dir']) this.asa(lado, clamp(f + forca * 0.24 * Math.max(0, Math.cos(this.fase)), 0, 1), forca * (0.18 + b * 0.78) - f * (0.62 + respira), forca * Math.sin(this.fase - 0.95) * 0.75);
    this.gira('Cabeca', Z, 0.25 * forca + f * 0.35);
    this.gira('Cabeca', Y, Math.sin(d.t * 1.1 + d.id) * 0.35 * (0.3 + f));
    g.updateMatrixWorld(true);
    d.pelvis = this.ponto(-6, 0, 0);
    d.chest = this.ponto(2, 0, 0);
    d.mouth = this.ponto(15, 1, 0);
    d.bodyR = 12 * k;
  }
}

// espécies da caverna
const OLHO_COBRA = [[-0.032, 0.158, 0.464, 1], [0.013, 0.16, 0.466, -1]];
Object.assign(SPECIES, {
  cobra: {
    nome: 'Sucuri', biped: false, rig: 'cobra', serpent: true, cave: true, length: 300,
    walk: 45, run: 170, aggressive: true, habitat: 'caverna', bite: 14, ring: 200, turn: 2.2, hp: 70, carne: 5,
    bodyW: 14, bodyH: 14, escamas: { tam: 0.72, forca: 0.5, estica: 1.6, vinco: 0.42 }, pele: { tam: 3, forca: 0.18, rugas: 0.15 },
    olhos: { raio: 0.0062, fundo: 0.6, cor: '#6b4d1e', fenda: true, em: OLHO_COBRA },
  },
  aranha: {
    nome: 'Aranha-caranguejeira', biped: false, cave: true, rig: 'aranha', makeBody: (scene, rig, d) => new SpiderBody(scene, rig, d),
    walk: 60, run: 280, aggressive: true, habitat: 'caverna', bite: 8, ring: 150, leap: true, crouch: true, turn: 5, hp: 30, carne: 1,
    bodyW: 12, bodyH: 10,
  },
  morcego: {
    nome: 'Morcego', ele: true, biped: false, cave: true, rig: 'morcego', makeBody: (scene, rig, d) => new BatBody(scene, rig, d),
    walk: 160, run: 360, aggressive: true, habitat: 'caverna', bite: 4, ring: 170, turn: 4, hp: 10, carne: 0,
    bodyW: 8, bodyH: 8,
  },
});

// povoa o salão: cobras no chão, aranhas pelos cantos, morcegos voando
export function populateCave(dinos, cave) {
  const h = cave.hall, out = [];
  const put = (kind, n, rMin, rMax) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = h.r * (rMin + Math.random() * (rMax - rMin));
      const d = dinos.spawn(kind, h.x + Math.cos(a) * r, h.y + Math.sin(a) * r);
      d.z = h.floor;
      d.home = [h.x, h.y];
      out.push(d);
    }
  };
  put('cobra', 2, 0.2, 0.55);
  put('aranha', 4, 0.3, 0.65);
  put('morcego', 6, 0.1, 0.5);
  return out;
}
