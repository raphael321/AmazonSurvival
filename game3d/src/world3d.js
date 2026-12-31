import { Field, T, DEFAULTS3D } from './field.js';
import { TerrainStreamer } from './terrain3d.js';
import { PropPool } from './props3d.js';
import { Bridges } from './bridges3d.js';
import { Physics } from './physics3d.js';
import { TRONCOS, FAIXAS } from './troncos.js';
import { RIO } from './nivel.js';

// ajustes que não mexem no relevo: a trilha continua valendo quando só eles mudam
const SEM_RELEVO = new Set(['forestTrees', 'bush', 'deco', 'camu', 'rock', 'bridges', 'bridgeSpan', 'cliffs', 'build', 'blackWater', 'forestAmount', 'forestScale', 'corpo', 'aguaReal']);

const FOLGA_TRONCO = 180; // a sapopema mais comprida da samaúma, com o corpo encostado
const _tc = [];
/** Círculos do tronco na altura do corpo de quem está em z (joelho ao peito): [x, y, raio, ...] no mundo. A lista é reaproveitada. */
export function formaDoTronco(p, z) {
  _tc.length = 0;
  const F = TRONCOS[p.sp];
  if (!F) { _tc.push(p.x, p.y, p.collider); return _tc; }
  const k = 48 * p.s, h0 = (z + 24 - p.z) / k, h1 = (z + 76 - p.z) / k, c = Math.cos(p.rot), s = Math.sin(p.rot), n = FAIXAS.length;
  for (let i = 0; i < n; i++) {
    if ((i > 0 && FAIXAS[i - 1] > h1) || (i < n - 1 && FAIXAS[i] < h0)) continue;
    for (let q = 0, l = F[i]; q < l.length; q += 3) _tc.push(p.x + (l[q] * c + l[q + 1] * s) * p.s, p.y + (l[q + 1] * c - l[q] * s) * p.s, l[q + 2] * p.s);
  }
  return _tc;
}

// Mundo 3D com a MESMA interface que o Player e a Capybara do 2D usam
// (resolve, isFree, groundZ, findSpawn): a lógica deles roda aqui sem mudanças.
export class World3D {
  constructor(scene, params) {
    this.scene = scene;
    this.time = 0;
    this.picked = new Map();
    this.extras = []; // objetos fora do gerador (ex.: vitrine perto do início)
    this.cut = new Set(); // árvores derrubadas (ids)
    this.obras = []; // construções, toras e tocos (obras.js, coleta.js)
    this.ocupado = null; // (x, y, folga) → há construção em cima deste chão?
    this.fixed = []; // objetos fixos de lugares especiais (pedras da cachoeira)
    this.clearZones = []; // áreas sem árvores/objetos do gerador (ex.: água da cachoeira)
    this.pool = new PropPool(scene);
    this.bridges = new Bridges(this);
    this.physics = new Physics(this);
    this.streamer = new TerrainStreamer(scene, this);
    this.setParams(params);
  }

  setParams(params) {
    const alto = this.field?.alto ?? null; // o terraço da caverna, que já está aberta
    this.field = new Field(params);
    this.field.alto = alto;
    this.params = this.field.p;
    // relevo novo não combina com a trilha antiga (ela volta ao recarregar a página)
    const relevo = JSON.stringify(Object.keys(DEFAULTS3D).filter((k) => !SEM_RELEVO.has(k)).map((k) => this.params[k]));
    if (this.trilha && relevo === this.relevoTrilha) this.field.trilha = this.trilha;
    this.relevo = relevo;
    if (this.malhaPocas) this.malhaPocas.visible = this.field.trilha !== null;
    this.bridges.clear();
    this.streamer.clear();
  }

  // liga a trilha (altera H e o chão): refaz o que já tiver sido gerado
  setTrilha(trilha) {
    this.trilha = this.field.trilha = trilha;
    this.relevoTrilha = this.relevo;
    this.bridges.clear();
    this.streamer.clear();
  }

  // chão: sobre a água a superfície é a do rio (o jogador não entra no fundo)
  // chão do terreno (sem malhas); para entidades use groundAt/stepZ, que incluem a física
  groundZ(x, y) {
    return Math.max(RIO.z, this.field.H(x, y));
  }

  // chão para criaturas: dentro da caverna é a malha dela; fora, o terreno
  floorAt(x, y, z) {
    if (this.cave && this.cave.inside(x, y, z)) return this.cave.floorAt(x, y, z);
    return this.groundZ(x, y);
  }

  groundAt(x, y, z) {
    return this.physics.groundAt(x, y, z);
  }

  stepZ(e, dt) {
    return this.physics.stepZ(e, dt);
  }

  // terreno pisável (a ponte e outras malhas entram pela física em resolve)
  walkable(x, y) {
    const h = this.field.A(x, y);
    if (h < -6) return false; // água funda (mata fechada é andável: só os troncos colidem)
    return this.field.slope(x, y) <= this.params.maxSlope;
  }

  /** Há tronco a menos de rad deste ponto, para um corpo em pé na altura z? */
  noTronco(x, y, z, rad) {
    if (this.cave && this.cave.inside(x, y, z)) return false; // as árvores estão lá em cima
    for (const p of this.streamer.propsNear(x, y, FOLGA_TRONCO)) {
      if (!p.collider || this.cut.has(p.id)) continue;
      const T = formaDoTronco(p, z);
      for (let i = 0; i < T.length; i += 3) if (Math.hypot(x - T[i], y - T[i + 1]) < T[i + 2] + rad) return true;
    }
    return false;
  }

  // Tronco pela forma dele, não por um círculo só: entre as sapopemas da samaúma se entra, e nelas se bate
  empurraDoTronco(e, rad, px, py) {
    const z = e.z || 0, perto = this.streamer.propsNear(e.x, e.y, FOLGA_TRONCO).filter((p) => p.collider && !this.cut.has(p.id) && Math.hypot(p.x - e.x, p.y - e.y) < (p.sp === 'sumauma' ? 145 : 70) * p.s + rad + 34);
    if (!perto.length) return false;
    const T = []; for (const p of perto) for (const v of formaDoTronco(p, z)) T.push(v);
    // passo comprido (empurrão de bicho) vai em pedaços: senão pulava uma raiz fina
    const X = e.x, Y = e.y, n = Math.min(12, Math.ceil(Math.hypot(X - px, Y - py) / 8)) || 1;
    let x = px, y = py, tocou = false;
    for (let k = 0; k < n; k++) {
      x += (X - px) / n; y += (Y - py) / n;
      for (let volta = 0; volta < 3; volta++) {
        let mexeu = false;
        for (let i = 0; i < T.length; i += 3) {
          const dx = x - T[i], dy = y - T[i + 1], m = T[i + 2] + rad, d = Math.hypot(dx, dy);
          if (d >= m - 0.01 || d < 0.001) continue;
          x = T[i] + (dx / d) * m; y = T[i + 1] + (dy / d) * m; mexeu = tocou = true;
        }
        if (!mexeu) break;
      }
    }
    if (tocou) { e.x = x; e.y = y; }
    return tocou;
  }

  resolve(e, rad, px, py) {
    if (e.noclip) return;
    const pedido = Math.hypot(e.x - px, e.y - py);
    const bodies = this.physics.bodiesNear(e.x, e.y);
    const z = e.z || 0;
    // pisável: terreno bom OU uma malha embaixo do pé (tabuleiro da ponte sobre o rio)
    // água funda: checada em volta do corpo. Inclinação: só no centro e só para SUBIR
    // (subida / passo dado acima do limite = barranco); descer qualquer encosta é livre.
    // água é atravessável a nado; a altura que conta é a da superfície (0) sobre a água
    const surf = (x, y) => Math.max(RIO.z, this.field.H(x, y));
    const hHere = surf(px, py);
    const naGruta = !!this.cave && this.cave.inside(px, py, z);
    const climbOk = (x, y) => {
      if (naGruta) return true;
      if (bodies.length > 0 && this.physics.hasFooting(x, y, z, bodies)) return true; // ponte, pedra, etc.
      const step = Math.hypot(x - px, y - py);
      // nadando dá para escalar a margem para sair do rio
      const limit = e.swimming ? 2.5 : this.params.maxSlope;
      if (step < 0.01) return true;
      // medida ao menos 2 à frente: com quadros curtos o passo é tão pequeno que a folga deixava subir ladeira mais íngreme a 144 Hz que a 60
      const ux = (x - px) / step, uy = (y - py) / step, L = Math.max(step, 2);
      if (surf(px + ux * L, py + uy * L) - hHere <= limit * L + 0.5) return true;
      // barranco baixo (até a cintura): sobe escalando
      return surf(px + ux * 45, py + uy * 45) - hHere <= 48 && surf(px + ux * 22, py + uy * 22) - hHere <= 44;
    };
    const ok = climbOk;
    if (!ok(e.x, e.y)) {
      if (ok(e.x, py)) e.y = py;
      else if (ok(px, e.y)) e.x = px;
      else { e.x = px; e.y = py; }
    }
    // na caverna o terreno é o teto e as árvores estão em cima dele: ali só a rocha segura
    if (!naGruta && this.empurraDoTronco(e, rad, px, py) && !ok(e.x, e.y)) { e.x = px; e.y = py; }
    // paredes, estacas, bancada, pedras: a cápsula é empurrada pela forma real
    if (bodies.length) this.batePedra(e, rad, px, py, pedido, bodies, ok);
    if (this.cave) this.cave.barraCasca(e, px, py);
  }

  batePedra(e, rad, px, py, pedido, bodies, ok) {
    const z = e.z || 0, F = this.physics, empurrou = F.pushOut(e, rad, e.height || 80, bodies);
    // Pedra em ladeira: o corpo sobe mais devagar que o chão, e quem corria encosta acima entrava por baixo da casca e
    // caía dentro dela. Com a pedra entre o joelho e o peito, espera o corpo subir antes de avançar
    const dentro = (x, y) => F.pedraNoCorpo(x, y, z, bodies);
    if (dentro(e.x, e.y) && !dentro(px, py)) {
      if (!dentro(e.x, py) && ok(e.x, py)) e.y = py; else if (!dentro(px, e.y) && ok(px, e.y)) e.x = px; else { e.x = px; e.y = py; }
    }
    // empurrão maior que o passo é a pedra jogando o corpo para o outro lado dela
    if (empurrou && Math.hypot(e.x - px, e.y - py) > pedido + 6 && F.aperto(px, py, z, rad, e.height || 80, bodies) < 3) { e.x = px; e.y = py; }
    // fenda mais estreita que o corpo: não entra (as duas paredes o seguravam e nenhum rumo o soltava)
    if (empurrou && F.aperto(e.x, e.y, z, rad, e.height || 80, bodies) > Math.max(1.5, F.aperto(px, py, z, rad, e.height || 80, bodies) + 0.2)) { e.x = px; e.y = py; }
  }

  isFree(x, y, rad) {
    for (const [dx, dy] of [[-rad, 0], [rad, 0], [0, -rad], [0, rad], [0, 0]]) if (!this.walkable(x + dx, y + dy)) return false;
    if (this.field.A(x, y) < 2) return false;
    return !this.noTronco(x, y, this.groundZ(x, y), rad);
  }

  findSpawn(x, y) {
    const i0 = Math.floor(x / T), j0 = Math.floor(y / T);
    for (let r = 0; r < 200; r++)
      for (let dj = -r; dj <= r; dj++)
        for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
          const cx = (i0 + di + 0.5) * T, cy = (j0 + dj + 0.5) * T;
          // chão livre e plano, sem samaúma colada (a câmera em 3ª pessoa precisa de espaço)
          // clareira (fora da mata fechada) para a câmera ter espaço
if (this.isFree(cx, cy, 40) && this.field.slope(cx, cy) < 0.4 && (r > 60 || !this.field.forest(cx, cy)) && !this.streamer.propsNear(cx, cy, 300).some((p) => p.kind === 'cliff' && Math.hypot(p.x - cx, p.y - cy) < p.foot + 80)) return [cx, cy];
        }
    return [x, y];
  }

  // o: objeto que quer nascer ali (árvore grande precisa de mais folga por causa da copa)
  inClearZone(x, y, o) {
    const k = o && o.kind === 'tree' ? (o.sp === 'sumauma' ? 420 : o.sp.startsWith('arvoreta') ? 50 : 170) : o && o.kind === 'planta' && o.sp === 'capim' ? -70 : 0;
    for (const z of this.clearZones) {
      // zona de vista: só tira o que é alto (tronco e copa jovem) da frente da cachoeira
      if (z.vista) { if (o && (o.kind === 'tree' || o.sp === 'muda') && Math.hypot(x - z.x, y - z.y) < z.r + (o.collider || 0) + (o.sp.startsWith('arvoreta') || o.sp.startsWith('matamata') ? 150 : 0)) return true; continue; }
      if (z.rasteira) { if (!(o && o.kind === 'tree') && Math.hypot(x - z.x, y - z.y) < z.r) return true; continue; } // tira só o mato baixo
      if (Math.hypot(x - z.x, y - z.y) < z.r + k) return true;
    }
    if (this.ocupado !== null && !(o && o.kind === 'tree') && this.ocupado(x, y, 46)) return true;
    return this.field.trilha !== null && this.field.trilha.ocupa(x, y, o);
  }

  setModels(models) {
    this.pool.setModels(models);
  }

  update(dt, x, y) {
    this.time += dt;
    this.streamer.update(x, y);
    // camu-camu volta a dar fruto
    for (const [id, t] of this.picked) {
      if (t > this.time) continue;
      this.picked.delete(id);
      const p = this.streamer.propsNear(x, y, 4000).find((q) => q.id === id);
      if (p) { p.picked = false; this.pool.dirty = true; }
    }
    // instâncias refeitas quando chunks mudam ou o jogador anda um pouco (distância de desenho)
    const c0 = this.pool.center;
    if (this.pool.dirty || !c0 || (this.pool.velho && !this.pool.obra)) {
      const all = [];
      for (const c of this.streamer.chunks.values()) for (const p of c.props.list) if (!this.cut.has(p.id) && !(p.arv && this.cut.has(p.arv))) all.push(p); // o cipó cai com a árvore
      all.push(...this.extras, ...this.obras);
      // pontes dos chunks carregados
      for (const c of this.streamer.chunks.values()) {
        if (c.lod >= 2) continue; // chunks distantes: só relevo
        const b = this.bridges.forChunk(c.i, c.j);
        if (b) all.push(b.prop || (b.prop = { id: b.id, kind: 'bridge', x: b.x, y: b.y, z: b.deckZ, bridge: b }));
      }
      if (this.pool.dirty || !c0) this.pool.rebuild(all, x, y);
      else { this.pool.velho = false; this.pool.obra = this.pool.junta(all); }
    }
    this.pool.avanca(this.streamer.gasto > 2 ? 0.5 : 2.5);
  }

  nearestFruitBush(x, y, maxD) {
    let best = null, bd = maxD;
    for (const p of this.streamer.propsNear(x, y, maxD)) {
      if (p.kind !== 'bush' || !p.fruit || this.picked.has(p.id) || this.queimado?.(p.x, p.y)) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  pick(bush, regrow = 25) {
    this.picked.set(bush.id, this.time + regrow);
    bush.picked = true;
    this.pool.dirty = true;
  }

  // vitrine: um de cada construção numa fileira à frente do ponto inicial
  addShowcase(x, y, variants) {
    this.extras = [...this.fixed];
    variants.forEach((variant, k) => {
      // em diagonal na tela (sudeste no mundo), afastados uns dos outros
      let px = x + 260 + k * 230, py = y + 120 + k * 60;
      [px, py] = this.findSpawn(px, py);
      this.extras.push({ id: 'vitrine' + k, kind: 'build', x: px, y: py, z: this.field.H(px, py), variant, shadow: 40 });
    });
    this.pool.dirty = true;
  }

  strike() {}
}
