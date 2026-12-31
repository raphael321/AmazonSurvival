// A voz da onça no ataque, criada na hora: garganta (pulsos graves e irregulares) passando por três ressonâncias da boca.
// Cada função enche d (−1 a 1) na taxa sr. Contas puras: tools/estudio/bote-aviso.mjs mede o resultado sem navegador.

const TAU = 6.283, r = () => Math.random() * 2 - 1, sobe = (t, a) => Math.min(1, t / a);

/** nota(t) em Hz, forca(t), sopro(t) de 0 a 1; bocas: [frequência, largura, peso]; t em segundos. */
export function garganta(d, sr, { nota, forca, sopro, bocas, aspera }) {
  const R = bocas.map(([f, l, p]) => { const q = Math.exp((-Math.PI * l) / sr); return { a: 2 * q * Math.cos((TAU * f) / sr), b: -q * q, g: (1 - q) * p, y: 0, z: 0 }; });
  let fase = 0, sorte = 1, treme = 1, pico;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr; fase += (nota(t) * treme) / sr;
    if (fase >= 1) { fase -= 1; sorte = 1 - aspera * Math.random(); treme = 1 + aspera * 0.28 * r(); } // cada batida da garganta sai diferente
    const p = Math.exp(-fase * 7) * sorte, x = p * (1 - sopro(t)) * 1.6 - 0.22 * sorte + r() * (0.25 + p) * sopro(t);
    let y = 0; for (const o of R) { const n = x * o.g + o.a * o.y + o.b * o.z; o.z = o.y; o.y = n; y += n; }
    d[i] = Math.tanh(y * 5) * forca(t);
  }
  let m = 0, a = 0; pico = 1e-6; const c = Math.exp((-TAU * 200) / sr); // tira o ronco que caixa pequena não toca, e sobra volume para o resto
  for (let v = 0; v < 2; v++) { m = a = 0; for (let i = 0; i < d.length; i++) { const x = d[i]; a = c * (a + x - m); m = x; d[i] = a; } }
  for (const x of d) pico = Math.max(pico, Math.abs(x));
  for (let i = 0; i < d.length; i++) d[i] *= 0.9 / pico;
}

/** O aviso: rosnado que cresce e sobe enquanto ela se encolhe, e corta um instante antes do salto. */
export const AVISO = 0.85;
export function rosna(d, sr) {
  const fim = AVISO * 0.9;
  garganta(d, sr, { nota: (t) => 44 + 40 * (t / fim) ** 1.6, sopro: (t) => 0.22 + 0.25 * Math.min(1, t / fim), aspera: 0.55, bocas: [[270, 90, 1], [660, 150, 2], [1350, 300, 2.4]],
    forca: (t) => sobe(t, 0.05) * (0.42 + 0.58 * Math.min(1, t / fim) ** 1.3) * Math.max(0, Math.min(1, (fim + 0.04 - t) / 0.05)) });
}
/** O salto: urro curto, de boca aberta, com ataque seco. */
export function urra(d, sr) {
  const L = d.length / sr;
  garganta(d, sr, { nota: (t) => 128 - 62 * (t / L), sopro: () => 0.5, aspera: 0.7, bocas: [[430, 160, 1], [1080, 260, 1.8], [2500, 600, 2]], forca: (t) => sobe(t, 0.018) * (1 - t / L) ** 1.4 });
}
/** Sem fôlego: arfadas no mesmo ritmo do corpo (17 rad/s em rigs.js), cada vez mais fracas. */
export function arfa(d, sr) {
  let a = 0, b = 0; const L = d.length / sr;
  for (let i = 0; i < d.length; i++) { const t = i / sr, c = Math.sin(17 * t), k = c > 0 ? 0.3 : 0.16; a += k * (r() - a); b += 0.04 * (a - b); d[i] = (a - b) * Math.abs(c) ** 1.5 * (c > 0 ? 1.4 : 1.1) * (1 - 0.6 * (t / L)) * sobe(L - t, 0.1); }
}
