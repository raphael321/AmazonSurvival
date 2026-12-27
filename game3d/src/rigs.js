import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { loadGlb } from './assets.js';
import { afinaMaterial } from './real.js';
import { recorta } from './vista.js';
import { pelagem, escamas, preparo, envolve } from './pelagem.js';
import { pele, globo } from './pele.js';
import { tocaAgua } from './toque-agua.js';

// Animais com esqueleto (auto-rig da Tripo): o modelo vem com ossos e, às vezes, com
// animações prontas (ex.: "preset:quadruped:walk"). Onde há animação, ela toca no ritmo da
// velocidade do bicho; onde não há, os ossos são movidos por código (passo, cauda, pescoço).
// Por cima de tudo, uma camada procedural: olhar, rugir, pastar, deitar, inclinar no terreno.

export const RIG_FILES = {
  amazon: 'assets/bicho-amazonssauro.glb', onca: 'assets/bicho-onca.glb', cobra: 'assets/bicho-sucuri.glb',
  oxalaia: 'assets/bicho-oxalaia.glb', pycno: 'assets/bicho-pycnonemosaurus.glb',
  aranha: 'assets/bicho-aranha.glb', morcego: 'assets/bicho-morcego.glb',
};

export async function loadRigs(base = '') {
  const out = {};
  await Promise.all(Object.entries(RIG_FILES).map(async ([kind, f]) => {
    try { out[kind] = await loadGlb(base, f); } catch (e) { console.warn('rig não carregou', f, e); }
  }));
  return out;
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const _inv = new THREE.Matrix4();
const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _m = new THREE.Matrix4();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

export class RigBody {
  constructor(scene, gltf, sp) {
    this.scene = scene;
    this.root = SkeletonUtils.clone(gltf.scene);
    this.root.updateMatrixWorld(true);
    this.root.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      if (!o.material.userData.afinado) recorta(afinaMaterial(o.material));
      if (sp.tinta) o.material.color.setRGB(...sp.tinta); // acerta o tom sem refazer a textura
      o.castShadow = true;
      o.userData.move = true; // velocidade para o antisserrilhado temporal (movimento.js)
      o.receiveShadow = true;
    });
    const peles = [];
    this.root.traverse((o) => { if (o.isSkinnedMesh) peles.push(o); });
    // ossos por nome (a Tripo usa "tripo::Spine_0", "tripo::0_Left_Limb_1"...)
    this.bones = {};
    // (o carregador do three tira os ':' dos nomes: "tripo::Spine_0" chega como "tripoSpine_0")
    this.root.traverse((o) => { if (o.isBone) this.bones[o.name.replace(/^tripo:*/, '')] = o; });
    for (const b of Object.values(this.bones)) b.userData.rest = b.quaternion.clone();
    // medidas na pose de descanso: comprimento, altura, para que lado a cabeça olha
    const box = new THREE.Box3().setFromObject(this.root, true);
    const size = box.getSize(new THREE.Vector3());
    const wp = (n) => (this.bones[n] ? this.bones[n].getWorldPosition(new THREE.Vector3()) : null);
    const head = wp('Head_2') || wp('Head_0'), tail = wp('Tail_2') || wp('Tail_0');
    const alongX = size.x >= size.z;
    // ângulo que leva a cabeça do modelo para +X
    const hd = head && tail ? new THREE.Vector3().subVectors(head, tail) : new THREE.Vector3(alongX ? 1 : 0, 0, alongX ? 0 : 1);
    this.yawFix = Math.atan2(hd.z, hd.x); // rotação em Y que alinha a cabeça com +X
    this.len = Math.max(size.x, size.z);
    this.height = size.y;
    this.baseY = box.min.y;
    this.meiaLarg = Math.min(size.x, size.z) / 2;
    this.scale = sp.length / this.len;
    // eixos do modelo (no espaço da raiz): frente, cima, lado
    this.fwd = new THREE.Vector3(Math.cos(this.yawFix), 0, Math.sin(this.yawFix));
    this.side = new THREE.Vector3().crossVectors(this.fwd, Y).normalize(); // aponta para a direita
    // pele: pelo em camadas ou escamas, conforme a espécie
    for (const o of peles) {
      envolve(o);
      if (o.material.name === 'olho') continue;
      if (sp.pelo) pelagem(o, this.scale, this.fwd, { len: this.len, ...sp.pelo });
      if (sp.escamas) escamas(o, this.scale, this.fwd, sp.escamas);
      if (sp.pele) pele(o, { ...preparo(o, this.scale, this.fwd), len: this.len }, sp.pele);
    }
    // olhos de verdade, onde a escultura só tem o olho pintado
    for (const [x, y, z, lado] of sp.olhos?.em || []) {
      const fora = this.side.clone().multiplyScalar(lado).addScaledVector(this.fwd, 0.45), r = sp.olhos.raio * this.len;
      globo(this.bones.Head_2 || this.bones.Head_1 || this.bones.Head_0, new THREE.Vector3(x, y, z).multiplyScalar(this.len).addScaledVector(fora, -r * (sp.olhos.fundo ?? 0.45)), fora, r, sp.olhos);
    }
    // cada osso: eixo do "lado" e do "cima" no espaço local do osso (para girar no plano certo)
    const rootInv = new THREE.Matrix4().copy(this.root.matrixWorld).invert();
    for (const b of Object.values(this.bones)) {
      // eixo no espaço do próprio osso (a rotação extra é multiplicada à direita da pose de descanso)
      const wq = new THREE.Quaternion().setFromRotationMatrix(_m.multiplyMatrices(rootInv, b.matrixWorld));
      const inv = wq.clone().invert();
      b.userData.sideAxis = this.side.clone().applyQuaternion(inv).normalize();
      b.userData.upAxis = Y.clone().applyQuaternion(inv).normalize();
      b.userData.pos = b.getWorldPosition(new THREE.Vector3()).applyMatrix4(rootInv);
    }
    // pernas: cadeia Limb_0..3 por lado; frente/trás pela posição ao longo do corpo
    this.legs = [];
    for (const pre of ['0', '1']) for (const s of ['Left', 'Right']) {
      const chain = [0, 1, 2, 3].map((k) => this.bones[`${pre}_${s}_Limb_${k}`]).filter(Boolean);
      if (!chain.length) continue;
      const along = chain[0].userData.pos.dot(this.fwd);
      this.legs.push({ chain, along, left: s === 'Left' });
    }
    const mid = this.legs.reduce((a, l) => a + l.along, 0) / Math.max(1, this.legs.length);
    for (const l of this.legs) {
      l.front = this.legs.length > 2 ? l.along > mid : false;
      l.off = (l.front ? 0.25 : 0) + (l.left ? 0 : 0.5);
    }
    // perna: altura do quadril ao pé e quanto o pé nasce à frente do quadril (unidades do modelo)
    for (const l of this.legs) {
      const q = l.chain[0].userData.pos, pe = l.chain[l.chain.length - 1].userData.pos;
      l.alt = Math.max(0.01, q.y - pe.y);
      l.avanco = pe.dot(this.fwd) - q.dot(this.fwd);
    }
    this.altPerna = this.legs.reduce((a, l) => a + l.alt, 0) / Math.max(1, this.legs.length);
    this.bipede = this.legs.length === 2 && this.legs.every((l) => l.chain.length === 4);
    this.arms = ['Arm_Left_0', 'Arm_Right_0'].map((n) => this.bones[n]).filter(Boolean);
    this.fase = Math.random();
    this.galope = 0;
    this.alca = 0; // quanto a passada pronta precisa do corpo mais alto
    this.costas = ['Spine_0', 'Spine_1', 'Spine_2', 'Spine_3'].map((n) => this.bones[n]).filter(Boolean);
    this.tail = ['Tail_0', 'Tail_1', 'Tail_2'].map((n) => this.bones[n]).filter(Boolean);
    this.neck = ['Head_0', 'Head_1', 'Head_2'].map((n) => this.bones[n]).filter(Boolean);
    // serpente: a coluna inteira (da cabeça para a cauda) ondula
    if (sp.serpent) {
      this.spine = Object.entries(this.bones).filter(([n]) => n !== 'Root' && !n.startsWith('Head')).map(([, b]) => b);
      this.spine.sort((a, b) => b.userData.pos.dot(this.fwd) - a.userData.pos.dot(this.fwd));
      this.crawl = 0;
    }
    // animações prontas
    this.mixer = gltf.animations.length ? new THREE.AnimationMixer(this.root) : null;
    this.walk = null;
    if (this.mixer) {
      const clip = gltf.animations.find((c) => /walk/i.test(c.name)) || gltf.animations[0];
      this.walk = this.mixer.clipAction(clip);
      this.walk.play();
      this.walk.setEffectiveWeight(0);
      this.clipLen = clip.duration;
    }
    this.sola = this.legs.length > 2 ? (gltf.userData.sola ||= this.medeSola(peles)) : null;
    this.group = new THREE.Group();
    this.group.rotation.order = 'YZX';
    // gira o modelo para a cabeça ficar em +X e a base no chão
    this.root.rotation.y = this.yawFix;
    this.root.position.y = -this.baseY;
    this.group.add(this.root);
    scene.add(this.group);
    this.pitch = 0;
    this.prevA = null;
    this.look = 0;
    this.turn = 0;
  }

  dispose() {
    this.scene.remove(this.group);
    this.root.traverse((o) => { if (o.userData.pelo) { o.geometry.dispose(); o.material.dispose(); } });
  }

  rot(b, axis, ang) {
    if (!b || !ang) return;
    b.quaternion.multiply(_q.setFromAxisAngle(b.userData[axis], ang));
  }
  // Altura da sola de cada pata, parada ('pe') e ao longo da passada pronta (uma vez por modelo). A
  // escultura nem sempre tem as quatro patas na mesma altura, e a animação veio com
  // as patas abaixo do chão, cada uma num tanto: 'corpo' é quanto subir o corpo inteiro e 'sobe' o
  // que falta para cada pata ficar plantada no apoio e sair do chão na volta.
  medeSola(peles) {
    const N = 32, v = new THREE.Vector3(), rm = new THREE.Matrix4().copy(this.root.matrixWorld).invert(), solas = this.legs.map(() => []);
    for (const o of peles) {
      const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight;
      const ids = this.legs.map((l) => o.skeleton.bones.indexOf(l.chain[l.chain.length - 1]));
      for (let i = 0; i < si.count; i++) for (let c = 0; c < 4; c++) { const p = ids.indexOf(si.getComponent(i, c)); if (p >= 0 && sw.getComponent(i, c) > 0.5) solas[p].push([o, i]); }
    }
    const mede = () => {
      this.root.updateMatrixWorld(true);
      for (const o of peles) o.skeleton.update();
      return solas.map((L) => {
        let m = Infinity;
        for (const [o, i] of L) { v.fromBufferAttribute(o.geometry.attributes.position, i); o.applyBoneTransform(i, v); m = Math.min(m, v.applyMatrix4(o.matrixWorld).applyMatrix4(rm).y); }
        return isFinite(m) ? m - this.baseY : 0;
      });
    };
    const pe = mede(), h = this.legs.map(() => []), desce = pe.reduce((a, b) => a + b, 0) / pe.length; // corpo desce a média, a perna acerta o resto
    pe.forEach((y, p) => { pe[p] = y - desce; });
    if (!this.walk) return { corpo: 0, pe, desce };
    this.walk.setEffectiveWeight(1);
    for (let n = 0; n < N; n++) { this.walk.time = (n / N) * this.clipLen; this.mixer.update(0); mede().forEach((y, p) => h[p].push(y)); }
    this.walk.time = 0; this.walk.setEffectiveWeight(0); this.mixer.update(0);
    for (const b of Object.values(this.bones)) b.quaternion.copy(b.userData.rest);
    this.root.updateMatrixWorld(true);
    const apoio = h.map((a) => [...a].sort((x, y) => x - y)[N >> 1]), pico = h.map((a, p) => Math.max(...a) - apoio[p]), maior = Math.max(...pico);
    const corpo = -apoio.reduce((a, b) => a + b, 0) / apoio.length;
    return { corpo, pe, desce, sobe: h.map((a, p) => a.map((y) => Math.max(0, y - apoio[p]) * Math.min(3, maior / Math.max(pico[p], 1e-6)) - y - corpo)) };
  }
  // dobra coxa e canela até o tornozelo subir `sobe` e avançar `frente` (unidades do modelo), sem virar o pé
  dobra(l, sobe, frente) {
    const [q, j, t] = l.chain;
    if (!t) return;
    const pl = (b) => { b.getWorldPosition(_v).applyMatrix4(_inv); return [_v.dot(this.fwd), _v.y]; };
    const [qx, qy] = pl(q), [jx, jy] = pl(j), [tx, ty] = pl(t);
    const l1 = Math.hypot(jx - qx, jy - qy), l2 = Math.hypot(tx - jx, ty - jy);
    const ax = tx + frente - qx, ay = ty + sobe - qy;
    const D = clamp(Math.hypot(ax, ay), Math.abs(l1 - l2) * 1.05 + 0.001, (l1 + l2) * 0.999);
    const lado = Math.sign((tx - qx) * (jy - qy) - (ty - qy) * (jx - qx)) || (l.front ? -1 : 1);
    const fi = Math.atan2(ay, ax), A = lado * Math.acos(clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1));
    const n0 = fi + A, nx = l1 * Math.cos(n0), ny = l1 * Math.sin(n0);
    const n1 = Math.atan2(D * Math.sin(fi) - ny, D * Math.cos(fi) - nx);
    const g0 = angDiff(Math.atan2(jy - qy, jx - qx), n0), g1 = angDiff(Math.atan2(ty - jy, tx - jx), n1);
    this.rot(q, 'sideAxis', g0);
    this.rot(j, 'sideAxis', g1 - g0);
    this.rot(t, 'sideAxis', -g1);
  }

  // Passo por código. O pé de apoio recua na mesma velocidade em que o corpo avança (não escorrega)
  // e fica no chão; na volta o joelho dobra e o pé sai do ar. O ritmo sai do tamanho da perna.
  // Com 'galope' (0 a 1) as patas de trás empurram quase juntas, as da frente recebem, e o lombo
  // estica e encolhe: é a corrida dos felinos. 'peso' mistura com a animação pronta de andar.
  passo(d, k, v, moving, run, dt, peso = 1) {
    const quatro = this.legs.length > 2, deita = d.rest, gal = quatro ? this.galope : 0;
    const amp = lerp((quatro ? 0.32 + run * 0.12 : 0.38 + run * 0.25) * moving, 0.62, gal);
    const apoio = lerp(lerp(quatro ? 0.66 : 0.58, 0.5, run), 0.34, gal), meio = this.altPerna * Math.sin(amp);
    this.fase += (d.speed * dt) / k / Math.max((meio * 2) / apoio, this.altPerna * 0.05);
    const dobra = lerp((quatro ? 0.5 + run * 0.15 : 0.62 + run * 0.45) * moving * (1 - deita), 1.05, gal);
    for (const l of this.legs) {
      const off = lerp(l.off, (l.front ? 0.46 : 0.98) + (l.left ? 0 : 0.10), gal);
      const ph = (((this.fase + off) % 1) + 1) % 1, f = l.front ? -1 : 1;
      const volta = (Math.PI * Math.max(0, ph - apoio)) / (1 - apoio);
      const u = ph < apoio ? 1 - (2 * ph) / apoio : -Math.cos(volta), ergue = Math.sin(volta) * dobra;
      // ângulo da coxa que põe o pé u * meio à frente de onde ele nasceu
      const a = Math.asin(clamp((l.avanco + u * meio) / Math.hypot(l.avanco, l.alt), -0.95, 0.95)) - Math.atan2(l.avanco, l.alt);
      let a0 = a * (1 - deita) + f * ergue * 0.35, a1 = -f * ergue, a2 = f * ergue * 0.8;
      if (this.bipede) {
        a0 += 0.98 * deita; a1 -= 1.85 * deita; a2 += 1.8 * deita;
        this.rot(l.chain[3], 'sideAxis', -(a0 + a1 + a2) * (1 - 0.6 * clamp(ergue, 0, 1))); // dedos rentes ao chão
      }
      this.rot(l.chain[0], 'sideAxis', a0 * peso);
      this.rot(l.chain[1], 'sideAxis', a1 * peso);
      this.rot(l.chain[2], 'sideAxis', a2 * peso);
    }
    // lombo: encolhe quando as patas se juntam embaixo do corpo e estica no salto
    const onda = Math.sin(Math.PI * 2 * (this.fase + 0.12));
    if (gal) this.costas.forEach((b, i) => this.rot(b, 'sideAxis', (i < this.costas.length / 2 ? -1 : 1) * onda * 0.16 * gal));
    this.arms.forEach((b, i) => this.rot(b, 'sideAxis', Math.sin(Math.PI * 2 * this.fase + i * Math.PI) * 0.16 * moving + Math.sin(d.t * 1.3 + i) * 0.03 + deita * 0.7));
    // sobe ou desce o corpo até o pé mais baixo encostar na altura em que nasceu
    this.root.updateMatrixWorld(true);
    _m.copy(this.root.matrixWorld).invert();
    let sobra = Infinity;
    for (const l of this.legs) {
      const pe = l.chain[l.chain.length - 1];
      sobra = Math.min(sobra, _v.setFromMatrixPosition(pe.matrixWorld).applyMatrix4(_m).y - pe.userData.pos.y);
    }
    this.root.position.y = -this.baseY + this.alca - (sobra + this.alca) * peso + gal * Math.max(0, Math.sin(Math.PI * 2 * (this.fase + 0.30))) * this.altPerna * 0.16;
  }

  update(d, world, visible, dt) {
    this.group.visible = visible;
    if (!visible) return;
    const sp = d.sp, k = this.scale * d.scale;
    const fx = Math.cos(d.a), fy = Math.sin(d.a);
    const v = d.speed / d.scale;
    const moving = Math.min(1, v / 15);
    const run = clamp((v - sp.walk) / (sp.run - sp.walk), 0, 1);
    const galT = this.legs.length > 2 && sp.galopa ? THREE.MathUtils.smoothstep(run, 0.3, 0.6) * (1 - d.swim) * (1 - d.rest) * (d.dead ? 0 : 1) : 0;
    this.galope += (galT - this.galope) * (1 - Math.exp(-dt * 7));
    // posição, direção e inclinação com o terreno
    const L = this.len * k;
    const G = (x, y) => { const g = world.floorAt(x, y, d.z + 40); return isFinite(g) ? g : d.z; };
    const gB = G(d.x - fx * L * 0.3, d.y - fy * L * 0.3), gF = G(d.x + fx * L * 0.3, d.y + fy * L * 0.3);
    const gC = G(d.x, d.y);
    const slopeT = clamp(Math.atan2(gF - gB, L * 0.6), -0.3, 0.3) * (1 - d.swim);
    this.pitch += (slopeT - this.pitch) * 0.1;
    const restDrop = this.bipede ? 0 : d.rest * (this.legs.length ? this.altPerna * 0.52 : this.height * 0.05) * k;
    // agachada ao rodear (corpo baixo, pronta para o bote) e altura do pulo
    const crouchDrop = (d.crouch || 0) * this.height * k * 0.18;
    // quem tem física própria (capivara) já sabe a sua altura: ponte, nado, pulo
    const chao = d.proprioZ ? d.z : Math.min(gC, (gB + gF) / 2) - 2;
    this.group.position.set(d.x, chao - restDrop - crouchDrop - d.swim * this.height * k * 0.6 + (d.jz || 0), d.y);
    // no pulo o corpo sobe de nariz e desce de nariz
    const leapPitch = d.jz > 0 ? clamp((d.vz || 0) / 1400, -0.35, 0.35) : 0;
    // abatido: tomba de lado
    const roll = d.dead ? Math.min(1, d.deadT * 1.6) ** 2 * (this.spine ? 2.6 : 1.4) : 0;
    if (roll) this.group.position.y += Math.sin(Math.min(roll, 1.4)) * this.meiaLarg * k * (this.spine ? 0.5 : 0.8);
    this.group.rotation.set(roll, -d.a, this.pitch + leapPitch);
    this.group.scale.setScalar(k);
    // ossos: volta para a pose de descanso, depois animação pronta e camada procedural
    for (const b of Object.values(this.bones)) b.quaternion.copy(b.userData.rest);
    if (this.mixer) {
      // a animação de andar acelera com a velocidade (passada de corrida = mesma, mais rápida)
      this.walk.setEffectiveWeight(moving * (1 - d.rest) * (1 - this.galope));
      this.walk.timeScale = clamp(v / sp.walk, 0.3, 2.8);
      this.mixer.update(dt);
      this.alca = this.sola ? this.sola.corpo * this.walk.getEffectiveWeight() : 0;
      if (this.galope > 0.01) this.passo(d, k, v, moving, run, dt, this.galope); else this.root.position.y = -this.baseY + this.alca;
    } else {
      if (this.legs.length) this.passo(d, k, v, moving, run, dt);
    }
    if (this.sola) this.root.position.y -= this.sola.desce * (1 - (this.walk ? this.walk.getEffectiveWeight() : 0));
    // deitado ou agachado: o corpo desceu e as patas ficam no chão, então quem dobra é a perna
    const desce = (restDrop + crouchDrop) / k;
    if (this.legs.length > 2 && !d.dead) {
      this.group.updateMatrixWorld(true);
      _inv.copy(this.root.matrixWorld).invert();
      const firme = d.proprioZ || d.jz > 0 ? 0 : 1 - d.swim, tg = Math.tan(this.pitch);
      const w = this.walk ? this.walk.getEffectiveWeight() : 0, fase = w ? (this.walk.time / this.clipLen) * this.sola.sobe[0].length : 0;
      for (const [n, l] of this.legs.entries()) {
        // cada pata procura o chão embaixo dela: o corpo segue um plano só, o terreno não
        l.chain[l.chain.length - 1].getWorldPosition(_v);
        const ao = (_v.x - d.x) * fx + (_v.z - d.y) * fy;
        const falta = firme ? clamp((G(_v.x, _v.z) - 0.4 - chao - ao * tg) / k, -l.alt * 0.25, l.alt * 0.35) * firme : 0;
        l.solo = l.solo === undefined ? falta : l.solo + (falta - l.solo) * (1 - Math.exp(-dt * 14));
        let sobe = desce + l.solo - this.sola.pe[n] * (1 - w);
        if (w) { const c = this.sola.sobe[n], i = Math.floor(fase); sobe += lerp(c[i % c.length], c[(i + 1) % c.length], fase - i) * w; }
        if (Math.abs(sobe) > 0.001) this.dobra(l, sobe, l.front ? d.rest * l.alt * 0.3 : 0);
      }
    }
    // serpente: onda lateral que corre da cabeça para a cauda; avança com a distância percorrida
    if (this.spine) {
      this.crawl += (d.speed / d.scale) * dt * 0.035 + dt * 0.4;
      const amp = (0.1 + 0.22 * moving) * 0.5; // a sucuri tem muitos ossos e já nasce curvada: dobra pouco em cada um
      this.spine.forEach((b, i) => this.rot(b, 'upAxis', Math.sin(this.crawl * 2.2 - i * 0.75) * amp + this.turn * 0.25));
    }
    // cauda: onda que corre para a ponta e curva nas viradas (a serpente já ondula inteira)
    const turn = this.prevA === null ? 0 : angDiff(this.prevA, d.a) / Math.max(dt, 1e-3);
    this.prevA = d.a;
    this.turn += (clamp(-turn * 0.4, -0.5, 0.5) - this.turn) * 0.08;
    if (!this.spine) this.tail.forEach((b, i) => {
      const w = Math.sin(d.t * (1.4 + run * 3) - i * 0.9) * (0.1 + 0.06 * i);
      this.rot(b, 'upAxis', w + this.turn * (0.4 + i * 0.3));
      this.rot(b, 'sideAxis', -d.rest * 0.15);
    });
    // pescoço e cabeça: rugido ergue, pastar abaixa, olha em volta parado
    const roar = d.state === 'roar' && !sp.crouch ? 1 : 0, eat = d.state === 'eat' ? 1 : 0;
    // rodeando: cabeça baixa e fixa no alvo
    const stalkHead = d.state === 'stalk' ? -0.15 : 0;
    const pitchT = roar * 0.35 - eat * (sp.pasta || 0.45) - d.rest * 0.25 + stalkHead + Math.sin(d.t * 0.7) * 0.03;
    this.look += (pitchT - this.look) * 0.08;
    // quem percebeu alguém por perto vira a cabeça para lá; senão, olha em volta
    const yawT = d.olha != null && !d.dead ? clamp(-d.olha, -1.1, 1.1) * (1 - 0.6 * run) : Math.sin(d.t * 0.4 + d.id) * 0.25 * (1 - moving);
    this.vira = (this.vira || 0) + (yawT - (this.vira || 0)) * (1 - Math.exp(-dt * 3.5));
    const shake = roar && d.timer < 1.3 && d.timer > 0.2 ? Math.sin(d.t * 34) * 0.06 : 0;
    this.neck.forEach((b) => {
      this.rot(b, 'sideAxis', this.look / this.neck.length);
      this.rot(b, 'upAxis', (this.vira + shake) / this.neck.length);
    });
    this.root.updateMatrixWorld(true);
    // pontos no mundo: boca (mordida), quadril e peito (empurrar o jogador)
    const w = (b) => b.getWorldPosition(_v);
    const toGame = (p) => [p.x, p.z, p.y];
    const head = this.neck[this.neck.length - 1];
    if (head) d.mouth = toGame(w(head));
    d.pelvis = toGame(w(this.bones.Spine_0 || this.bones.Root));
    d.chest = toGame(w(this.neck[0] || this.bones.Spine_1 || this.bones.Root));
    d.bodyR = this.height * k * 0.3;
    // dentro d'água o corpo empurra ondas (quem desenha é a frente de águas)
    if (!sp.cave && d.speed > 6 && gC < 1.5 && d.z < 14 && !(d.jz > 6)) tocaAgua(d.x, d.y, sp.onda || 25, clamp(v / sp.run + 0.15, 0, 1));
  }
}
