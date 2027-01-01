import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { RIO } from './nivel.js';

// Física de personagem contra a forma REAL dos modelos (three-mesh-bvh):
// - corpo = cápsula, empurrada para fora dos triângulos (paredes, estacas, bancada...)
// - chão = raio vertical: pisa no tabuleiro da ponte, sobe degraus baixos sozinho
// - gravidade e pulo
// Coordenadas three: (x, altura, y do jogo). Os modelos estão instanciados com uma matriz
// (posição + giro + escala uniforme); a colisão é feita no espaço local de cada um.

const PASSA = -20; // tabuleiro da ponte coberto por um palmo d'água na cheia ainda serve de piso
export const STEP = 24; // degrau que o personagem sobe sem pular
const PONTA = 16; // a cabeceira mais alta da ponte passa do degrau comum: ali o passo é maior (só nos últimos 45 de cada ponta)
// e só no meio do tabuleiro: rente ao corrimão, o passo maior fazia subir na corda e cair na água
const naPonta = (b, x, y) => b && Math.abs((x - b.x) * b.dx + (y - b.y) * b.dy) > b.length / 2 - 45 && Math.abs((y - b.y) * b.dx - (x - b.x) * b.dy) < 15 ? PONTA : 0;
const BEIRA_PONTE = 13; // sobre o vão, quem anda no tabuleiro não passa daqui para o lado: o corrimão segura (pulando, passa)
const FRESTA = 8; // meia largura do vão entre tábuas da ponte que o pé cobre
export const DEEP = -6; // malha mais funda que isso está dentro d'água: não serve de piso para quem chega nadando
const DA_PE = 54; // com menos água que isto (1,12 m, no peito) a pessoa anda no fundo; cada bicho tem a sua medida em e.daPe
const GRAVITY = 1500;
const PULO = 350; // sobe 0,85 m
const cai = (e, dt) => { e.z += (e.vz - (GRAVITY * dt) / 2) * dt; e.vz -= GRAVITY * dt; }; // conta exata da queda: a altura do pulo não depende da taxa de quadros

const bvhCache = new Map();
export function bvhFor(model) {
  let b = bvhCache.get(model);
  if (!b) {
    b = new MeshBVH(model.geometry);
    bvhCache.set(model, b);
  }
  return b;
}

const _inv = new THREE.Matrix4();
const _seg = new THREE.Line3();
const _box = new THREE.Box3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const _ray = new THREE.Ray();
const _o = new THREE.Vector3(), _d = new THREE.Vector3();

export class Physics {
  constructor(world) {
    this.world = world;
  }

  // só o que tem malha de colisão, guardado por um quarto de segundo: a varredura de todas as plantas em volta
  // era refeita a cada pé, a cada quadro, e custava mais de 1 ms
  solidos(x, y, r) {
    const S = this.world.streamer, v = S.stats.built + S.stats.disposed * 1e6, t = performance.now(), M = (this.perto ||= []), FOLGA = 160;
    let e = M.find((q) => q.v === v && t - q.t < 250 && Math.abs(q.x - x) + r <= q.r && Math.abs(q.y - y) + r <= q.r);
    if (!e) {
      e = { v, t, x, y, r: r + FOLGA, l: S.propsNear(x, y, r + FOLGA).filter((p) => p.phys) };
      if (M.length > 23) M.shift();
      M.push(e);
    }
    return e.l;
  }

  // corpos com malha perto de um ponto: { model, matrix, inverse, scale }
  bodiesNear(x, y, r = 260) {
    const w = this.world, out = [];
    // caverna: túnel/salão e paredes da boca (não dependem dos modelos do pool)
    const cave = w.cave;
    if (cave && cave.ready) {
      if (cave.body && cave.near2D(x, y, 300)) out.push(cave.body);
      if (cave.mouthBody && Math.hypot(x - cave.mouth.x, y - cave.mouth.y) < cave.mouthBody.raio + 40) out.push(cave.mouthBody); // a pedra vai mais longe nos fundos: com raio fixo entrava-se nela por trás
    }
    const models = w.pool.models;
    if (!models) return out;
    const take = (p) => {
      if (!p.phys || w.cut.has(p.id) || Math.abs(p.x - x) > r + (p.phys.reach || 0) || Math.abs(p.y - y) > r + (p.phys.reach || 0)) return;
      const model = p.phys.model || models[p.phys.name];
      if (!model) return;
      if (!p.phys.inverse) {
        p.phys.inverse = new THREE.Matrix4().copy(p.phys.m).invert();
        p.phys.scale = new THREE.Vector3().setFromMatrixScale(p.phys.m).x;
      }
      out.push({ model, bvh: bvhFor(model), m: p.phys.m, inv: p.phys.inverse, s: p.phys.scale, ponte: p.bridge || null, madeira: !!(p.tipo || p.bridge || p.sp?.startsWith('tronco')) });
    };
    for (const p of this.solidos(x, y, r + 400)) take(p);
    for (const p of w.extras) take(p);
    for (const p of w.obras) take(p); // o que o jogador construiu (obras.js)
    for (const b of w.bridges.near(x, y)) if (b.prop) take(b.prop);
    return out;
  }

  // altura da malha de um corpo sob (x, y), abaixo de zTop
  alturaEm(b, x, y, zTop) {
    _o.set(x, zTop, y).applyMatrix4(b.inv);
    _d.set(0, -1, 0).transformDirection(b.inv);
    _ray.set(_o, _d);
    const hit = b.bvh.raycastFirst(_ray, THREE.DoubleSide);
    return hit ? hit.point.applyMatrix4(b.m).y : -Infinity;
  }

  /** Esta malha corta a linha deitada que sai de (x, y, z) por d unidades? */
  barra(b, x, y, z, dx, dy, d) {
    _ray.set(_o.set(x, z, y).applyMatrix4(b.inv), _d.set(dx, 0, dy).transformDirection(b.inv));
    const h = b.bvh.raycastFirst(_ray, THREE.DoubleSide);
    if (!h) return false;
    const q = h.point.applyMatrix4(b.m);
    return Math.hypot(q.x - x, q.z - y) < d;
  }

  // maior superfície de malha sob (x, y) que esteja abaixo de zTop
  meshGround(x, y, zTop, bodies) {
    let best = -Infinity;
    for (const b of bodies) {
      const zT = zTop + naPonta(b.ponte, x, y);
      let h = this.alturaEm(b, x, y, zT);
      if (b.ponte) {
        // fresta entre as tábuas: o pé é mais largo que ela. Só vale com tábua à frente E atrás (a mais baixa das
        // duas), assim a ponta da ponte não puxa ninguém para cima antes da hora
        const e = b.m.elements, l = Math.hypot(e[0], e[2]) || 1, ux = (e[0] / l) * FRESTA, uy = (e[2] / l) * FRESTA;
        h = Math.max(h, Math.min(this.alturaEm(b, x + ux, y + uy, zT), this.alturaEm(b, x - ux, y - uy, zT)));
      }
      if (h > best) best = h;
    }
    return best;
  }

  // chão sob o ponto para quem está na altura z: terreno ou malha (até um degrau acima)
  groundAt(x, y, z, bodies = this.bodiesNear(x, y)) {
    const h = this.world.field.H(x, y);
    // dentro da caverna o terreno é o teto: só a malha da caverna conta como chão
    const cave = this.world.cave;
    const terrain = cave && cave.inside(x, y, z) ? -Infinity : h; // dentro d'água o chão é o fundo do rio
    const mesh = bodies.length ? this.meshGround(x, y, z + STEP, bodies) : -Infinity;
    return Math.max(terrain, mesh);
  }

  // há malha para pisar perto da altura z? (tabuleiro sobre o rio, por exemplo)
  hasFooting(x, y, z, bodies) {
    return this.meshGround(x, y, z + STEP, bodies) > z - STEP * 2;
  }

  /** Há superfície de pedra atravessando o corpo, do joelho ao peito? */
  pedraNoCorpo(x, y, z, bodies) {
    for (const b of bodies) if (!b.ponte && this.alturaEm(b, x, y, z + 60) > z + STEP + 1) return true;
    return false;
  }

  /** Quanto a cápsula entra na malha, no pior ponto. */
  aperto(x, y, z, rad, height, bodies) {
    let pior = 0;
    for (const b of bodies) {
      if (b.ponte) continue;
      const r = rad / b.s;
      _seg.start.set(x, z + STEP + rad, y).applyMatrix4(b.inv);
      _seg.end.set(x, z + Math.max(STEP + rad, height - rad), y).applyMatrix4(b.inv);
      _box.makeEmpty(); _box.expandByPoint(_seg.start); _box.expandByPoint(_seg.end); _box.min.addScalar(-r); _box.max.addScalar(r);
      b.bvh.shapecast({ intersectsBounds: (box) => box.intersectsBox(_box), intersectsTriangle: (tri) => { pior = Math.max(pior, (r - tri.closestPointToSegment(_seg, _a, _b)) * b.s); } });
    }
    return pior;
  }

  // empurra a cápsula para fora dos triângulos (devolve se encostou em algo); só o deslocamento horizontal é aplicado
  pushOut(e, rad, height, bodies) {
    // entrada da ponte: quem vem andando rente ao corrimão é levado para o meio, onde o passo maior alcança a tábua.
    // Mede o avanço que a pessoa tentou dar, então quem está parado não desliza
    for (const { ponte: b } of bodies) {
      if (!b || !e.grounded || e.swimming) continue;
      const u = (e.x - b.x) * b.dx + (e.y - b.y) * b.dy, v = (e.y - b.y) * b.dx - (e.x - b.x) * b.dy, fora = Math.abs(u) - b.length / 2, sai = Math.abs(v) - BEIRA_PONTE;
      if (fora < -45 || fora > 30 || sai <= 0 || sai > 15) continue;
      const anda = e.naEntrada === b ? e.foraDaPonte - fora : 0;
      if (anda > 0.1) { const k = Math.sign(v) * Math.min(sai, anda, 4); e.x += b.dy * k; e.y -= b.dx * k; }
    }
    let encostou = false;
    for (let pass = 0; pass < 2; pass++) {
      for (const b of bodies) {
        const r = rad / b.s, passo = STEP + naPonta(b.ponte, e.x, e.y);
        // a base da cápsula começa acima do degrau: tábuas e pisos baixos não empurram
        _seg.start.set(e.x, e.z + passo + rad, e.y).applyMatrix4(b.inv);
        _seg.end.set(e.x, e.z + Math.max(passo + rad, height - rad), e.y).applyMatrix4(b.inv);
        const start0 = _seg.start.clone();
        _box.makeEmpty();
        _box.expandByPoint(_seg.start);
        _box.expandByPoint(_seg.end);
        _box.min.addScalar(-r);
        _box.max.addScalar(r);
        b.bvh.shapecast({
          intersectsBounds: (box) => box.intersectsBox(_box),
          intersectsTriangle: (tri) => {
            const dist = tri.closestPointToSegment(_seg, _a, _b);
            if (dist < r) {
              const dir = _b.sub(_a).normalize();
              _seg.start.addScaledVector(dir, r - dist);
              _seg.end.addScaledVector(dir, r - dist);
            }
          },
        });
        // deslocamento de volta ao mundo, só no plano do chão
        const moved = _seg.start.clone().applyMatrix4(b.m).sub(start0.applyMatrix4(b.m));
        e.x += moved.x;
        e.y += moved.z;
        if (moved.x !== 0 || moved.z !== 0) encostou = true;
      }
    }
    e.naEntrada = null;
    for (const { ponte: b } of bodies) {
      if (b && Math.abs(Math.abs((e.x - b.x) * b.dx + (e.y - b.y) * b.dy) - b.length / 2) < 60) { e.naEntrada = b; e.foraDaPonte = Math.abs((e.x - b.x) * b.dx + (e.y - b.y) * b.dy) - b.length / 2; }
      if (!b || !e.grounded || e.swimming || e.z < RIO.z + PASSA) continue;
      const u = (e.x - b.x) * b.dx + (e.y - b.y) * b.dy, v = (e.y - b.y) * b.dx - (e.x - b.x) * b.dy, sai = Math.abs(v) - BEIRA_PONTE;
      if (sai <= 0 || sai > 16 || Math.abs(u) > b.length / 2 || this.world.field.H(e.x, e.y) > e.z - STEP) continue;
      const k = Math.sign(v) * sai; e.x += b.dy * k; e.y -= b.dx * k;
    }
    if (this.world.cave) this.world.cave.segura(e);
    return encostou;
  }

  // integra a altura: gravidade, pouso, sobe degraus suavemente, pulo
  // está em água funda sem nada para pisar (ponte, pedra)?
  inDeepWater(x, y, z, funda = DA_PE) {
    if (this.world.field.A(x, y) >= -funda) return false;
    if (this.world.cave && this.world.cave.inside(x, y, z)) return false;
    const bodies = this.bodiesNear(x, y);
    if (!bodies.length) return true;
    return !(this.meshGround(x, y, z + STEP, bodies) > RIO.z + (bodies.some((b) => b.ponte) ? PASSA : DEEP));
  }

  stepZ(e, dt) {
    if (e.vz === undefined) e.vz = 0;
    // nada só quando não dá mais pé; para voltar a andar, precisa de um pouco menos de água (senão fica trocando na divisa)
    const daPe = e.daPe ?? DA_PE, boia = RIO.z + (e.swimDepth ?? -56);
    if (this.inDeepWater(e.x, e.y, e.z, e.swimming ? daPe - 5 : daPe)) {
      // quem vem de cima (barranco, ponte, pulo) cai até entrar na água; só então ela segura o corpo
      if (!e.swimming && e.z > boia + 8) {
        e.wantJump = false;
        cai(e, dt);
        e.grounded = false;
        return e.z;
      }
      if (!e.swimming) e.swimT = 0;
      e.swimming = true;
      e.swimT += dt;
      // empuxo e arrasto: afunda com a força da queda e volta, sem tranco
      const alvo = boia + Math.sin(e.swimT * 2.4) * 1.2, n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
      for (let i = 0; i < n; i++) { e.vz += (30 * (alvo - e.z) - 9 * e.vz - 0.012 * e.vz * Math.abs(e.vz)) * h; e.z += e.vz * h; }
      e.grounded = true;
      e.wantJump = false;
      return e.z;
    }
    if (e.swimming) e.vz = 0;
    e.swimming = false;
    // rede de segurança: ninguém cai para fora do mundo
    const cv = this.world.cave, fundo = (cv && cv.ready ? Math.min(-100, cv.hall.floor) : -100) - 250;
    if (e.z < fundo) { e.z = this.world.groundZ(e.x, e.y); e.vz = 0; e.grounded = true; return e.z; }
    const g = this.groundAt(e.x, e.y, e.z);
    if (e.wantJump && e.grounded) e.vz = PULO;
    e.wantJump = false;
    // descendo encosta andando: acompanha o chão (sem "pulinhos"); queda maior vira queda de verdade
    if (e.vz <= 0 && e.grounded && e.z > g && e.z - g < STEP * 1.2) {
      // na ladeira fica colado; o degrau de até 60 cm desce em uns quatro quadros, como sobe: num quadro só o corpo dava um tranco para baixo
      e.z -= Math.min(e.z - g, Math.max(360 * dt, (e.z - g) * (1 - Math.exp(-dt * 22))));
      return e.z;
    }
    if (e.vz > 0 || e.z > g + 2) {
      cai(e, dt);
      if (e.z <= g) { e.z = g; e.vz = 0; e.grounded = true; } else e.grounded = false;
    } else {
      e.z += (g - e.z) * (1 - Math.exp(-dt * 22)); // degrau: sobe suave, sem teleporte
      e.vz = 0;
      e.grounded = true;
    }
    return e.z;
  }
}

// mede a altura do tabuleiro de um modelo de ponte (raios de cima ao longo do eixo)
export function deckHeight(model) {
  const bvh = bvhFor(model);
  const bb = model.geometry.boundingBox;
  const ys = [];
  for (let k = 1; k < 10; k++) {
    const x = bb.min.x + ((bb.max.x - bb.min.x) * k) / 10;
    _ray.set(new THREE.Vector3(x, bb.max.y + 1, (bb.min.z + bb.max.z) / 2), new THREE.Vector3(0, -1, 0));
    const hit = bvh.raycastFirst(_ray, THREE.DoubleSide);
    if (hit) ys.push(hit.point.y);
  }
  ys.sort((a, b) => a - b);
  return ys.length ? ys[Math.floor(ys.length / 2)] - bb.min.y : (bb.max.y - bb.min.y) * 0.5;
}
