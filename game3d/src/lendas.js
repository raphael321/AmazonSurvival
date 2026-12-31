import * as THREE from 'three';
import { CLIMA } from './clima.js';
import { Dino, solidos } from './dinos.js';
import { TEMPO } from './mapinguari.js';
import { fazLenda } from './lendas-corpo.js';
import { materialDaCorda } from './linha.js';
import { mexeMechas } from './mechas.js';
import { mochila } from './itens.js';
import { deita } from './catados.js';
import { marcasPostas } from './pegadas.js';
import { malhaEntre, rochaEntre } from './rocha-bicho.js';
import { VISTA } from './vista.js';

// As lendas da mata como encontros raros. Nenhuma morre: cada uma tem um motivo para vir, um aviso antes e um jeito de
// se resolver que sai da tradição (fontes em docs/04-bestiario.md). Uma de cada vez, nunca dentro da caverna.
//   Curupira    cobra de quem derruba e caça demais: embaralha o caminho. Desfaz-se com um nó de cipó, seguindo as
//               pegadas ao contrário, ou com o tempo.
//   Boitatá     vem à noite comer o fogo que alguém pôs no mato e persegue quem foi. Quem olha nos olhos fica cego;
//               quem para e desvia o olhar deixa de ser visto.
//   Mapinguari  dono da terra firme funda. Nada entra no couro; só a boca da barriga, quando ele grita, sente.

const M = 48, { clamp, smoothstep: sm } = THREE.MathUtils, dif = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), entre = (a, b) => a + Math.random() * (b - a);
/** Tudo o que se ajusta. Tempos em segundos de jogo; um dia inteiro tem 39 minutos (tempo3d.js). */
export const LENDAS = {
  curupira: { arvore: 10, bicho: { cutia: 6, paca: 6, onca: 12, amazon: 14 }, fogo: 0.25, perdoa: 40, limite: 100, avisa: 60, dura: 210, folga: 30 }, // perdoa: dívida que some por dia
  boitata: { celulas: 25, folga: 20, come: 95, caca: 70, veloc: 200, queima: 12, toques: 3, cega: 1.9 },
  mapinguari: { dia: 2, folga: 72, chance: 1 / 300, longe: 1500, vida: 170, anda: 80, apressa: 125, desiste: 170, garra: 26, grito: 310, entre: [6.5, 9] },
};
const FICHA = {
  mapinguari: { nome: 'Mapinguari', desvia: true, turn: 1.5, length: 130, run: 125, walk: 80, bodyW: 34, bodyH: 110, habitat: 'mata' },
  curupira: { nome: 'Curupira', desvia: true, turn: 9, length: 40, run: 360, walk: 60, bodyW: 9, bodyH: 50, habitat: 'mata' },
  boitata: { nome: 'Boitatá', desvia: true, swim: true, turn: 2.6, length: 80, run: 200, walk: 120, bodyW: 16, bodyH: 20, habitat: 'mata' },
};

/** Quem anda pelo mundo com o desvio de sempre (Dino.steer), mas com as regras daqui. */
class Andante extends Dino {
  constructor(quem, x, y, world, corpo) {
    super(FICHA[quem], x, y, world); this.kind = quem; this.lenda = true; this.scale = 1; this.bodyR = this.sp.bodyW; this.corpo = corpo; this.body = { bones: corpo.b }; this.estado = 'parado'; this.te = 0; this.t = 0;
  }
  okGround(world, x, y) { if (this.voa) return true; const e = this.state; this.state = 'flee'; const r = super.okGround(world, x, y); this.state = e; return r; } // o fogo não segura nenhuma delas
  /** Anda para o rumo dado e resolve troncos e pedras. reto: vai direto, sem contornar tronco (de perto, contornar virava o corpo para longe de quem ele ataca). */
  anda(dt, rumo, veloc, world, acel = 260, reto = false) {
    if (rumo === null || !(veloc > 0)) this.want = 0; else if (reto) { this.a += clamp(dif(this.a, rumo), -2.6 * dt, 2.6 * dt); this.want = veloc; } else this.steer(dt, rumo, veloc, world);
    this.speed += clamp(this.want - this.speed, -acel * 1.6 * dt, acel * dt);
    const f = this.sp.swim ? 1 : clamp(1 - Math.max(0, world.field.H(this.x + Math.cos(this.a) * 20, this.y + Math.sin(this.a) * 20) - world.field.H(this.x, this.y)) / 40, 0.35, 1), p = this.speed * f * dt, ax = this.x, ay = this.y;
    this.x += Math.cos(this.a) * p; this.y += Math.sin(this.a) * p;
    if (!this.voa) { const T = solidos(world, this.x, this.y, this.z, this.bodyR); let fundo = 0.01, ux = 0, uy = 0; for (let i = 0; i < T.length; i += 3) { const dx = this.x - T[i], dy = this.y - T[i + 1], l = Math.hypot(dx, dy) || 1, e = T[i + 2] + this.bodyR * 0.7 - l; if (e > fundo) { fundo = e; ux = dx / l; uy = dy / l; } } if (ux || uy) { this.x += ux * fundo; this.y += uy * fundo; } }
    if (!this.okGround(world, this.x, this.y) && this.okGround(world, ax, ay)) { this.x = ax; this.y = ay; this.speed *= 0.5; }
    const g = this.sp.swim ? world.groundZ(this.x, this.y) : Math.max(world.field.H(this.x, this.y), world.groundZ(this.x, this.y) - 30); this.z += (g - this.z) * (1 - Math.exp(-dt * 14)); this.t += dt;
  }
}

// ---------- pegadas viradas ----------
const PEGADAS = 110;
/** Pontos: caminho de onde ele está até onde os dedos fingem que foi. As marcas são do próprio barro (pegadas.js); os dedos apontam para o fim da lista. */
function pegadasViradas(pontos) {
  const L = []; let falta = 0, s = 1;
  for (let i = 0; i + 1 < pontos.length; i++) {
    const [x0, y0] = pontos[i], [x1, y1] = pontos[i + 1], l = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0);
    for (; falta < l && L.length < PEGADAS; falta += 29) { L.push({ t: 'descalco', x: x0 + Math.cos(a) * falta - Math.sin(a) * 4.5 * s, y: y0 + Math.sin(a) * falta + Math.cos(a) * 4.5 * s, a: a + 0.12 * s, l: s, f: 1, k: 1.15 }); s = -s; }
    falta -= l;
  }
  return L;
}

/** Roda de cipó trançado, do tamanho de um palmo. */
function fazNo() {
  class Volta extends THREE.Curve { constructor(f) { super(); this.f = f; } getPoint(t, o = new THREE.Vector3()) { const a = t * Math.PI * 2, b = a * 5 + this.f; return o.set((7 + 1.3 * Math.cos(b)) * Math.cos(a), 1.7 + 1.3 * Math.sin(b), (7 + 1.3 * Math.cos(b)) * Math.sin(a)); } }
  const g = new THREE.Group(), m = materialDaCorda().clone(); m.color.set('#8c8258'); for (const f of [0, 2.09, 4.19]) { const o = new THREE.Mesh(new THREE.TubeGeometry(new Volta(f), 90, 0.72, 6, true), m), u = o.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i), u.getX(i) * 9); g.add(o); }
  class Nó extends THREE.Curve { getPoint(t, o = new THREE.Vector3()) { const a = t * Math.PI * 2; const r = 1.7 + 0.8 * Math.cos(3 * a); return o.set(7 + r * Math.cos(2 * a), 3.0 + 1.1 * Math.sin(3 * a), r * 1.35 * Math.sin(2 * a)); } }
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new Nó(), 120, 0.72, 7, true), m)); for (const o of g.children) { o.castShadow = o.receiveShadow = true; } g.visible = false; return g;
}

export class Lendas {
  /** j: { scene, world, player, dinos, combat, incendio, noite, som, mapa, camera, coleta, obras, campfire, avisa(texto, cor, seg), tranco(f), feriu(n, nome, kx, ky, forca), base() } */
  constructor(j) {
    Object.assign(this, j); this.corpos = {}; this.vem = null; /* { quem, fase, t, d } */ this.horas = 0; this.horaAntes = null; this.conta = { divida: 0, avisou: false, livre: { curupira: 6, boitata: 0, mapinguari: 0 }, vistas: {} };
    this.quieto = 0; this.ritmo = 1; this.cegueira = 0; this.cega = 0; this.tonto = 0; this.ax = this.ay = 0;
    this.no = fazNo(); this.scene.add(this.no);
    this.veu = document.createElement('div'); this.veu.style.cssText = 'position:fixed;inset:0;z-index:3;opacity:0;pointer-events:none;background:radial-gradient(circle at 50% 46%,#fff8e2 0,#ffe2a0 34%,#ff9a36 78%,#c4470c 100%)'; document.body.append(this.veu);
    const C = this.combat, abate = C.aoAbater, tomba = C.aoTombar;
    C.aoAbater = (d) => { abate?.(d); if (!d.sp.cave) this.deve(LENDAS.curupira.bicho[d.kind] || 6); };
    C.aoTombar = (q, ...resto) => { tomba?.(q, ...resto); this.deve(LENDAS.curupira.arvore); };
    C.outros = () => (this.vem?.quem === 'mapinguari' && this.vem.d && this.vem.fase !== 'longe' ? [this.vem.d] : null);
    this.incendio.aoPegar = (L) => { if (this.incendio.dono === 'gente') this.deve(LENDAS.curupira.fogo * L.length); };
    this.noite.receio = () => (mochila.conta('garra_mapinguari') ? 1.8 : 1);
  }

  // ---------- abertura ----------
  async carrega(base) { for (const q of ['mapinguari', 'curupira', 'boitata']) { this.corpos[q] = await fazLenda(q, this.scene, base, this.campfire.fogo.uGrao); this.corpos[q].group.visible = false; } this.esconde(); }
  /** Os três desenhados uma vez atrás da tela de abertura: depois nada compila. */
  ensaia(n) {
    if (!this.corpos.boitata) return; const p = this.player, liga = n > 0; this.ensaiando = liga;
    for (const [q, c] of Object.entries(this.corpos)) { c.group.visible = liga; if (!liga) continue; c.update({ x: p.x + 160, y: p.y + (q === 'boitata' ? 60 : q === 'curupira' ? -40 : -140), z: p.z, a: 0, speed: 0, estado: 'parado', forca: 1 }, this.world, 0.016); }
    this.no.visible = liga; if (liga) this.no.position.set(p.x + 60, p.z, p.y); else this.esconde();
  }
  esconde() { for (const c of Object.values(this.corpos)) { c.group.visible = false; if (c.chamas) { c.chamas.visible = false; c.chamas.geometry.instanceCount = 0; } } this.no.visible = false; }

  // ---------- contas ----------
  deve(n) {
    const c = this.conta, L = LENDAS.curupira; c.divida = Math.min(160, c.divida + n);
    if (this.vem?.quem === 'curupira' && n >= 5) { this.vem.fim += 35; this.assobia(0.9); return; }
    if (!c.avisou && c.divida > L.avisa) { c.avisou = true; this.assobia(0.35); this.avisa('Um assobio, longe. A mata está contando o que você tira dela', '#d8c9a0', 5); }
  }
  get livre() { const p = this.player; return !p.subsolo && !p.swimming && p.hp > 0 && !this.vem && !this.ensaiando && !!this.corpos.boitata; }
  naMata(x, y) { const f = this.world.field; return f.habitat(x, y) === 'terra' && f.forest(x, y); }
  longeDeCasa(r) { const p = this.player, b = this.base?.(), f = this.campfire; return (!b || Math.hypot(b.x - p.x, b.y - p.y) > r) && Math.hypot(f.x - p.x, f.y - p.y) > r; }
  olhar() { const o = this.camera.getWorldDirection(_v); return Math.atan2(o.z, o.x); }
  lado(x, y) { const e = this.camera.matrixWorld.elements, c = this.camera.position, dx = x - c.x, dy = y - c.z; return (dx * e[0] + dy * e[2]) / (Math.hypot(dx, dy) + 60); }
  /** Som vindo de um ponto do mundo; alcance em unidades. */
  soa(nome, vol, x, y, alcance = 1600, tom = 1) { const l = Math.hypot(x - this.player.x, y - this.player.y); return this.som.toca(nome, vol * Math.max(0, 1 - l / alcance) ** 1.3, tom, 0.85 * this.lado(x, y)); }
  /** O assobio engana: quando ele está perto parece vir de longe, e de outro lado. */
  assobia(vol = 0.6) { const a = Math.random() * 6.283; this.som.toca('assobio', vol, entre(0.94, 1.05), Math.sin(a) * 0.8); }

  /** Lugar para nascer, fora da vista e em chão que serve. */
  lugar(r0, r1, { rumo = null, vista = false, mata = true, abre = 0.5 } = {}) {
    const p = this.player, f = this.world.field, olho = this.olhar();
    for (let k = 0; k < 160; k++) {
      const a = rumo === null ? Math.random() * 6.283 : rumo + (Math.random() - 0.5) * abre * (1 + k / 40), r = entre(r0, r1), x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r;
      if (!vista && Math.abs(dif(olho, a)) < 0.75 && k < 140) continue; if (f.A(x, y) < 10 || f.slope(x, y) > 0.6 || (mata && k < 110 && !f.forest(x, y))) continue;
      if (this.world.ocupado?.(x, y, 60) || this.world.naRocha?.(x, y) || solidos(this.world, x, y, f.H(x, y), 24).length) continue; return [x, y];
    }
    return null;
  }

  /** Chama uma lenda já (painel e provas). Devolve se veio. */
  chama(quem) {
    if (!this.corpos[quem] || this.player.subsolo) return false; this.larga(); const c = quem === 'curupira' ? this.comecaCurupira() : quem === 'boitata' ? this.comecaBoitata(true) : this.comecaMapinguari();
    return !!c;
  }
  comeca(quem, fase, d) { this.vem = { quem, fase, t: 0, tt: 0, d }; this.conta.vistas[quem] = (this.conta.vistas[quem] || 0) + 1; return this.vem; }
  /** O encontro acabou: some tudo e conta a folga até o próximo. */
  larga() {
    const v = this.vem; if (!v) return; this.conta.livre[v.quem] = this.horas + LENDAS[v.quem].folga * entre(0.8, 1.4); this.vem = null; this.esconde(); if (v.quem === 'curupira') marcasPostas([]); this.incendio.luzes.length = 0; this.incendio.corpoAceso = null; this.som.cobra?.(0, 0);
  }
  /** A mata se curva entre a câmera e o Mapinguari (uLenda, em vista.js): um pouco quando ele chega perto, toda quando se ergue para gritar. */
  abreMata(dt) {
    const v = this.vem, A = VISTA.uLenda.value, d = v?.quem === 'mapinguari' ? v.d : null; let quer = 0;
    if (d && v.fase !== 'longe') { const c = this.camera.position, dc = Math.hypot(d.x - c.x, d.y - c.z); quer = v.fase === 'vai' ? 0 : (v.fase === 'caca' ? 0.75 : 1) * (1 - sm(dc, 900, 1200)); A.set(d.x, d.z + 72, d.y, A.w); }
    A.w += (quer - A.w) * (1 - Math.exp(-dt * (v?.fase === 'grito' ? 5 : 2))); if (A.w < 0.004 && !quer) A.w = 0;
    this.zoom = v?.quem === 'mapinguari' && v.fase === 'grito' ? 1 : 0; this.ombro = quer > 0.05 ? 58 : 0; // a câmera sai de trás do personagem, que tapava o bicho inteiro (main.js)
  }
  /** Parede, porta fechada ou pedra entre ele e quem joga: o golpe não passa, como o dos bichos. */
  tapado(d, x = d.x, y = d.y, z = (d.z || 0) + 60) { const p = this.player, w = this.world; return !!w.parede?.(p, { x, y, z: z - 30 }) || rochaEntre(w, [p.x, p.y, (p.z || 0) + 55], [x, y, z]); }
  mostra(quem, sim) { const c = this.corpos[quem]; if (c.group.visible !== sim) { c.group.visible = sim; c.pes = c.rastro = null; if (c.chamas) c.chamas.visible = sim; } }

  // ---------- por quadro ----------
  update(dt, t) {
    if (!(dt > 0) || !this.corpos.boitata || this.ensaiando) return; mexeMechas(t); const p = this.player, c = this.conta;
    let h = this.horaAntes === null ? 0 : (CLIMA.hora - this.horaAntes + 24) % 24; if (h > 23 || h > 2) h = 0; this.horaAntes = CLIMA.hora; this.horas += h;
    c.divida = Math.max(0, c.divida - (LENDAS.curupira.perdoa * h) / 24); if (c.divida < LENDAS.curupira.avisa * 0.6) c.avisou = false;
    this.andou = this.ax || this.ay ? Math.hypot(p.x - this.ax, p.y - this.ay) / dt : 0; this.ax = p.x; this.ay = p.y;
    if (this.livre && (this.tSorte = (this.tSorte ?? 3) - dt) <= 0) { this.tSorte = 1; this.sorteia(1); }
    const v = this.vem; this.ritmo = 1; let quieto = 0, encanto = 0, tonto = 0;
    if (v) {
      v.t += dt; v.tt += dt;
      if (p.hp <= 0 || (v.quem !== 'boitata' && p.subsolo && v.fase !== 'vai')) { if (p.hp <= 0 || v.tt > 4) this.larga(); }
      else if (v.quem === 'curupira') { this.curupira(v, dt); quieto = 0.85; encanto = v.solto ? 0 : 1; }
      else if (v.quem === 'boitata') { this.boitata(v, dt); quieto = v.fase === 'caca' ? 0.9 : 0.6; }
      else { this.mapinguari(v, dt); quieto = v.fase === 'vai' ? 0.4 : 1; if (v.d) tonto = v.fase === 'vai' ? 0 : sm(1100 - Math.hypot(v.d.x - p.x, v.d.y - p.y), 0, 900); }
    }
    this.abreMata(dt); const vai = (n, a, r) => { this[n] += (a - this[n]) * (1 - Math.exp(-dt * r)); };
    vai('quieto', quieto, 0.8); vai('tonto', tonto, 0.7); CLIMA.encanto = encanto ? 0.95 : 0; this.mapa.perdido = clamp((this.mapa.perdido || 0) + (encanto ? dt / 4 : -dt / 3), 0, 1);
    // cegueira: sobe olhando nos olhos do Boitatá; cega de vez, passa em seis segundos
    if (this.cega > 0) { this.cega -= dt; this.cegueira = Math.min(1, this.cega / 3.2); } else if (!v || v.quem !== 'boitata') this.cegueira = Math.max(0, this.cegueira - dt * 0.8);
    const o = 0.97 * this.cegueira ** 1.4; if (Math.abs(o - (this.oVeu || 0)) > 0.002 || (o === 0 && this.oVeu)) { this.oVeu = o; this.veu.style.opacity = o.toFixed(3); }
  }

  sorteia(seg) {
    const c = this.conta, p = this.player, S = this.incendio.sim, B = LENDAS.boitata, ma = LENDAS.mapinguari;
    if (p.naCanoa) return;
    if (CLIMA.noite > 0.45 && CLIMA.chuva < 0.3 && S.acesas.size > B.celulas && this.horas > c.livre.boitata) { if (this.incendio.dono === 'gente' || (this.raioVisto ??= Math.random()) < 0.35) return void this.comecaBoitata(false); } else if (!S.acesas.size) this.raioVisto = undefined;
    if (c.divida >= LENDAS.curupira.limite && this.horas > c.livre.curupira && this.world.field.forest(p.x, p.y) && this.longeDeCasa(500)) return void this.comecaCurupira();
    if (this.horas > ma.dia * 24 && this.horas > c.livre.mapinguari && this.naMata(p.x, p.y) && this.longeDeCasa(1400) && !this.dinos.list.some((d) => d.state === 'arma' || d.state === 'charge') && Math.random() < ma.chance * seg) this.comecaMapinguari();
  }

  // ==================== Curupira ====================
  comecaCurupira() {
    const p = this.player, f = this.world.field, bom = (x, y) => f.A(x, y) > 6 && f.slope(x, y) < 0.9 && !this.world.naRocha?.(x, y) && !this.world.ocupado?.(x, y, 40);
    // o rastro passa na frente de quem joga: para um lado vai até ele, para o outro (para onde os dedos apontam) dá em nada
    const olho = this.olhar(); let melhor = null;
    for (let k = 0; k < 24 && !(melhor?.n > 34); k++) {
      const cruza = olho + (Math.random() - 0.5) * 0.5, x0 = p.x + Math.cos(cruza) * 175, y0 = p.y + Math.sin(cruza) * 175; if (!bom(x0, y0)) continue; const a0 = cruza + (Math.random() < 0.5 ? 1 : -1) * entre(1.1, 1.7);
      const braco = (a, n) => { const L = []; let x = x0, y = y0; for (let i = 0; i < n; i++) { let foi = false; for (const o of [0, 0.35, -0.35, 0.75, -0.75, 1.2, -1.2]) { const b = a + o + Math.sin(i * 0.5 + k) * 0.13, X = x + Math.cos(b) * 48, Y = y + Math.sin(b) * 48; if (!bom(X, Y) || solidos(this.world, X, Y, f.H(X, Y), 15).length) continue; x = X; y = Y; a += o * 0.6; L.push([x, y]); foi = true; break; } if (!foi) break; } return L; };
      const ate = braco(a0, 40), falso = braco(a0 + Math.PI, 20); if (!melhor || ate.length > melhor.n) melhor = { n: ate.length, ate, falso, meio: [x0, y0] };
    }
    if (!melhor || melhor.n < 12) return null;
    const fim = melhor.ate.at(-1), d = new Andante('curupira', ...fim, this.world, this.corpos.curupira), v = this.comeca('curupira', 'encanto', d); this.no.visible = false;
    Object.assign(v, { fim: LENDAS.curupira.dura, toca: fim, rastro: [...melhor.ate.slice(0, -1).reverse(), melhor.meio, ...melhor.falso], tVulto: 7, vulto: null }); v.marcas = pegadasViradas(v.rastro).filter((m) => { const h = f.H(m.x, m.y); return this.world.groundAt(m.x, m.y, h + 70) < h + 1; }); /* embaixo de pedra ninguém pisa */ marcasPostas(v.marcas);
    this.assobia(0.85); this.tranco(0.15); this.avisa('Um assobio fino corta a mata, e o caminho se embaralha', '#d8e4d0', 5); return v;
  }
  /** Oferta do E enquanto a mata está encantada. */
  acao() {
    const v = this.vem, p = this.player; if (v?.quem !== 'curupira' || v.fase !== 'encanto' || v.no || p.subsolo || p.swimming || !mochila.conta('no_cipo')) return null;
    const a = p.angle, x = p.x + Math.cos(a) * 40, y = p.y + Math.sin(a) * 40; if (this.world.field.A(x, y) < 3) return null;
    return { fraco: true, texto: 'E — deixar o nó de cipó no chão', onde: { x, y, z: this.world.field.H(x, y) + 14 }, faz: () => { if (!mochila.tira('no_cipo', 1)) return; this.coleta.gesto?.(); this.som.toca('passo_folha_2', 0.5, 1.2); v.no = [x, y]; v.tNo = v.t; const m = deita(this.world.field, x, y, this.world.field.H(x, y), 0, 1); m.decompose(this.no.position, this.no.quaternion, _v); this.no.visible = true; v.vulto = null; this.mostra('curupira', false); this.assobia(0.5); this.avisa('Afaste-se e espere', '#d8c9a0', 4); } };
  }
  solta(v, texto, resto) { if (v.solto) return; v.solto = true; this.conta.divida *= resto; this.conta.avisou = false; this.avisa(texto, '#9fd16b', 5); }

  curupira(v, dt) {
    const p = this.player, d = v.d, C = this.corpos.curupira, W = this.world, visto = C.group.visible, dp = Math.hypot(d.x - p.x, d.y - p.y), paraMim = Math.atan2(p.y - d.y, p.x - d.x);
    if (v.fase === 'encanto') {
      if (v.t > v.fim) { this.solta(v, 'O assobio se afasta. A mata deixa você passar, desta vez', 0.45); v.fase = 'acaba'; v.t = 0; v.vulto = null; this.mostra('curupira', false); return; }
      if (!v.disse && v.t > 14) { v.disse = true; const [x, y] = v.rastro[Math.min(v.rastro.length - 1, v.rastro.length - 18)] || v.toca; if (Math.hypot(x - p.x, y - p.y) < 1200) this.avisa('Há pegadas pequenas no chão. Os dedos apontam para um lado…', '#d8c9a0', 5); }
      if (!v.dicaNo && !v.no && v.t > 45) { v.dicaNo = true; this.avisa(mochila.conta('no_cipo') ? 'Dizem que ele não passa por um nó de cipó sem desatar. Deixe o seu no chão' : 'Dizem que ele não passa por um nó de cipó sem desatar. Dá para trançar um com 6 fibras', '#d8c9a0', 6); }
      // o nó no chão: ele não resiste
      if (v.no) {
        if (!v.pegou) {
          if (!visto && Math.hypot(v.no[0] - p.x, v.no[1] - p.y) < 185) { v.tNo = Math.max(v.tNo, v.t - 3); if (!v.longe && v.t - (v.poe ??= v.t) > 9) { v.longe = true; this.avisa('Ele não chega enquanto você estiver em cima do nó', '#d8c9a0', 5); } } // é arisco: espera quem pôs o nó se afastar
          else if (v.t - v.tNo > 5 && !visto) { const a = Math.atan2(v.no[1] - p.y, v.no[0] - p.x), s = this.pertoDe(v.no, a, 260, 420); if (s) { this.poeEm(d, ...s); this.mostra('curupira', true); } else v.tNo += 1; }
          if (visto) { const l = Math.hypot(v.no[0] - d.x, v.no[1] - d.y), r = Math.atan2(v.no[1] - d.y, v.no[0] - d.x); d.voa = l < 60; if (l > 17) { d.anda(dt, r, l > 90 ? 170 : 62, W, 500); d.estado = 'parado'; } else { v.pegou = v.t; d.voa = false; this.solta(v, 'O Curupira parou para desatar o nó. O caminho se abriu', 0.35); } }
        } else {
          d.anda(dt, null, 0, W, 900); d.a += dif(d.a, Math.atan2(v.no[1] - d.y, v.no[0] - d.x)) * Math.min(1, dt * 6); d.estado = 'agacha'; d.encara = dp < 300 && (v.t - v.pegou) % 5 > 3.6; d.olha = d.encara ? clamp(dif(d.a, paraMim), -1, 1) : 0;
          if (dp < 120 || v.t - v.pegou > 26) { this.no.visible = false; this.foge(v, d); return; }
        }
      } else {
        // chegou à toca seguindo o calcanhar
        const dt0 = Math.hypot(v.toca[0] - p.x, v.toca[1] - p.y);
        if (dt0 < 620 && !v.naToca) { v.naToca = true; v.vulto = null; this.poeEm(d, ...v.toca); d.a = Math.atan2(v.toca[1] - v.rastro[0][1], v.toca[0] - v.rastro[0][0]); this.mostra('curupira', true); }
        if (v.naToca) { d.anda(dt, null, 0, W, 900); d.estado = 'agacha'; d.olha = 0; d.encara = false; if (dt0 > 900) { v.naToca = false; this.mostra('curupira', false); } else if (dp < 175) { v.fase = 'encara'; v.t = 0; } }
        else this.vultos(v, d, dt, dp, paraMim);
      }
    } else if (v.fase === 'encara') { // achado: levanta, encara, assobia e some
      d.anda(dt, null, 0, W, 900); d.a += dif(d.a, paraMim) * Math.min(1, dt * 7); d.estado = v.t > 1.7 ? 'assobia' : 'parado'; d.olha = clamp(dif(d.a, paraMim), -1, 1); d.encara = true;
      if (v.t > 2.0 && !v.apitou) { v.apitou = true; this.som.toca('assobio', 0.9, 1, this.lado(d.x, d.y) * 0.8); this.solta(v, 'Você andou contra as pegadas e achou o Curupira. Ele deixou um presente', 0); }
      if (v.t > 3.6 || (v.apitou && dp < 80)) { this.coleta.larga('castanha', 8, d.x + 14, d.y); this.coleta.larga('casca_ipe', 2, d.x - 16, d.y + 12); this.coleta.larga('corda', 2, d.x, d.y - 60); this.foge(v, d); return; }
    } else if (v.fase === 'foge') {
      d.estado = 'parado'; d.olha = 0; const a = v.rumo + 0.35 * Math.sin(v.t * 2.1); d.anda(dt, a, 290, W, 900);
      if (v.t > 7 || dp > 1250 || (v.t > 1.5 && dp > 420 && !this.aVista(d.x, d.y, d.z + 45))) { this.mostra('curupira', false); if (v.solto) { v.fase = 'acaba'; v.t = 0; } else { v.fase = 'encanto'; v.t = v.antes || 0; v.vulto = null; v.tVulto = entre(12, 22); } }
    } else if (v.fase === 'acaba') { if (v.t > 6) { this.larga(); return; } }
    if (C.group.visible) C.update(d, W, dt);
  }
  /** Vulto entre as árvores: aparece longe, olha e corre. */
  vultos(v, d, dt, dp, paraMim) {
    if (!v.vulto) { if ((v.tVulto -= dt) > 0) return; const s = this.lugar(360, 620, { rumo: this.olhar(), vista: true, abre: 0.9 }); v.tVulto = 1.5; if (!s || !this.aVista(s[0], s[1], this.world.field.H(...s) + 45)) return; this.poeEm(d, ...s); d.a = Math.atan2(this.player.y - s[1], this.player.x - s[0]); v.vulto = { t: 0, dura: entre(2.6, 4.2) }; this.mostra('curupira', true); this.assobia(0.5); }
    v.vulto.t += dt; d.anda(dt, null, 0, this.world, 900); d.estado = v.vulto.t > 0.6 && v.vulto.t < 2.2 ? 'assobia' : 'parado'; d.a += dif(d.a, paraMim) * Math.min(1, dt * 6); d.olha = 0;
    if (v.vulto.t > v.vulto.dura || dp < 250) { v.vulto = null; v.antes = v.t; this.foge(v, d); }
  }
  foge(v, d) { v.fase = 'foge'; if (!v.antes || v.antes < v.t) v.antes = v.t; v.t = 0; const a = Math.atan2(d.y - this.player.y, d.x - this.player.x); v.rumo = a + (Math.random() < 0.5 ? 1 : -1) * entre(0.4, 1.0); d.a = d.a + clamp(dif(d.a, v.rumo), -1.2, 1.2); }
  poeEm(d, x, y) { d.x = x; d.y = y; d.z = this.world.field.H(x, y); d.speed = d.want = 0; d.voa = false; const C = d.corpo; C.pes = null; }
  pertoDe([x, y], rumo, r0, r1) { const f = this.world.field; for (let k = 0; k < 60; k++) { const a = rumo + (Math.random() - 0.5) * (1.6 + k * 0.08), r = entre(r0, r1), X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r; if (f.A(X, Y) > 6 && f.slope(X, Y) < 0.8 && !solidos(this.world, X, Y, f.H(X, Y), 16).length && !(k < 40 && this.aVista(X, Y, f.H(X, Y) + 45))) return [X, Y]; } return null; }
  /** O ponto está na tela e sem tronco grosso no caminho? */
  aVista(x, y, z, { folga = 0, olhando = true } = {}) {
    const c = this.camera.position, o = this.camera.getWorldDirection(_v), dx = x - c.x, dy = y - c.z, dz = z - c.y, l = Math.hypot(dx, dy, dz) || 1; if (olhando && (dx * o.x + dy * o.z + dz * o.y) / l < 0.72) return false;
    const h = Math.hypot(dx, dy) || 1, ux = dx / h, uy = dy / h; for (const q of this.world.streamer.propsNear((x + c.x) / 2, (y + c.z) / 2, h / 2 + 40)) { if (!(q.collider > (folga ? 3 : 12)) || (q.kind !== 'tree' && q.kind !== 'cliff') || this.world.cut.has(q.id)) continue; const ex = q.x - c.x, ey = q.y - c.z, k = ex * ux + ey * uy; if (k > 20 && k < h - 20 && Math.abs(ex * uy - ey * ux) < (q.kind === 'cliff' ? q.foot * 0.7 : q.collider * 0.7) + folga) return false; }
    for (let k = 0.15; k < 0.95; k += 0.1) if (this.world.field.H(c.x + dx * k, c.z + dy * k) > c.y + dz * k + 8) return false; return true;
  }

  // ==================== Boitatá ====================
  comecaBoitata(forca) {
    const S = this.incendio.sim, p = this.player, F = this.incendio.foco(p.x, p.y); let s = null;
    if (F) { for (let k = 0; k < 80 && !s; k++) { const a = Math.random() * 6.283, r = entre(800, 1200), x = F.x + Math.cos(a) * r, y = F.y + Math.sin(a) * r; if (Math.hypot(x - p.x, y - p.y) > 700 && this.world.field.A(x, y) > -60 && !this.world.naRocha?.(x, y) && (k > 60 || !this.aVista(x, y, this.world.field.H(x, y) + 20))) s = [x, y]; } }
    s ||= this.lugar(800, 1100, { mata: false }); if (!s) return null;
    const d = new Andante('boitata', ...s, this.world, this.corpos.boitata), v = this.comeca('boitata', S.acesas.size ? 'come' : 'caca', d); d.a = Math.atan2((F?.y ?? p.y) - s[1], (F?.x ?? p.x) - s[0]);
    Object.assign(v, { quer: forca || this.incendio.dono === 'gente', toques: 0, forca: 0, tOlho: 0, some: 0 }); this.mostra('boitata', true); this.avisa('Uma luz corre pelo mato, rente ao chão', '#f2b45a', 5); return v;
  }
  boitata(v, dt) {
    const p = this.player, d = v.d, W = this.world, I = this.incendio, S = I.sim, B = LENDAS.boitata, C = this.corpos.boitata, dp = Math.hypot(d.x - p.x, d.y - p.y), paraMim = Math.atan2(p.y - d.y, p.x - d.x);
    let ergue = 0.3, encara = 0, boca = 0.12, rumo = null, veloc = 0; v.forca = Math.min(1, v.forca + dt / 1.5);
    // por onde ela passa, o fogo acaba
    if (S.acesas.size) for (const c of [...S.acesas.values()]) for (const [x, y, r] of [[d.x, d.y, B.come], [C.Pt[8].x, C.Pt[8].z, 62], [C.Pt[18].x, C.Pt[18].z, 62]]) if (Math.hypot(c.x - x, c.y - y) < r) { c.q = Math.max(c.q, 0.5); S.apaga(c); if (Math.random() < 0.5) I.fagulha(c.x, c.z + 20, c.y, 0.8); break; }
    if (v.fase === 'come') {
      let m = null, l = 1e9; for (const c of S.acesas.values()) { const q = Math.hypot(c.x - d.x, c.y - d.y) * (1 + 0.5 * Math.abs(dif(d.a, Math.atan2(c.y - d.y, c.x - d.x)))); if (q < l) { l = q; m = c; } }
      if (m && v.t < 60) { rumo = Math.atan2(m.y - d.y, m.x - d.x); veloc = l > 400 ? 230 : 165; boca = l < 260 ? 0.8 : 0.2; if (l < 200 && !v.disse) { v.disse = true; this.avisa(v.quer ? 'O Boitatá veio comer o fogo. Agora ele procura quem acendeu' : 'O Boitatá veio comer o fogo do raio', '#f2b45a', 5); } }
      else { v.fase = v.quer && dp < 2400 && !p.subsolo ? 'caca' : 'vai'; v.t = 0; }
    } else if (v.fase === 'caca') {
      if (!v.dica && dp < 900) { v.dica = true; this.avisa('Não olhe nos olhos dele. Fique parado', '#ffd98a', 6); }
      const parado = this.andou < 14 && !p.attack, naAgua = p.swimming || p.subsolo || p.naCanoa;
      v.quietoT = parado ? (v.quietoT || 0) + dt : 0; const cego = v.quietoT > 1.6 && this.cegueira < 0.25; // quem para e não olha, ele não vê
      if (!cego && !naAgua) { v.ultimo = [p.x, p.y]; v.some = 0; } else v.some += dt; const [ux, uy] = v.ultimo || [p.x, p.y], dl = Math.hypot(ux - d.x, uy - d.y);
      if (v.recua > 0) { v.recua -= dt; rumo = v.fora; veloc = 170; }
      else if (cego || naAgua) { // rodeia o último lugar onde viu alguém se mexer, de cabeça erguida
        const a = Math.atan2(d.y - uy, d.x - ux) + v.giro0 * 0.55; v.giro0 ||= 1; rumo = Math.atan2(uy + Math.sin(a) * 210 - d.y, ux + Math.cos(a) * 210 - d.x); veloc = 95; ergue = 0.75; d.olha = 0.7 * Math.sin(v.tt * 0.9);
        if (v.some > 11) { v.fase = 'vai'; v.t = 0; this.avisa(naAgua ? 'O Boitatá perdeu você na água e foi embora' : 'Ele passou por você sem ver. O Boitatá voltou para o rio', '#9fd16b', 5); }
      } else { rumo = Math.atan2(uy - d.y, ux - d.x); veloc = dl < 330 ? B.veloc * 0.82 : B.veloc; ergue = dp < 420 ? 0.85 : 0.35; boca = dp < 200 ? 0.95 : 0.2; }
      v.giro0 ||= Math.random() < 0.5 ? 1 : -1;
      encara = !cego && dp < 650 ? 1 : 0.3; if (!cego && !naAgua) d.olha = clamp(dif(d.a, paraMim), -0.9, 0.9);
      const h = C.cabeca || C.Pt[0]; if (Math.hypot(h.x - p.x, h.z - p.y) < 50 && Math.abs(h.y - (p.z + 45)) < 80 && !(v.recua > 0) && !cego && !this.tapado(d, h.x, h.z, h.y)) {
        v.toques++; v.recua = 2.6; v.fora = d.a + entre(-0.5, 0.5); this.feriu(B.queima, 'Boitatá', Math.cos(paraMim), Math.sin(paraMim), 0.8); for (let i = 0; i < 10; i++) I.fagulha(p.x, p.z + 50, p.y, 0.7);
      }
      if (v.toques >= B.toques || v.t > B.caca) { v.fase = 'vai'; v.t = 0; this.avisa('O Boitatá se fartou e voltou para o rio', '#d8c9a0', 4); }
    } else { // vai: para a água mais perto, apagando
      if (!v.agua) { let m = 1e9; for (let k = 0; k < 24; k++) for (let r = 200; r < 2400; r += 200) { const a = k * 0.2618, x = d.x + Math.cos(a) * r, y = d.y + Math.sin(a) * r; if (r < m && W.field.A(x, y) < -20 && Math.hypot(x - p.x, y - p.y) > 200) { m = r; v.agua = [x, y]; } } v.agua ||= [d.x + (d.x - p.x) * 5, d.y + (d.y - p.y) * 5]; }
      rumo = Math.atan2(v.agua[1] - d.y, v.agua[0] - d.x); veloc = 210; d.olha = 0; v.forca = Math.min(v.forca, 1 - sm(v.t, 7, 11) , W.field.A(d.x, d.y) < -12 ? v.forca - dt * 0.5 - dt / 1.5 : 1);
      if (v.forca <= 0.02 || v.t > 14) { for (let i = 0; i < 14; i++) I.vapora({ x: d.x + entre(-60, 60), y: d.y + entre(-60, 60), z: d.z }); this.larga(); return; }
    }
    // olhos nos olhos
    if (this.cega <= 0) {
      const h = C.cabeca, c = this.camera.position; let olhando = 0;
      if (h && v.fase === 'caca' && encara === 1) { const o = this.camera.getWorldDirection(_v), dx = h.x - c.x, dy = h.y - c.y, dz = h.z - c.z, l = Math.hypot(dx, dy, dz) || 1, k = (dx * o.x + dy * o.y + dz * o.z) / l; if (l < 900 && k > 0.86 && this.aVista(h.x, h.z, h.y)) olhando = sm(k, 0.86, 0.96) * sm(900 - l, 0, 450); }
      this.cegueira = clamp(this.cegueira + dt * (olhando > 0.02 ? olhando / B.cega : -0.55), 0, 1);
      if (this.cegueira >= 1) { this.cega = 6; this.tranco(0.5); this.avisa('Você olhou nos olhos do Boitatá: tudo virou luz', '#ffd98a', 4); }
    }
    Object.assign(d, { ergue, encara, boca, forca: v.forca }); d.anda(dt, rumo, veloc, W, 320); C.update(d, W, dt);
    // o clarão anda com o corpo; o chiado também
    const L = I.luzes; L.length = 0; for (const i of [0, 7, 14, 21, 28, 35]) L.push([C.Pt[i].x, C.Pt[i].z, 0.85 * v.forca]); const m = C.Pt[6]; I.corpoAceso = { x: m.x, y: m.z, z: m.y - 20, d: dp, soma: 7 * v.forca };
    if (Math.random() < dt * 9 * v.forca) { const q = C.Pt[(Math.random() * 34) | 0]; I.fagulha(q.x, q.y + 14, q.z, 0.6); } this.som.cobra?.(v.forca * Math.max(0, 1 - dp / 1500) ** 1.5, this.lado(d.x, d.y));
  }

  // ==================== Mapinguari ====================
  comecaMapinguari() {
    const s = this.lugar(LENDAS.mapinguari.longe, LENDAS.mapinguari.longe + 350) || this.lugar(900, 1500); if (!s) return null;
    const d = new Andante('mapinguari', ...s, this.world, this.corpos.mapinguari), v = this.comeca('mapinguari', 'longe', d), eu = this; d.hp = LENDAS.mapinguari.vida; d.a = Math.atan2(this.player.y - s[1], this.player.x - s[0]);
    Object.assign(v, { proximo: 4, cd: 0 }); this.mostra('mapinguari', true); this.soaLonge(v);
    this.avisa('A mata ficou quieta. Um urro, longe', '#d8c9a0', 5);
    const naBoca = (x, y, z) => { const b = d.corpo.boca; return !!b && v.fase === 'grito' && d.corpo.aberta > 0.25 && Math.hypot(b.x - x, b.y - z, b.z - y) < 40; };
    d.resiste = (pt) => { const r = !naBoca(pt.x, pt.z, pt.y); if (r) eu.semEfeito(v); return r; };
    d.apanha = (n, x, y, z) => { const p = eu.player, perto = v.fase === 'grito' && d.corpo.aberta > 0.25 && Math.abs(dif(d.a, Math.atan2(p.y - d.y, p.x - d.x))) < 0.9; if (!perto && !naBoca(x, y, z - 40)) { eu.semEfeito(v); return { couro: true }; } eu.acertaBoca(v, n); return { aberta: true }; }; // combat.js escolhe por aqui o som, as lascas e o peso
    return v;
  }
  soaLonge(v) { const p = this.player, l = this.lado(v.d.x, v.d.y); this.som.toca('chamado', 0.55 * clamp(1.5 - Math.hypot(v.d.x - p.x, v.d.y - p.y) / 2600, 0.25, 1), entre(0.94, 1.02), 0.8 * l); }
  semEfeito(v) { this.combat.say(v.dicaCouro ? 'O couro não sente' : 'O couro não sente. A boca da barriga, quando ele grita…', v.d.x, v.d.y, v.d.z + 140, '#d8c9a0'); v.dicaCouro = true; this.som.toca('madeira', 0.3, 0.7); }
  acertaBoca(v, n) {
    const d = v.d; d.hp -= n; d.ferida = 1; this.combat.say(`-${n} na boca da barriga!`, d.x, d.y, d.z + 140, '#f2c14e'); this.soa('bufo', 0.9, d.x, d.y, 1400); this.som.toca('carne', 0.6, 0.7);
    if (d.hp <= 0) { v.fase = 'cai'; v.t = 0; d.te = 0; d.estado = 'cai'; this.tranco(0.5); }
  }
  mapinguari(v, dt) {
    const p = this.player, d = v.d, W = this.world, K = LENDAS.mapinguari, C = this.corpos.mapinguari, dx = p.x - d.x, dy = p.y - d.y, dp = Math.hypot(dx, dy), rumo = Math.atan2(dy, dx), frente = Math.abs(dif(d.a, rumo)), f = v.fase, alto = Math.abs((p.z || 0) - d.z) > 95, agua = p.swimming || p.naCanoa || W.field.A(p.x, p.y) < -34;
    const abrigo = this.noite.abrigo?.tipo === 'casa' || this.noite.cerco?.fechado; v.cd -= dt; v.proximo -= dt; d.olha = clamp(dif(d.a, rumo), -0.9, 0.9);
    // os bichos saem da frente dele
    if ((v.tBicho = (v.tBicho || 0) - dt) <= 0) { v.tBicho = 1.5; for (const b of this.dinos.list) if (!b.dead && Math.hypot(b.x - d.x, b.y - d.y) < 620) { if (b.sp.temeFogo) { b.medo = Math.max(b.medo || 0, 10); b.angry = 0; b.rumo = Math.atan2(b.y - d.y, b.x - d.x); if (b.state !== 'flee') b.setState('flee', 4); } else b.assusta(Math.atan2(b.y - d.y, b.x - d.x), 4); } }
    if (f === 'longe') {
      d.estado = 'parado'; d.anda(dt, rumo, v.tt < 12 ? K.anda * 1.1 : K.apressa, W); if (!v.fedor && dp < 1050) { v.fedor = true; this.avisa('Um fedor azedo toma o ar. Ele está perto', '#c9b27a', 5); }
      if (v.t > 9 && !v.chamou2 && dp > 700) { v.chamou2 = true; this.soaLonge(v); } if (dp < 620) { v.fase = 'caca'; v.t = 0; v.proximo = 1.2; }
    } else if (f === 'caca') {
      v.cansa = (v.cansa || 0) + dt * (dp > 900 ? 6 : 1); // quem abre distância cansa ele depressa
      if (dp > 2300 || v.cansa > K.desiste || abrigo || v.parou > 10) { v.fase = 'vai'; v.t = 0; this.avisa(abrigo ? 'O Mapinguari rodeou a cerca e voltou para a mata' : agua ? 'O Mapinguari não entra na água. Ele desistiu' : 'O Mapinguari ficou para trás', '#9fd16b', 5); return; }
      const parado = agua && !d.okGround(W, d.x + Math.cos(rumo) * 90, d.y + Math.sin(rumo) * 90) || (alto && dp < 260); v.parou = parado ? (v.parou || 0) + dt : 0;
      // só grita onde a boca aparece: com um tronco na frente, anda de lado até sair de trás dele
      const quer = v.proximo <= 0 && dp < K.grito * 1.15 && dp > 100 && !parado; let passo = rumo;
      if (quer) {
        const c = this.camera.position, olho = [c.x, c.z, c.y], livre = (x, y) => { const h = W.field.H(x, y); return this.aVista(x, y, h + 72, { folga: 20, olhando: false }) && !malhaEntre(W, olho, [x, y, h + 84]) && !malhaEntre(W, olho, [x, y, h + 58]); };
        if ((v.tMira = (v.tMira || 0) - dt) <= 0) { v.tMira = 0.25; v.mira = livre(d.x, d.y); if (!v.mira && !v.ladeia) { const n = rumo + Math.PI / 2; v.ladeia = Math.random() < 0.5 ? 1 : -1; for (const l of [60, 110, 170]) { const s = [v.ladeia, -v.ladeia].find((s) => livre(d.x + Math.cos(n) * l * s, d.y + Math.sin(n) * l * s)); if (s) { v.ladeia = s; break; } } } }
        v.procura = v.mira ? v.procura || 0 : (v.procura || 0) + dt; if (v.procura > 6) v.mira = true; if (!v.mira) passo = rumo + 1.25 * v.ladeia;
      }
      d.estado = 'parado'; if (parado) { d.anda(dt, null, 0, W); d.a += clamp(dif(d.a, rumo), -1.3 * dt, 1.3 * dt); } else d.anda(dt, passo, dp > 520 ? K.apressa : K.anda, W, 260, dp < 150 && passo === rumo);
      if (dp < 112 && frente < 0.7 && v.cd <= 0 && !alto) { v.fase = 'golpe'; v.t = 0; v.bateu = false; d.lado = dif(d.a, rumo) > 0 ? 1 : -1; }
      else if (quer && v.mira && frente < 0.5) { v.fase = 'grito'; v.t = 0; v.ladeia = v.procura = v.tMira = 0; v.mira = false; v.gritou = v.berrou = false; }
    } else if (f === 'grito') {
      d.anda(dt, null, 0, W); d.a += clamp(dif(d.a, rumo), -0.8 * dt, 0.8 * dt); d.estado = 'grito'; d.te = v.t; if (!v.berrou) { v.berrou = true; this.soa('berro', 1, d.x, d.y, 3200); }
      const g = sm(v.t, TEMPO.abre - 0.1, TEMPO.abre + 0.15) * (1 - sm(v.t, TEMPO.fecha - 0.3, TEMPO.fecha + 0.5)); if (g > 0) { const k = g * sm(K.grito * 1.3 - dp, 0, 160); this.ritmo = 1 - 0.55 * k; if (Math.random() < dt * 14) this.tranco(0.22 * k); }
      if (v.t > TEMPO.grito) { v.fase = 'caca'; v.t = 0; v.proximo = entre(...K.entre); d.estado = 'parado'; v.cd = Math.max(v.cd, 0.4); }
    } else if (f === 'golpe') {
      d.estado = 'golpe'; d.te = v.t; d.anda(dt, v.t < 0.7 ? rumo : null, dp > 62 ? 40 : 1, W, 260, true); if (!v.zuniu && v.t > 0.66) { v.zuniu = true; this.soa('vento', 0.9, d.x, d.y, 900, 0.6); this.soa('bufo', 0.6, d.x, d.y, 1200); }
      if (!v.bateu && v.t > TEMPO.toca) { v.bateu = true; if (dp < 128 && frente < 0.95 && !alto && !this.tapado(d)) this.feriu(K.garra, 'Mapinguari', dx / (dp || 1), dy / (dp || 1), 1.3); }
      if (v.t > TEMPO.golpe) { v.fase = 'caca'; v.t = 0; v.zuniu = false; v.cd = 1.1; d.estado = 'parado'; }
    } else if (f === 'cai') {
      d.anda(dt, null, 0, W); d.estado = 'cai'; d.te = v.t; if (!v.baque && v.t > 0.7) { v.baque = true; this.tranco(0.6); this.soa('passada', 1, d.x, d.y, 1600, 0.8); }
      if (!v.deu && v.t > 1.6) { v.deu = true; if (!mochila.conta('garra_mapinguari')) { this.coleta.larga('garra_mapinguari', 1, d.x + Math.cos(d.a) * 62, d.y + Math.sin(d.a) * 62); this.avisa('O Mapinguari caiu de joelhos. Uma garra ficou no chão', '#f2c14e', 5); } else this.avisa('O Mapinguari caiu de joelhos', '#f2c14e', 5); }
      if (v.t > TEMPO.cai) { v.fase = 'vai'; v.t = 0; v.venceu = true; d.estado = 'parado'; this.avisa('Ele se levanta e volta para a mata funda. A lenda não morre', '#d8c9a0', 6); }
    } else { // vai embora andando, sem olhar para trás
      v.saida ??= rumo + Math.PI + entre(-0.4, 0.4); d.estado = 'parado'; d.olha = 0; d.anda(dt, v.saida, 105, W); if (dp > 1900 || v.t > 45 || (v.t > 5 && dp > 700 && !this.aVista(d.x, d.y, d.z + 90))) { this.larga(); return; }
    }
    C.update(d, W, dt); const fx = Math.cos(d.a), fy = Math.sin(d.a); d.pelvis = [d.x, d.y, d.z + 55]; d.mouth = [d.x + fx * 8, d.y + fy * 8, d.z + 100]; d.chest = d.mouth;
    for (const s of C.pisou) { const k = Math.max(0, 1 - dp / 900); if (k > 0) { this.soa('passada', 0.8, d.x, d.y, 1100, entre(0.85, 1.05)); this.tranco(0.2 * k * k); } }
    // o corpo empurra quem encosta
    const r = 34 + 16; if (dp < r && dp > 0.01 && f !== 'longe') { p.x = d.x + (dx / dp) * r; p.y = d.y + (dy / dp) * r; }
  }

  /** Recado do pé da tela enquanto a lenda está em cima de quem joga. */
  recado() {
    const v = this.vem; if (!v) return null; const dp = v.d ? Math.hypot(v.d.x - this.player.x, v.d.y - this.player.y) : 1e9;
    if (v.quem === 'mapinguari' && v.fase !== 'vai' && dp < 700) return v.fase === 'grito' ? 'A boca da barriga está aberta: acerte agora!' : v.fase === 'cai' ? '' : 'Mapinguari — não entra na água e cansa de correr atrás. O couro não sente nada';
    if (v.quem === 'boitata' && v.fase === 'caca' && dp < 900) return this.cegueira > 0.15 ? 'Desvie o olhar!' : v.quietoT > 1.6 ? 'Quieto… ele não vê quem não se mexe' : 'Boitatá — fique parado e não olhe nos olhos';
    if (v.quem === 'curupira' && v.fase === 'encanto' && !v.solto) return v.no ? null : mochila.conta('no_cipo') ? null : v.t > 25 ? 'Perdido: siga as pegadas, ou trance um nó de cipó (C, 6 fibras) e deixe no chão' : null;
    return null;
  }
  /** Aviso pequeno em cima da pegada mais próxima, para o rastro não se perder na folhagem. */
  pista() {
    const v = this.vem, p = this.player; if (v?.quem !== 'curupira' || v.fase !== 'encanto' || v.no || v.solto || !v.marcas) return null;
    let m = null, l = 130; for (const q of v.marcas) { const e = Math.hypot(q.x - p.x, q.y - p.y); if (e < l) { l = e; m = q; } }
    return m && { texto: 'pegada', onde: { x: m.x, y: m.y, z: this.world.field.H(m.x, m.y) + 8 } };
  }
  /** Balanço da vista: o fedor tonteia. */
  tontura() { const k = this.tonto * 0.012, t = performance.now() / 1000; return [Math.sin(t * 0.9) * k, Math.sin(t * 0.67 + 1) * k * 0.6]; }

  // ---------- salvo ----------
  guarda() { const c = this.conta; return { horas: Math.round(this.horas * 10) / 10, divida: Math.round(c.divida), livre: Object.fromEntries(Object.entries(c.livre).map(([k, v]) => [k, Math.round(v)])), vistas: c.vistas }; }
  volta(d) { if (!d) return; const n = (v, p) => (Number.isFinite(v) ? v : p); this.horas = Math.max(0, n(d.horas, 0)); this.horaAntes = null; const c = this.conta; c.divida = clamp(n(d.divida, 0), 0, 160); c.avisou = c.divida > LENDAS.curupira.avisa; for (const k in c.livre) c.livre[k] = n(d.livre?.[k], c.livre[k]); c.vistas = { ...d.vistas }; }
}
const _v = new THREE.Vector3();
