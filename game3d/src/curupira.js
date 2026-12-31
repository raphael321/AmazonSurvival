import * as THREE from 'three';
import { loadGlb } from './assets.js';
import { afinaMaterial } from './real.js';
import { recorta } from './vista.js';
import { preparo } from './pelagem.js';
import { pele, globo } from './pele.js';
import { mechas, sombreia } from './mechas.js';
import { CorpoLenda } from './corpo-lenda.js';

// Corpo do Curupira: 1,25 m, ágil, coberto de pelo, cabelo cor de fogo e os pés virados para trás. Um ser antigo da mata:
// não é criança nem usa traje de povo nenhum. Modelo em tools/bichos/lendas.py.

const { Vector3: V, Quaternion: Q, Matrix4: M4 } = THREE, { clamp, lerp, smoothstep: sm } = THREE.MathUtils;
const X = new V(1, 0, 0), Y = new V(0, 1, 0), Z = new V(0, 0, 1), v3 = (x, y, z) => new V(x, y, z), _m = new M4(), _q2 = new Q();
const vira = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function cabelo({ p, n, pelo, sorte }) {
  if (p.y < 45.5) { const f = sm(p.y, 41.5, 46); return pelo < 0.05 || p.x > 3 ? null : { compr: lerp(2.6, 1.1, f), larg: 0.45, dir: v3(-0.2, -1, 0), levanta: 0.22, cai: 0.7, peso: lerp(0.9, 0.25, f), cor: [[0.02, 0.01, 0.006], [0.05, 0.025, 0.013]] }; } // penugem do pescoço: o pelo do corpo sobe ralo, sem gola
  if (pelo < 0.05) return null;
  const z = Math.abs(p.z), l = (Math.sign(p.z) || 1) * (sorte() < 0.5 * (1 - sm(z, 0.3, 2.6)) ? -1 : 1), frente = sm(p.x, 2, 7), nuca = sm(51, 46, p.y);
  // labareda: sobe da testa e corre para trás; nos lados e na nuca desce até as costas
  const dir = v3(-1.0 - 0.3 * frente, lerp(0.75, -0.9, Math.max(nuca, sm(z, 2.2, 4.4) * 0.8)), l * (0.25 + 0.35 * sm(z, 1, 4)));
  // uma parte dos fios da frente cai sobre a testa e esconde a risca
  const franja = frente > 0.25 && sm(pelo, 0.05, 0.9) < 0.95 && sorte() < 0.55; if (franja) dir.set(0.35, -0.75, l * (1.4 * sorte()));
  const f = 0.8 + 0.5 * sorte(), cinza = sorte() < 0.10 + 0.32 * sm(z, 1.6, 4.2) * sm(p.x, -1, 4);
  return { compr: lerp(9.5, 15, sorte()) * lerp(1, 0.7, frente) * (franja ? 0.16 + 0.2 * sorte() : lerp(0.16, 1, sm(pelo, 0.05, 0.75))), larg: (cinza ? 0.5 : 1) * lerp(0.22 + 0.7 * frente, 1.05 + 0.35 * frente, sm(pelo, 0.05, 0.7)), dir, levanta: franja ? 0.45 : lerp(0.75, 0.32, nuca), cai: 0.62, peso: 1, cor: cinza ? [[0.045, 0.03, 0.022], [0.21 * f, 0.135 * f, 0.085 * f]] : [[0.030, 0.009, 0.005], [0.27 * f, 0.040 * f, 0.007]] };
}

/** Reforço no alto da testa, onde o cabelo se abre para os dois lados e a pele aparecia. */
const risca = (q) => { const { p, pelo } = q; if (pelo < 0.1 || p.x < -0.5 || Math.abs(p.z) > 2.2) return null; const r = cabelo(q); if (r && q.sorte() < 0.45) r.dir.set(0.9, 0.5, (q.sorte() - 0.5) * 2.4), (r.compr = 1.7); return r && { ...r, larg: Math.max(r.larg, 0.9), compr: r.compr < 4.5 ? Math.min(r.compr, 1.7) : r.compr, levanta: 0.3 }; };

/** Sobrancelha de velho, comprida e desgrenhada, e uns fios brancos no queixo: nascem onde o alfa da cor é baixinho (lendas.py). */
function branca({ p, pelo, sorte }) {
  if (pelo < 0.02 || pelo > 0.05 || p.x < 3) return null;
  const l = Math.sign(p.z) || 1, z = Math.abs(p.z), c = 0.5 + 0.7 * sorte(), cor = [[0.10, 0.085, 0.07], [0.42 * c, 0.37 * c, 0.30 * c]];
  if (p.y > 48) return { compr: lerp(1.0, 1.9, sm(z, 1.2, 2.7)) * (0.6 + 0.7 * sorte()), larg: 0.17, dir: v3(0.1, lerp(0.35, -0.12, sm(z, 1, 2.6)), l), levanta: 0.5, cai: 0.55, peso: 0.5, cor };
  return { compr: lerp(1.2, 3.6, sorte() ** 1.5), larg: 0.13, dir: v3(0.25, -1, -l * 0.25), levanta: 0.12, cai: 1.4, peso: 0.13, cor };
}

function pelagem({ p, n, pelo, sorte, base: cor, osso }) {
  if (pelo < 0.12) return null;
  const l = Math.sign(p.z) || 1, dir = v3(-0.3, -1, 0); let compr = 2.6, larg = 0.95, levanta = 0.26, peso = 1;
  if (/^(Braco|Antebraco|Mao)/.test(osso)) { dir.set(-0.3, -0.85, l * 0.5); compr = osso.startsWith('Ante') ? 3.6 : 2.6; if (n.x < -0.2) compr *= 1.35; levanta = 0.24; }
  else if (/^(Pescoco|Cabeca)/.test(osso)) { compr = 3.4; dir.set(p.x > 1 ? 0.2 : -0.5, -1, l * 0.4); peso = 1; }
  else if (/^(Coxa|Canela|Pe)/.test(osso)) compr = osso.startsWith('Coxa') ? 2.8 : 2.4;
  // no peito e na barriga o pelo é ralo e a pele aparece; nos ombros e nas costas, cerrado
  else if (n.x > 0.2) { const meio = sm(n.x, 0.2, 0.8); compr = lerp(3.4, 1.9, meio); peso = 1; dir.set(0.1, -1, -l * 0.35); if (p.y > 40.5) { compr = 3.2; peso = 1; dir.set(0.15, -1, l * 0.15); } if (p.y < 28) { compr = 3.0; peso = 1; } }
  else if (p.y > 33) { compr = 4.2; dir.set(-0.45, -1, l * 0.3); }
  else compr = 3.4;
  compr *= 0.6 + 0.8 * sorte(); // comprimentos desencontrados: nada de barra
  const claro = 0.5 + 0.9 * sorte() ** 1.8, cinza = (cor[0] + cor[1] + cor[2]) / 3; cor = cor.map((c) => lerp(c, cinza * 1.05, 0.4)); // cor de terra: o vermelho é só do cabelo
  return { compr: compr * (0.25 + 0.75 * pelo), larg: larg * lerp(0.45, 1, pelo), dir, levanta, cai: 0.7, peso: peso * (0.3 + 0.7 * pelo), cor: [cor.map((c) => c * 0.4), [cor[0] * claro * 1.05, cor[1] * claro, cor[2] * claro * 0.9]] };
}

let pronto = null;
export async function preparaCurupira(base = '') { return (pronto ||= loadGlb(base, 'assets/bicho-curupira.glb')); }

export class CorpoCurupira extends CorpoLenda {
  constructor(scene, gltf) {
    super(scene, gltf); this.mechas = [];
    for (const o of this.malhas) {
      if (!o.material.userData.afinado) recorta(afinaMaterial(o.material));
      o.castShadow = o.receiveShadow = o.userData.move = true; o.frustumCulled = false;
      if (o.material.name === 'curupira') { this.mechas.push(mechas(o, 1, X, { n: 26000, passos: 2, receita: pelagem, fios: 5, balanco: 0.08 })); sombreia(o, 0.5, 0.1, 0.5); pele(o, { ...preparo(o, 1, X), len: 1 }, { tam: 2.2, forca: 0.45, rugas: 0.4 }); }
      if (o.material.name === 'rosto') { this.mechas.push(mechas(o, 1, X, { n: 11500, passos: 6, receita: cabelo, fios: 6, balanco: 0.5, semente: 5, brasa: 0.3 }), mechas(o, 1, X, { n: 16000, passos: 5, receita: risca, fios: 6, balanco: 0.4, semente: 23, brasa: 0.3 }), mechas(o, 1, X, { n: 70000, passos: 4, receita: branca, fios: 3, balanco: 0.12, semente: 11 })); sombreia(o, 0.2, 0.03, 0.4); pele(o, { ...preparo(o, 1, X), len: 1 }, { tam: 1.1, forca: 0.6, rugas: 0.8 }); }
    }
    this.olhos = [1, -1].map((s) => globo(this.b.Cabeca, v3(6.69, 50.01, s * 1.73), v3(1, 0, s * 0.06), 1.08, { cor: '#7d4614' }));
  }

  /** d: { x, y, z, a, speed, t, estado: 'parado' | 'agacha' | 'assobia', te, olha, cima } */
  update(d, world, dt) {
    this.t += dt; const b = this.b, P = this.P, t = this.t, S = (n, a, r) => this.vai(n, a, r, dt), est = d.estado, vel = d.speed || 0, anda = S('anda', clamp(vel / 40, 0, 1), 9), corre = S('corre', clamp((vel - 70) / 90, 0, 1), 7);
    this.group.position.set(d.x, d.z, d.y); this.group.rotation.y = -d.a; this.group.updateMatrixWorld(true);
    const ag = S('ag', est === 'agacha' ? 1 : 0, 7), ass = S('ass', est === 'assobia' ? 1 : 0, 8), resp = Math.sin(t * 2.1), vigia = (1 - anda) * (1 - ag);
    // ---- passo: o calcanhar vai na frente e a ponta do pé fica para trás, sem escorregar ----
    const larg = lerp(4.6, 3.2, corre) + 1.6 * ag, solto = clamp((vel - 170) / 160, 0, 1), ciclo = lerp(38, 92, corre) + 72 * solto, apoio = lerp(0.60, 0.30, corre) - 0.12 * solto, cs = Math.cos(d.a), sn = Math.sin(d.a); this.pisou.length = 0;
    if (vel > 3) this.fase += (vel * dt) / ciclo; const F = this.fase, fu = (s) => (((F + (s > 0 ? 0 : 0.5)) % 1) + 1) % 1;
    const chao = (x, y) => { const g = world.floorAt ? world.floorAt(x, y, d.z + 20) : 0; return isFinite(g) ? g : d.z; }, lugar = (s, f) => { const x = d.x + cs * f - sn * s * larg, y = d.y + sn * f + cs * s * larg; return v3(x, chao(x, y), y); };
    if (!this.pes || Math.hypot(this.px - d.x, this.py - d.y) > 90) this.pes = [1, -1].map((s) => ({ s, p: lugar(s, s * 2.5), de: null, a: d.a, u: 1 })); this.px = d.x; this.py = d.y;
    for (const o of this.pes) {
      const f = fu(o.s), voa = vel > 3 && f > apoio, e = (u) => u * u * (3 - 2 * u);
      if (voa) { if (!o.de) { o.de = o.p.clone(); o.a0 = o.a; } o.u = (f - apoio) / (1 - apoio); o.p.lerpVectors(o.de, lugar(o.s, ciclo * apoio * 0.5 + ciclo * (1 - f)), e(o.u)); o.a = o.a0 + vira(d.a - o.a0) * e(o.u); }
      else if (o.de) { o.de = null; o.u = 1; this.pisou.push(o.s); }
      else if (vel <= 3) {
        const alvo = lugar(o.s, o.s * 2.5), longe = Math.hypot(alvo.x - o.p.x, alvo.z - o.p.z), outro = this.pes[o.s > 0 ? 1 : 0];
        if (o.aj === undefined && (longe > 4.5 || Math.abs(vira(d.a - o.a)) > 0.7) && outro.aj === undefined) { o.aj = 0; o.d0 = o.p.clone(); o.a0 = o.a; }
        if (o.aj !== undefined) { o.aj += dt / 0.22; const k = sm(o.aj, 0, 1); o.p.lerpVectors(o.d0, alvo, k); o.a = o.a0 + vira(d.a - o.a0) * k; o.u = Math.min(1, o.aj); if (o.aj >= 1) { o.aj = undefined; this.pisou.push(o.s); } }
      }
      o.alto = o.u < 1 ? Math.sin(Math.PI * o.u) * lerp(3.5, 9, corre) : 0;
    }
    if (vel > 3) for (const o of this.pes) o.aj = undefined;
    // ---- tronco ----
    const w = 2 * Math.PI * F, peso = Math.sin(w + 0.4) * anda, pulo = Math.cos(2 * w - lerp(0.6, 2.2, corre)) * anda;
    const incl = S('incl', 0.10 * vigia + 0.12 * anda + 0.34 * corre + 0.72 * ag - 0.10 * ass, 9), q = b.Quadril;
    q.position.copy(this.pos0.Quadril); q.position.y += lerp(0.5, 1.7, corre) * pulo - 1.1 * vigia - 1.0 * anda - 1.6 * corre - 13.2 * ag + 0.12 * resp; q.position.z -= 1.0 * peso * (1 - 0.6 * corre) - 0.7 * vigia * Math.sin(t * 0.45); q.position.x -= 3.2 * ag;
    q.position.y += S('baixo', clamp(Math.min(...this.pes.map((o) => o.p.y)) - d.z, -14, 8) * 0.85, 12);
    this.giraOsso('Quadril', 0.05 * peso, 0.16 * Math.sin(w) * anda, -incl * 0.4); this.giraOsso('Lombo', -0.05 * peso, -0.12 * Math.sin(w) * anda, -incl * 0.35); this.giraOsso('Peito', -0.03 * peso, -0.16 * Math.sin(w) * anda, -incl * 0.25 - 0.03 * resp);
    // ---- pernas: o pé aponta para trás ----
    const inv = _m.copy(this.group.matrixWorld).invert().clone(), qQ = this.gira('Quadril');
    for (const o of this.pes) {
      const l = o.s > 0 ? 'D' : 'E', s = o.s, f = fu(s), torn = o.p.clone().applyMatrix4(inv), volta = vira(d.a - o.a), solta = vel > 3 && o.u === 1 ? sm(f, apoio * 0.55, apoio) : 0;
      // no fim do apoio o calcanhar, que vai na frente, sobe e a ponta do pé segura o chão
      const rola = (o.rola = lerp(o.rola ?? 0, 0.75 * solta + (o.u < 1 && vel > 3 ? 0.95 * Math.sin(Math.PI * Math.min(1, o.u * 1.15 + 0.12)) * (1 - o.u) : 0) + 0.32 * ag, 1 - Math.exp(-dt * lerp(16, 22, corre)))); torn.y += P.Pe_E.y + o.alto + 5.2 * Math.sin(rola);
      const q2 = this.alcanca('Quadril', `Coxa_${l}`, `Canela_${l}`, `Pe_${l}`, torn, v3(1, 0.1, s * lerp(0.22, 0.75, ag)), qQ);
      const qp = new Q().setFromAxisAngle(Y, volta + s * (0.16 + 0.3 * ag)).multiply(_q2.setFromAxisAngle(Z, rola)); b[`Pe_${l}`].quaternion.copy(q2).invert().multiply(qp); this.giraOsso(`Dedos_${l}`, 0, 0, -rola * 0.8);
    }
    // ---- cabeça: curiosa e parada no ar, como a de um bicho ----
    this.quando = (this.quando ?? 1) - dt; if (this.quando < 0) { this.quando = 1.2 + Math.random() * 2.6; this.tomba = (Math.random() - 0.5) * 0.7; }
    const olha = S('olha', clamp(d.olha ?? 0, -1.1, 1.1), 7), tomba = S('tomba', (this.tomba || 0) * vigia, 9), cab = S('cab', incl * 0.95 - (d.cima ?? 0) - 0.62 * ag * (d.encara ? 0 : 1), 9);
    this.giraOsso('Pescoco', tomba * 0.4, olha * 0.45, cab * 0.45); this.giraOsso('Cabeca', tomba * 0.6, olha * 0.55, cab * 0.55 + 0.02 * resp);
    // ---- braços ----
    const qT = this.gira('Peito'), boca = this.onde('Cabeca').add(v3(8.2, 0.2, 0).applyQuaternion(this.gira('Cabeca')));
    for (const s of [1, -1]) {
      const l = s > 0 ? 'D' : 'E', ph = w + (s > 0 ? Math.PI : 0), sw = Math.sin(ph); this.giraOsso(`Ombro_${l}`, 0, 0.12 * sw * anda, 0); const qO = qT.clone().multiply(b[`Ombro_${l}`].quaternion), A = this.onde(`Braco_${l}`);
      const mao = v3(A.x + 1.6 + 6.5 * sw * anda, A.y - 18.6 + 1.2 * anda * Math.max(0, sw) + 0.2 * resp, A.z + s * (3.6 - 0.8 * anda)); mao.lerp(v3(A.x + 2.5 + 11 * sw, A.y - 10 + 5 * sw, A.z + s * 1.0), corre);
      const pega = v3(A.x + 11.5 + 1.1 * Math.sin(t * 5.1 + s), A.y - 12.5 + 1.0 * Math.sin(t * 6.7 + s * 2), s * (2.2 + 1.1 * Math.sin(t * 4.3 + s * 1.4))); mao.lerp(pega, ag); // desembaraça o cipó
      const polo = v3(-1, -0.25, s * 0.45).lerp(v3(-0.4, -0.5, s), ag); if (s > 0 && ass > 0.001) { mao.lerp(boca.clone().add(v3(4.2, -7.0, 3.4)), ass); polo.lerp(v3(0.1, -0.9, 0.8), ass); }
      this.alcanca(`Ombro_${l}`, `Braco_${l}`, `Antebraco_${l}`, `Mao_${l}`, mao, polo, qO);
      this.giraOsso(`Mao_${l}`, 0, s * -0.2 * ag, 0.12 + 0.35 * corre + 0.35 * ag * (1 + 0.3 * Math.sin(t * 7 + s)) + (s > 0 ? 0.5 * ass : 0));
    }
  }
}
