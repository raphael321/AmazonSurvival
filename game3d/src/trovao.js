import { ouveClima } from './clima.js';

// Trovão feito por código (sem gravação): estrondo grave que rola, com estalo seco quando cai perto.
// Quem decide a hora é raios.js; aqui só toca o aviso 'trovao', já atrasado pela distância.
const TAXA = 24000;

function amostra(ctx, perto) {
  const dur = perto ? 6.5 : 9, n = Math.floor(TAXA * dur), buf = ctx.createBuffer(1, n, TAXA), d = buf.getChannelData(0);
  // rolar = várias pancadas do canal do raio chegando em tempos diferentes
  const golpes = [];
  for (let i = 0, t = 0.02; t < dur * 0.62; i++) { golpes.push([t, (perto && i === 0 ? 1.5 : 0.35 + Math.random() * 0.75) * Math.exp(-t / (dur * 0.36)), 0.25 + Math.random() * 0.9]); t += 0.12 + Math.random() * (perto ? 0.55 : 0.85); }
  let grave = 0, medio = 0, pico = 0;
  for (let i = 0; i < n; i++) {
    const t = i / TAXA, r = Math.random() * 2 - 1;
    let e = 0;
    for (const [t0, f, q] of golpes) if (t > t0) e += f * Math.min(1, (t - t0) / (perto ? 0.012 : 0.09)) * Math.exp(-(t - t0) / q);
    grave = grave * 0.988 + r * 0.05; // ruído marrom
    medio = medio * 0.86 + r * 0.14;
    let s = grave * e + medio * e * (perto ? 0.16 : 0.03);
    if (perto && t < 0.5) s += r * Math.exp(-t * 11) * 0.30 * (Math.random() < 0.5 ? 1 : 0.2); // estalo
    s *= Math.min(1, (dur - t) / 1.2);
    d[i] = s; pico = Math.max(pico, Math.abs(s));
  }
  for (let i = 0; i < n; i++) d[i] = Math.tanh((d[i] / pico) * 1.6) * 0.75;
  return buf;
}

export class Trovao {
  constructor(camera, volume = 0.8) {
    this.volume = volume;
    // o navegador só libera som depois do primeiro clique ou tecla; quem já tiver um contexto põe em this.ctx
    const libera = () => { this.ctx ||= new AudioContext(); this.ctx.resume(); };
    for (const e of ['pointerdown', 'keydown']) addEventListener(e, libera, { once: true });
    ouveClima('trovao', ({ dist, forca, x, y }) => {
      const ctx = this.ctx;
      if (!ctx || ctx.state !== 'running') return;
      this.prepara();
      const tipo = this.sons[dist < 900 ? 'perto' : 'longe'], s = ctx.createBufferSource();
      s.buffer = tipo[Math.floor(Math.random() * tipo.length)];
      s.playbackRate.value = 0.85 + Math.random() * 0.3;
      const f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner(), e = camera.matrixWorld.elements;
      f.type = 'lowpass'; f.frequency.value = Math.max(160, 5200 * Math.exp(-dist / 900)); // o ar come os agudos
      g.gain.value = this.volume * (0.25 + 0.75 * forca);
      const dx = x - camera.position.x, dy = y - camera.position.z, l = Math.hypot(dx, dy) || 1;
      p.pan.value = ((dx * e[0] + dy * e[2]) / l) * 0.6;
      s.connect(f).connect(g).connect(p).connect(this.saida || ctx.destination);
      s.start();
    });
  }

  /** Cria as amostras (uns 200 ms): chamado na abertura, para o primeiro trovão não parar o jogo. */
  prepara() {
    const c = this.ctx;
    this.sons ||= { perto: [amostra(c, true), amostra(c, true)], longe: [amostra(c, false), amostra(c, false)] };
  }
}
