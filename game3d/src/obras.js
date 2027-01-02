import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadGlb, toFloat } from './assets.js';
import { bvhFor } from './physics3d.js';
import { materialDeObra, carregaTexturasDeObra } from './obra-material.js';
import { Casa, ALTO, camadaDe, deBorda } from './casa.js';
import { ITENS, OBRAS, Mochila, mochila } from './itens.js';
import { RIO, CHEIA, alagada } from './nivel.js';

// Construções: a peça fantasma que encaixa, colocar, desmontar, abrir porta, baú, rede e fogueira.
// As regras de encaixe ficam em casa.js. O desenho é do PropPool, como a mata: cada peça é um objeto de world.obras
// com matriz e corpo de colisão. Só o que se mexe (porta, peça caindo ou assentando) tem malha própria.
const M = 48, ESTEIO = 3.3 * M, DOBRADICA = -0.51, ABERTA = -1.75, LONGE = 5200, PERTO = 900, ALCANCE = 6.5 * M, MEIA = 1.5 * M, VAO = 0.5 * M; // meia peça de paliçada e meio vão do portão
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _raio = new THREE.Ray(), Y = new THREE.Vector3(0, 1, 0);

// ---------- corpos de colisão, em metros: caixas, não a malha (ninguém engancha em nó de corda) ----------
const caixa = (x0, x1, y0, y1, z0, z1) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
const prisma = (pts, z0, z1) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))), { depth: z1 - z0, bevelEnabled: false }).translate(0, 0, z0); g.setIndex([...Array(g.attributes.position.count).keys()]); return g; };
const F = 1.5, P = [-0.11, 0.04], girado = (g) => g.rotateY(-Math.PI / 2); // perfil desenhado em x passa a correr em z
const DENTRO = [1, 1.27, 1.15]; // a escada entre dois andares é a de fora esticada até a altura da parede, com o pé uns 5 cm dentro da tábua
const moldeDe = (tipo, vaga) => (tipo === 'escada' && vaga?.[2] > 0 ? 'escada_dentro' : tipo);
const CORPOS = {
  fundacao: [caixa(-F, F, -0.22, 0, -F, F), ...[-1.25, 1.25].flatMap((x) => [-1.25, 1.25].map((z) => caixa(x - 0.12, x + 0.12, -3.6, -0.2, z - 0.12, z + 0.12)))],
  piso: [caixa(-F, F, -0.18, 0, -F, F)],
  parede: [caixa(-F, F, 0, ALTO, ...P)],
  parede_porta: [caixa(-F, -0.52, 0, ALTO, ...P), caixa(0.52, F, 0, ALTO, ...P), caixa(-0.52, 0.52, 2.1, ALTO, ...P)],
  parede_janela: [caixa(-F, F, 0, 1.02, ...P), caixa(-F, F, 1.94, ALTO, ...P), caixa(-F, -0.58, 1.02, 1.94, ...P), caixa(0.58, F, 1.02, 1.94, ...P)],
  porta: [caixa(0.02, 1.02, 0, 2.05, -0.05, 0.02)],
  telhado: [girado(prisma([[-F, 1.68], [-F, 1.84], [2.0, -0.14], [2.0, -0.3]], -F, F))],
  empena: [prisma([[-F, 0], [F, 0], [F, 1.68]], ...P)],
  escada: [girado(prisma([[-0.1, 0], [1.95, -2.25], [1.95, -2.5], [-0.1, -0.25]], -0.66, 0.66))],
  escada_dentro: [girado(prisma([[-0.1, 0], [1.95 * DENTRO[2], -ALTO], [1.95 * DENTRO[2], -ALTO - 0.2], [-0.1, -0.25]], -0.66, 0.66))],
  cerca: [caixa(-F, F, -0.1, 1.06, -0.03, 0.09)],
  bancada: [caixa(-0.95, 0.95, 0, 0.91, -0.44, 0.44)],
  bau: [caixa(-0.55, 0.55, 0, 0.55, -0.31, 0.31)],
  rede: [caixa(-1.48, -1.32, 0, 1.7, -0.08, 0.08), caixa(1.32, 1.48, 0, 1.7, -0.08, 0.08), caixa(-0.9, 0.9, 0.55, 0.75, -0.3, 0.3)],
  toco: [new THREE.CylinderGeometry(0.5, 0.56, 1.3, 12).translate(0, -0.03, 0)],
};
Object.assign(CORPOS, {
  palicada: [caixa(-F, F, -0.8, 2.5, -0.09, 0.09)],
  portao: [caixa(-F, -0.52, -0.8, 2.5, -0.09, 0.09), caixa(0.52, F, -0.8, 2.5, -0.09, 0.09)],
  portao_folha: [caixa(0.02, 1.03, 0.1, 2.4, -0.07, 0.06)],
});
const FOGO = { geometry: new THREE.CylinderGeometry(21, 24, 16, 10).translate(0, 6, 0) }; // a fogueira já vem em unidades do jogo
const corpo = (n) => { const g = mergeGeometries(CORPOS[n].map((c) => { const x = c.index ? c.toNonIndexed() : c; for (const k of Object.keys(x.attributes)) if (k !== 'position') x.deleteAttribute(k); return x; })); g.setIndex([...Array(g.attributes.position.count).keys()]); g.computeBoundingBox(); return { geometry: g }; };
const giroY = (a) => _q.setFromAxisAngle(Y, a);
const matriz = (x, y, z, a, s = M) => new THREE.Matrix4().compose(_v.set(x, z, y), giroY(a), _s.setScalar(s));

function materialFantasma() {
  return new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, uniforms: { uCor: { value: new THREE.Color() }, uT: { value: 0 }, uForca: { value: 1 } },
    vertexShader: 'varying vec3 vN, vP; void main() { vN = normalMatrix * normal; vec4 mv = modelViewMatrix * vec4(position, 1.0); vP = mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform vec3 uCor; uniform float uT, uForca; varying vec3 vN, vP;
void main() {
  vec3 n = normalize(vN), v = normalize(-vP); float beira = 1.0 - abs(dot(n, v));
  gl_FragColor = vec4(uCor * (0.10 + 0.28 * abs(n.y) + 0.45 * beira * beira), 0.42 + 0.30 * beira + 0.05 * sin(uT * 3.0));
  gl_FragColor.a *= uForca;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}

export class Obras {
  /** aviso(texto, ruim), som(nome, vol, tom), relva: Grass, impactos: Impactos, fogo: Campfire */
  constructor(scene, world, { aviso, som, relva, impactos, fogo }) {
    Object.assign(this, { scene, world, aviso, som, relva, impactos, fogo });
    this.casas = []; this.moveis = []; this.linhas = []; this.geo = {}; this.corpos = {}; this.anim = []; this.n = 0;
    this.modo = null; this.giro = 0; this.giroLivre = 0; this.mudou = false; this.lar = null; this.tDesmonta = 0;
    this.alvo = { pode: false, motivo: null, m: new THREE.Matrix4() };
    this.mat = materialDeObra(); this.matSolto = materialDeObra();
    this.fantasma = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), materialFantasma());
    this.molde = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.matSolto); // nasce na abertura para o shader ficar pronto
    this.molde.geometry.setAttribute('aPeca', new THREE.Float32BufferAttribute(new Float32Array(72).fill(0.5), 3));
    this.molde.castShadow = this.molde.receiveShadow = true;
    // o contorno fraco atravessa a folhagem: na mata fechada a peça inteira ficaria escondida
    const vulto = new THREE.Mesh(this.fantasma.geometry, materialFantasma()); vulto.frustumCulled = false; this.vulto = vulto;
    Object.assign(vulto.material, { depthFunc: THREE.GreaterDepth, depthWrite: false }); vulto.material.uniforms.uForca.value = 0.3; vulto.material.uniforms.uCor = this.fantasma.material.uniforms.uCor;
    this.fantasma.material.depthWrite = false; this.fantasma.add(vulto);
    for (const o of [this.fantasma, this.molde]) { o.visible = false; o.matrixAutoUpdate = false; o.frustumCulled = false; scene.add(o); }
    this.fogos = [{ x: fogo.x, y: fogo.y, z: fogo.z, cinza: fogo.cinza.geometry, grupo: null, tipo: 'fogueira' }]; this.aceso = this.fogos[0];
    for (const n of Object.keys(CORPOS)) this.corpos[n] = corpo(n);
    this.corpos.fogueira = FOGO; FOGO.geometry.computeBoundingBox();
    world.ocupado = (x, y, folga) => this.ocupa(x, y, folga);
    world.parede = (p, d) => this.parede(p, d);
    world.coberto = (x, y, z) => this.coberto(x, y, z); world.teto = (x, y) => this.teto(x, y);
  }

  async carrega(base = '') {
    const [gltf] = await Promise.all([loadGlb(base, 'assets/obras.glb'), carregaTexturasDeObra(base)]);
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const g = toFloat(o.geometry, o.matrixWorld), uv = g.attributes.uv.array;
      for (let i = 0; i < uv.length; i++) uv[i] *= 32;
      g.setAttribute('aPeca', g.attributes.color); g.deleteAttribute('color'); g.computeBoundingSphere(); g.computeBoundingBox();
      this.geo[o.name] = g;
    });
    for (const s of ['', '@lod']) { const g = this.geo['escada_dentro' + s] = this.geo['escada' + s].clone().scale(...DENTRO); g.computeBoundingSphere(); g.computeBoundingBox(); }
    const miudo = new Set(['galho', 'pedrinha', 'trouxa']);
    for (const [n, geo] of Object.entries(this.geo)) {
      if (n.endsWith('@lod') || n === 'canoa') continue; // a canoa se mexe: tem malha própria
      const m = miudo.has(n), corta = m ? 420 : PERTO, far = m ? 1500 : LONGE;
      this.world.pool.define('o:' + n, { geo, mat: this.mat, cast: true, far: corta });
      this.world.pool.define('o:' + n + '@lod', { geo: this.geo[n + '@lod'], mat: this.mat, cast: !m, near: corta, far });
    }
    this.geo.fogueira = this.fogo.base.geometry;
    { const f = this.geo.portao_folha.clone().translate(DOBRADICA, 0, 0), g = mergeGeometries([this.geo.portao, f]); g.computeBoundingSphere(); this.geoFantasma = { portao: g }; }
    this.world.pool.dirty = true;
  }

  // ---------- consultas ----------
  local(c, x, y, z = c.z) { const dx = (x - c.x) / M, dz = (y - c.y) / M, k = Math.cos(c.ang), s = Math.sin(c.ang); return [dx * k - dz * s, (z - c.z) / M, dx * s + dz * k]; }
  matrizDe(c, tipo, vaga, giro) {
    const [lx, ly, lz] = Casa.lugar(vaga), m = matriz(c.x, c.y, c.z, c.ang).multiply(_m.compose(_v.set(lx, ly, lz), giroY(giro * Math.PI / 2), _s.setScalar(1)));
    return tipo === 'porta' ? m.multiply(_m.makeTranslation(DOBRADICA, 0, 0)) : m;
  }

  /** Há assoalho ou móvel em cima deste ponto do chão? */
  ocupa(x, y, folga = 0) {
    if (this.sobCasa(x, y, folga)) return true;
    if (this.naLinha(x, y, folga)) return true;
    for (const q of this.moveis) if (q.noChao && !q.linha && Math.hypot(x - q.x, y - q.y) < (q.tipo === 'fogueira' ? 40 : 34) + folga) return true;
    return false;
  }

  /** O assoalho por cima deste ponto do chão: { x, y, z } (z embaixo dele) ou null. */
  assoalho(x, y, folga = 0) { const c = this.sobCasa(x, y, folga); return c ? { x: c.x, y: c.y, z: c.z + this.corpos.fundacao.geometry.boundingBox.max.y * M - 12 } : null; }
  sobCasa(x, y, folga = 0) {
    for (const c of this.casas) {
      if (Math.abs(x - c.x) > c.r + folga || Math.abs(y - c.y) > c.r + folga) continue;
      const [lx, , lz] = this.local(c, x, y), l = 1.5 + folga / M;
      for (const p of c.casa.pecas) if (p.tipo === 'fundacao' && Math.abs(lx - p.vaga[0] * 3) < l && Math.abs(lz - p.vaga[1] * 3) < l) return c;
    }
    return null;
  }
  /** Há paliçada neste ponto do chão? O portão aberto deixa o vão livre. */
  naLinha(x, y, folga = 0, fora = null) { return this.linhas.some((q) => !fora?.includes(q) && this.naPeca(q, x, y, folga)); }
  naPeca(q, x, y, folga) {
    const dx = x - q.x, dy = y - q.y, r = 10 + folga; if (Math.abs(dx) > MEIA + r || Math.abs(dy) > MEIA + r) return false;
    const s = dx * q.ux + dy * q.uy; if (q.folha && q.folha.peca.aberta && Math.abs(s) < VAO) return false;
    const k = Math.max(-MEIA, Math.min(MEIA, s)); return Math.hypot(dx - k * q.ux, dy - k * q.uy) < r;
  }

  /** O móvel deste tipo mais perto, até r unidades. A fogueira do acampamento conta. */
  perto(tipo, x, y, z, r = 150) {
    const L = tipo === 'fogueira' ? this.fogos.filter((f) => !alagada(f)) : this.moveis.filter((q) => q.tipo === tipo);
    let melhor = null, d = r;
    for (const q of L) { const e = Math.hypot(q.x - x, q.y - y, (q.z - z) * 0.8); if (e < d) { d = e; melhor = q; } }
    return melhor;
  }

  /** Está debaixo de telhado ou de piso de cima? */
  coberto(x, y, z) {
    for (const c of this.casas) {
      if (Math.abs(x - c.x) > c.r || Math.abs(y - c.y) > c.r) continue;
      const [lx, ly, lz] = this.local(c, x, y, z);
      for (const p of c.casa.pecas) if ((p.tipo === 'telhado' || p.tipo === 'piso') && p.vaga[2] * ALTO + 1 > ly && Math.abs(lx - p.vaga[0] * 3) < 1.5 && Math.abs(lz - p.vaga[1] * 3) < 1.6) return true;
    }
    return false;
  }

  /** Altura do telhado (ou do assoalho a céu aberto) sobre este ponto: é onde a chuva bate. null = nada construído. */
  teto(x, y) {
    let alto = null;
    for (const c of this.casas) {
      if (Math.abs(x - c.x) > c.r || Math.abs(y - c.y) > c.r) continue;
      const [lx, , lz] = this.local(c, x, y);
      for (const p of c.casa.pecas) {
        if (!['telhado', 'piso', 'fundacao'].includes(p.tipo) || Math.abs(lx - p.vaga[0] * 3) > 1.55 || Math.abs(lz - p.vaga[1] * 3) > 1.55) continue;
        const e = p.prop.m.elements; let z = p.prop.z;
        if (p.tipo === 'telhado') z += Math.max(0, 1.5 - ((x - e[12]) * e[8] + (y - e[14]) * e[10]) / (M * M)) * 0.57 * M + 6; // sobe da beira até a cumeeira
        if (alto === null || z > alto) alto = z;
      }
    }
    return alto;
  }

  /** Raio contra as construções, em coordenadas three. Devolve { d, prop, n } ou null. */
  raio(o, dir, max, serve = null) {
    let melhor = null;
    for (const p of this.world.obras) {
      if (!p.phys || (serve && !serve(p))) continue;
      const R = (p.phys.reach || 60) + 20, t = Math.max(0, Math.min(max, (p.x - o.x) * dir.x + (p.y - o.z) * dir.z + (p.z - o.y) * dir.y));
      if (Math.hypot(o.x + dir.x * t - p.x, o.z + dir.z * t - p.y) > R) continue;
      p.phys.inverse ||= p.phys.m.clone().invert(); p.phys.scale ||= _s.setFromMatrixScale(p.phys.m).x;
      _raio.origin.copy(o).applyMatrix4(p.phys.inverse); _raio.direction.copy(dir).transformDirection(p.phys.inverse);
      const h = bvhFor(p.phys.model).raycastFirst(_raio, THREE.DoubleSide);
      if (!h) continue;
      const d = h.distance * p.phys.scale;
      if (d < (melhor ? melhor.d : max)) melhor = { d, prop: p, n: h.face.normal.clone().transformDirection(p.phys.m) };
    }
    if (melhor && melhor.n.dot(dir) > 0) melhor.n.negate();
    return melhor;
  }
  /** Há parede, porta fechada ou assoalho entre o peito de quem joga e o corpo do bicho? */
  parede(p, d) {
    if (!this.casas.length && !this.linhas.length) return false;
    const o = new THREE.Vector3(p.x, (p.z || 0) + 55, p.y), v = new THREE.Vector3(d.x, (d.z || 0) + (d.jz || 0) + 30, d.y).sub(o), l = v.length();
    return l > 1 && !!this.raio(o, v.divideScalar(l), l, (q) => !!q.casa || !!q.linha || !!q.dono);
  }
  raioChao(o, dir, max) {
    const H = (t) => o.y + dir.y * t - Math.max(RIO.z, this.world.field.H(o.x + dir.x * t, o.z + dir.z * t));
    for (let t = 0; t < max; t += 14) if (H(t + 14) < 0) { let a = t, b = t + 14; for (let k = 0; k < 6; k++) { const m = (a + b) / 2; if (H(m) < 0) b = m; else a = m; } return b; }
    return null;
  }

  // ---------- erguer e tirar ----------
  prop(tipo, m, dados) {
    const molde = moldeDe(tipo, dados?.peca?.vaga), e = m.elements, b = this.corpos[molde].geometry.boundingBox, s = Math.hypot(e[0], e[1], e[2]);
    const p = { id: 'obra' + this.n++, kind: 'obra', tipo, molde, x: e[12], y: e[14], z: e[13], m, parts: [], ...dados };
    p.phys = { name: molde, model: this.corpos[molde], m, reach: Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z) * 1.42 * s };
    this.world.obras.push(p);
    return p;
  }
  mostra(p) {
    if (p.fechada || p.tipo === 'fogueira') return;
    p.parts = [['o:' + p.molde, p.m], ['o:' + p.molde + '@lod', p.m]]; this.world.pool.velho = true;
  }
  esconde(p) { const L = this.world.obras, i = L.indexOf(p); if (i >= 0) L.splice(i, 1); this.world.pool.velho = true; }

  malha(tipo, m) {
    const o = new THREE.Mesh(this.geo[tipo], this.matSolto); o.castShadow = o.receiveShadow = true; o.matrixAutoUpdate = false; o.matrix.copy(m); o.matrixWorldNeedsUpdate = true;
    this.scene.add(o); return o;
  }

  ergue(c, peca, ja) {
    const p = this.prop(peca.tipo, this.matrizDe(c, peca.tipo, peca.vaga, peca.giro), { casa: c, peca });
    peca.prop = p;
    c.r = Math.max(c.r, (Math.hypot(peca.vaga[0], peca.vaga[1]) * 3 + 4) * M);
    if (peca.tipo === 'porta') { p.fechada = p.m.clone(); p.malha = this.malha('porta', p.m); p.ang = peca.aberta ? ABERTA : 0; this.giraPorta(p); }
    if (ja) this.mostra(p); else this.assenta(p);
    return p;
  }
  poeMovel(tipo, m, dados = {}, ja) {
    const p = this.prop(tipo, m, dados);
    p.noChao = Math.abs(p.z - this.world.groundZ(p.x, p.y)) < 12;
    if (tipo === 'bau') { p.mochila = new Mochila(20); if (dados.itens) p.mochila.volta(dados.itens); p.mochila.ouve(() => { this.mudou = true; }); }
    if (tipo === 'fogueira') {
      p.grupo = this.fogo.copia(p.x, p.y, p.z); p.cinza = p.grupo.userData.cinza; this.scene.add(p.grupo); this.fogos.push(p);
      // as cinzas e as pedras da fogueira do jogo não têm giro nem escala: o corpo acompanha
    }
    if (OBRAS[tipo].linha) { p.linha = true; p.ux = m.elements[0] / M; p.uy = m.elements[2] / M; this.linhas.push(p); }
    if (tipo === 'portao') {
      const f = p.folha = this.prop('portao_folha', m.clone().multiply(_m.makeTranslation(DOBRADICA, 0, 0)), { dono: p, peca: { aberta: !!dados.aberta } });
      f.fechada = f.m.clone(); f.malha = this.malha('portao_folha', f.m); f.ang = f.peca.aberta ? ABERTA : 0; this.giraPorta(f);
    }
    this.moveis.push(p);
    if (ja) this.mostra(p); else this.assenta(p);
    return p;
  }

  /** Abre espaço: some só o mato baixo que ficaria dentro da obra. */
  limpa(x, y, r) {
    const W = this.world;
    for (const q of W.streamer.propsNear(x, y, r + 90)) {
      if (q.kind === 'tree' || q.kind === 'cliff' || (q.phys && q.kind !== 'catar') || W.cut.has(q.id) || !this.ocupa(q.x, q.y, q.kind === 'catar' ? 0 : 46)) continue;
      W.cut.add(q.id);
    }
    W.pool.velho = true;
    this.relva.tapete.apaga(x, y, r, (a, b) => this.ocupa(a, b, 12));
  }

  // peça nova desce um palmo e se acomoda; o PropPool leva alguns quadros para desenhá-la, e até lá vale esta malha
  assenta(p) {
    if (p.tipo === 'fogueira') return;
    this.anim.push({ modo: 'pousa', t: 0, prop: p, m0: (p.fechada || p.m).clone(), malha: p.malha || this.malha(p.molde, p.m) });
  }
  /** Peça que perdeu o apoio ou foi desmontada: cai, tomba e se desfaz em lascas no chão. */
  derruba(p, atraso = 0) {
    this.esconde(p);
    for (const a of this.anim) if (a.prop === p) { a.fim = true; if (!p.malha) this.scene.remove(a.malha); }
    const e = p.m.elements;
    if (p.grupo) { this.scene.remove(p.grupo); this.fogos.splice(this.fogos.indexOf(p), 1); if (this.aceso === p) this.acende(this.fogos[0]); this.lascas(p, 10); return; }
    this.anim.push({ modo: 'cai', t: -atraso, prop: p, m0: p.m.clone(), malha: p.malha || this.malha(p.molde, p.m), eixo: new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize(), chao: this.world.groundZ(e[12], e[14]) });
  }
  lascas(p, n = 14) { this.impactos.solta(p.tipo === 'telhado' ? 'folha' : 'madeira', new THREE.Vector3(p.x, p.z + 40, p.y), Y, _v.set(Math.random() - 0.5, 0.3, Math.random() - 0.5), n, 0.9); }

  giraPorta(p) {
    p.m.copy(p.fechada).multiply(_m.makeRotationY(p.ang)); p.phys.inverse = null;
    p.malha.matrix.copy(p.m); p.malha.matrixWorldNeedsUpdate = true;
  }

  // ---------- modo de construir ----------
  escolhe(tipo) {
    this.modo = tipo; this.giro = 0; this.giroLivre = 0; this.alvo.motivo = null;
    this.fantasma.geometry = tipo ? this.geoFantasma?.[tipo] || this.geo[tipo] : this.fantasma.geometry;
    this.vulto.geometry = this.fantasma.geometry; this.fantasma.visible = false;
  }
  gira(n) { this.giro = (this.giro + (n < 0 ? 3 : 1)) % 4; this.giroLivre += (Math.sign(n) * Math.PI) / 12; this.som('madeira', 0.12, 1.8); }

  mira(camera, player, yaw, sobe = 0) {
    const o = camera.position, dir = camera.getWorldDirection(new THREE.Vector3()); dir.y += sobe; dir.normalize();
    const peito = new THREE.Vector3(player.x, player.z + 60, player.y), ini = o.distanceTo(peito), max = ini + ALCANCE;
    const c = this.raioChao(o, dir, max), h = this.raio(o, dir, c ?? max, (p) => p.tipo !== 'toco'), d = h && h.d > ini * 0.6 ? h.d : c ?? max;
    return { o, dir, ini, d, n: h && d === h.d ? h.n : Y, prop: h && d === h.d ? h.prop : null, bateu: d < max, yaw, ponto: o.clone().addScaledVector(dir, d) };
  }

  encaixa(camera, player, yaw) {
    const t = this.modo, A = this.alvo, r = this.mira(camera, player, yaw), ang = -Math.round(yaw / (Math.PI / 12)) * (Math.PI / 12) - Math.PI / 2 + this.giroLivre;
    Object.assign(A, { pode: false, motivo: null, casa: null, vaga: null });
    if (OBRAS[t].linha) return this.cerca(t, r, ang);
    if (OBRAS[t].movel) return this.solto(t, r, ang);
    // procura encaixe ao longo do olhar, do ponto batido para trás
    const passo = 0.45 * M;
    for (let d = r.d; d > r.ini * 0.8 && !A.casa; d -= passo) {
      _v.copy(r.o).addScaledVector(r.dir, d);
      const [x, y, z] = [_v.x, _v.z, _v.y];
      for (const c of this.casas) {
        if (Math.abs(x - c.x) > c.r + 200 || Math.abs(y - c.y) > c.r + 200) continue;
        const v = c.casa.procura(t, ...this.local(c, x, y, z), t === 'fundacao' ? 2.4 : 1.7);
        if (v) { A.casa = c; A.vaga = v; break; }
      }
    }
    if (A.casa) {
      const g = (A.casa.casa.natural(t, A.vaga) + this.giro * (deBorda(t) ? 2 : 1)) % 4;
      A.m.copy(this.matrizDe(A.casa, t, A.vaga, t === 'escada' ? A.casa.casa.natural(t, A.vaga) : g)); A.pode = true;
      if (t === 'fundacao') this.assentavel(A, false);
      if (t === 'escada' && !A.vaga[2]) { _v.set(0, -2.2, 1.9).applyMatrix4(A.m); if (this.world.field.H(_v.x, _v.z) < _v.y - 6) { A.pode = false; A.motivo = 'Daqui a escada não alcança o chão'; } }
    } else if (t === 'fundacao') {
      // nasce à frente de quem constrói, nunca em volta dele
      const fx = Math.cos(yaw), fy = Math.sin(yaw), f = (r.ponto.x - player.x) * fx + (r.ponto.z - player.y) * fy, k = Math.max(0, 2.3 * M - f);
      A.m.copy(matriz(r.ponto.x + fx * k, r.ponto.z + fy * k, r.ponto.y, ang)); A.pode = true;
      this.assentavel(A, true);
      A.ang = ang;
    } else {
      A.m.copy(matriz(r.ponto.x, r.ponto.z, r.ponto.y, ang));
      A.motivo = { telhado: 'O telhado precisa de uma parede embaixo', porta: 'A porta encaixa na parede com vão', escada: 'A escada encaixa na beira da fundação ou do piso de cima', chao: 'O piso de cima precisa de paredes embaixo' }[camadaDe(t)] || (t === 'empena' ? 'A empena vai em cima de uma parede' : 'Encaixe na beira de uma fundação');
    }
  }

  /** Pontos do corpo de cada bicho por perto: { x, y, z, r }. main.js troca. */
  bichos() { return []; }

  /** A peça mirada prenderia o jogador dentro dela? */
  prende(player, raio = 15) {
    const A = this.alvo, b = this.corpos[moldeDe(this.modo, A.vaga)].geometry.boundingBox;
    _v.set(player.x, player.z + 44, player.y).applyMatrix4(_m.copy(A.m).invert());
    const f = this.modo === 'fogueira' ? 1 : M, r = raio / f, h = 40 / f, y0 = this.modo === 'fundacao' ? -0.22 : b.min.y;
    return _v.x > b.min.x - r && _v.x < b.max.x + r && _v.z > b.min.z - r && _v.z < b.max.z + r && _v.y > y0 - h && _v.y < b.max.y + h;
  }

  /** A fundação cabe no terreno? A primeira da casa também escolhe a altura. */
  assentavel(A, nova) {
    const e = A.m.elements, W = this.world, H = W.field, x = e[12], y = e[14], ux = e[0] / M, uz = e[2] / M, nega = (t) => { A.pode = false; A.motivo = t; };
    let lo = Infinity, hi = -Infinity;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = i * 1.45 * M, b = j * 1.45 * M, h = H.H(x + ux * a - uz * b, y + uz * a + ux * b); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    if (nova) e[13] = Math.max(hi + 0.4 * M, 0.75 * M);
    if (hi > e[13] - 1) return nega('O terreno está mais alto que o piso aqui');
    if (e[13] - lo > ESTEIO) return nega('Fundo ou inclinado demais para os esteios');
    const dentro = (px, py, r) => { const dx = px - x, dy = py - y; return Math.abs(dx * ux + dy * uz) < 1.5 * M + r && Math.abs(-dx * uz + dy * ux) < 1.5 * M + r; };
    for (const q of W.streamer.propsNear(x, y, 420).concat(W.extras)) {
      if (W.cut.has(q.id)) continue;
      if (q.kind === 'tree' ? dentro(q.x, q.y, (q.collider || 10) * 0.85) : q.kind === 'cliff' ? dentro(q.x, q.y, q.foot * 0.8) : q.phys && q.z + 30 > e[13] - 20 && dentro(q.x, q.y, (q.phys.reach || 20) * 0.45)) return nega(q.kind === 'tree' ? 'Derrube a árvore antes' : 'Tem pedra ou tronco no caminho');
    }
    for (const q of W.obras) if (q.casa !== A.casa || !q.casa) if (dentro(q.x, q.y, q.casa ? 1.6 * M : 20) && !(q.tipo === 'toco' && q.z + 20 < e[13])) return nega(q.casa ? 'Perto demais de outra casa' : 'Tem algo no caminho');
    for (const f of this.fogos) if (dentro(f.x, f.y, 40)) return nega('Perto demais do fogo');
    for (const c of this.canoas?.lista || []) if ([-100, -50, 0, 50, 100].some((s) => dentro(...this.canoas.em(c, s), 18))) return nega('A canoa está no caminho');
    if (W.cave && W.cave.ready && Math.hypot(x - W.cave.mouth.x, y - W.cave.mouth.y) < W.cave.size * 0.9) return nega('Na boca da caverna não dá');
    if (W.bridges.distToDeck(x, y) < 2.4 * M) return nega('Perto demais da ponte');
  }

  solto(t, r, ang) {
    if (t === 'canoa') return this.canoas.cabe(this.alvo, r, ang);
    const A = this.alvo, p = r.ponto, nega = (m) => { A.motivo = m; };
    A.m.copy(matriz(p.x, p.z, p.y, ang, t === 'fogueira' ? 1 : M));
    const h = this.world.field.H(p.x, p.z);
    if (!r.bateu) return nega('Aponte para o chão');
    if (r.n.y < 0.75 || (!r.prop && this.world.field.slope(p.x, p.z) > 0.5)) return nega('Precisa de um lugar plano');
    if (!r.prop && h < RIO.z + 3) return nega('Aqui é água');
    if (t === 'fogueira' && r.prop) return nega('Fogo em cima da madeira, não');
    const raio = t === 'rede' ? 74 : t === 'bancada' ? 48 : 34;
    if (r.prop && !r.prop.peca) return nega('Tem algo no caminho');
    for (const q of this.world.streamer.propsNear(p.x, p.z, 200)) if (!r.prop && !this.world.cut.has(q.id) && (q.kind === 'tree' ? q.collider : q.phys ? q.phys.reach * 0.5 : -1e3) + raio * 0.8 > Math.hypot(q.x - p.x, q.y - p.z)) return nega('Tem algo no caminho');
    if (this.canoas?.tocaCasco(p.x, p.z, raio * 0.8)) return nega('A canoa está no caminho');
    if (this.naLinha(p.x, p.z, raio * 0.6)) return nega('Tem algo no caminho');
    for (const q of [...this.moveis, ...this.fogos]) if (!q.linha && Math.hypot(q.x - p.x, q.y - p.z) < raio + 34 && Math.abs(q.z - p.y) < 90) return nega('Tem algo no caminho');
    A.pode = true;
  }

  pontas(q) { return [-1, 1].map((l) => ({ q, x: q.x + l * MEIA * q.ux, y: q.y + l * MEIA * q.uy, dx: l * q.ux, dy: l * q.uy })); }
  /** Paliçada e portão: seguem a ponta livre mais perto, para onde se olha; chegando perto de outra ponta, fecham a volta. */
  cerca(t, r, ang) {
    const A = this.alvo, p = r.ponto, F = this.world.field, W = this.world, nega = (m) => { A.pode = false; A.motivo = m; }, vira = this.giro % 2 ? Math.PI : 0;
    let x = p.x, y = p.z, a = ang, vizinhas = null;
    const todas = this.linhas.flatMap((q) => this.pontas(q)), livres = todas.filter((e) => !todas.some((o) => o.q !== e.q && Math.hypot(o.x - e.x, o.y - e.y) < 0.4 * M));
    let E = null, d = 2.4 * MEIA; for (const e of livres) { const l = Math.hypot(e.x - x, e.y - y); if (l < d) { d = l; E = e; } }
    if (E) {
      let dx = x - E.x, dy = y - E.y, l = Math.hypot(dx, dy); if (l < 0.4 * M) { dx = E.dx; dy = E.dy; l = 1; } dx /= l; dy /= l;
      let meio = MEIA;
      for (const f of livres) { // fecha com a outra ponta: a sobra se divide entre as duas junções
        const u = f.x - E.x, v = f.y - E.y, e = Math.hypot(u, v);
        if (f.q === E.q || e < 0.9 * MEIA || e > 2 * MEIA + 0.4 * M || (u * dx + v * dy) / e < 0.8) continue;
        dx = u / e; dy = v / e; meio = e / 2; vizinhas = [E.q, f.q]; break;
      }
      if (dx * E.dx + dy * E.dy < -0.64) { A.m.copy(matriz(x, y, p.y, ang)); return nega('Dobra demais: aponte mais para a frente'); }
      x = E.x + dx * meio; y = E.y + dy * meio; a = Math.atan2(-dy, dx);
      const giro = Math.atan2(-E.q.uy, E.q.ux); if (Math.cos(a - giro) < 0) a += Math.PI; // as travessas continuam do mesmo lado
    }
    a += vira;
    const z = F.H(x, y), ux = Math.cos(a), uy = -Math.sin(a), em = (s) => [x + ux * s * MEIA, y + uy * s * MEIA], h = [-1, 0, 1].map((s) => F.H(...em(s)));
    A.m.copy(matriz(x, y, z, a)); A.pode = true;
    if (!r.bateu) return nega('Aponte para o chão');
    if (Math.min(...h) < RIO.z - 14) return nega('Aqui é água');
    if (Math.max(...h) - z > 0.8 * M || z - Math.min(...h) > 0.75 * M) return nega('Inclinado demais');
    const longe = (q) => { const u = q.x - x, v = q.y - y, k = Math.max(-MEIA, Math.min(MEIA, u * ux + v * uy)); return Math.hypot(u - k * ux, v - k * uy); };
    for (const q of W.streamer.propsNear(x, y, 420).concat(W.extras)) {
      if (W.cut.has(q.id)) continue;
      if (q.kind === 'tree' && q.collider > 8 && longe(q) < q.collider * 0.8 + 4) return nega('Derrube a árvore antes');
      if ((q.kind === 'cliff' && longe(q) < q.foot * 0.8) || (q.kind !== 'tree' && q.kind !== 'cliff' && q.phys && q.kind !== 'catar' && longe(q) < (q.phys.reach || 20) * 0.45)) return nega('Tem pedra ou tronco no caminho');
    }
    for (const q of W.obras) if (q.tipo === 'toco' && longe(q) < 20) return nega('Tem um toco no caminho');
    for (const f of this.fogos) if (longe(f) < 52) return nega('Perto demais do fogo');
    for (const q of this.moveis) if (!q.linha && longe(q) < 40) return nega('Tem algo no caminho');
    for (const s of [-0.85, -0.5, 0, 0.5, 0.85]) {
      const [u, v] = em(s);
      if (this.sobCasa(u, v, 4)) return nega('A casa está no caminho');
      if (this.canoas?.tocaCasco(u, v, 12)) return nega('A canoa está no caminho');
      if (Math.abs(s) < 0.8 && this.naLinha(u, v, -6, vizinhas)) return nega('Já tem cerca aqui');
    }
    if (W.cave && W.cave.ready && Math.hypot(x - W.cave.mouth.x, y - W.cave.mouth.y) < W.cave.size * 0.9) return nega('Na boca da caverna não dá');
    if (W.bridges.distToDeck(x, y) < 2 * M) return nega('Perto demais da ponte');
  }

  /** Clique no modo de construir. */
  coloca() {
    const t = this.modo, A = this.alvo, O = OBRAS[t];
    if (!A.pode) { if (A.motivo) this.aviso(A.motivo, true); return false; }
    if (!mochila.gasta(O.pede)) { this.aviso('Falta ' + this.falta(O.pede), true); return false; }
    let p;
    if (t === 'canoa') p = this.canoas.poe(A);
    else if (O.movel) p = this.poeMovel(t, A.m.clone());
    else {
      let c = A.casa, v = A.vaga;
      if (!c) { const e = A.m.elements; c = { x: e[12], y: e[14], z: e[13], ang: A.ang, r: 4 * M, casa: new Casa() }; this.casas.push(c); v = [0, 0, 0, -1]; }
      p = this.ergue(c, c.casa.poe(t, v, t === 'escada' ? 0 : this.giro));
    }
    if (t === 'fundacao' || O.movel) this.limpa(p.x, p.y, 130);
    this.som('madeira', 0.55, 0.8); setTimeout(() => this.som('baque', 0.35, 1.2), 130);
    this.lascas(p, 7);
    if (t === 'canoa') this.escolhe(null); // uma basta
    else if (O.movel && !O.linha && p.z < CHEIA) this.aviso('Na cheia a água chega até aqui');
    this.mudou = true;
    return true;
  }
  falta(pede) { return Object.entries(pede).filter(([id, n]) => mochila.conta(id) < n).map(([id, n]) => `${n - mochila.conta(id)} ${ITENS[id].nome.toLowerCase()}`).join(', '); }

  /** Segurar X. Devolve 0..1 do tempo, ou null se não há nada mirado. */
  desmonta(dt, camera, player, derrama) {
    let r = this.mira(camera, player, 0);
    for (const k of [0.05, -0.05, 0.11, -0.11]) if (!r.prop) r = this.mira(camera, player, 0, k); // a mira passou raspando
    const p = r.prop?.dono || r.prop; // a folha do portão desmonta o portão
    if (!p || !p.phys || p.tipo === 'toco' || r.ponto.distanceTo(_v.set(player.x, player.z + 50, player.y)) > 4.5 * M) { this.tDesmonta = 0; return null; }
    if (this.mirado !== p) { this.mirado = p; this.tDesmonta = 0; }
    if (this.tDesmonta < 0) return 0; // espera soltar a tecla
    if ((this.tDesmonta += dt) < 0.7) return this.tDesmonta / 0.7;
    this.tDesmonta = -1;
    if (p.mochila && p.mochila.casas.some(Boolean)) { this.aviso('Esvazie o baú antes', true); return 0; }
    const volta = {}, soma = (t) => { for (const [id, n] of Object.entries(OBRAS[t].pede)) volta[id] = (volta[id] || 0) + n; };
    soma(p.tipo);
    if (p.tipo === 'fogueira') volta.madeira = Math.floor(volta.madeira * (p.lenha ?? 1)); // a lenha queimada não volta
    if (p.casa) {
      const caiu = p.casa.casa.tira(p.peca);
      for (const [i, q] of caiu.entries()) { soma(q.tipo); this.derruba(q.prop, 0.08 + i * 0.05); }
      if (caiu.length) this.aviso(caiu.length === 1 ? 'Uma peça caiu por falta de apoio' : `${caiu.length} peças caíram por falta de apoio`);
      if (!p.casa.casa.pecas.length) this.casas.splice(this.casas.indexOf(p.casa), 1);
    } else if (p.canoa) this.canoas.tira(p.canoa); else this.moveis.splice(this.moveis.indexOf(p), 1);
    if (this.lar === p) this.lar = null;
    if (p.linha) this.linhas.splice(this.linhas.indexOf(p), 1);
    if (p.folha) this.derruba(p.folha, 0.06);
    this.derruba(p); this.som('madeira', 0.7, 0.7);
    for (const [id, n] of Object.entries(volta)) if (n) derrama(id, n);
    this.mudou = true;
    return 0;
  }

  // ---------- usar ----------
  /** O que dá para usar à frente: { texto, faz } ou null. abre(tipo, movel): abre a tela. */
  usa(player, yaw, abre) {
    const fx = Math.cos(yaw), fy = Math.sin(yaw); let melhor = null, nota = 1e9, onde = null;
    for (const p of [this.fogos[0], ...this.world.obras]) {
      if (!['porta', 'portao_folha', 'bancada', 'bau', 'rede', 'fogueira'].includes(p.tipo) || (p.tipo === 'fogueira' && alagada(p))) continue;
      const k = p.fechada ? p.fechada.elements : null, x = k ? p.x + (k[0] / M) * 24 : p.x, y = k ? p.y + (k[2] / M) * 24 : p.y, dx = x - player.x, dy = y - player.y, d = Math.hypot(dx, dy);
      if (d > (p.tipo === 'rede' ? 110 : 92) || Math.abs(p.z - player.z) > 60) continue;
      const f = (dx * fx + dy * fy) / (d || 1); if (f < 0.1 && d > 40) continue;
      const q = d - 50 * f; if (q < nota) { nota = q; melhor = p; onde = { x, y, z: p.z + ({ porta: 56, portao_folha: 56, bancada: 58, bau: 40, rede: 48, fogueira: 46 })[p.tipo] }; }
    }
    if (!melhor) return null;
    const p = melhor;
    if (p.fechada) return { texto: p.peca.aberta ? 'E — fechar' : 'E — abrir', onde, faz: () => { p.peca.aberta = !p.peca.aberta; this.mudou = true; this.som('madeira', 0.3, p.peca.aberta ? 0.55 : 0.7); } };
    if (p.tipo === 'rede') return this.lar === p ? null : { texto: 'E — dormir aqui', onde, faz: () => { this.lar = p; this.mudou = true; this.aviso('Esta rede agora é o seu lar: se desmaiar, você acorda aqui'); } };
    return { texto: { bancada: 'E — usar a bancada', bau: 'E — abrir o baú', fogueira: 'E — usar a fogueira' }[p.tipo], onde, faz: () => abre(p.tipo, p) };
  }

  acende(f) {
    for (const q of this.fogos) if (q.grupo) q.grupo.visible = q !== f;
    // a fogueira do acampamento não tem cópia: quando a luz sai de lá, a cópia nasce no lugar
    const A = this.fogos[0];
    if (f !== A && !A.grupo) { A.grupo = this.fogo.copia(A.x, A.y, A.z); this.scene.add(A.grupo); }
    this.aceso = f; this.fogo.muda(f.x, f.y, f.z, f.cinza);
  }

  update(dt, player, camera) {
    // a luz do fogo é uma só: fica com a fogueira mais perto, com folga para não ficar trocando
    if (this.fogos.length > 1) {
      const d = (f) => Math.hypot(f.x - player.x, f.y - player.y); let m = this.aceso;
      for (const f of this.fogos) if (d(f) < d(m) - 60) m = f;
      if (m !== this.aceso) this.acende(m);
    }
    for (const p of this.world.obras) if (p.fechada) {
      const quer = p.peca.aberta ? ABERTA : 0;
      if (p.ang !== quer) { p.ang += Math.max(-3.6 * dt, Math.min(3.6 * dt, quer - p.ang)); this.giraPorta(p); }
    }
    for (const a of this.anim) this.move(a, dt);
    if (this.anim.some((a) => a.fim)) this.anim = this.anim.filter((a) => !a.fim);
    const f = this.fantasma;
    if (!this.modo) { f.visible = false; return; }
    this.encaixa(camera, player, this.yaw);
    if (this.alvo.pode && this.modo !== 'telhado' && this.modo !== 'escada' && this.prende(player)) { this.alvo.pode = false; this.alvo.motivo = 'Você está no caminho da peça'; }
    if (this.alvo.pode && this.modo !== 'telhado' && this.bichos().some((b) => this.prende(b, b.r))) { this.alvo.pode = false; this.alvo.motivo = 'Tem um bicho no caminho'; }
    if (this.modo === 'escada') f.geometry = f.children[0].geometry = this.geo[moldeDe('escada', this.alvo.vaga)];
    f.visible = true; f.matrix.copy(this.alvo.m); f.matrixWorldNeedsUpdate = true;
    f.material.uniforms.uT.value += dt;
    f.material.uniforms.uCor.value.set(this.alvo.pode && mochila.tem(OBRAS[this.modo].pede) ? '#b9d98a' : '#e07a55');
  }

  move(a, dt) {
    a.t += dt;
    const p = a.prop, o = a.malha;
    if (a.modo === 'pousa') {
      const k = Math.min(1, a.t / 0.22), y = (1 - k * k) * 0.22 + (k === 1 ? Math.sin(Math.min(1, (a.t - 0.22) / 0.16) * Math.PI) * 0.012 : 0);
      if (p.malha) { p.malha.matrix.copy(p.m).multiply(_m.makeTranslation(0, y, 0)); p.malha.matrixWorldNeedsUpdate = true; if (a.t > 0.4) { this.giraPorta(p); a.fim = true; } return; }
      o.matrix.copy(a.m0).multiply(_m.makeTranslation(0, y, 0)); o.matrixWorldNeedsUpdate = true;
      if (a.t < 0.4) return;
      if (!a.pediu) { a.pediu = true; this.mostra(p); return; }
      const P = this.world.pool; if (P.velho || P.obra || P.dirty || (a.folga = (a.folga || 0) + 1) < 3) return; // já está no desenho da mata
      a.fim = true; this.scene.remove(o); return;
    }
    if (a.t < 0) return;
    const cai = Math.min(520 * a.t * a.t, Math.max(4, a.m0.elements[13] - a.chao - 6)), bateu = cai < 520 * a.t * a.t;
    o.matrix.makeRotationAxis(a.eixo, Math.min(0.5, a.t * 0.9)); const m = o.matrix.clone();
    o.matrix.makeTranslation(a.m0.elements[12], a.m0.elements[13] - cai, a.m0.elements[14]).multiply(m).multiply(_m.makeTranslation(-a.m0.elements[12], -a.m0.elements[13], -a.m0.elements[14])).multiply(a.m0);
    if (bateu) {
      if (!a.bateu) { a.bateu = a.t; this.lascas({ ...p, z: a.chao - 20 }, 12); this.som('baque', 0.4, 0.8 + Math.random() * 0.3); }
      const s = 1 - Math.min(1, (a.t - a.bateu) / 0.3); o.matrix.multiply(_m.makeScale(1, Math.max(0.02, s), 1)); // desaba sobre si
      if (s <= 0) { a.fim = true; this.scene.remove(o); }
    }
    o.matrixWorldNeedsUpdate = true;
  }

  // ---------- salvar ----------
  guarda() {
    const r = (x) => Math.round(x * 1000) / 1000;
    return { casas: this.casas.map((c) => [r(c.x), r(c.y), r(c.z), r(c.ang), c.casa.guarda()]), moveis: this.moveis.map((p) => [p.tipo, p.m.elements.map(r), p.mochila ? p.mochila.guarda() : null, this.lar === p ? 1 : 0, ...(p.folha ? [p.folha.peca.aberta ? 1 : 0] : [])]) };
  }
  volta({ casas = [], moveis = [] }) {
    for (const [x, y, z, ang, pecas] of casas) { const c = { x, y, z, ang, r: 4 * M, casa: Casa.volta(pecas.filter((p) => CORPOS[p[0]])) }; this.casas.push(c); for (const p of c.casa.pecas) this.ergue(c, p, true); }
    for (const [tipo, m, itens, lar, aberta] of moveis) if (this.corpos[tipo] && OBRAS[tipo]) { const p = this.poeMovel(tipo, new THREE.Matrix4().fromArray(m), { itens, aberta }, true); if (lar) this.lar = p; }
    for (const p of this.world.obras) if (p.tipo === 'fundacao' || p.noChao) this.limpa(p.x, p.y, 130); // a mata pode ter nascido antes
  }
}
