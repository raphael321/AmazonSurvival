import { CLIMA } from './clima.js';
import { AVISO, arfa, rosna, urra } from './voz-onca.js';
import { GOLPES_SOM, VOZ } from './voz-golpes.js';
import { assobia, berra, bufa, chama, chia, pisa } from './voz-lendas.js';

// Som: chuva criada na hora (Web Audio; o trovão está em trovao.js), mais gravações de mata, cachoeira e passos.
// O navegador só libera áudio depois do primeiro clique ou tecla.
const NOMES = ['amb_fundo', 'amb_corredeira', 'harpia_1', 'harpia_2', ...[1, 2, 3, 4, 5].flatMap((i) => ['passo_lama_' + i, 'passo_agua_' + i]), ...[1, 2, 3, 4, 5, 6].map((i) => 'passo_folha_' + i)];

export class Som {
  constructor(base = '') {
    this.base = base; this.buf = {}; this.volume = 0.8; this.efeitos = 1; this.ambiente = 1; this.meioPasso = 0; this.saiu = {}; this.abafado = 0;
    // tudo é montado na abertura (inicia), com o áudio suspenso; o primeiro toque só o libera
    const liga = () => { this.inicia(); this.ac?.resume(); removeEventListener('pointerdown', liga); removeEventListener('keydown', liga); };
    addEventListener('pointerdown', liga);
    addEventListener('keydown', liga);
    document.addEventListener('visibilitychange', () => { if (this.ac) document.hidden ? this.ac.suspend() : this.ac.resume(); });
  }

  inicia() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (this.ac || !AC) return;
    const ac = (this.ac = new AC());
    this.geral = ac.createGain();
    this.geral.gain.value = this.volume;
    const lim = ac.createDynamicsCompressor();
    this.geral.connect(lim).connect(ac.destination);
    // dois grupos antes do geral: o que acontece (golpes, passos, bichos) e o que está sempre lá (mata, água, chuva, vento, trovão)
    this.gEfeitos = ac.createGain(); this.gAmbiente = ac.createGain(); this.gEfeitos.connect(this.geral); this.gAmbiente.connect(this.geral);
    // chuva em três camadas: chiado da copa, corpo grave e pingos soltos nas folhas
    const ruido = this.ruido = this.faz(6, 2, (d, sr) => { let a = 0, b = 0, c = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; a = 0.997 * a + w * 0.03; b = 0.96 * b + w * 0.12; c = 0.6 * c + w * 0.3; d[i] = (a * 1.4 + b + c * 0.55) * 0.5; } this.emenda(d, sr); });
    this.chiado = this.laco(ruido, [['highpass', 900], ['lowpass', 7800]]);
    this.corpo = this.laco(ruido, [['bandpass', 420, 0.5]], 0.71);
    const pingos = this.faz(9, 2, (d, sr) => {
      for (let n = 0; n < 420; n++) {
        const i0 = (Math.random() * (d.length - sr * 0.08)) | 0, f = 700 + Math.random() ** 2 * 3600, q = 90 + Math.random() * 190, v = 0.05 + 0.35 * Math.random() ** 4;
        for (let i = 0; i < sr * 0.05; i++) { const t = i / sr; d[i0 + i] += Math.sin(6.283 * f * t * (1 - t * 3)) * Math.exp(-t * q) * v; }
      }
    });
    this.pingos = this.laco(pingos, [['lowpass', 5200]]);
    // golpes: vento da lâmina, madeira, carne e pancada surda, também criados na hora
    const S = Math.sin, E = Math.exp, r = () => Math.random() * 2 - 1;
    this.buf.vento = this.faz(0.32, 1, (d, sr) => { let a = 0, b = 0; for (let i = 0; i < d.length; i++) { const t = i / d.length, w = r(), c = 0.05 + 0.24 * S(Math.PI * t); a += c * (w - a); b += 0.03 * (a - b); d[i] = (a - b) * S(Math.PI * t) ** 2 * 1.5; } });
    this.buf.madeira = this.faz(0.42, 1, (d, sr) => { let a = 0; for (let i = 0; i < d.length; i++) { const t = i / sr; a += 0.35 * (r() - a); d[i] = a * E(-t * 70) * 1.3 + S(6.283 * 188 * t) * E(-t * 26) * 0.55 + S(6.283 * 431 * t + 1) * E(-t * 44) * 0.35 + S(6.283 * 905 * t) * E(-t * 80) * 0.22 + (t > 0.05 && Math.random() < 0.012 * E(-t * 9) ? r() * 0.4 : 0); } });
    this.buf.carne = this.faz(0.3, 1, (d, sr) => { let a = 0; for (let i = 0; i < d.length; i++) { const t = i / sr; a += 0.12 * (r() - a); d[i] = a * E(-t * 22) * 1.9 + S(6.283 * (92 - 90 * t) * t) * E(-t * 20) * 0.7; } });
    this.buf.baque = this.faz(0.35, 1, (d, sr) => { let a = 0; for (let i = 0; i < d.length; i++) { const t = i / sr; a += 0.05 * (r() - a); d[i] = a * E(-t * 18) * 2.2 + S(6.283 * (70 - 60 * t) * t) * E(-t * 16) * 0.6; } });
    // pá do remo na água: a água fecha atrás dela e solta bolhas, que sobem de tom ao estourar
    this.buf.agua = this.faz(0.95, 1, (d, sr) => {
      let a = 0, b = 0; for (let i = 0; i < d.length; i++) { const t = i / sr, w = r(), c = 0.05 + 0.16 * E(-t * 9); a += c * (w - a); b += 0.02 * (a - b); d[i] = (a - b) * Math.min(1, t * 45) * (E(-t * 7) * 1.5 + 0.35 * E(-t * 3)); }
      for (let n = 0; n < 11; n++) { const i0 = ((0.04 + Math.random() ** 1.4 * 0.6) * sr) | 0, f = 260 + Math.random() * 620, v = 0.10 + 0.20 * Math.random(); for (let i = 0; i < sr * 0.09 && i0 + i < d.length; i++) { const t = i / sr; d[i0 + i] += S(6.283 * f * t * (1 + 5 * t)) * Math.min(1, t * 300) * E(-t * 42) * v; } }
    });
    // madeira pesada arrastada na areia
    this.buf.arrasto = this.faz(0.8, 1, (d, sr) => { let a = 0, b = 0, g = 0; for (let i = 0; i < d.length; i++) { const t = i / d.length; a += 0.22 * (r() - a); b += 0.03 * (a - b); g += 0.004 * (Math.random() - g); d[i] = ((a - b) * (0.6 + 6 * Math.abs(g - 0.5)) + b * 1.6) * S(Math.PI * t) ** 0.8 * 0.9; } });
    // bico na pedra: estalo seco, um tinido curto e a rocha respondendo
    this.buf.pedra = this.faz(0.4, 1, (d, sr) => { let a = 0; for (let i = 0; i < d.length; i++) { const t = i / sr; a += 0.5 * (r() - a); d[i] = a * E(-t * 120) * 1.5 + S(6.283 * 1730 * t) * E(-t * 62) * 0.2 + S(6.283 * 2890 * t + 0.7) * E(-t * 95) * 0.13 + S(6.283 * 240 * t) * E(-t * 40) * 0.4 + (t > 0.06 && Math.random() < 0.02 * E(-t * 11) ? r() * 0.32 : 0); } });
    // a onça no ataque: rosnado do aviso, urro do salto e o ofegar de quem errou
    this.buf.rosnado = this.faz(AVISO, 1, rosna); this.buf.urro = this.faz(0.5, 1, urra); this.buf.arfa = this.faz(1.45, 1, arfa);
    // as lendas: assobio do Curupira, grito, chamado, bufo e passo do Mapinguari, e o chiado do Boitatá
    for (const [n, s, f] of [['assobio', 3.1, assobia], ['berro', 3, berra], ['chamado', 5.6, chama], ['bufo', 0.65, bufa], ['passada', 0.45, pisa]]) this.buf[n] = this.faz(s, 1, f);
    this.chiadoDeCobra = this.laco(this.faz(5, 1, chia), [['highpass', 60]], 1, true);
    // latido de alarme da capivara: curto e rouco
    this.buf.latido = this.faz(0.16, 1, (d, sr) => { let a = 0; for (let i = 0; i < d.length; i++) { const t = i / sr, f = 520 - 1500 * t; a += 0.35 * (r() - a); d[i] = Math.tanh((S(6.283 * f * t) + 0.5 * S(12.566 * f * t) + a * 1.6) * 1.6) * Math.min(1, t * 160) * E(-t * 24) * 0.8; } });
    // esturro da onça ao longe: uma série de urros curtos e roucos, que apressa e depois morre
    this.buf.esturro = this.faz(4.6, 1, (d, sr) => {
      const N = [0.1, 0.72, 1.28, 1.8, 2.29, 2.77, 3.27, 3.85]; let a = 0, b = 0, c = 0;
      for (const [k, t0] of N.entries()) {
        const dura = 0.34 - 0.012 * k, forca = [0.5, 0.75, 0.95, 1, 1, 0.85, 0.65, 0.4][k]; let fase = 0, sorte = 1;
        for (let i = 0; i < sr * dura; i++) {
          const t = i / (sr * dura), env = Math.min(1, t * 7) * (1 - t) ** 1.3; fase += (62 + 34 * S(Math.PI * Math.min(1, t * 1.25))) / sr;
          if (fase >= 1) { fase -= 1; sorte = 0.6 + 0.4 * Math.random(); }
          const w = r(); a += 0.13 * (w - a); b += 0.02 * (a - b); const pulso = E(-fase * 3.6) * sorte;
          d[(t0 * sr | 0) + i] += Math.tanh(((S(6.283 * 3 * fase) * 0.55 + S(6.283 * 4 * fase + 1) * 0.35 + S(6.283 * 6 * fase + 2) * 0.2) * pulso + (a - b) * (0.9 + 1.4 * pulso)) * 2.2) * env * forca * 0.8;
        }
      }
      for (let i = 0; i < d.length; i++) { c += 0.11 * (d[i] - c); d[i] = c * 1.5; } // a mata come os agudos
      for (const [atraso, k] of [[0.21, 0.28], [0.47, 0.16]]) for (let i = d.length - 1, n = atraso * sr | 0; i >= n; i--) d[i] += d[i - n] * k;
    });
    // fogo no mato: sopro grave que ronca, chiado e estalos secos do capim
    const estalos = this.faz(7, 1, (d, sr) => {
      let a = 0, n = 0;
      while (n < d.length - sr * 0.05) { // estalam em rajadas, com respiros
        n += sr * (0.004 + 0.075 * Math.random() ** 2) * (1 + 1.6 * Math.max(0, S(n / sr * 2.7) * S(n / sr * 6.283 / 7)));
        const v = 0.06 + 0.85 * Math.random() ** 5, q = 260 + 900 * Math.random(), c = 0.25 + 0.6 * Math.random(); a = 0;
        for (let i = 0; i < sr * 0.022 && (n | 0) + i < d.length; i++) { a += c * (r() - a); d[(n | 0) + i] += a * E(-(i / sr) * q) * v * 1.7; }
      }
    });
    this.estalos = this.laco(estalos, [['highpass', 500]], 1, true);
    this.ronco = this.laco(ruido, [['lowpass', 260, 0.6]], 0.55, true);
    this.sopro = this.laco(ruido, [['bandpass', 1300, 0.4]], 0.9, true);
    for (const n of NOMES) this.busca(n);
    // golpes, dores e passos: várias versões de cada um, que não se repetem em seguida
    for (const [n, [s, vezes, f]] of Object.entries(GOLPES_SOM)) this.buf[n] = Array.from({ length: vezes }, (_, i) => this.faz(s, 1, (d, sr) => f(d, sr, 0.93 + (0.14 * i) / Math.max(1, vezes - 1))));
    this.aoIniciar?.(ac, this.gAmbiente);
  }

  async busca(n) {
    try {
      const f = `assets/som/${n}.ogg`, b64 = window.__EMBEDDED_ASSETS?.[f];
      const dados = b64 ? Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer : await (await fetch(this.base + f)).arrayBuffer();
      const b = await this.ac.decodeAudioData(dados), m = /^(passo_[a-z]+)_\d+$/.exec(n);
      if (m) (this.buf[m[1]] ||= []).push(b); this.buf[n] = b;
      if (n === 'amb_fundo') this.mata = this.laco(this.buf[n], []);
      if (n === 'amb_corredeira') this.queda = this.laco(this.buf[n], [], 1, true);
    } catch (e) { console.warn('som não carregou:', n, e); }
  }

  faz(seg, canais, f) {
    const b = this.ac.createBuffer(canais, seg * this.ac.sampleRate, this.ac.sampleRate);
    for (let c = 0; c < canais; c++) f(b.getChannelData(c), this.ac.sampleRate);
    return b;
  }

  // cruza o fim com o começo: o laço não estala
  emenda(d, sr) { const n = sr * 0.5 | 0, L = d.length; for (let i = 0; i < n; i++) { const k = i / n; d[L - n + i] = d[L - n + i] * Math.sqrt(1 - k) + d[i] * Math.sqrt(k); } d.copyWithin(0, n); }

  laco(b, filtros, vel = 1, pan = false) {
    const ac = this.ac, s = ac.createBufferSource(), g = ac.createGain();
    s.buffer = b; s.loop = true; s.playbackRate.value = vel; g.gain.value = 0;
    if (b === this.ruido) s.loopEnd = b.duration - 0.5;
    let n = s;
    for (const [tipo, f, q] of filtros) { const x = ac.createBiquadFilter(); x.type = tipo; x.frequency.value = f; if (q) x.Q.value = q; n = n.connect(x); }
    n = n.connect(g);
    if (pan) { g.pan = ac.createStereoPanner(); n = n.connect(g.pan); }
    n.connect(this.gAmbiente);
    s.start(0, Math.random() * b.duration * 0.8);
    return g;
  }

  /** lado: -1 esquerda, 1 direita. Devolve como calar o som antes do fim. */
  toca(nome, vol, tom = 1, lado = 0) {
    let b = this.buf[nome];
    if (Array.isArray(b)) { const n = b.length; let i = (Math.random() * n) | 0; if (n > 1 && i === this.saiu[nome]) i = (i + 1 + ((Math.random() * (n - 1)) | 0)) % n; this.saiu[nome] = i; b = b[i]; }
    if (!b || this.ac.state !== 'running') return; // suspenso, os sons se juntariam e sairiam todos de uma vez
    const s = this.ac.createBufferSource(), g = this.ac.createGain();
    s.buffer = b; s.playbackRate.value = tom; g.gain.value = vol;
    let fim = s.connect(g); if (lado) { const p = this.ac.createStereoPanner(); p.pan.value = lado; fim = fim.connect(p); }
    fim.connect(this.gEfeitos);
    s.start();
    return () => { const t = this.ac.currentTime; g.gain.setTargetAtTime(0, t, 0.03); s.stop(t + 0.2); };
  }

  /** Acerto: o som da arma naquele material; sem um próprio, o do material. */
  golpe(tipo, arma, vol, lado = 0, tom = 1) { const m = tipo === 'terra' ? 'baque' : tipo === 'carne' || tipo === 'pedra' ? tipo : 'madeira', n = `${m}_${arma}`; return this.toca(this.buf[n] ? n : m, vol, tom * (0.97 + Math.random() * 0.06), lado); }

  /** O bicho acusa o golpe, ou morre. */
  dor(kind, morreu, vol, lado = 0, tom = 1) { const v = VOZ[kind]; vol *= { roedor: 0.45, morcego: 0.35, cobra: 0.55, aranha: 0.5 }[v] || 1; if (v) return this.toca(morreu && this.buf['morte_' + v] ? 'morte_' + v : 'dor_' + v, vol, tom * (0.96 + Math.random() * 0.08), lado); }

  /** A pancada forte abre espaço: a mata baixa por um instante e volta. */
  abafa(k) { this.abafado = Math.max(this.abafado, Math.min(1, k)); }

  /** Fogo no mato: k = quanto se ouve (0 a 1), lado -1..1. */
  fogo(k, lado) {
    if (!this.ac || this.ac.state !== 'running') return;
    const t = this.ac.currentTime, r = Math.sqrt(k), bufa = 1 + 0.25 * Math.sin(t * 2.3) * Math.sin(t * 0.9 + 1);
    for (const [g, v] of [[this.estalos, 0.62 * r], [this.ronco, 0.85 * k * bufa], [this.sopro, 0.22 * k * bufa]]) { g.gain.setTargetAtTime(v, t, 0.25); g.pan.pan.setTargetAtTime(Math.max(-0.8, Math.min(0.8, lado)), t, 0.2); }
  }

  /** Boitatá: quanto se ouve (0 a 1) e de que lado. */
  cobra(k, lado) {
    if (!this.ac || this.ac.state !== 'running' || (!k && !this.tinhaCobra)) return; this.tinhaCobra = k > 0;
    const t = this.ac.currentTime, g = this.chiadoDeCobra; g.gain.setTargetAtTime(0.75 * k, t, 0.15); g.pan.pan.setTargetAtTime(Math.max(-0.85, Math.min(0.85, lado)), t, 0.15);
  }

  /** o: { gruta 0..1, queda: [distância, lado -1..1], fase do passo, andando, correndo, piso } */
  update(dt, o) {
    if (!this.ac || this.ac.state !== 'running') return;
    const c = CLIMA.chuva * (1 - 0.88 * o.gruta), t = this.ac.currentTime, v = (g, x) => g && g.gain.setTargetAtTime(x, t, 0.3);
    v(this.geral, this.volume); v(this.gEfeitos, this.efeitos ** 2);
    this.abafado *= Math.exp(-dt * 2.6); this.gAmbiente.gain.setTargetAtTime(this.ambiente ** 2 * (1 - 0.5 * this.abafado), t, 0.06);
    v(this.chiado, 0.34 * c); v(this.corpo, 0.30 * c + 0.05 * o.gruta); v(this.pingos, 0.5 * Math.sqrt(c));
    v(this.mata, (0.55 - 0.3 * c) * (1 - o.gruta) * (1 - 0.75 * (o.susto || 0))); // com a onça por perto os bichos se calam
    const perto = Math.max(0, 1 - o.queda[0] / 2600);
    v(this.queda, 0.75 * perto * perto * (1 - 0.8 * o.gruta));
    if (this.queda) this.queda.pan.pan.setTargetAtTime(o.queda[1] * 0.7, t, 0.2);
    // um pé a cada meia volta do ciclo da passada
    const m = Math.floor(o.fase * 2 + 1.96) % 2;
    if (o.andando && m !== this.meioPasso) {
      const piso = typeof o.piso === 'function' ? o.piso() : o.piso; // só se procura o chão quando o pé chega nele
      this.toca('passo_' + piso, ({ pedra: 0.8, tabua: 0.95 }[piso] || 1) * (o.correndo ? 0.6 : 0.36) * (0.85 + Math.random() * 0.3), 0.93 + Math.random() * 0.14);
    }
    this.meioPasso = m;
  }
}
