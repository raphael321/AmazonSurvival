import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { loadGlb } from './assets.js';
import { afinaMaterial } from './real.js';
import { veste, fios } from './veste.js';
import { Esqueleto } from './esqueleto.js';
import { Empunha } from './empunha.js';
import { fazLanca } from './lanca.js';
import { fazPicareta } from './picareta.js';
import { fazTocha } from './tocha.js';
import { fazFacao, fazMachado } from './ferramentas.js';
import { Passo } from './passo.js';
import { Maos } from './maos.js';

// Personagem de verdade: malha com esqueleto, roupa e gestos (modelos MakeHuman, CC0, preparados no
// Blender por tools/blender/exporta.py). As pernas e o tronco tocam clipes separados, para golpear
// andando. Andar, trotar e correr não vêm de clipe: saem da ficha de marcha.js e do chão, em passo.js.
// Quem manda no movimento continua sendo o Player; aqui só se desenha.
// Coordenadas do jogo (x, y sul, z cima) → three (x, z, y). 1 m = 48 unidades.

import { CorpoDoArco, ERGUE, SEGUE, Tiro } from './arco.js';
import { malhaDaFlecha } from './projetil.js';
import { RIO } from './nivel.js';

const SEM_TIRO = new Tiro();
const METRO = 48;
export const CORPOS = { m: 'assets/pessoa-m.glb', f: 'assets/pessoa-f.glb' };
const FERRAMENTAS = 'assets/ferramentas.glb';
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const suave = (a, b, v) => THREE.MathUtils.smoothstep(v, a, b);


const _X = new THREE.Vector3(1, 0, 0), _dobra = new THREE.Quaternion();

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
    this.rio ||= new THREE.Vector2(); // altura molhada (m) e quanto ainda está molhado
    this.rosto(raiz, corpo, topo);
    for (const o of corpo) veste(o, topo, this.pedido !== 'f', this.rio, this.olhos);
    // ferramentas presas aos ossos de pega (Y = cabo, Z = gume)
    this.armas = {};
    for (const [nome, mao, ponta] of [['facao', 'pega_d', 0.57], ['machado', 'pega_d', 0.6], ['picareta', 'pega_d', 0.56], ['tocha', 'pega_d', 0.47], ['espada', 'pega_d', 0.82], ['arco', 'pega_e', 0], ['lanca', 'pega_d', 1.38]]) {
      const o = nome === 'lanca' ? fazLanca(itens.scene) : nome === 'facao' ? fazFacao() : nome === 'machado' ? fazMachado() : nome === 'picareta' ? fazPicareta() : nome === 'tocha' ? fazTocha() : itens.scene.getObjectByName(nome).clone();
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
        if (tipo === 'scale' || /Hand(Index|Middle|Ring|Pinky|Thumb)/.test(osso) /* dedos: quem fecha a mão é fecha() */ || (tipo === 'position' && (osso !== 'Hips' || c.name === 'pular'))) continue;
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
    this.maos = new Maos(this, raiz);
    this.corpoArco = new CorpoDoArco(raiz, this.armas.arco, malhaDaFlecha());
    this.dedos = null;
    this.pronto = true;
  }

  // marca, na pele da cabeça, a distância até o cabelo (a raiz desbota em vez de acabar em linha) e solta fios por cima da casca
  rosto(raiz, corpo, topo) {
    const acha = (r) => corpo.find((o) => r.test(o.material.name)), pele = acha(/^corpo/), cab = acha(/cabelo/), olho = acha(/olhos/);
    const metros = (o) => { const M = new THREE.Matrix4().makeRotationX(-Math.PI / 2).multiply(o.skeleton.boneInverses[0]), a = o.geometry.attributes.position, L = []; for (let i = 0; i < a.count; i++) L.push(new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(M)); return L; };
    this.olhos = null;
    if (olho) { // centro e frente de cada olho
      const P = metros(olho), E = [1, -1].map((s) => new THREE.Box3().setFromPoints(P.filter((v) => v.x * s > 0)));
      this.olhos = E.map((b) => new THREE.Vector3((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, b.max.z));
    }
    if (!pele || !cab) return;
    const H = metros(cab), casa = new Map(), C = 0.03, ch = (v) => `${Math.floor(v.x / C)},${Math.floor(v.y / C)},${Math.floor(v.z / C)}`;
    for (const v of H) { const k = ch(v); if (!casa.has(k)) casa.set(k, []); casa.get(k).push(v); }
    const S = metros(pele), a = new Float32Array(S.length).fill(1);
    S.forEach((v, i) => {
      if (topo - v.y > 0.34) return;
      let m = 1;
      for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const h of casa.get(ch({ x: v.x + x * C, y: v.y + y * C, z: v.z + z * C })) || []) m = Math.min(m, h.distanceTo(v));
      a[i] = m;
    });
    pele.geometry.setAttribute('aCabelo', new THREE.BufferAttribute(a, 1));
    const cabeca = raiz.getObjectByName('Head'), f = fios(cab, H, topo, cabeca);
    if (f) { cabeca.add(f); }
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

  // dedos: a pose do modelo é de mão solta; segurando um cabo eles fecham em volta dele
  fecha(L, quanto, dt) {
    const d = (this.dedos ||= {}), m = (d[L] ||= { k: 0, ossos: ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb'].flatMap((f, i) => [1, 2, 3].map((j) => {
      const o = this.raiz.getObjectByName(`${L}Hand${f}${j}`);
      return o && { o, base: o.quaternion.clone(), ang: (f === 'Thumb' ? [14, 30, 38] : [50 - i * 2, 66, 46])[j - 1] };
    }).filter(Boolean)) });
    const k = lerp(m.k, quanto, 1 - Math.exp(-dt * 14));
    if (Math.abs(k - m.k) < 1e-4) return;
    m.k = k;
    for (const { o, base, ang } of m.ossos) o.quaternion.copy(base).multiply(_dobra.setFromAxisAngle(_X, (ang * k * Math.PI) / 180));
  }

  // gesto avulso: 'coletar'
  faz(nome, ponto = null) { this.gesto = { nome, t: 0, ponto }; } // ponto: lugar do que se pega, nas coordenadas do jogo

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
    const nada = passa('nada', p.swimming ? 1 : 0, 4);
    const ar = passa('ar', !p.swimming && p.grounded === false && p.vz !== 0 ? 1 : 0, 14);
    const a = this.acoes, anda = passa('anda', suave(0.15, 0.9, v), 14);
    const chao = 1 - ar;
    // gesto do momento: golpe do Player, tiro de arco ou coleta
    let gesto = null, onde = 0, forca = 0;
    if (p.attack) this.gesto = null; // golpe: quem anima é gesto.js, dentro de passo.js
    else if (this.gesto) {
      const s = this.gesto;
      s.t += dt;
      const dura = a[s.nome].dura / 1.5;
      gesto = s.nome; onde = s.t / dura;
      forca = suave(0, 0.15, s.t) * (1 - suave(dura - 0.25, dura, s.t));
      if (s.t > dura || (v > 1.2 && s.t > 0.3)) this.gesto = null;
    }
    // arco: o clipe vai até onde a corda foi puxada e espera ali; ao soltar, fica na pose e só então relaxa
    const T = p.tiro, atira = T && (T.mirando || (T.fase === 'solta' && T.t < 0.2)) && p.weapon === 'arco' && !p.attack;
    this.pArco = clamp((this.pArco || 0) + (atira ? dt / 0.3 : -dt / 0.45), 0, 1);
    const wArco = suave(0, 1, this.pArco);
    if (wArco > 0 && T) {
      const quer = T.mirando ? 0.13 + 0.05 * suave(0, ERGUE, T.t) + 0.22 * T.puxa : T.fase === 'solta' ? lerp(0.4, 0.5, T.t / SEGUE) : this.ondeArco;
      // flecha nova logo depois de um tiro: o braço volta para o começo do gesto em 0,3 s, não num quadro
      this.ondeArco = this.pArco > 0.1 && this.ondeArco !== undefined && quer < this.ondeArco ? Math.max(quer, this.ondeArco - 1.3 * dt) : quer; gesto = 'arco'; onde = this.ondeArco; forca = wArco;
    }
    // pegar: o corpo vem de reacao.js, com a mão no que se pega
    const S = this.gesto, colhe = S && S.nome === 'coletar' ? { w: forca, ponto: S.ponto ? new THREE.Vector3(S.ponto.x, S.ponto.z, S.ponto.y).divideScalar(METRO) : new THREE.Vector3(Math.cos(this.giro) * 26 + p.x, p.z + 6, Math.sin(this.giro) * 26 + p.y).divideScalar(METRO) } : null;
    if (gesto === 'coletar') { gesto = null; forca = 0; }
    const fc = forca * (1 - nada), fb = fc * (1 - anda) * (1 - ar);
    const w = (x) => [x * (1 - fc), x * (1 - fb)];
    this.poe('parado', (this.t / a.parado.dura) % 1, ...w(chao)); // andando, passo.js põe a marcha por cima
    this.poe('pular', lerp(0.42, 0.72, clamp(0.5 - (p.vz || 0) / 720, 0, 1)), ...w(ar));
    for (const n of ['arco', 'coletar']) this.poe(n, onde, n === gesto ? fc : 0, n === gesto ? fb : 0);
    this.corpoArco.devolve(); this.passo.devolve();
    this.mixer.update(0);
    this.passo.atualiza({ x: p.x, y: p.y, z: p.z, rio: RIO.z, angulo: this.giro, dt, chao: this.chao, solo: p.swimming ? false : p.grounded !== false || chao > 0.62, agua: nada > 0.2, nada, pressa: !!p.running, salta: p.salta, monta: p.monta?.pose, escalada: p.escalada, empurra: p.empurraCanoa, vz: p.vz, seco: p.subsolo, apoio: p.apoio, dor: p.dor, colhe, quer: p.cambaleia ? Math.hypot(p.vx - p.cambaleia.sobra[0], p.vy - p.cambaleia.sobra[1]) > 25 : v > 0.5, abatido: p.abatido, ataque: p.attack, armaNome: p.attack?.golpe?.livre ? 'maos' : p.weapon || 'facao', semGesto: !!this.gesto || wArco > 0 || (p.weapon === 'arco' && !p.attack?.golpe?.livre), arma: nada < 0.5 && !p.monta?.pose && !p.escalada && !(this.gesto && this.gesto.nome === 'coletar') ? (p.weapon === 'arco' && !p.attack?.golpe?.livre ? 1 : -1) : 0, peso: { chao, cima: 1 - fc, baixo: 1 - fb } });
    this.fase = this.passo.fase; // 0 = pé esquerdo toca o chão, 0,5 = o direito
    // o rio molha até onde a água chegou; fora dela a roupa seca de cima para baixo em uns dois minutos
    const agua = p.subsolo || p.monta?.pose?.canoa ? 0 : p.swimming ? 1.62 : Math.max(0, (RIO.z - p.z) / METRO), R = this.rio;
    if (agua > 0.03 && agua + 0.06 > R.x) { R.x = Math.min(1.9, Math.max(R.x, agua + 0.06)); R.y = 1; } else R.y = Math.max(0, R.y - dt / 130);
    if (R.y === 0) R.x = 0;
    // arma na mão (guardada ao nadar e ao colher)
    const pend = !!p.escalada || !!p.salta?.corda, livres = this.maos.atualiza(p), arma = nada > 0.5 || p.monta?.pose || pend || p.empurraCanoa || (this.gesto && this.gesto.nome === 'coletar') || p.semArma || livres ? null : p.weapon || 'facao';
    for (const [n, o] of Object.entries(this.armas)) o.visible = n === arma;
    if (arma) this.empunha.atualiza(arma, this.armas[arma], (1 - fc) * (1 - nada) * (1 - this.passo.gesto.peso) * (p.salta && p.salta.modo === 'sobe' ? 1 - this.passo.salto.solta : 1), this.passo.corre * this.passo.anda, dt, this.passo.gesto);
    const cabo = arma ? this.passo.gesto.cabo : 0;
    if (cabo > 0.01) this.passo.seguraCabo(...this.empunha.cabo(this.armas[arma]));
    this.passo.amacia(dt, arma, !!p.attack?.golpe?.livre, !!p.attack, arma !== 'arco' ? this.corpoArco.larga() : null);
    this.corpoArco.atualiza(arma === 'arco' ? wArco * (1 - nada) : 0, p.mira, T || SEM_TIRO, dt);
    const livre = p.attack?.golpe?.livre && this.passo.gesto; // mãos livres: quem fecha os dedos é o gesto
    const N = this.passo.pendura, corda = (L) => (p.escalada ? 1.25 * N.pega * (1 - 0.8 * N.solta[L]) : p.salta?.corda ? Math.max(0.2, 1.25 * (this.passo.salto.garra?.[L] ?? 0)) : 0);
    const garra = (L) => (p.empurraCanoa || p.monta?.pose?.canoa ? 1.04 * this.passo.remada.pega : p.monta?.pose ? 1.08 * this.passo.montado.pega : corda(L)); // punhos no pelo da nuca ou na corda
    this.fecha('Right', arma === 'arco' ? 0.55 * (this.corpoArco.segura || 0) * wArco : arma ? 1 : livre ? livre.pega('f') : garra('Right'), dt); this.fecha('Left', arma === 'arco' ? 1 : livre ? livre.pega('f', 1) : cabo || garra('Left'), dt);
  }
}
