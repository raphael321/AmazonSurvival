import * as THREE from 'three';
import { CLIMA } from './clima.js';
import { alagada } from './nivel.js';

// A noite: onças rondam quem está fora. O fogo com lenha, a paliçada fechada e a casa de portas fechadas protegem.
// Aqui ficam quando elas vêm, onde é seguro e a lenha das fogueiras; o bote em si é o de sempre (dinos.js).

/** Tudo o que se ajusta na dificuldade. Tempos em segundos de jogo; uma noite inteira dura 540 (tempo3d.js). */
export const NOITE = {
  comeca: 19, acaba: 5, // horas em que elas rondam
  primeira: [60, 100], // do escurecer até a primeira visita
  entre: [[100, 150], [75, 120], [55, 95]], // de uma visita até a outra, na 1ª, na 2ª e da 3ª noite em diante
  dura: 110, // quanto uma visita dura, no máximo
  paciencia: [18, 13, 9], // tempo rondando quem está desprotegido antes de atacar: o aviso para correr até o fogo
  mordidas: 3, // depois de tantas, ela vai embora
  juntas: (noites) => (noites < 3 ? 1 : 2),
  lenha: 300, // uma fogueira cheia até virar brasa; só gasta à noite
  porVez: [2, 0.5], // madeira que se põe de uma vez e quanto do fogo ela enche
  raio: 330, // até onde o fogo cheio segura a onça (48 = 1 m)
};
const M = 48, CEL = 20, { smoothstep, clamp } = THREE.MathUtils, dif = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a)), entre = ([a, b]) => a + Math.random() * (b - a);
export const eNoite = (h) => h >= NOITE.comeca || h < NOITE.acaba;

/** Raio que o fogo segura, pela lenha (0 a 1) e pela chuva. */
export const alcanceDoFogo = (lenha, chuva = 0) => { const r = NOITE.raio * smoothstep(lenha, 0.04, 0.45) * (1 - 0.3 * chuva); return r < 90 ? 0 : r; };

/** A volta de cercas em torno de um ponto está fechada? Enche a partir dele, casa a casa de 20 unidades.
 *  Devolve null (nenhuma cerca por perto), { fechado: true, x, y, r, dentro(x, y) } ou { fechado: false, caminho(x, y) } de um ponto de fora até ele.
 *  linhas: peças com x, y; barra(peça, x, y): a peça tapa este ponto; casa(x, y): assoalho, de onde se desce mas aonde bicho não sobe. */
export function cercado(x, y, linhas, barra, casa = () => false) {
  // as peças por perto e as emendadas nelas: uma base comprida conta inteira
  const L = linhas.filter((q) => Math.hypot(q.x - x, q.y - y) < 1200); if (L.length < 3) return null;
  const resto = new Set(linhas); for (const q of L) resto.delete(q);
  for (let i = 0; i < L.length; i++) for (const q of resto) if (Math.hypot(q.x - L[i].x, q.y - L[i].y) < 200) { L.push(q); resto.delete(q); }
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const q of L) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
  const F = 130; x0 -= F; y0 -= F; x1 += F; y1 += F; if (x < x0 || x > x1 || y < y0 || y > y1) return null;
  const W = Math.ceil((x1 - x0) / CEL), H = Math.ceil((y1 - y0) / CEL); if (W * H > 90000) return null; // mais de 120 m de lado
  const veio = new Int32Array(W * H).fill(-2), fila = [], cx = (i) => x0 + ((i % W) + 0.5) * CEL, cy = (i) => y0 + (((i / W) | 0) + 0.5) * CEL, ini = ((y - y0) / CEL | 0) * W + ((x - x0) / CEL | 0);
  for (const q of L) for (let l = Math.max(0, (q.y - 100 - y0) / CEL | 0); l < H && y0 + l * CEL < q.y + 100; l++) for (let c = Math.max(0, (q.x - 100 - x0) / CEL | 0); c < W && x0 + c * CEL < q.x + 100; c++) if (barra(q, cx(l * W + c), cy(l * W + c))) veio[l * W + c] = -3;
  veio[ini] = -1; fila.push(ini); let sx = 0, sy = 0, aberto = false;
  for (let n = 0; n < fila.length; n++) {
    const i = fila[n], c = i % W, l = (i / W) | 0, emCasa = casa(cx(i), cy(i)); sx += cx(i); sy += cy(i);
    if (c === 0 || l === 0 || c === W - 1 || l === H - 1) aberto = true;
    for (const k of [c > 0 ? i - 1 : -1, c < W - 1 ? i + 1 : -1, i - W, i + W]) if (veio[k] === -2 && (emCasa || !casa(cx(k), cy(k)))) { veio[k] = i; fila.push(k); }
  }
  const casaDe = (a, b) => clamp((b - y0) / CEL | 0, 0, H - 1) * W + clamp((a - x0) / CEL | 0, 0, W - 1);
  const perto = (a, b) => { // a casa cheia mais perto do ponto: encostada na estaca, a dela mesma é tapada
    const i = casaDe(a, b); if (veio[i] > -2) return i; const c = i % W, l = (i / W) | 0; let m = 1e9, r = -1;
    for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const e = l + v, g = c + u, k = e * W + g, d = Math.hypot(cx(k) - a, cy(k) - b); if (e >= 0 && e < H && g >= 0 && g < W && veio[k] > -2 && d < m) { m = d; r = k; } }
    return r;
  };
  if (aberto) return {
    fechado: false,
    /** Pontos de (a, b) até quem está no meio, dando a volta nas cercas. */
    caminho(a, b) { const P = []; for (let i = perto(a, b); i >= 0; i = veio[i]) P.push([cx(i), cy(i)]); return P; },
  };
  const X = sx / fila.length, Y = sy / fila.length; let r = 0; for (const i of fila) r = Math.max(r, Math.hypot(cx(i) - X, cy(i) - Y));
  return { fechado: true, x: X, y: Y, r, dentro: (a, b) => a > x0 && a < x1 && b > y0 && b < y1 && veio[casaDe(a, b)] > -2 };
}

export class Noite {
  /** j: { scene, world, player, dinos, obras, campfire, som, avisa(texto, cor, vida) } */
  constructor(j) {
    Object.assign(this, j); this.noites = 0; this.era = null; this.espera = 0; this.falta = 0; this.abrigo = null; this.cerco = null; this.tCerco = 0; this.perto = 0;
    this.olhos = new Olhos(j.scene);
    this.world.fogoAfasta = (x, y, d) => this.fogoAfasta(x, y, d);
    this.world.noite = this;
  }
  get agora() { return this.era === true; }
  get grau() { return Math.min(2, this.noites); }

  // ---------- onde é seguro ----------
  raioDo(f) { return alcanceDoFogo(f.lenha ?? 1, CLIMA.chuva); }
  /** Ponto que o fogo nega a este bicho: dentro do clarão e mais perto do fogo do que ele já está (de dentro, sempre pode sair). */
  fogoAfasta(x, y, d) {
    for (const f of this.obras.fogos) { const r = this.raioDo(f), l = Math.hypot(x - f.x, y - f.y); if (l < r && l < Math.hypot(d.x - f.x, d.y - f.y)) return true; }
    return false;
  }
  /** O que protege deste bicho quem joga: a cerca não vale para quem ficou trancado do lado de dentro. */
  abrigoDe(d) { return this.abrigo?.tipo === 'casa' ? this.abrigo : d.trancada ? this.fogoPerto : this.cerco?.fechado ? this.daCerca : this.abrigo; }
  procuraAbrigo(dt) {
    const p = this.player, O = this.obras; this.abrigo = this.fogoPerto = this.daCerca = null;
    if ((this.tCerco -= dt) <= 0) {
      this.tCerco = 0.4;
      // só refaz a conta se quem joga mudou de casa ou a base mudou
      const conta = `${p.x / CEL | 0} ${p.y / CEL | 0} ${!!p.subsolo} ${O.linhas.length} ${O.linhas.map((q) => (q.folha ? +q.folha.peca.aberta : '')).join('')} ${O.casas.map((c) => c.casa.pecas.length)}`;
      if (conta !== this.conta) { this.conta = conta; this.cerco = p.subsolo ? null : cercado(p.x, p.y, O.linhas, (q, x, y) => O.naPeca(q, x, y, 14), (x, y) => O.sobCasa(x, y, 0)); }
      for (const d of this.dinos.list) if (d.sp.temeFogo) d.trancada = !!this.cerco?.fechado && !d.dead && this.cerco.dentro(d.x, d.y);
    }
    for (const c of O.casas) {
      if (Math.abs(p.x - c.x) > c.r || Math.abs(p.y - c.y) > c.r) continue;
      const [lx, ly, lz] = O.local(c, p.x, p.y, p.z || 0), i = Math.round(lx / 3), j = Math.round(lz / 3), a = Math.round(ly / 2.8);
      if (Math.abs(ly - a * 2.8) < 0.8 && c.casa.fechada(i, j, a)) return (this.abrigo = { tipo: 'casa', firme: true, x: c.x, y: c.y, r: c.r });
    }
    if (this.cerco?.fechado) this.daCerca = { tipo: 'cerca', firme: true, x: this.cerco.x, y: this.cerco.y, r: this.cerco.r };
    let m = null; for (const f of O.fogos) { const r = this.raioDo(f), l = Math.hypot(p.x - f.x, p.y - f.y); if (l < r - 85 && Math.abs((p.z || 0) - f.z) < 150 && (!m || r - l > m.r - m.l)) m = { tipo: 'fogo', x: f.x, y: f.y, r, l, f }; }
    this.fogoPerto = m;
    return (this.abrigo = this.daCerca && !this.dinos.list.some((d) => d.trancada) ? this.daCerca : m);
  }

  // ---------- lenha ----------
  queima(dt) {
    const n = CLIMA.hora >= 18 || CLIMA.hora < 6;
    for (const f of this.obras.fogos) {
      f.lenha ??= 1;
      if (alagada(f)) { if (f.lenha > 0) { f.lenha = 0; if (Math.hypot(f.x - this.player.x, f.y - this.player.y) < 900) this.avisa('O rio apagou a fogueira', '#9fc8d8', 4); } } // fica no lugar: seca quando a água baixar
      if (n) f.lenha = Math.max(0, f.lenha - dt / NOITE.lenha);
      const v = 0.14 + 0.86 * smoothstep(f.lenha, 0, 0.5); f.vivo = (f.vivo ?? v) + (v - (f.vivo ?? v)) * Math.min(1, dt * 1.5);
      if (f.grupo) f.grupo.children[2].scale.setScalar(0.62 * (0.35 + 0.65 * f.vivo));
    }
    const A = this.obras.aceso; this.campfire.forca = A.vivo; this.campfire.chama.scale.setScalar(0.62 * (0.35 + 0.65 * A.vivo));
  }
  get porVez() { return NOITE.porVez; }
  poeLenha(f, parte = 1) { f.lenha = Math.min(1, (f.lenha ?? 1) + NOITE.porVez[1] * parte); }

  // ---------- visitas ----------
  get rondas() { return this.dinos.list.filter((d) => d.ronda && !d.dead); }
  nova(fim = NOITE.dura) { return { t: 0, fim, volta: Math.random() < 0.5 ? 1 : -1, pausa: 0, anda: 4, livre: 0, mordidas: 0, paciencia: NOITE.paciencia[this.grau] * (this.receio?.() || 1) * (0.8 + 0.4 * Math.random()) }; }
  /** De dia, as que vieram a mais somem longe e fora da vista. */
  recolhe(dt) {
    if ((this.tSobra = (this.tSobra ?? 5) - dt) > 0) return; this.tSobra = 5;
    const p = this.player, C = this.camera, L = this.dinos.list.filter((d) => d.kind === 'onca' && !d.dead); if (L.length < 2) return;
    const o = C?.getWorldDirection(_c);
    const d = L.find((d) => Math.hypot(d.x - p.x, d.y - p.y) > 2200 && (!C || (d.x - C.position.x) * o.x + (d.y - C.position.z) * o.z < 0)); if (!d) return;
    d.body?.dispose(); this.dinos.todos.splice(this.dinos.todos.indexOf(d), 1);
  }
  /** Chama uma onça: a que já estiver por perto ou uma nova, fora da vista. */
  chama(longe = [1500, 2100]) {
    const p = this.player, D = this.dinos; if (!D.rigs?.onca) return null;
    let d = D.list.find((o) => o.kind === 'onca' && !o.dead && !o.ronda && !(o.medo > 0) && Math.hypot(o.x - p.x, o.y - p.y) < 3200);
    if (!d) {
      const v = D.vista, C = this.camera, o = C?.getWorldDirection(_c); if (C) D.vista = { x: C.position.x, y: C.position.z, olhar: Math.atan2(o.z, o.x) }; // nunca nasce à frente da câmera
      const s = D.spotFor('onca', p.x, p.y, ...longe); D.vista = v; if (!s) return null;
      d = D.spawn('onca', ...s); d.a = Math.atan2(p.y - d.y, p.x - d.x);
    }
    d.ronda = this.nova(); d.setState('ronda', 9); return d;
  }
  vaiEmbora(d, medo = 90) {
    const p = this.player, a = Math.atan2(d.y - p.y, d.x - p.x); d.ronda = null; d.angry = 0; d.medo = medo; d.travado = 0; d.target = null;
    for (const o of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) for (const r of [2600, 1800]) { const x = d.x + Math.cos(a + o) * r, y = d.y + Math.sin(a + o) * r; if (!d.target && d.okGround(this.world, x, y)) d.target = [x, y]; }
    d.home = d.target || [d.x, d.y]; d.setState(d.target ? 'walk' : 'flee', d.target ? 40 : 5);
  }
  mordeu(d) { if (d.ronda && ++d.ronda.mordidas >= NOITE.mordidas) this.vaiEmbora(d); }

  /** Estado 'ronda' do bicho (dinos.js chama): dá a volta em quem está protegido, para, encara; desprotegido, espreita e ataca. */
  ronda(d, dt, world, player) {
    if (world.calma > 0 && !(d.angry > 0.5)) return this.vaiEmbora(d); // começo de jogo novo: nem cerca quem está ao pé do fogo para atacar depois
    if (!d.ronda && this.rondas.length >= NOITE.juntas(this.noites)) return this.vaiEmbora(d); // uma de cada vez nas primeiras noites
    const R = d.ronda ||= this.nova(40), A = this.abrigoDe(d), dp = Math.hypot(player.x - d.x, player.y - d.y), sp = d.sp;
    const cx = A ? A.x : player.x, cy = A ? A.y : player.y, raio = A ? A.r + 120 : 470, dc = Math.hypot(d.x - cx, d.y - cy);
    R.livre = A || dp > 1100 ? 0 : R.livre + dt; R.junto = dc < raio + 260;
    if (R.livre > R.paciencia && dp < 800) { d.setState('roar', 1.6); return; }
    if (R.pausa > 0) {
      R.pausa -= dt; d.want = 0; const e = dif(d.a, Math.atan2(player.y - d.y, player.x - d.x)); d.a += clamp(e, -1.1 * dt, 1.1 * dt);
      if (R.pausa <= 0) { R.anda = 5 + Math.random() * 6; if (Math.random() < 0.3) R.volta *= -1; }
      return;
    }
    if ((R.anda -= dt) <= 0) { if (R.junto) { R.pausa = 1.8 + Math.random() * 2.6; return; } R.anda = 2; }
    // o alvo corre à frente dela pela volta: quem está longe vem quase reto, quem já chegou dá a volta
    const ang = Math.atan2(d.y - cy, d.x - cx) + R.volta * (dc > raio + 500 ? 0.1 : 0.6), x = cx + Math.cos(ang) * raio, y = cy + Math.sin(ang) * raio;
    d.steer(dt, Math.atan2(y - d.y, x - d.x), dc > raio + 700 ? sp.run * 0.42 : dc > raio + 260 ? sp.walk * 1.8 : sp.walk * 1.05, world);
  }

  /** Por onde entrar: próximo ponto do caminho até o jogador quando há cerca no meio, ou null se a linha está livre. */
  via(d, player) {
    const C = this.cerco; if (!C || C.fechado) return null;
    const O = this.obras, livre = (x, y) => { const l = Math.hypot(x - d.x, y - d.y), n = Math.ceil(l / 14); for (let k = 1; k <= n; k++) if (O.naLinha(d.x + (x - d.x) * (k / n), d.y + (y - d.y) * (k / n), 14)) return false; return true; };
    if (livre(player.x, player.y)) return null;
    const T = C.caminho(d.x, d.y); for (let i = T.length - 1; i >= 0; i--) if (livre(...T[i])) return T[i];
    return T[0] || null;
  }

  escurece() {
    this.falta = entre(NOITE.primeira);
    if (this.noites < 3) this.avisa('Escureceu. As onças rondam: ponha lenha no fogo ou feche uma cerca', '#f2c14e', 6);
  }
  clareia() { this.noites++; for (const d of this.rondas) this.vaiEmbora(d); }

  update(dt) {
    const p = this.player, n = eNoite(CLIMA.hora);
    if (this.era === null) { this.era = n; this.falta = entre(NOITE.primeira); } else if (n !== this.era) { this.era = n; if (n) this.escurece(); else this.clareia(); }
    this.queima(dt); this.procuraAbrigo(dt); if (!n) this.recolhe(dt);
    const F = this.abrigo?.f; if (n && F) { if (F.lenha < 0.3 && !F.avisou) { F.avisou = true; this.avisa('O fogo está baixando: ponha lenha', '#f29a4b', 4); } else if (F.lenha > 0.5) F.avisou = false; }
    const L = this.rondas; let perto = 0;
    for (const d of L) {
      const R = d.ronda; R.t += dt; d.home = [p.x, p.y]; // a caça é aqui: a regra de não ir longe de casa a fazia desistir
      const dp = Math.hypot(d.x - p.x, d.y - p.y);
      perto = Math.max(perto, 1 - smoothstep(dp, 350, 1300));
      if (d.hp < (R.hp ?? d.hp) && this.abrigoDe(d) && d.state !== 'flee') { d.angry = 0; d.medo = 8; d.rumo = Math.atan2(d.y - p.y, d.x - p.x); d.setState('flee', 3); R.t += 25; } // ferida por quem está protegido: some no mato e volta depois
      R.hp = d.hp;
      if (p.subsolo || p.dead) { this.vaiEmbora(d); continue; }
      if (R.t > R.fim && !['leap', 'arma', 'cansa'].includes(d.state)) { this.vaiEmbora(d); continue; }
      // dinos.js tira do lugar quem travou (sobe o barranco, passeia): espera acabar e volta pelo outro lado
      if (d.escala > 0) R.saiu = true;
      else if ((d.state === 'idle' || d.state === 'walk') && !(d.medo > 0) && !d.fora) { if (R.saiu) { R.saiu = false; R.volta *= -1; } d.setState('ronda', 9); }
    }
    this.perto += (perto - this.perto) * Math.min(1, dt * 0.7); // a mata se cala quando ela chega
    if (n && !p.subsolo) {
      if (L.length < NOITE.juntas(this.noites) && (this.falta -= dt) <= 0) { if (this.chama()) { this.falta = entre(NOITE.entre[this.grau]) + (L.length ? 0 : 30); this.esturra = 3 + Math.random() * 6; } else this.falta = 5; }
      if (this.esturra > 0 && (this.esturra -= dt) <= 0) this.som.toca('esturro', 0.5, 0.94 + Math.random() * 0.1); // ao longe: é a primeira notícia dela
    }
    this.olhos.update(this.dinos.list, this.camera, this.campfire, dt);
  }

  // ---------- dormir ----------
  /** { ate: hora em que acorda, motivo }: com cerca ou casa fechada, até amanhecer; só com fogo, até ele virar brasa. */
  sono() {
    const A = this.abrigo, h = CLIMA.hora;
    if (this.dinos.list.some((d) => d.trancada)) return { nao: 'Tem uma onça aqui dentro!' };
    if (!A) return { nao: this.obras.fogos.some((f) => this.raioDo(f) > 150 && Math.hypot(f.x - this.player.x, f.y - this.player.y) < 220) ? 'Chegue mais perto do fogo para dormir' : 'O fogo está baixo. Ponha lenha antes de dormir' };
    if (A.firme) return { ate: 6.3, inteira: true };
    const horas = Math.max(0, A.f.lenha - 0.1) * NOITE.lenha / 45, faltam = (6.3 - h + 24) % 24;
    if (horas < 1) return { nao: 'O fogo está baixo. Ponha lenha antes de dormir' };
    return horas >= faltam || !eNoite((h + horas) % 24) && (h + horas) % 24 < 12 ? { ate: 6.3, inteira: true } : { ate: (h + horas) % 24, parte: horas / faltam, f: A.f };
  }
  /** Passou o tempo do sono s. */
  acorda(s, de) {
    if (s.inteira && !this.era) this.noites++; // deitou antes de elas começarem a rondar
    const horas = (s.ate - de + 24) % 24; for (const f of this.obras.fogos) f.lenha = Math.max(0, (f.lenha ?? 1) - (horas * 45) / NOITE.lenha);
    for (const d of this.rondas) this.vaiEmbora(d);
    if (s.inteira) return;
    this.era = true; const d = this.chama([620, 900]); if (d) { d.ronda.paciencia = 14; if (Math.hypot(d.x - this.player.x, d.y - this.player.y) > 1200) d.ronda.anda = 9; }
    this.falta = entre(NOITE.entre[this.grau]); this.som.toca('esturro', 0.75, 1);
  }

  /** Recado do pé da tela enquanto uma onça ronda. d: o bicho que o jogo ia anunciar. */
  recado(d, dist) {
    const A = this.abrigoDe(d), nome = dist < 330 || !this.agora ? d.sp.nome : 'Alguma coisa', onde = this.agora ? 'ronda no escuro' : 'ronda por perto'; // de dia se vê quem é
    if (d.trancada) return `${d.sp.nome} aqui dentro da cerca! Abra o portão ou lute`;
    if (A?.tipo === 'fogo') return `${nome} ${onde}. O fogo a segura${A.f.lenha < 0.35 ? ', mas está acabando' : ''}`;
    if (A) return `${nome} ronda lá fora. ${A.tipo === 'casa' ? 'A casa está fechada' : 'A cerca está fechada'}`;
    const p = this.player; if (this.obras.fogos.some((f) => Math.hypot(f.x - p.x, f.y - p.y) < 220)) return `${nome} ${onde}. Ponha lenha no fogo`;
    const fogo = this.obras.fogos.some((f) => this.raioDo(f) && Math.hypot(f.x - p.x, f.y - p.y) < 2400);
    return `${nome} ${onde}. ${fogo ? 'Volte para o fogo' : 'Acenda um fogo ou feche uma cerca'}`;
  }

  guarda() { return { noites: this.noites, lenha: this.obras.fogos.map((f) => [Math.round(f.x), Math.round(f.y), Math.round((f.lenha ?? 1) * 100) / 100]) }; }
  volta(d) { this.noites = d.noites || 0; for (const [x, y, l] of d.lenha || []) { const f = this.obras.fogos.find((q) => Math.hypot(q.x - x, q.y - y) < 4); if (f && Number.isFinite(l)) f.lenha = l; } }
}

// ---------- olhos no escuro ----------
// O fundo do olho da onça devolve a luz para quem olha: dois pontos amarelo-esverdeados, acesos só de noite e só quando ela
// encara a câmera. Um desenho só para todas, no passe do que é luz (camada 2), escondido por tronco e folha.
const MAX = 8, _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
class Olhos {
  constructor(scene) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.dado = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aO', this.dado); g.instanceCount = MAX;
    this.malha = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      // nunca menor que um pixel e pouco: longe, o brilho cai em vez de o ponto sumir
      vertexShader: 'attribute vec4 aO; varying vec2 vQ; varying float vF; void main() { vQ = position.xy; vec4 mv = viewMatrix * vec4(aO.xyz, 1.0); float d = -mv.z, r = max(1.9, d * 0.0026); vF = aO.w * min(1.0, 2.6 / (r * r) + 0.35); mv.xyz *= 1.0 - min(0.5, 3.0 / max(d, 6.0)); mv.xy += position.xy * r * step(0.001, aO.w); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec2 vQ; varying float vF; void main() { float r2 = dot(vQ, vQ), n = exp(-r2 * 9.0) + 0.22 * exp(-r2 * 2.6) * (1.0 - r2); if (r2 > 1.0) discard; gl_FragColor = vec4(mix(vec3(0.62, 0.78, 0.22), vec3(0.95, 0.98, 0.62), exp(-r2 * 14.0)) * n * vF, 0.0); }',
    }));
    this.malha.frustumCulled = false; this.malha.renderOrder = 4; this.malha.layers.set(2); scene.add(this.malha); this.pisca = new WeakMap();
  }
  update(lista, camera, fogo, dt) {
    const D = this.dado.array; let n = 0; D.fill(0);
    if (camera && CLIMA.noite > 0.05) for (const d of lista) {
      const B = d.body; if (!d.sp.brilho || d.dead || !B?.group.visible || !B.globos) continue;
      let p = this.pisca.get(d); if (!p) this.pisca.set(d, (p = { t: 2, abre: 1 }));
      if ((p.t -= dt) < -0.13) p.t = 2 + Math.random() * 5; const mira = d.prepara || 0; p.abre += ((p.t < 0 && mira < 0.3 ? 0 : 1 + 0.7 * Math.min(1, mira)) - p.abre) * Math.min(1, dt * 28);
      const l = Math.hypot(d.x - fogo.x, d.y - fogo.y), luz = 0.4 + 0.9 * (1 - smoothstep(l, 300, 1500)) * (fogo.vivo ?? 1);
      for (const o of B.globos) {
        if (n >= MAX) break;
        o.getWorldPosition(_a); _b.copy(camera.position).sub(_a); const longe = _b.length(); _b.divideScalar(longe || 1); o.getWorldDirection(_c);
        // o olho fica meio de lado na cabeça: soma-se a direção em que ela olha
        const frente = _c.dot(_b) * 0.45 + (Math.cos(d.a) * _b.x + Math.sin(d.a) * _b.z) * 0.35 + 0.2;
        const f = smoothstep(frente, 0.28, 0.72) * CLIMA.noite * luz * p.abre * (1 - 0.7 * smoothstep(longe, 900, 2200)) * smoothstep(longe, 60, 190);
        if (f > 0.01) D.set([_a.x, _a.y, _a.z, f * 1.5], n++ * 4);
      }
    }
    this.dado.needsUpdate = true; this.malha.geometry.instanceCount = MAX;
  }
}
