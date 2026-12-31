import { amaciaPesos, poeOrelhas } from './pesos.js';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { loadGlb } from './assets.js';
import { afinaMaterial } from './real.js';
import { recorta } from './vista.js';
import { pelagem, escamas, preparo, envolve } from './pelagem.js';
import { pele, globo } from './pele.js';
import { tocaAgua } from './toque-agua.js';
import { Quadrupede, MARCHAS } from './marcha4.js';
import { RIO } from './nivel.js';

// Animais com esqueleto (auto-rig da Tripo). Os ossos são movidos por código: quem tem quatro patas
// usa marcha4.js (pata presa ao chão), os de duas patas usam passo(). A animação de andar que veio
// com a onça não é usada: nela as patas escorregavam o passo inteiro.
// Por cima de tudo, uma camada procedural: olhar, rugir, pastar, deitar, inclinar no terreno.

export const RIG_FILES = {
  amazon: 'assets/bicho-amazonssauro.glb', onca: 'assets/bicho-onca.glb', cobra: 'assets/bicho-sucuri.glb',
  oxalaia: 'assets/bicho-oxalaia.glb', pycno: 'assets/bicho-pycnonemosaurus.glb',
  cutia: 'assets/bicho-cutia.glb', paca: 'assets/bicho-paca.glb', aranha: 'assets/bicho-aranha.glb', morcego: 'assets/bicho-morcego.glb',
};

export async function loadRigs(base = '', guardados = new Set()) {
  const out = {};
  await Promise.all(Object.entries(RIG_FILES).map(async ([kind, f]) => {
    if (guardados.has(kind)) return;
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

let COMIDA = null; // forma e material da semente, iguais para todas

export class RigBody {
  constructor(scene, gltf, sp) {
    this.scene = scene;
    this.sp = sp;
    if (sp.orelhas && !gltf.orelhas) { // uma vez por modelo, antes da primeira cópia
      gltf.orelhas = true; const b = new THREE.Box3().setFromObject(gltf.scene, true).getSize(new THREE.Vector3());
      poeOrelhas(gltf.scene, sp.orelhas, Math.max(b.x, b.z));
    }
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
    // medir vértice a vértice custa caro: uma vez por modelo, não a cada bicho que nasce
    this.medidas = gltf.medidas ||= { box: new THREE.Box3().setFromObject(this.root, true), solas: {} };
    const box = this.medidas.box;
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
    // virilha: pesos amaciados uma vez por modelo (a geometria é a mesma para todos os da espécie)
    if (sp.virilha && !this.medidas.macio) {
      this.medidas.macio = true; const [f, a, r] = sp.virilha, L = Math.max(size.x, size.z);
      for (const o of peles) { o.geometry.computeBoundingBox(); amaciaPesos(o, this.fwd.clone().multiplyScalar(f * L).setY(o.geometry.boundingBox.min.y + a * L), r * L); }
    }
    // pele: pelo em camadas ou escamas, conforme a espécie
    for (const o of peles) {
      envolve(o);
      if (o.material.name === 'olho') {
        // olho pequeno e preto: com o reflexo cheio do céu ele vira uma bolinha de metal
        if (sp.reflexo) { const m = o.material; o.material = new THREE.MeshPhysicalMaterial({ name: 'olho', color: m.color, map: m.map, vertexColors: m.vertexColors, roughness: 0.16, specularIntensity: sp.reflexo }); }
        continue;
      }
      if (sp.pelo) pelagem(o, this.scale, this.fwd, { len: this.len, ...sp.pelo });
      if (sp.escamas) escamas(o, this.scale, this.fwd, { ...sp.escamas, cabeca: sp.escamas.cabeca && head ? [head, ...sp.escamas.cabeca] : null });
      if (sp.pele) pele(o, { ...preparo(o, this.scale, this.fwd), len: this.len }, sp.pele);
    }
    // olhos de verdade, onde a escultura só tem o olho pintado
    this.globos = [];
    for (const [x, y, z, lado, fundo] of sp.olhos?.em || []) {
      const fora = this.side.clone().multiplyScalar(lado).addScaledVector(this.fwd, sp.olhos.frente ?? 0.45), r = sp.olhos.raio * this.len;
      this.globos.push(globo(this.bones.Head_2 || this.bones.Head_1 || this.bones.Head_0, new THREE.Vector3(x, y, z).multiplyScalar(this.len).addScaledVector(fora, -r * (fundo ?? sp.olhos.fundo ?? 0.45)), fora, r, sp.olhos));
    }
    // cada osso: eixo do "lado" e do "cima" no espaço local do osso (para girar no plano certo)
    const rootInv = new THREE.Matrix4().copy(this.root.matrixWorld).invert();
    for (const b of Object.values(this.bones)) {
      // eixo no espaço do próprio osso (a rotação extra é multiplicada à direita da pose de descanso)
      const wq = new THREE.Quaternion().setFromRotationMatrix(_m.multiplyMatrices(rootInv, b.matrixWorld));
      const inv = wq.clone().invert();
      b.userData.sideAxis = this.side.clone().applyQuaternion(inv).normalize();
      b.userData.upAxis = Y.clone().applyQuaternion(inv).normalize();
      b.userData.frenteAxis = this.fwd.clone().applyQuaternion(inv).normalize();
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
    this.costas = ['Spine_0', 'Spine_1', 'Spine_2', 'Spine_3'].map((n) => this.bones[n]).filter(Boolean);
    this.tail = ['Tail_0', 'Tail_1', 'Tail_2'].map((n) => this.bones[n]).filter(Boolean);
    this.orelhas = ['Orelha_0', 'Orelha_1'].map((n) => this.bones[n]).filter(Boolean);
    this.neck = ['Head_0', 'Head_1', 'Head_2'].map((n) => this.bones[n]).filter(Boolean);
    // serpente: a coluna inteira (da cabeça para a cauda) ondula
    if (sp.serpent) {
      this.spine = Object.entries(this.bones).filter(([n]) => n !== 'Root' && !n.startsWith('Head')).map(([, b]) => b);
      this.spine.sort((a, b) => b.userData.pos.dot(this.fwd) - a.userData.pos.dot(this.fwd));
      this.crawl = 0;
    }
    this.quatro = this.legs.length === 4 ? new Quadrupede(this, sp.marcha ? MARCHAS[sp.marcha] : MARCHAS.capivara, peles) : null;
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
    this.tombo?.tira(); this.tombo = null;
    this.scene.remove(this.group);
    this.root.traverse((o) => { if (o.userData.pelo) { o.geometry.dispose(); o.material.dispose(); } });
  }

  rot(b, axis, ang) {
    if (!b || !ang) return;
    b.quaternion.multiply(_q.setFromAxisAngle(b.userData[axis], ang));
  }
  // Passo de quem anda em duas patas. O pé de apoio recua na mesma velocidade em que o corpo avança
  // e fica no chão; na volta o joelho dobra e o pé sai do ar. O ritmo sai do tamanho da perna.
  passo(d, k, moving, run, dt) {
    const deita = d.rest, amp = (0.38 + run * 0.25) * moving, apoio = lerp(0.58, 0.5, run), meio = this.altPerna * Math.sin(amp);
    this.fase += (d.speed * dt) / k / Math.max((meio * 2) / apoio, this.altPerna * 0.05);
    const dobra = (0.62 + run * 0.45) * moving * (1 - deita);
    for (const l of this.legs) {
      const ph = (((this.fase + l.off) % 1) + 1) % 1;
      const volta = (Math.PI * Math.max(0, ph - apoio)) / (1 - apoio);
      const u = ph < apoio ? 1 - (2 * ph) / apoio : -Math.cos(volta), ergue = Math.sin(volta) * dobra;
      // ângulo da coxa que põe o pé u * meio à frente de onde ele nasceu
      const a = Math.asin(clamp((l.avanco + u * meio) / Math.hypot(l.avanco, l.alt), -0.95, 0.95)) - Math.atan2(l.avanco, l.alt);
      let a0 = a * (1 - deita) + ergue * 0.35, a1 = -ergue, a2 = ergue * 0.8;
      if (this.bipede) {
        a0 += 0.98 * deita; a1 -= 1.85 * deita; a2 += 1.8 * deita;
        this.rot(l.chain[3], 'sideAxis', -(a0 + a1 + a2) * (1 - 0.6 * clamp(ergue, 0, 1))); // dedos rentes ao chão
      }
      this.rot(l.chain[0], 'sideAxis', a0);
      this.rot(l.chain[1], 'sideAxis', a1);
      this.rot(l.chain[2], 'sideAxis', a2);
    }
    this.arms.forEach((b, i) => this.rot(b, 'sideAxis', Math.sin(Math.PI * 2 * this.fase + i * Math.PI) * 0.16 * moving + Math.sin(d.t * 1.3 + i) * 0.03 + deita * 0.7));
    // sobe ou desce o corpo até o pé mais baixo encostar na altura em que nasceu
    this.root.updateMatrixWorld(true);
    _m.copy(this.root.matrixWorld).invert();
    let sobra = Infinity;
    for (const l of this.legs) {
      const pe = l.chain[l.chain.length - 1];
      sobra = Math.min(sobra, _v.setFromMatrixPosition(pe.matrixWorld).applyMatrix4(_m).y - pe.userData.pos.y);
    }
    this.root.position.y = -this.baseY - sobra;
  }

  update(d, world, visible, dt) {
    this.group.visible = visible;
    if (!visible) return;
    if (d.dead && world.fisica?.bicho(this, d)) { this.pontos(d); return; } // caiu: quem manda nos ossos é a física (tombo.js)
    const sp = d.sp, k = this.scale * d.scale;
    const fx = Math.cos(d.a), fy = Math.sin(d.a);
    const v = d.speed / d.scale;
    const moving = Math.min(1, v / 15);
    const run = clamp((v - sp.walk) / (sp.run - sp.walk), 0, 1);
    // posição, direção e inclinação com o terreno
    const L = this.len * k;
    const G = (x, y) => { const g = world.floorAt(x, y, d.z + 40); return !isFinite(g) ? d.z : g === RIO.z && !sp.cave && d.leito && world.field ? RIO.z + d.leito(world.field.A(x, y)) : g; };
    const gB = G(d.x - fx * L * 0.3, d.y - fy * L * 0.3), gF = G(d.x + fx * L * 0.3, d.y + fy * L * 0.3);
    const gC = G(d.x, d.y);
    const slopeT = clamp(Math.atan2(gF - gB, L * 0.6), ...(this.quatro ? [-0.5, 0.5] : [-0.3, 0.3])) * (1 - d.swim);
    if (!this.visto) { this.visto = true; this.pitch = slopeT; } // nasceu na ladeira: já nasce inclinado
    this.pitch += (slopeT - this.pitch) * (1 - Math.exp(-dt * 6));
    const restDrop = this.bipede ? 0 : d.rest * (this.legs.length ? this.altPerna * (sp.deita ?? 0.52) : this.height * 0.05) * k;
    // agachada ao rodear (corpo baixo, pronta para o bote) e altura do pulo
    const crouchDrop = (d.crouch || 0) * this.height * k * 0.18;
    // quem tem física própria (capivara) já sabe a sua altura: ponte, nado, pulo
    const chao = d.proprioZ ? d.z : Math.min(gC, (gB + gF) / 2) - 2;
    this.group.position.set(d.x, chao - restDrop - crouchDrop - (d.proprioZ ? 0 : d.swim * this.height * k * (0.6 + 1.1 * (d.fundo || 0))) + (d.jz || 0), d.y);
    // no pulo o corpo sobe de nariz e desce de nariz
    let leapPitch = d.jz > 0 ? clamp((d.vz || 0) / 1400, -0.35, 0.35) : 0;
    if (this.quatro) leapPitch = this.empina = (this.empina || 0) + (leapPitch - (this.empina || 0)) * (1 - Math.exp(-dt * (d.proprioZ ? 11 : 20))); // ninguém vira de estalo ao sair do chão e ao pousar
    // aviso do bote: peito no chão e anca alta; sem fôlego: a frente cede. O ofegar sobe e desce o corpo
    // golpe recebido: o corpo cede para longe de quem bateu, com as patas no lugar, e volta
    const R = d.recuo, kR = 1 - Math.exp(-dt * 30); this.susto = (this.susto || 0) + ((R && !d.dead ? 1.25 * (d.fisgada || 0) * R[2] : 0) - (this.susto || 0)) * kR; // duas vezes amaciado: arranca sem estalo
    const cede = this.cede = (this.cede || 0) + (this.susto - (this.cede || 0)) * kR, deLado = R ? fx * R[1] - fy * R[0] : 0;
    if (cede > 0.002) { const m = Math.min(10, L * 0.088) * cede; this.group.position.x += R[0] * m; this.group.position.z += R[1] * m; this.group.position.y -= m * 0.35; }
    const arma = d.dead ? 0 : d.prepara || 0, arfa = d.dead ? 0 : d.arfa || 0, treme = d.dead ? 0 : d.treme || 0, sapateia = Math.sin((d.passinho || 0) * Math.PI * 2) * treme, sopro = Math.sin(d.t * 17) * arfa;
    leapPitch += -0.2 * arma - 0.05 * arfa;
    this.group.position.y += (sopro * 0.016 - 0.09 * (d.baque || 0)) * this.height * k;
    // sentada nas ancas (cutia): o tronco gira para trás e vai para a frente, de modo que a bacia desce no lugar
    const senta = sp.senta ? (d.senta || 0) * (d.dead ? Math.exp(-d.deadT * 6) : 1) : 0;
    if (senta) { this.group.position.x += fx * sp.senta.avanca * L * senta; this.group.position.z += fy * sp.senta.avanca * L * senta; this.group.position.y += (G(d.x + fx * sp.senta.avanca * L * senta, d.y + fy * sp.senta.avanca * L * senta) - G(d.x, d.y)) - sp.senta.desce * L * senta; }
    // abatido: tomba de lado
    const roll = d.dead ? Math.min(1, d.deadT * 1.6) ** 2 * (this.spine ? 2.6 : 1.4) : 0;
    if (roll) this.group.position.y += Math.sin(Math.min(roll, 1.4)) * this.meiaLarg * k * (this.spine ? 0.5 : 0.8);
    // de lado para a ladeira o tronco acompanha só em parte: as pernas de baixo esticam, as de cima dobram
    if (this.quatro) {
      const W = this.meiaLarg * k, lat = clamp(Math.atan2(G(d.x - fy * W, d.y + fx * W) - G(d.x + fy * W, d.y - fx * W), 2 * W), -0.5, 0.5) * 0.45 * (1 - d.swim) * (d.jz > 0 ? 0 : 1);
      this.lateral = this.lateral === undefined ? lat : this.lateral + (lat - this.lateral) * (1 - Math.exp(-dt * 6));
    }
    this.group.rotation.set(roll - (this.lateral || 0), -d.a, this.pitch + leapPitch + senta * (sp.senta?.gira || 0) * (1 - 0.2 * (1 - (d.maos || 0))) - (sp.senta?.abaixa || 0) * (d.fareja || 0));
    this.group.scale.setScalar(k);
    // ossos: volta para a pose de descanso, depois animação pronta e camada procedural
    for (const b of Object.values(this.bones)) b.quaternion.copy(b.userData.rest);
    if (this.quatro) {
      // ao morrer, a perna solta aos poucos da última pose em vez de saltar para a da escultura
      const Q = this.quatro, mole = d.dead ? 1 - Math.exp(-(d.deadT || 0) * 5) : 0, vivo = 1 - mole;
      Q.solta();
      this.root.position.y = -this.baseY - Q.antes(d, k, dt) * vivo;
      Q.tronco(vivo * (1 - d.rest) * (1 - 0.6 * d.swim) * (1 - senta));
      if (sp.aviso) {
        // lombo: recolhido antes do salto, esticado na subida, recolhido outra vez no baque
        const dobra = 1.1 * arma + 0.8 * (d.baque || 0) - 2.2 * (this.estica = (this.estica || 0) + ((d.jz > 0 ? clamp((d.vz || 0) / 160 + 0.4, 0, 1) : 0) - (this.estica || 0)) * (1 - Math.exp(-dt * 18)));
        this.costas.forEach((b, i) => { this.rot(b, 'sideAxis', (i < 2 ? 1 : -1) * dobra * 0.1 + (i === 3 ? sopro * 0.03 : 0)); if (i) this.rot(b, 'upAxis', this.vira * 0.3 * arfa / 3); });
        this.rot(this.costas[0], 'upAxis', sapateia * 0.1); this.rot(this.costas[0], 'frenteAxis', sapateia * 0.07); this.rot(this.costas[2], 'upAxis', -sapateia * 0.12); this.rot(this.costas[2], 'frenteAxis', -sapateia * 0.07);
      }
      if (cede > 0.002) this.costas.forEach((b, i) => { if (!i) return; this.rot(b, 'frenteAxis', deLado * cede * 0.15); this.rot(b, 'upAxis', -deLado * cede * 0.1); });
      if (senta) this.costas.forEach((b, i) => this.rot(b, 'sideAxis', [0.34, -0.3, -0.3][i] * senta - [0, 0.13, 0.13][i] * (d.fareja || 0))); // lombo arredondado: a bacia tomba para trás, o peito volta para a frente
      if (d.dead && this.ultima) for (const [b, q] of this.ultima) b.quaternion.slerp(q, 1 - mole * 0.65);
      // tombado: as pernas de cima caem para o chão, as de baixo sobem até ele
      if (d.dead && sp.tomba) for (const l of this.legs) this.rot(l.chain[0], 'frenteAxis', (/Left/.test(l.chain[0].name) ? sp.cai[0] : sp.cai[1]) * (roll / 1.4));
    } else if (this.legs.length) this.passo(d, k, moving, run, dt);
    // serpente: onda lateral que corre da cabeça para a cauda; avança com a distância percorrida
    if (this.spine) {
      this.crawl += (d.speed / d.scale) * dt * 0.035 + (d.dead ? 0 : dt * 0.4);
      const amp = (0.1 + 0.22 * moving) * 0.5; // a sucuri tem muitos ossos e já nasce curvada: dobra pouco em cada um
      this.spine.forEach((b, i) => this.rot(b, 'upAxis', Math.sin(this.crawl * 2.2 - i * 0.75) * amp + this.turn * 0.25));
    }
    // cauda: onda que corre para a ponta e curva nas viradas (a serpente já ondula inteira)
    const turn = this.prevA === null ? 0 : angDiff(this.prevA, d.a) / Math.max(dt, 1e-3);
    this.prevA = d.a;
    this.turn += (clamp(-turn * 0.4, -0.5, 0.5) - this.turn) * (1 - Math.exp(-dt * 5));
    if (!d.dead) this.abana = (this.abana ?? d.t * 1.4) + dt * (1.4 + run * 3); // somada aos poucos: mudar de passo não faz a cauda dar um salto
    if (!this.spine) this.tail.forEach((b, i) => {
      const w = Math.sin((this.abana || 0) - i * 0.9) * (0.1 + 0.06 * i);
      this.rot(b, 'upAxis', w + this.turn * (0.4 + i * 0.3));
      this.rot(b, 'sideAxis', -d.rest * 0.15 - arma * [0.75, 0.1, -0.3][i] + arfa * [0.3, 0.12, 0][i]);
      if (arma > 0.01) this.rot(b, 'upAxis', Math.sin(d.t * 15 - i * 1.1) * [0.04, 0.16, 0.42][i] * arma); // a cauda chicoteia da metade para a ponta
    });
    this.orelha = (this.orelha || 0) + (clamp(arma + 0.45 * arfa + (d.jz > 0 ? 1 : 0), 0, 1) - (this.orelha || 0)) * (1 - Math.exp(-dt * 14));
    this.orelhas.forEach((b, i) => { const v = this.orelha; this.rot(b, 'sideAxis', v * 1.7); this.rot(b, 'frenteAxis', (i ? 1 : -1) * v * 0.75); });
    // pescoço e cabeça: rugido ergue, pastar abaixa, olha em volta parado
    const roar = d.state === 'roar' && !sp.crouch ? 1 : 0, eat = d.state === 'eat' ? 1 : 0;
    // rodeando: cabeça baixa e fixa no alvo
    const stalkHead = d.state === 'stalk' || d.state === 'ronda' ? -0.15 : 0;
    const pitchT = roar * 0.35 - eat * (sp.pasta || 0.45) - d.rest * 0.25 + stalkHead + 0.16 * arma - 0.36 * arfa - 0.22 * (this.estica || 0) - senta * (sp.senta?.gira || 0) * (1 - 0.2 * (1 - (d.maos || 0))) * (0.86 + 0.62 * (d.maos || 0)) - (d.fareja || 0) * (sp.pasta || 0.45) + Math.sin(d.t * 0.7) * 0.03;
    this.look += (pitchT - this.look) * (1 - Math.exp(-dt * 5));
    // quem percebeu alguém por perto vira a cabeça para lá; senão, olha em volta
    const yawT = d.olha != null && !d.dead ? clamp(-d.olha, -1.1 + 0.55 * arfa, 1.1 - 0.55 * arfa) * (1 - 0.6 * run) : Math.sin(d.t * 0.4 + d.id) * 0.25 * (1 - moving);
    this.vira = (this.vira || 0) + (yawT - (this.vira || 0)) * (1 - Math.exp(-dt * (arma ? 10 : 3.5)));
    const shake = roar && d.timer < 1.3 && d.timer > 0.2 ? Math.sin(d.t * 34) * 0.06 : 0;
    this.neck.forEach((b) => {
      this.rot(b, 'sideAxis', (this.look + sopro * 0.045) / this.neck.length);
      this.rot(b, 'upAxis', (this.vira + shake - deLado * cede * 0.56) / this.neck.length); if (cede > 0.002) this.rot(b, 'sideAxis', (-0.4 * cede) / this.neck.length);
      if (roll && sp.tomba) this.rot(b, 'upAxis', (sp.tomba * roll) / 1.4 / this.neck.length); // abatido: o pescoço cede e a cabeça encosta no chão
    });
    if (this.quatro && !d.dead) {
      const ar = Math.max(d.jz > 0 ? 1 : 0, d.swim);
      this.solto = (this.solto || 0) + (ar - (this.solto || 0)) * (1 - Math.exp(-dt * 14));
      let boca = null; // onde as mãos seguram a comida, medido da cabeça já posada
      if (sp.maos && d.maos > 0.001) {
        const [f, c, l] = sp.maos, roi = Math.sin(d.t * 17) * 0.004 * this.len; this.root.updateMatrixWorld(true);
        const H = this.bones.Head_2, p = _v.set(0, 0, 0).addScaledVector(H.userData.frenteAxis, f * this.len).addScaledVector(H.userData.upAxis, c * this.len + roi).applyMatrix4(H.matrixWorld);
        boca = { x: p.x, y: p.z, z: p.y, lado: l * L };
        // o que ela rói: uma semente entre as mãos, presa à cabeça porque é a cabeça que as mãos seguem
        if (!this.comida) {
          COMIDA ||= [new THREE.SphereGeometry(1, 12, 9), new THREE.MeshStandardMaterial({ color: '#4a2a12', roughness: 0.7 })];
          this.comida = new THREE.Mesh(...COMIDA); H.add(this.comida);
          this.comida.position.set(0, 0, 0).addScaledVector(H.userData.frenteAxis, (f - 0.017) * this.len).addScaledVector(H.userData.upAxis, (c + 0.024) * this.len);
        }
        this.comida.scale.set(1, 0.85, 1.15).multiplyScalar(0.021 * this.len);
      }
      if (this.comida) this.comida.visible = d.maos > 0.5;
      this.quatro.pes(d, (x, y) => (d.proprioZ && d.swim > 0.5 ? d.z : G(x, y)) - 0.3, { solto: this.solto, nado: d.swim, deita: d.rest, vz: d.vz || 0, senta, maos: d.maos || 0, boca, arma, sapateia, agil: Math.max(arma, arfa), bote: sp.aviso && !d.swim ? 1 : 0 });
      this.ultima ||= this.legs.flatMap((l) => l.chain.map((b) => [b, b.quaternion.clone()]));
      for (const u of this.ultima) u[1].copy(u[0].quaternion);
    }
    this.root.updateMatrixWorld(true);
    // dentro d'água o corpo empurra ondas (quem desenha é a frente de águas)
    if (!sp.cave && d.speed > 6 && gC < RIO.z + 1.5 && d.z < RIO.z + 14 && !(d.jz > 6)) tocaAgua(d.x, d.y, sp.onda || 25, clamp(v / sp.run + 0.15, 0, 1));
    this.pontos(d);
  }

  /** Pontos no mundo: boca (mordida), quadril e peito (empurrar o jogador). */
  pontos(d) {
    const k = this.scale * d.scale;
    const w = (b) => b.getWorldPosition(_v);
    const toGame = (p) => [p.x, p.z, p.y];
    const head = this.neck[this.neck.length - 1];
    if (head) d.mouth = toGame(w(head));
    d.pelvis = toGame(w(this.bones.Spine_0 || this.bones.Root));
    d.chest = toGame(w(this.neck[0] || this.bones.Spine_1 || this.bones.Root));
    d.bodyR = Math.max(this.height * k * 0.3, this.sp.corpo || 0); // bicho baixo e comprido: sem o mínimo, o focinho entrava na parede
  }
}
