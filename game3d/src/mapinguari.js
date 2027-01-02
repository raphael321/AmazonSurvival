import * as THREE from 'three';
import { loadGlb } from './assets.js';
import { afinaMaterial } from './real.js';
import { recorta } from './vista.js';
import { preparo } from './pelagem.js';
import { pele, globo } from './pele.js';
import { mechas, sombreia } from './mechas.js';
import { CorpoLenda } from './corpo-lenda.js';

// Corpo do Mapinguari: 2,7 m, curvado, braços compridos de preguiça-gigante, um olho na testa e a boca de pé na barriga.
// Modelo em tools/bichos/lendas.py (ossos sem rotação própria: +X frente, +Y cima, +Z direita). Aqui, o pelo e o movimento:
// os pés ficam plantados onde pisaram e o corpo passa por cima deles; as mãos vão a alvos, com o cotovelo saindo da conta.

const { Vector3: V, Quaternion: Q, Matrix4: M4 } = THREE, { clamp, lerp, smoothstep: sm } = THREE.MathUtils;
const X = new V(1, 0, 0), Y = new V(0, 1, 0), Z = new V(0, 0, 1), v3 = (x, y, z) => new V(x, y, z), _m = new M4(), _a = new V(), _q2 = new Q();

export const ALTURA = 130;
/** Tempos do ataque, em segundos do estado: usados aqui e nas regras (lendas.js). */
export const TEMPO = { grito: 3.0, abre: 0.75, fecha: 2.35, golpe: 1.75, toca: 0.86, cai: 4.6 };

const RAIZ = [0.030, 0.014, 0.008];

function penteado({ p, n, pelo, sorte, base: cor, osso }) {
  if (pelo < 0.3) return null;
  const { x, y } = p, z = Math.abs(p.z), l = Math.sign(p.z), dir = v3(-0.35, -1, 0);
  let compr = 12, larg = 1.9, cai = 1.0, levanta = 0.4, peso = 0.8;
  if (/^(Braco|Antebraco|Mao|Unhas)/.test(osso)) { // o braço está aberto no modelo: o pelo é penteado ao longo dele
    dir.set(-0.35, -0.85, l * 0.75); compr = osso.startsWith('Braco') ? 14 : osso.startsWith('Ante') ? 12 : 6; peso = 1; levanta = 0.34; if (n.y < -0.3 || n.x < -0.4) compr *= 1.3; cai = 0.45;
  } else if (/^(Cabeca|Queixo|Pescoco)/.test(osso) && z < 14) { compr = lerp(4.2, 10, sm(27 - x, 0, 13)); larg = lerp(0.9, 1.7, sm(27 - x, 0, 13)); dir.set(-1, -0.6, l * 0.45); peso = 1; levanta = 0.24; if (y < 105) { compr = Math.max(compr, 8); dir.set(-0.5, -1, l * 0.1); } }
  else if (/^(Coxa|Canela|Pe|Dedos)/.test(osso)) { compr = y < 14 ? 6.5 : 10; dir.set(-0.25, -1, 0); }
  else if (y > 88) { compr = 16; dir.set(-0.75, -0.8, l * 0.4); peso = 1; levanta = 0.32; }
  // o pelo da barriga desce das duas beiras e esconde a boca enquanto ela está fechada
  if (n.x > 0.35 && y > 44 && y < 100 && z < 15) { compr = 10.5; dir.set(0.1, -1, z < 8 ? -l * 0.25 : 0.1 * l); levanta = 0.22; peso = 1; larg = 1.6; }
  compr *= 0.45 + 0.55 * pelo;
  const claro = 0.62 + 0.95 * sorte() ** 1.8, cinza = (cor[0] + cor[1] + cor[2]) / 3, velho = sorte() < 0.12 ? 0.75 : 0.26; // barro escuro; uma ou outra mecha desbotada
  cor = cor.map((c) => lerp(c, cinza * 1.15, velho));
  return { compr, larg: larg * 0.82, dir, levanta, cai, peso, cor: [RAIZ.map((r, i) => r * 0.4 + cor[i] * 0.5), [cor[0] * claro * 1.05, cor[1] * claro, cor[2] * claro * 0.95]] };
}

let pronto = null; // o pelo é plantado uma vez, na abertura
export async function preparaMapinguari(base = '') {
  return (pronto ||= loadGlb(base, 'assets/bicho-mapinguari.glb'));
}

export class CorpoMapinguari extends CorpoLenda {
  constructor(scene, gltf) {
    super(scene, gltf);
    for (const o of this.malhas) {
      if (o.material.name === 'olho') { o.removeFromParent(); continue; }
      if (!o.material.userData.afinado) recorta(afinaMaterial(o.material));
      o.castShadow = o.receiveShadow = o.userData.move = true; o.frustumCulled = false;
      if (o.material.name === 'lingua') { o.material.roughness = 0.3; o.material.envMapIntensity = 0.5; o.castShadow = false; }
      if (o.material.name === 'mapinguari') {
        // duas camadas: o subpelo curto e cerrado, que cobre a pele, e as mechas compridas por cima
        const curto = (q) => { const r = penteado(q); return r && { ...r, compr: Math.min(5.5, r.compr * 0.5), larg: r.larg * 1.5, peso: 1, levanta: r.levanta * 0.8, cor: [r.cor[0], r.cor[1].map((c) => c * 0.6)] }; };
        this.mechas = [mechas(o, 1, X, { n: 17000, passos: 2, receita: curto, fios: 6, balanco: 0.08, semente: 3 }), mechas(o, 1, X, { n: 13500, passos: 4, receita: penteado, fios: 6, balanco: 0.35, peso: 7 })];
        sombreia(o, 0.34, 0.25, 0.6);
        this.pele = o; pele(o, { ...preparo(o, 1, X), len: 1 }, { tam: 5.5, forca: 0.55, rugas: 0.5 });
      }
    }
    // o olho: um só, fundo na testa, com a pálpebra que desce
    const c = v3(28.2, 116.6, 0);
    this.olho = globo(this.b.Cabeca, c, X, 2.85, { cor: '#5e2a08' });
    const cap = new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), mp = new THREE.MeshStandardMaterial({ color: '#130b08', roughness: 1, envMapIntensity: 0.04 }); recorta(mp);
    this.palpebras = [1, -1].map((s) => { const g = new THREE.Group(), o = new THREE.Mesh(cap, mp); o.scale.setScalar(3.02); if (s < 0) o.rotation.x = Math.PI; g.add(o); g.position.copy(c).sub(this.b.Cabeca.userData.p0); this.b.Cabeca.add(g); o.userData.move = true; return g; });
  }
  /** d: { x, y, z, a, speed, t, estado, te (segundos no estado), lado (1 ou -1, braço do golpe), olha (rad), ferida } */
  update(d, world, dt) {
    this.t += dt; const b = this.b, P = this.P, t = this.t, S = (n, a, r) => this.vai(n, a, r, dt), est = d.estado, te = d.te || 0, vel = d.speed || 0, anda = S('anda', clamp(vel / 45, 0, 1), 6), corre = S('corre', clamp((vel - 90) / 90, 0, 1), 4);
    this.group.position.set(d.x, d.z, d.y); this.group.rotation.y = -d.a; this.group.updateMatrixWorld(true);
    // ---- o que cada estado pede ----
    const G = est === 'grito' ? sm(te, 0.05, TEMPO.abre) * (1 - sm(te, TEMPO.fecha, TEMPO.grito)) : 0, recuo = est === 'grito' ? sm(te, 0, 0.35) * (1 - sm(te, 0.4, 0.8)) : 0;
    const grito = S('grito', G, 14), berra = est === 'grito' ? sm(te, TEMPO.abre - 0.15, TEMPO.abre + 0.1) * (1 - sm(te, TEMPO.fecha - 0.3, TEMPO.fecha)) : 0;
    let arma = 0, bate = 0; if (est === 'golpe') { arma = sm(te, 0, 0.62) * (1 - sm(te, 0.70, 0.90)); bate = sm(te, 0.70, 0.92) * (1 - sm(te, 1.12, TEMPO.golpe)); }
    const wGolpe = S('wGolpe', est === 'golpe' ? 1 - sm(te, 1.3, TEMPO.golpe) : 0, 16), lg = d.lado || 1;
    const cai = est === 'cai' ? sm(te, 0, 0.9) * (1 - sm(te, TEMPO.cai - 1.3, TEMPO.cai)) : 0, joelhos = S('cai', cai, 9);
    const fer = (this.fer = Math.max(0, (this.fer || 0) - dt * 2.8)); if (d.ferida) { this.fer = 1; d.ferida = 0; }
    const resp = Math.sin(t * (1.5 + 1.5 * corre + 2 * joelhos)), F = this.fase;
    // ---- passo: cada pé tem uma fase; no apoio não sai do lugar ----
    const larg = 17, passada = lerp(52, 92, corre) , ciclo = passada * 2; this.pisou.length = 0;
    if (vel > 3) this.fase += (vel * dt) / ciclo; const apoio = lerp(0.62, 0.52, corre), cs = Math.cos(d.a), sn = Math.sin(d.a), chao = (x, y) => { const g = world.floorAt ? world.floorAt(x, y, d.z + 40) : 0; return isFinite(g) ? g : d.z; };
    const lugar = (s, f) => { const x = d.x + cs * f - sn * s * larg, y = d.y + sn * f + cs * s * larg; return v3(x, chao(x, y), y); };
    if (!this.pes || Math.hypot(this.px - d.x, this.py - d.y) > 200) this.pes = [1, -1].map((s) => ({ s, p: lugar(s, s * 5), de: null, a: d.a, u: 1 })); this.px = d.x; this.py = d.y;
    for (const o of this.pes) {
      const f = (((F + (o.s > 0 ? 0 : 0.5)) % 1) + 1) % 1, voa = vel > 3 && f > apoio;
      if (voa) { if (!o.de) { o.de = o.p.clone(); o.a0 = o.a; } o.u = (f - apoio) / (1 - apoio); const alvo = lugar(o.s, passada * apoio * 0.95 + 2), e = o.u * o.u * (3 - 2 * o.u); o.p.lerpVectors(o.de, alvo, e); o.a = o.a0 + Math.atan2(Math.sin(d.a - o.a0), Math.cos(d.a - o.a0)) * e; }
      else if (o.de) { o.de = null; o.u = 1; this.pisou.push(o.s); }
      else if (vel <= 3) { // parado: ajeita um pé de cada vez se o corpo girou por cima dele
        const alvo = lugar(o.s, o.s * 5), l = Math.hypot(alvo.x - o.p.x, alvo.z - o.p.z), outro = this.pes[o.s > 0 ? 1 : 0];
        if (o.aj === undefined && l > 13 && outro.aj === undefined) { o.aj = 0; o.d0 = o.p.clone(); o.a0 = o.a; }
        if (o.aj !== undefined) { o.aj += dt / 0.42; const e = sm(o.aj, 0, 1); o.p.lerpVectors(o.d0, alvo, e); o.a = o.a0 + Math.atan2(Math.sin(d.a - o.a0), Math.cos(d.a - o.a0)) * e; o.u = Math.min(1, o.aj); if (o.aj >= 1) { o.aj = undefined; this.pisou.push(o.s); } }
      }
      o.alto = o.u < 1 ? Math.sin(Math.PI * o.u) * lerp(9, 15, corre) : 0;
    }
    if (vel > 3) for (const o of this.pes) o.aj = undefined;
    // ---- tronco: o peso cai no pé de apoio, os ombros viram contra a bacia ----
    const w = 2 * Math.PI * F, peso = Math.sin(w - 0.3) * anda, sobe = Math.cos(2 * w - 0.7) * anda;
    const incl = S('incl', lerp(0.17, 0.36, corre) + 0.05 * anda - 0.44 * grito + 0.16 * recuo + (est === 'golpe' ? -0.22 * arma + 0.42 * bate : 0) + 0.50 * joelhos + 0.12 * fer, 12);
    const giraP = S('giraP', (est === 'golpe' ? lg * (-0.45 * arma + 0.55 * bate) : 0) + 0.10 * fer, 14);
    const quad = b.Quadril; quad.position.copy(this.pos0.Quadril); quad.position.y += 1.2 * sobe - 2.2 * anda - 3 * corre + 5.5 * grito - 7 * recuo - 5 * bate - 25 * joelhos + 0.35 * resp; quad.position.z += -3.6 * peso; quad.position.x += -2 * grito + 4 * bate - 8 * joelhos;
    // chão torto: a bacia desce até o pé mais baixo
    const baixo = Math.min(...this.pes.map((o) => o.p.y)) - d.z; quad.position.y += S('baixo', clamp(baixo, -26, 14) * 0.85, 8);
    this.giraOsso('Quadril', 0.05 * peso, 0.13 * Math.sin(w) * anda, -incl * 0.35);
    this.giraOsso('Lombo', -0.06 * peso, -0.10 * Math.sin(w) * anda + giraP * 0.4, -incl * 0.35 + 0.02 * resp);
    this.giraOsso('Peito', -0.05 * peso, -0.12 * Math.sin(w) * anda + giraP * 0.6, -incl * 0.45 + 0.025 * resp);
    // ---- pernas ----
    const inv = _m.copy(this.group.matrixWorld).invert().clone(), qQ = this.gira('Quadril');
    for (const o of this.pes) {
      const l = o.s > 0 ? 'D' : 'E', s = o.s, volta = Math.atan2(Math.sin(d.a - o.a), Math.cos(d.a - o.a)), tornoz = o.p.clone().applyMatrix4(inv), rola = (o.rola = lerp(o.rola || 0, o.u < 1 ? Math.sin(Math.PI * o.u) * 0.5 - sm(o.u, 0.6, 1) * 0.25 : 0, 1 - Math.exp(-dt * 16))); // z do modelo aponta para a direita
      tornoz.y += P['Pe_E'].y + o.alto; tornoz.x -= 5 - 0; if (joelhos > 0.01) tornoz.x -= 12 * joelhos;
      const calc = (o.calc = lerp(o.calc || 0, vel > 3 && o.u === 1 ? sm((((F + (s > 0 ? 0 : 0.5)) % 1) + 1) % 1, apoio * 0.66, apoio) : 0, 1 - Math.exp(-dt * 16))); tornoz.y += 4.5 * calc; tornoz.x += 3 * calc;
      const q2 = this.alcanca('Quadril', `Coxa_${l}`, `Canela_${l}`, `Pe_${l}`, tornoz, v3(1, 0.1, s * 0.42), qQ);
      const qp = new Q().setFromAxisAngle(Y, volta - s * 0.14).multiply(_q2.setFromAxisAngle(Z, -rola - 0.42 * calc - 0.7 * joelhos)); b[`Pe_${l}`].quaternion.copy(q2).invert().multiply(qp); b[`Dedos_${l}`].quaternion.setFromAxisAngle(Z, 0.42 * calc + 0.5 * joelhos);
    }
    // ---- cabeça: olha para quem ele quer, estável ----
    const olha = S('olha', clamp(d.olha ?? 0.25 * Math.sin(t * 0.5) * (1 - anda), -0.9, 0.9), 4), cab = S('cab', incl * 0.8 + 0.42 * grito - 0.1 * bate - 0.25 * joelhos, 9), tr = berra * Math.sin(t * 47) * 0.035;
    this.giraOsso('Pescoco', tr, olha * 0.45, cab * 0.45 - 0.1 + 0.03 * resp); this.giraOsso('Cabeca', tr * 1.4 + 0.07 * Math.sin(t * 0.37), olha * 0.55, cab * 0.5);
    this.giraOsso('Queixo', 0, 0, -S('queixo', 0.05 + 0.55 * Math.max(grito, berra) + 0.28 * bate + 0.12 * fer + 0.1 * joelhos * (1 + resp), 14));
    // ---- braços ----
    const qT = this.gira('Peito');
    for (const s of [1, -1]) {
      const l = s > 0 ? 'D' : 'E', ph = w + (s > 0 ? Math.PI : 0), g = s === lg ? wGolpe : 0, o = `Ombro_${l}`; this.giraOsso(o, -s * (0.16 * grito + 0.25 * arma * (s === lg ? 1 : 0)), 0, 0.10 * Math.sin(ph) * anda);
      const qO = qT.clone().multiply(b[o].quaternion), A = this.onde(`Braco_${l}`);
      // pendurado: a mão balança ao lado do joelho, para a frente do corpo por causa da corcunda
      const solta = v3(A.x + 5 + (15 + 7 * corre) * Math.sin(ph) * anda + 4 * corre, A.y - 57 + 5 * corre + 2.5 * Math.max(0, Math.sin(ph)) * anda + 0.8 * resp, A.z + s * (9 + 1.5 * resp));
      const aberto = v3(A.x + 13, A.y + 14 + 2.5 * Math.sin(t * 9 + s), A.z + s * 46), mao = solta.lerp(aberto, grito), polo = v3(-0.8, -0.35, s * 0.75).lerp(v3(-0.5, -0.9, s * 0.25), grito);
      if (g > 0.001) { // golpe: ergue por trás da cabeça, desce de través até o outro lado
        const alto = v3(A.x - 6, A.y + 40, A.z + s * 24), meio = v3(A.x + 52, A.y - 4, A.z + s * 4), fim = v3(A.x + 34, A.y - 54, A.z - s * 34), u = sm(te, 0.68, 1.02), arco = v3().copy(alto).multiplyScalar((1 - u) ** 2).addScaledVector(meio, 2 * u * (1 - u) * 1.35 - 0.7 * u * (1 - u)).addScaledVector(fim, u * u);
        const h = sm(te, 0.0, 0.55); mao.lerp(arco, g * (te < 0.68 ? h : 1)); polo.lerp(v3(-0.3, 0.2, s), g);
      }
      if (joelhos > 0.001) mao.lerp(v3(A.x + 26, 6 + P['Mao_E'].y - 30, A.z + s * 8), joelhos), polo.lerp(v3(-0.7, 0.2, s * 0.8), joelhos);
      const q2 = this.alcanca(`Ombro_${l}`, `Braco_${l}`, `Antebraco_${l}`, `Mao_${l}`, mao, polo, qO);
      this.giraOsso(`Mao_${l}`, 0, 0, -0.10 + 0.85 * grito + (g ? g * (0.7 * arma - 0.5 * bate) : 0) + 0.12 * Math.sin(ph - 0.8) * anda + 0.9 * joelhos); this.giraOsso(`Unhas_${l}`, 0, 0, S(`unha${s}`, 0.06 + 0.42 * grito + 0.5 * arma * g - 0.25 * bate * g + 0.05 * Math.sin(t * 1.3 + s), 12)); void q2;
    }
    // ---- a boca da barriga: os beiços são duas portas ----
    const ab = S('boca', -0.95 + 0.05 * resp + 0.05 * anda * Math.sin(w * 2) + 1.85 * grito + 0.4 * fer + 0.3 * joelhos * (1 + resp) + 0.2 * arma, est === 'grito' ? 11 : 7) + berra * 0.05 * Math.sin(t * 31); this.aberta = ab;
    const porta = Math.max(ab, -0.25) * 0.62; this.giraOsso('Labio_E', 0, porta, 0); this.giraOsso('Labio_D', 0, -porta, 0);
    b.Labio_E.position.copy(this.pos0.Labio_E).add(_a.set(0, 0, -5.5 * ab)); b.Labio_D.position.copy(this.pos0.Labio_D).add(_a.set(0, 0, 5.5 * ab));
    b.Lingua.position.copy(this.pos0.Lingua).add(_a.set(-13 + 14 * Math.max(0, ab), 0.5 - 1.5 * Math.max(0, ab), 0)); this.giraOsso('Lingua', 0.14 * Math.sin(t * 5.3) * Math.max(0, ab), 0.16 * Math.sin(t * 3.7) * Math.max(0, ab), 0.10 * Math.sin(t * 6.1) * Math.max(0, ab));
    // ---- olho ----
    this.piscaEm = (this.piscaEm ?? 2) - dt; if (this.piscaEm < -0.18) this.piscaEm = 2 + Math.random() * 4; const pisca = this.piscaEm < 0 ? Math.sin((-this.piscaEm / 0.18) * Math.PI) : 0, fecha = S('palp', 0.42 - 0.36 * grito + 0.4 * joelhos + 0.5 * fer, 12) * (1 - pisca) + pisca;
    this.palpebras[0].rotation.z = lerp(1.05, -0.06, fecha * 0.75); this.palpebras[1].rotation.z = lerp(-0.95, -0.02, fecha);
    this.boca = v3(24, 72, 0).applyMatrix4(this.group.matrixWorld);
  }
}
