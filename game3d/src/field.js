import { Gen, T, HL, BLOCK, DEFAULTS } from '../../game/src/world/gen.js';
import { Amazonia, smooth } from './amazonia.js';
import { RIO } from './nivel.js';

// Campo de altura e ambientes do mundo 3D. O relevo e os rios vêm de amazonia.js (geografia
// da várzea amazônica); do gerador 2D ficam só as manchas de clareira.
// Unidades de mundo do jogo: x leste, y sul, z para cima. Água na altura 0.

export { T, BLOCK };

export const DEFAULTS3D = {
  ...DEFAULTS,
  heightScale: 1.0, // altura da terra firme
  terrace: 0, // 0 = encosta suave, 1 = degraus de bloco (estilo 2D)
  maxSlope: 1.5, // inclinação máxima que dá para SUBIR (tangente); descer é livre
  heightExponent: 1.4,
  waterLevel: 0.8, // cheia/vazante: acima de 0,8 a várzea alaga
  rioLargura: 300, // meia-largura do rio principal
  meandros: 1, // sinuosidade
  igarapes: 0.8, // chance de igarapé em cada curva
  lagos: 0.6, // lagos em ferradura
  varzea: 760, // largura média da planície que alaga
  terraFirme: 150, // altura do barranco
  serras: 1, // serras e morros de pedra (raros)
  deco: 0.018, // troncos caídos
  build: 0, // construções espalhadas (pré-visualização): fora do mapa natural
  bridges: 0.75, // chance de ponte em cada trecho de igarapé (por chunk)
  bridgeSpan: 520, // vão máximo de uma ponte
  cliffs: 0.5, // chance de penhasco/falésia em cada trecho de encosta íngreme
  forestAmount: 0.86, // clareiras são raras na terra firme
  forestTrees: 1, // densidade das árvores
  bush: 1, // densidade do sub-bosque
  blackWater: 0.5, // fração das bacias de água preta/clara; o resto é barrenta (tipo Solimões)
};

// sobe o chão até a.h em volta do trecho de a para b, com rampa longa: vira um terraço baixo, não um degrau
function levanta(a, x, y, h) {
  const ex = a.bx - a.ax, ey = a.by - a.ay, t = Math.max(0, Math.min(1, ((x - a.ax) * ex + (y - a.ay) * ey) / (ex * ex + ey * ey))), d = Math.hypot(x - a.ax - ex * t, y - a.ay - ey * t);
  if (d > a.some || h > a.h) return h;
  const k = smooth(a.some, a.r, d) * smooth(-9, 3, h); // o igarapé ao lado fica onde está
  return h + Math.max(0, a.h + (h - 13) * 0.5 - h) * k;
}

export class Field {
  constructor(params) {
    this.p = { ...DEFAULTS3D, ...params };
    this.gen = new Gen(this.p);
    this.amz = new Amazonia(this.p);
    this.alto = null; // chão que a cheia não alcança, em volta da boca da caverna: { ax, ay, bx, by, r, some, h }
    this.trilha = null; // trilha de barro e poças perto do início (trilha.js)
  }

  // altura em unidades do jogo (negativa = abaixo d'água)
  H(x, y) {
    const t = this.trilha, a = this.alto;
    let h = this.amz.at(x, y).h;
    if (a !== null && Math.abs(x - a.ax) < 900 && Math.abs(y - a.ay) < 900) h = levanta(a, x, y, h);
    return t === null || x < t.x0 || x >= t.x1 || y < t.y0 || y >= t.y1 ? h : t.altura(x, y, h);
  }

  /** Altura do chão contada a partir da água de agora: negativa = debaixo d'água, quanto. */
  A(x, y) { return this.H(x, y) - RIO.z; }

  slope(x, y) {
    const d = 12;
    return Math.hypot(this.H(x + d, y) - this.H(x - d, y), this.H(x, y + d) - this.H(x, y - d)) / (2 * d);
  }

  // ambiente do ponto: rio, igarape, lago, praia, igapo, varzea, buritizal, clareira, serra, terra
  habitat(x, y) {
    const o = this.amz.at(x, y), { h, e0, d1, d2, w1, bar, terra, serra } = o;
    if (h < -6 && (e0 < 0 || d1 < 0 || d2 < 0)) return e0 < 0 ? 'rio' : d2 < 0 ? 'lago' : 'igarape';
    if (e0 < 215 && bar > 0.22 && h < 30) return 'praia';
    if (terra < 0.5) return h < 5 ? 'igapo' : 'varzea';
    if (d1 < 90 + w1 * 3 && h < 62) return 'buritizal';
    if (serra > 0.25 && h > this.rockH) return 'serra';
    return this.gen.forestAt(x / T, y / T) > this.gen.forestTh ? 'terra' : 'clareira';
  }

  // tudo o que o chão precisa por vértice: altura, pesos das texturas e cor (o resto é folhiço)
  ground(x, y, slope, out) {
    const o = this.amz.at(x, y), { e0, d1, w1, bar, terra, serra } = o, h = this.alto === null ? o.h : Math.max(o.h, levanta(this.alto, x, y, o.h));
    const mata = this.gen.forestAt(x / T, y / T) > this.gen.forestTh, baixio = terra > 0.5 ? smooth(130 + w1 * 3, 60 + w1 * 3, d1) * smooth(80, 50, h) : 0;
    const areia = smooth(0.12, 0.34, bar) * smooth(250, 170, e0) * smooth(44, 26, h);
    const rocha = Math.max(serra > 0.2 ? smooth(this.rockH - 40, this.rockH + 60, h) : 0, smooth(0.85, 1.15, slope) * (0.35 + 0.65 * Math.min(1, serra * 3)));
    const barranco = smooth(0.42, 0.8, slope) * smooth(900, 300, e0) * (1 - rocha);
    const lama = Math.max(smooth(15, 3, h), barranco, (1 - terra) * 0.38);
    const capim = Math.max(terra > 0.5 && !mata ? 1 : 0, baixio, (1 - terra) * 0.3 * smooth(6, 14, h));
    out.capim = capim * (1 - areia) * (1 - rocha) * (1 - barranco);
    out.lama = lama * (1 - areia);
    out.areia = areia;
    out.rocha = rocha;
    out.laterita = barranco * smooth(14, 40, h); // barranco de laterita: terra vermelha exposta
    out.sombra = (mata || terra < 0.5) && h > 2 ? (1 - areia) * (1 - baixio * 0.7) * (1 - rocha) : 0;
    // trilha: barro batido no meio, folhas invadindo as bordas
    const b = this.trilha === null ? 0 : this.trilha.peso(x, y);
    if (b > 0) {
      out.capim *= 1 - b;
      out.areia *= 1 - 0.75 * b;
      out.rocha *= 1 - b;
      out.lama += (1 - 0.35 * out.areia - out.lama) * b;
      out.laterita *= 1 - 0.6 * b;
      out.sombra *= 1 - 0.45 * b;
    }
    return out;
  }

  // sob as copas? (chão de folhas, quase sem capim)
  forest(x, y) {
    const b = this.habitat(x, y);
    return b === 'terra' || b === 'varzea' || b === 'igapo';
  }

  // correnteza: direção (unitária) e força 0..1
  flow(x, y) {
    const o = this.amz.at(x, y), l = Math.hypot(o.tx, o.ty) || 1, k = o.e0 < 60 ? 1 : Math.max(o.d1 < 40 ? 0.7 : 0.05, smooth(260, 60, o.e0)); // na mata alagada a água quase não corre
    return [(o.tx / l) * k, (o.ty / l) * k];
  }

  // igarapé estreito o bastante para uma ponte (não o rio principal nem lago)
  isStream(x, y) {
    const o = this.amz.at(x, y);
    return o.d1 < 0 && o.e0 > 120 && o.d2 > 60;
  }

  // 0 = água branca (barrenta, sedimento dos Andes, tipo Solimões), 1 = água preta/azulada.
  // Bacias grandes, com fronteira nítida na confluência (como o Encontro das Águas).
  waterType(x, y) {
    const n = this.gen.forest.fbm(x / 64 / 140 + 311.7, y / 64 / 140 - 97.3, 2, 0.5);
    return smooth(-0.015, 0.015, n + (this.p.blackWater ?? 0.45) - 0.5);
  }

  get rockH() {
    return this.p.terraFirme + 260;
  }
}
export { HL };
