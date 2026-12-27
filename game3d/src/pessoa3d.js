import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { loadGlb } from './assets.js';
import { afinaMaterial } from './real.js';
import { veste } from './veste.js';
import { Esqueleto } from './esqueleto.js';
import { Empunha } from './empunha.js';
import { Passo } from './passo.js';

// Personagem de verdade: malha com esqueleto, roupa e gestos (modelos MakeHuman, CC0, preparados no
// Blender por tools/blender/exporta.py). As pernas e o tronco tocam clipes separados, para golpear
// andando. Andar, trotar e correr não vêm de clipe: saem da ficha de marcha.js e do chão, em passo.js.
// Quem manda no movimento continua sendo o Player; aqui só se desenha.
// Coordenadas do jogo (x, y sul, z cima) → three (x, z, y). 1 m = 48 unidades.

const METRO = 48;
export const CORPOS = { m: 'assets/pessoa-m.glb', f: 'assets/pessoa-f.glb' };
const FERRAMENTAS = 'assets/ferramentas.glb';
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const suave = (a, b, v) => THREE.MathUtils.smoothstep(v, a, b);

// Golpe: instantes do Player (antecipa 0,17 s, golpeia 0,08 s, segura 0,07 s, volta 0,24 s) ligados ao
// ponto do clipe (0 a 1) em que a mão está armada, acerta e descansa.
const T = [0, 0.17, 0.25, 0.32, 0.56];
const GOLPE = {
  machado: { clipe: 'espada', em: [0, 0.14, 0.66, 0.74, 1] }, // o clipe 'machado' passa o cabo por dentro do peito
  espada: { clipe: 'espada', em: [0, 0.14, 0.66, 0.74, 1] },
  facao: { clipe: 'espada', em: [0, 0.14, 0.66, 0.74, 1] },
};
const TIRO = { clipe: 'arco', dura: 0.5, em: [0.72, 0.9] }; // corda puxada → solta

function noClipe(em, t) {
  let k = 0;
  while (k < T.length - 2 && t > T[k + 1]) k++;
  return lerp(em[k], em[k + 1], clamp((t - T[k]) / (T[k + 1] - T[k]), 0, 1));
}

export class PersonMesh {
  constructor(scene, base = '') {
    this.scene = scene;
    this.base = base;
    this.group = new THREE.Group();
    this.group.scale.setScalar(METRO);
    scene.add(this.group);
    this.pronto = false;
    this.fase = 0;
    this.gesto = null;
    // rastro da lâmina: faixa curta, quase transparente
    this.rastro = [];
    this.trailGeo = new THREE.BufferGeometry();
    this.trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24 * 6 * 3), 3));
    this.trail = new THREE.Mesh(this.trailGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.09, 0.085, 0.075), transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }));
    this.trail.frustumCulled = false;
    scene.add(this.trail);
  }

  async carrega(corpo = 'm') {
    const pedido = (this.pedido = corpo);
    const [gltf, itens] = await Promise.all([loadGlb(this.base, CORPOS[corpo]), this.itens || loadGlb(this.base, FERRAMENTAS)]);
    if (pedido !== this.pedido) return; // trocou de ideia enquanto carregava
    this.itens = itens;
    this.monta(gltf, itens);
  }

  monta(gltf, itens) {
    this.group.clear();
    const raiz = (this.raiz = SkeletonUtils.clone(gltf.scene));
    this.group.add(raiz);
    raiz.traverse((o) => {
      if (!o.isMesh) return;
      afinaMaterial(o.material, { recorte: /cabelo|barba|cilios|sobrancelha|calca_cargo/.test(o.material.name) ? 0.4 : 0 });
      o.castShadow = !/olhos|cilios|sobrancelha/.test(o.material.name);
      o.receiveShadow = true;
      o.frustumCulled = false; // a pose sai da caixa original
    });
    const corpo = [];
    raiz.traverse((o) => { if (o.isSkinnedMesh) corpo.push(o); });
    const topo = corpo.reduce((t, o) => (o.material.name === 'corpo' ? o.skeleton.boneInverses[0].elements[14] + o.skeleton.boneInverses[0].elements[6] : t), 1.78);
    for (const o of corpo) veste(o, topo, this.pedido !== 'f');
    // ferramentas presas aos ossos de pega (Y = cabo, Z = gume)
    this.armas = {};
    for (const [nome, mao, ponta] of [['facao', 'pega_d', 0.57], ['machado', 'pega_d', 0.6], ['espada', 'pega_d', 0.82], ['arco', 'pega_e', 0]]) {
      const o = itens.scene.getObjectByName(nome).clone();
      o.traverse((m) => { if (m.isMesh) { afinaMaterial(m.material); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; } });
      const g = new THREE.Group();
      g.add(o);
      g.visible = false;
      raiz.getObjectByName(mao).add(g);
      this.armas[nome] = g;
      g.userData.ponta = ponta;
    }
    // cada clipe vira dois: da cintura para cima e o resto
    const cima = new Set();
    raiz.getObjectByName('Spine').traverse((o) => cima.add(o.name));
    this.mixer = new THREE.AnimationMixer(raiz);
    this.acoes = {};
    for (const c of gltf.animations) {
      const partes = { cima: [], baixo: [] };
      for (const t of c.tracks) {
        const p = t.name.lastIndexOf('.'), osso = t.name.slice(0, p), tipo = t.name.slice(p + 1);
        // só o quadril se desloca; no pulo quem sobe é o Player
        if (tipo === 'scale' || (tipo === 'position' && (osso !== 'Hips' || c.name === 'pular'))) continue;
        partes[cima.has(osso) ? 'cima' : 'baixo'].push(t);
      }
      const a = (this.acoes[c.name] = { dura: c.duration, peso: { cima: 0, baixo: 0 } });
      for (const k of ['cima', 'baixo']) {
        a[k] = this.mixer.clipAction(new THREE.AnimationClip(`${c.name}-${k}`, c.duration, partes[k]));
        a[k].play();
        a[k].setEffectiveWeight(0);
      }
    }
    // o corpo em pé, de braços soltos, é a referência dos eixos de cada junta
    this.poe('parado', 0.17, 1, 1);
    this.mixer.update(0);
    this.group.updateMatrixWorld(true);
    const esq = new Esqueleto(raiz);
    this.passo = new Passo(esq, METRO, this.sola(raiz, esq));
    this.empunha = new Empunha(raiz);
    this.pronto = true;
  }

  // altura do tornozelo e distância até o calcanhar, medidas na bota
  sola(raiz, esq) {
    const inv = raiz.matrixWorld.clone().invert(), v = new THREE.Vector3(), pe = esq.o.LeftFoot, t = pe.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
    const ponta = esq.o.LeftToeBase.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv).sub(t).setY(0).normalize();
    let baixo = 1e9, tras = 0;
    raiz.traverse((o) => {
      if (!o.isSkinnedMesh || !/bota/.test(o.material.name)) return;
      o.skeleton.update();
      const p = [];
      for (let i = 0; i < o.geometry.attributes.position.count; i++) { o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld).applyMatrix4(inv); if (v.x > 0) p.push([v.y, v.sub(t).dot(ponta)]); }
      baixo = Math.min(...p.map((q) => q[0]));
      tras = Math.min(...p.filter((q) => q[0] < baixo + 0.015).map((q) => q[1]));
    });
    return baixo < 1 ? { alto: t.y - baixo, calcanhar: -tras } : { alto: 0.085, calcanhar: 0.075 };
  }

  // gesto avulso: 'coletar' ou 'tiro'
  faz(nome) { this.gesto = { nome, t: 0 }; }

  // põe o clipe num ponto (0 a 1) com um peso por metade do corpo
  poe(nome, onde, cima, baixo) {
    const a = this.acoes[nome];
    if (!a) return;
    for (const [k, p] of [['cima', cima], ['baixo', baixo]]) {
      a[k].setEffectiveWeight(p);
      if (p > 0) a[k].time = clamp(onde, 0, 0.9999) * a.dura;
    }
  }

  update(p, dt) {
    if (!this.pronto) return;
    const g = this.group;
    g.position.set(p.x, p.z, p.y);
    // o corpo gira no máximo a 11 rad/s: mais que isso o quadril não acompanha o pé que está no chão
    const falta = Math.atan2(Math.sin(p.angle - (this.giro ?? p.angle)), Math.cos(p.angle - (this.giro ?? p.angle)));
    this.giro = p.angle - (Math.abs(falta) < 11 * dt ? 0 : falta - Math.sign(falta) * 11 * dt);
    g.rotation.y = Math.PI / 2 - this.giro; // o modelo olha para +Z
    const v = Math.hypot(p.vx, p.vy) / METRO;
    this.t = (this.t || 0) + dt;
    const passa = (nome, alvo, vel) => (this[nome] = lerp(this[nome] || 0, alvo, 1 - Math.exp(-dt * vel)));
    const nada = passa('nada', p.swimming ? 1 : 0, 6);
    const ar = passa('ar', !p.swimming && p.grounded === false && p.vz !== 0 ? 1 : 0, 14);
    const a = this.acoes, anda = passa('anda', suave(0.15, 0.9, v), 14);
    const chao = (1 - nada) * (1 - ar);
    // gesto do momento: golpe do Player, tiro de arco ou coleta
    let gesto = null, onde = 0, forca = 0;
    if (p.attack && GOLPE[p.weapon || 'facao']) {
      const t = p.attack.t, G = GOLPE[p.weapon || 'facao'];
      gesto = G.clipe; onde = noClipe(G.em, t);
      forca = suave(0, 0.08, t) * (1 - suave(0.38, 0.56, t));
      this.gesto = null;
    } else if (this.gesto) {
      const s = this.gesto;
      s.t += dt;
      if (s.nome === 'tiro') {
        gesto = TIRO.clipe; onde = lerp(TIRO.em[0], TIRO.em[1], s.t / TIRO.dura);
        forca = suave(0, 0.05, s.t) * (1 - suave(0.3, TIRO.dura, s.t));
        if (s.t > TIRO.dura) this.gesto = null;
      } else {
        const dura = a[s.nome].dura / 1.5;
        gesto = s.nome; onde = s.t / dura;
        forca = suave(0, 0.15, s.t) * (1 - suave(dura - 0.25, dura, s.t));
        if (s.t > dura || (v > 1.2 && s.t > 0.3)) this.gesto = null;
      }
    }
    const fc = forca * (1 - nada), fb = fc * (1 - anda) * (1 - ar);
    const w = (x) => [x * (1 - fc), x * (1 - fb)];
    this.poe('parado', (this.t / a.parado.dura) % 1, ...w(chao)); // andando, passo.js põe a marcha por cima
    this.poe('nadar', (this.bracada = ((this.bracada || 0) + dt * (0.5 + v * 0.35) / a.nadar.dura) % 1), ...w(nada));
    this.poe('pular', lerp(0.42, 0.72, clamp(0.5 - (p.vz || 0) / 720, 0, 1)), ...w(ar * (1 - nada)));
    for (const n of ['machado', 'espada', 'arco', 'coletar']) this.poe(n, onde, n === gesto ? fc : 0, n === gesto ? fb : 0);
    this.passo.devolve();
    this.mixer.update(0);
    this.passo.atualiza({ x: p.x, y: p.y, z: p.z, angulo: this.giro, dt, chao: this.chao, solo: p.grounded !== false && !p.swimming ? nada < 0.4 : chao > 0.62, agua: nada > 0.2, arma: nada < 0.5 && !(this.gesto && this.gesto.nome === 'coletar') ? (p.weapon === 'arco' ? 1 : -1) : 0, peso: { chao, cima: 1 - fc, baixo: 1 - fb } });
    this.fase = this.passo.fase; // 0 = pé esquerdo toca o chão, 0,5 = o direito
    // nadando: deita mais o corpo, girando em volta do quadril (que fica na linha d'água)
    const deita = 0.3 * nada;
    this.raiz.rotation.x = deita;
    this.raiz.position.set(0, 0.95 * (1 - Math.cos(deita)) + 0.17 * nada, -0.95 * Math.sin(deita));
    // arma na mão (guardada ao nadar e ao colher)
    const arma = nada > 0.5 || (this.gesto && this.gesto.nome === 'coletar') ? null : p.weapon || 'facao';
    for (const [n, o] of Object.entries(this.armas)) o.visible = n === arma;
    if (arma) this.empunha.atualiza(arma, this.armas[arma], (1 - fc) * (1 - nada), this.passo.corre * this.passo.anda, dt);
    this.rastreia(p, dt, this.armas[arma]);
  }

  rastreia(p, dt, arma) {
    for (const r of this.rastro) r.age += dt;
    this.rastro = this.rastro.filter((r) => r.age < 0.12);
    if (arma && p.attack && p.attack.t > 0.16 && p.attack.t < 0.33) {
      this.group.updateMatrixWorld(true);
      const y = arma.userData.ponta;
      this.rastro.unshift({ age: 0, a: arma.localToWorld(new THREE.Vector3(0, y, 0)), b: arma.localToWorld(new THREE.Vector3(0, y * 0.55, 0)) });
    }
    const pos = this.trailGeo.attributes.position, r = this.rastro;
    let n = 0;
    for (let k = 0; k < r.length - 1 && k < 24; k++) for (const q of [r[k].a, r[k + 1].a, r[k + 1].b, r[k].a, r[k + 1].b, r[k].b]) pos.setXYZ(n++, q.x, q.y, q.z);
    this.trailGeo.setDrawRange(0, n);
    this.trail.visible = n > 0;
    if (n) pos.needsUpdate = true;
  }
}
