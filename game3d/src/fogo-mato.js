// Fogo no mato: só a regra, sem tela nem three.js (prova: node tools/estudio/incendio.mjs).
//
// O chão é uma grade de células de 32 unidades (0,67 m). Cada célula tem combustível: capim (fino, seca depressa, queima
// alto e rápido) ou folhiço da mata (baixo e lento, só pega em seca forte). A que arde esquenta as oito vizinhas; o vento
// e a ladeira acima esquentam mais, a chuva apaga. Barro, areia, pedra e água não têm o que queimar: são o aceiro.
//
// Medidas reais que serviram de régua: campo e savana 0,25 m/s contra 0,01 m/s na floresta (Forest Ecology and Management,
// 2020, S0378112719315828); na mata madura da Amazônia a chama tem 20 cm e quase sempre morre, porque o folhiço de lá
// raramente seca abaixo de 23% de água (Ray e outros, Ecological Applications, 2005).

export const CEL = 32;
const M = 48, LADO = 4096, MEIO = 2048;
export const FOGO = {
  passo: 0.1, // s
  maximo: 420, // células acesas ao mesmo tempo
  veloc: 0.098, // m/s sem vento, no plano, capim cheio e bem seco (o conjunto da frente anda umas duas vezes isto)
  vento: 1.25, // quanto o vento empurra a frente
  ladeira: 2.6,
  secaCapim: [0.32, 0.8], secaMata: [0.68, 0.96], // de "não pega" a "pega fácil"
  folego: 5, folegoSeca: 34, // quantas células o fogo entra na mata
  rebrota: [16, 70], some: [44, 104], // horas de jogo: broto verde no preto e depois mato de novo. Na chuva, mais depressa
};
export const chave = (i, j) => (i + MEIO) * LADO + (j + MEIO);
export const daChave = (k) => [Math.floor(k / LADO) - MEIO, (k % LADO) - MEIO];
export const cel = (v) => Math.floor(v / CEL);
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mist = (a, b, t) => a + (b - a) * t;
const sorteio = (i, j, n = 0) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(n + 7, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const VIZ = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a || b) VIZ.push([a, b, Math.hypot(a, b)]);

export class FogoMato {
  /**
   * solo(x, y) → { carga: 0..1, capim: 0..1, z } o que há para queimar ali (guardado por célula).
   * impede(x, y) → há construção ou terreiro limpo aqui (muda durante o jogo, consultado na hora de acender).
   * agua() → altura do rio agora. O solo fica guardado por célula e o rio anda: por isso a água se pergunta à parte.
   */
  constructor({ solo, impede = () => false, agua = () => -1e9, sorte = Math.random }) {
    Object.assign(this, { solo, impede, agua, sorte });
    this.solos = new Map();
    this.limpa();
  }

  limpa() {
    this.acesas = new Map(); // chave → célula ardendo
    this.calor = new Map(); // chave → calor acumulado
    this.brasas = new Map(); // chave → s desde que a chama morreu
    this.queimadas = new Map(); // chave → { q: quanto queimou, h: relógio da mata }
    this.relogio = 0; this.resto = 0; this.t = 0;
    this.novas = []; this.vapor = []; this.saltos = []; // recados para quem desenha
    this.seca = 0.3;
  }

  em(i, j) {
    const k = chave(i, j); let s = this.solos.get(k);
    if (!s) { if (this.solos.size > 60000) this.solos.clear(); this.solos.set(k, (s = this.solo((i + 0.5) * CEL, (j + 0.5) * CEL))); }
    return s;
  }

  /** 0 a 1: quanto já nasceu de novo na célula queimada; 1 quando nunca queimou. */
  verde(q) { return q ? sm(FOGO.rebrota[0], FOGO.rebrota[1], this.relogio - q.h) : 1; }
  preto(q) { return q ? q.q * (1 - sm(FOGO.some[0], FOGO.some[1], this.relogio - q.h)) : 0; }

  /** O rio chegou aqui (com a beira encharcada). */
  alagou(s) { return s.z - this.agua() < 5; }

  /** Facilidade de pegar fogo agora, 0 a 1. */
  pega(i, j) {
    const s = this.em(i, j); if (s.carga < 0.06 || this.alagou(s)) return 0;
    const q = this.queimadas.get(chave(i, j)); if (q && this.verde(q) < 0.9) return 0;
    const a = sm(...FOGO.secaCapim, this.seca), b = sm(...FOGO.secaMata, this.seca);
    return mist(b, a, s.capim) * (0.35 + 0.65 * s.carga) * (1 - sm(0.1, 0.5, this.chuva || 0));
  }

  /** Põe fogo no ponto. Devolve null se pegou, ou por que não: 'nada', 'molhado', 'limpo', 'queimado'. */
  acende(x, y, raio = 0) {
    const c = [cel(x), cel(y)]; let porque = 'nada', pegou = false;
    const r = Math.ceil(raio / CEL);
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
      const i = c[0] + a, j = c[1] + b, s = this.em(i, j);
      if (s.carga < 0.06) continue;
      if (this.acesas.has(chave(i, j))) { pegou = true; continue; }
      if (this.alagou(s)) { porque = 'alagado'; continue; }
      if (this.impede((i + 0.5) * CEL, (j + 0.5) * CEL)) { porque = 'limpo'; continue; }
      if (this.queimadas.has(chave(i, j)) && this.verde(this.queimadas.get(chave(i, j))) < 0.9) { porque = 'queimado'; continue; }
      if (this.pega(i, j) < 0.05) { porque = 'molhado'; continue; }
      if (this.arde(i, j, null)) pegou = true;
    }
    return pegou ? null : porque;
  }

  arde(i, j, de) {
    const k = chave(i, j); if (this.acesas.has(k) || this.acesas.size >= FOGO.maximo) return false;
    const s = this.em(i, j), r = sorteio(i, j, 3), seco = this.pega(i, j);
    // na mata cada célula gasta o fôlego que o fogo trouxe do capim: entra uns metros e morre
    let folego = de && de.capim < 0.5 ? de.folego - 0.6 - 0.8 * r : FOGO.folego + FOGO.folegoSeca * sm(0.75, 1, this.seca);
    if (s.capim < 0.5 && folego <= 0) return false;
    if (s.capim >= 0.5) folego = 99;
    const c = { i, j, k, x: (i + 0.5) * CEL, y: (j + 0.5) * CEL, z: s.z, carga: s.carga, capim: s.capim, seco, folego, t: 0, dur: mist(17, 7.5, s.capim) * (0.8 + 0.5 * r), f: 0, q: 0, agua: 0, s: r };
    this.acesas.set(k, c); this.calor.delete(k); this.brasas.delete(k); this.novas.push(c);
    return true;
  }

  /** clima: { chuva, molhado, sol 0..1, estiagem 0..1, horas: horas de jogo passadas, vento(x, y) → [vx, vy] } */
  update(dt, clima) {
    this.chuva = clima.chuva; this.relogio += clima.horas * (1 + 1.2 * clima.molhado);
    // o capim seca em poucas horas de sol; até onde seca depende da época do ano. O sereno da noite devolve um pouco
    const teto = 0.62 + 0.38 * clima.estiagem, alvo = clima.chuva > 0.03 ? 0 : Math.max(0, teto * (0.72 + 0.28 * clima.sol) - 0.5 * clima.molhado);
    const v = clima.chuva > 0.03 ? 0.006 + 0.03 * clima.chuva : alvo > this.seca ? 0.0010 + 0.0014 * clima.estiagem : 0.0012;
    this.seca += Math.max(-v * dt, Math.min(v * dt, alvo - this.seca));
    for (const [k, t] of this.brasas) t + dt > 70 ? this.brasas.delete(k) : this.brasas.set(k, t + dt * (1 + 6 * clima.chuva));
    if (this.relogio > (this.varre ?? 0)) { this.varre = this.relogio + 2; for (const [k, q] of this.queimadas) if (this.relogio - q.h > FOGO.some[1]) this.queimadas.delete(k); } // o que a mata já cobriu sai da conta
    if (!this.acesas.size) { if (this.calor.size) this.calor.clear(); return; }
    for (this.resto = Math.min(this.resto + dt, 0.5); this.resto >= FOGO.passo; this.resto -= FOGO.passo) this.passo(FOGO.passo, clima);
  }

  passo(h, clima) {
    this.t += h;
    for (const c of [...this.acesas.values()]) {
      c.t += h;
      const u = c.t / c.dur;
      // a chuva encharca o que arde; o que ficou molhado demais também se apaga
      c.agua += h * (Math.max(0, clima.chuva - 0.1) * 0.42 + (this.pega(c.i, c.j) < 0.03 && !this.queimadas.has(c.k) ? 0.12 : 0)) * (0.7 + 0.6 * c.s);
      if (this.alagou(c)) c.agua += h * 0.8; // a cheia chegou ao pé da chama
      if (c.agua > 0.15 && this.sorte() < h * 0.9 * clima.chuva) this.vapor.push(c);
      c.f = Math.max(0, sm(0, 0.14, u) * (1 - sm(0.5, 1, u)) * (1 - c.agua)) * (0.45 + 0.55 * c.carga);
      c.q = Math.max(c.q, sm(0.04, 0.62, u));
      if (u >= 1 || c.agua >= 1) { if (c.agua >= 1) this.vapor.push(c); this.apaga(c); continue; }
      if (c.f < 0.12) continue;
      const [vx, vy] = clima.vento(c.x, c.y), w = Math.hypot(vx, vy);
      for (const [a, b, d] of VIZ) {
        const i = c.i + a, j = c.j + b, k = chave(i, j);
        if (this.acesas.has(k)) continue;
        const p = this.pega(i, j); if (p < 0.03) continue;
        const n = this.em(i, j), sobe = Math.max(-0.7, Math.min(0.9, (n.z - c.z) / (d * CEL)));
        let vel = FOGO.veloc * mist(0.66, 1, c.capim) * mist(0.66, 1, n.capim) * p * Math.exp(FOGO.vento * (vx * a + vy * b) / d - 0.35 * w + FOGO.ladeira * sobe);
        vel = Math.min(vel, 0.9);
        const q = (this.calor.get(k) || 0) + (Math.min(1, c.f * 1.5) * vel * h) / ((d * CEL) / M);
        // cada moita tem a sua hora: a frente avança em línguas, não em linha reta
        if (q < 0.45 + 1.1 * sorteio(i, j)) { this.calor.set(k, q); continue; }
        if (this.impede((i + 0.5) * CEL, (j + 0.5) * CEL)) { this.calor.set(k, -1e9); continue; }
        this.arde(i, j, c);
      }
      // com vento forte uma fagulha pula à frente e começa outro foco
      if (c.f > 0.55 && w > 0.75 && this.sorte() < h * 0.004 * (w - 0.6) * c.capim) {
        const l = (3 + 9 * this.sorte()) * M * Math.min(1.3, w), a = Math.atan2(vy, vx) + (this.sorte() - 0.5) * 0.7, x = c.x + Math.cos(a) * l, y = c.y + Math.sin(a) * l;
        if (!this.acende(x, y)) this.saltos.push({ de: c, x, y });
      }
    }
  }

  apaga(c) {
    this.acesas.delete(c.k);
    if (c.q > 0.08) { const q = this.queimadas.get(c.k); this.queimadas.set(c.k, { q: Math.max(c.q, q ? this.preto(q) : 0), h: this.relogio }); if (c.agua < 1) this.brasas.set(c.k, 0); }
  }

  /** A chama mais perto do ponto: { d, x, y, f } ou null. */
  perto(x, y, raio) {
    let m = null, r = raio * raio;
    for (const c of this.acesas.values()) { if (c.f < 0.1) continue; const d = (c.x - x) ** 2 + (c.y - y) ** 2; if (d < r) { r = d; m = c; } }
    return m && { d: Math.sqrt(r), x: m.x, y: m.y, f: m.f, c: m };
  }

  /** Quanto fogo há em cima do ponto (0 a 1): machuca quem está ali. */
  chamaEm(x, y) {
    let s = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const c = this.acesas.get(chave(cel(x) + a, cel(y) + b)); if (c) s = Math.max(s, c.f * Math.max(0, 1 - Math.hypot(c.x - x, c.y - y) / (CEL * 1.15))); }
    return s;
  }

  // ---------- salvo ----------
  // As queimadas vão em carreiras: [quanto queimou, relógio, j, i, quantas, j, i, quantas...]. O que ardia volta já queimado:
  // quem abre o jogo não encontra o fogo andando sem ele.
  guarda() {
    const lotes = new Map(), poe = (i, j, q, h) => { const c = Math.round(Math.max(1, q * 4)) + '|' + Math.round(h); if (!lotes.has(c)) lotes.set(c, []); lotes.get(c).push([j, i]); };
    for (const [k, q] of this.queimadas) if (this.preto(q) > 0.02) poe(...daChave(k), q.q, q.h);
    for (const c of this.acesas.values()) poe(c.i, c.j, 1, this.relogio);
    const L = [];
    for (const [c, cs] of lotes) {
      const [q, h] = c.split('|').map(Number), r = [q, h]; cs.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      for (const [j, i] of cs) { const n = r.length; if (n > 2 && r[n - 3] === j && r[n - 2] + r[n - 1] === i) r[n - 1]++; else if (!(n > 2 && r[n - 3] === j && r[n - 2] + r[n - 1] > i)) r.push(j, i, 1); }
      L.push(r);
    }
    return { relogio: Math.round(this.relogio * 10) / 10, seca: Math.round(this.seca * 100) / 100, queimadas: L };
  }

  volta(d) {
    const { relogio, seca, queimadas } = d || {};
    this.limpa(); this.varre = 0;
    if (Number.isFinite(relogio)) this.relogio = relogio;
    if (Number.isFinite(seca)) this.seca = Math.max(0, Math.min(1, seca));
    for (const r of Array.isArray(queimadas) ? queimadas : []) for (let n = 2; n + 2 < r.length; n += 3) for (let a = 0; a < Math.min(r[n + 2], LADO); a++) this.queimadas.set(chave(r[n + 1] + a, r[n]), { q: r[0] / 4, h: r[1] });
  }
}
