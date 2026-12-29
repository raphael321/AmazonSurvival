import { GUARDAS } from './golpes.js';
import { GUARDA } from './maos.js';

// Gestos de viver: beber, comer, assar, cortar a carne, sentar perto do fogo. Mesma linguagem de golpes.js, com as duas
// mãos livres. Cada gesto começa guardando a arma na cintura ou nas costas e termina sacando de novo.
// Palma da direita para cima com os dedos à frente: l [-1,0,0] g [0,0,1]; da esquerda: m [1,0,0] n [0,0,1].

GUARDAS.maos = { b: [0, -0.015, 0, 1, 0, 0], p: [3, 0, 0], c: [2, 0], d: [-0.22, -0.4, 0.17], l: [0.1, 0.35, 0.93], g: [0.2, -0.93, 0.35], q: [-0.5, -0.6, -0.6], e: [0.22, -0.4, 0.17], k: [0, 0], fe: [0.1, 0.06, 7], fd: [-0.1, -0.05, 12], m: [-0.1, 0.35, 0.93], n: [-0.2, -0.93, 0.35], f: [0.25, 0.25], a: [0, 0, 0, 0] };

// a mão no cabo da arma guardada: cintura (do lado esquerdo) ou por cima do ombro direito
const COLDRE = {
  cintura: { d: [0.17, -0.4, 0.13], l: [0.05, -0.85, -0.5], g: [0.6, 0.4, -0.65], q: [-0.75, -0.3, 0.4], p: [7, 14, 0], c: [12, 14], f: [1, 0.25] },
  costas: { d: [-0.17, 0.05, -0.07], l: [0.1, -0.9, 0.4], g: [0.25, -0.4, -0.88], q: [-0.45, 0.6, 0.65], p: [2, -12, 0], c: [2, -10], f: [1, 0.25] },
};
const onde = (arma) => (arma === 'facao' || arma === 'espada' ? 'cintura' : 'costas');

/** Junta guardar + gesto + sacar. Os tempos do gesto contam a partir da mão já livre. */
const feitos = new Map();
export function gesto(nome, arma) {
  const O = onde(arma), chave = nome + O;
  if (feitos.has(chave)) return feitos.get(chave);
  const F = GESTOS[nome], S = GUARDA + 0.12, C = COLDRE[O], fim = S + F.dura, base = GUARDAS.maos;
  const desloca = (q) => ({ ...q, t: q.t + S });
  const volta = {}; for (const k of ['b', 'p', 'c', 'd', 'l', 'g', 'q', 'e', 'fe', 'fd', 'm', 'n', 'f', 'a']) volta[k] = base[k];
  const quadros = [{ t: GUARDA, ...C }, ...F.quadros.map(desloca), { t: fim, ...volta }, { t: fim + GUARDA, ...C }];
  const g = { nome, livre: true, anima: true, passo: F.passo ?? 0, toca: 1e9, solta: 1e9, guardou: GUARDA, saca: fim + GUARDA, dura: fim + GUARDA + 0.3, comeco: S, quadros, boca: F.boca, separa: F.separa, solto: fim };
  feitos.set(chave, g);
  return g;
}

const AGACHA = { b: [0, -0.5, 0.0, 34, 0, 0], p: [74, 0, 0], c: [42, 0], fe: [0.13, 0.2, 10], fd: [-0.12, -0.2, 14] };
const CONCHA = { l: [-0.95, 0.1, 0.25], g: [0.1, -0.25, 0.95], m: [0.95, 0.1, 0.25], n: [-0.1, -0.25, 0.95], f: [0.34, 0.34] };

export const GESTOS = {
  // duas conchas de água: as mãos entram no rio, sobem juntas, a cabeça vai atrás ao virar
  beber: { dura: 4.9, separa: [0.07, 0, 0], boca: [-0.035, -0.03, 0.15], marcos: { pega: [0.85, 2.85], bebe: [1.95, 3.95] }, quadros: [
    { t: 0.6, ...AGACHA, ...CONCHA, d: [-0.05, -0.45, 0.38], e: [0.05, -0.45, 0.38], a: [0, 0.75, 0, 0.75], q: [-0.8, -0.5, 0] },
    { t: 0.85, a: [0, 1, 0, 1] },
    { t: 1.05, a: [0, 1, 0, 1], p: [78, 0, 0] },
    { t: 1.6, a: [1, 0, 1, 0], p: [30, 0, 0], c: [20, 0], l: [-0.65, 0.1, 0.75], m: [0.65, 0.1, 0.75], g: [0.75, 0.15, 0.65], n: [-0.75, 0.15, 0.65], q: [-0.6, -0.8, 0] },
    { t: 2.1, b: [0, -0.46, 0, 16, 0, 0], a: [1, 0, 1, 0], p: [24, 0, 0], c: [0, 0] },
    { t: 2.6, ...CONCHA, b: AGACHA.b, a: [0, 0.75, 0, 0.75], p: [72, 0, 0], c: [40, 0] },
    { t: 2.85, a: [0, 1, 0, 1], p: [78, 0, 0] },
    { t: 3.05, a: [0, 1, 0, 1] },
    { t: 3.6, a: [1, 0, 1, 0], p: [30, 0, 0], c: [20, 0], l: [-0.65, 0.1, 0.75], m: [0.65, 0.1, 0.75], g: [0.75, 0.15, 0.65], n: [-0.75, 0.15, 0.65], q: [-0.6, -0.8, 0] },
    { t: 4.1, b: [0, -0.46, 0, 16, 0, 0], a: [1, 0, 1, 0], p: [24, 0, 0], c: [0, 0] },
    { t: 4.45, a: [0, 0, 0, 0], d: [-0.14, -0.35, 0.3], e: [0.14, -0.35, 0.3], b: [0, -0.3, 0, 12, 0, 0] },
  ] },
  // espeto na mão direita, três mordidas; dá para andar devagar
  comer: { dura: 4.4, passo: 0.55, boca: [-0.17, -0.1, 0.2], marcos: { morde: [1.0, 2.2, 3.4] }, quadros: [
    { t: 0.45, d: [-0.12, -0.2, 0.32], l: [0.6, 0.75, 0.2], g: [0.55, -0.45, 0.7], q: [-0.6, -0.8, 0], f: [0.95, 0.25], c: [8, 0] },
    { t: 0.9, l: [0.77, 0.5, -0.4], g: [0.5, -0.1, 0.85], a: [1, 0, 0, 0], c: [12, 4], p: [7, 0, 0] }, { t: 1.05, a: [1, 0, 0, 0], c: [4, -3] },
    { t: 1.55, a: [0, 0, 0, 0], c: [5, 0], p: [3, 0, 0] },
    { t: 2.1, a: [1, 0, 0, 0], c: [12, 4], p: [7, 0, 0] }, { t: 2.25, a: [1, 0, 0, 0], c: [4, -3] },
    { t: 2.75, a: [0, 0, 0, 0], c: [5, 0], p: [3, 0, 0] },
    { t: 3.3, a: [1, 0, 0, 0], c: [12, 4], p: [7, 0, 0] }, { t: 3.45, a: [1, 0, 0, 0], c: [4, -3] },
    { t: 3.95, a: [0, 0, 0, 0], c: [3, 0], p: [3, 0, 0] },
  ] },
  // cuia segura pelas duas mãos: vai à boca e vira aos poucos
  tomar: { dura: 3.6, passo: 0.4, boca: [-0.075, -0.045, 0.19], separa: [0.15, 0, 0], marcos: { bebe: [2.4] }, quadros: [
    { t: 0.5, d: [-0.075, -0.24, 0.34], e: [0.075, -0.24, 0.34], l: [0, 1, 0], g: [0.45, 0, 0.9], m: [0, 1, 0], n: [-0.45, 0, 0.9], q: [-0.85, -0.5, 0], f: [0.45, 0.45], c: [12, 0] },
    { t: 1.1, a: [1, 0, 1, 0], c: [2, 0] },
    { t: 2.4, a: [1, 0, 1, 0], c: [-16, 0], p: [-3, 0, 0], l: [0, 0.8, -0.6], m: [0, 0.8, -0.6], g: [0.45, 0.55, 0.7], n: [-0.45, 0.55, 0.7] },
    { t: 3.0, a: [0, 0, 0, 0], c: [6, 0], p: [3, 0, 0], l: [0, 1, 0], g: [0.45, 0, 0.9], m: [0, 1, 0], n: [-0.45, 0, 0.9] },
  ] },
  // ajoelha e finca o espeto (ou tira) na beira do fogo
  fincar: { dura: 2.2, marcos: { toca: [1.05] }, quadros: [
    { t: 0.4, d: [-0.1, -0.22, 0.36], l: [0, 0.85, 0.5], g: [0.2, -0.5, 0.8], f: [0.95, 0.25], b: [0, -0.15, 0, 8, 0, 0], p: [14, 0, 0], c: [14, 0] },
    { t: 0.85, ...AGACHA, b: [0, -0.5, 0, 20, 0, 0], p: [36, 0, 0], c: [26, 0], d: [-0.08, -0.34, 0.48], l: [0, 0.8, 0.6], g: [0, -0.6, 0.8], q: [-0.8, -0.5, 0], a: [0, 0.7, 0, 0], e: [0.16, -0.4, 0.26] },
    { t: 1.05, a: [0, 1, 0, 0] }, { t: 1.3, a: [0, 1, 0, 0] },
    { t: 1.75, a: [0, 0, 0, 0], b: [0, -0.2, 0, 9, 0, 0], p: [16, 0, 0], d: [-0.15, -0.3, 0.32], f: [0.4, 0.25] },
  ] },
  // senta no chão, joelhos dobrados e braços apoiados neles; fica até o jogador se mexer (sobrevive.js pula para 'sai')
  sentar: { dura: 100000, sai: 1.5, quadros: [
    { t: 0.5, b: [0, -0.42, -0.02, 22, 0, 0], p: [44, 0, 0], c: [20, 0], d: [-0.22, -0.42, 0.3], e: [0.22, -0.42, 0.3], fe: [0.13, 0.22, 10], fd: [-0.13, 0.16, 12] },
    { t: 1.2, b: [0, -0.8, -0.22, -20, 0, 0], p: [16, 0, 0], c: [8, 0], d: [-0.17, -0.3, 0.42], e: [0.17, -0.32, 0.42], l: [0.6, 0.3, 0.6], g: [0.5, -0.6, 0.6], m: [-0.6, 0.3, 0.6], n: [-0.5, -0.6, 0.6], q: [-0.85, -0.5, 0], f: [0.35, 0.3], fe: [0.15, 0.36, 10], fd: [-0.15, 0.27, 14] },
    { t: 99998.5, b: [0, -0.8, -0.22, -20, 0, 0] },
    { t: 99999.3, b: [0, -0.42, 0.02, 24, 0, 0], p: [46, 0, 0], c: [18, 0], d: [-0.22, -0.42, 0.3], e: [0.22, -0.42, 0.3], fe: [0.13, 0.2, 10], fd: [-0.13, 0.1, 12] },
  ] },
  // pega do chão com a mão direita
  apanhar: { dura: 1.9, marcos: { toca: [0.85] }, quadros: [
    { t: 0.65, ...AGACHA, d: [-0.08, -0.45, 0.4], l: [0.9, 0, 0.4], g: [0.1, -0.85, 0.5], a: [0, 0.8, 0, 0], q: [-0.8, -0.4, 0], f: [0.2, 0.25], e: [0.2, -0.42, 0.22] },
    { t: 0.85, a: [0, 1, 0, 0] }, { t: 1.0, a: [0, 1, 0, 0], f: [0.9, 0.25] },
    { t: 1.45, a: [0, 0, 0, 0], b: [0, -0.18, 0, 8, 0, 0], p: [14, 0, 0], c: [16, 0], d: [-0.12, -0.25, 0.3] },
  ] },
};

/** Cortar a carne do bicho: com o facão na mão, joelho no chão, a lâmina serra e a outra mão puxa o naco. */
const serra = (t, z, y) => ({ t, d: [-0.1, -0.34 + y, 0.4 + z * 1.8], a: [0, 0.5, 0, 1] });
export const CORTAR = { nome: 'cortar', anima: true, passo: 0, toca: 1e9, solta: 1e9, dura: 3.3, comeco: 0, separa: [0.2, 0.05, 0.03], marcos: { corta: [0.9, 1.4, 1.9], tira: [2.35] }, quadros: [
  { t: 0.6, ...AGACHA, b: [0, -0.48, 0, 24, 0, 0], p: [54, -6, 0], c: [30, 0], d: [-0.1, -0.34, 0.42], l: [0.8, -0.35, 0.45], g: [0.1, -0.9, -0.4], q: [-0.8, -0.4, -0.2], e: [0.14, -0.4, 0.42], m: [-0.7, 0.3, 0.6], n: [-0.2, -0.85, 0.45], f: [1, 0.6], a: [0, 0.8, 0, 1] },
  serra(0.85, -0.09, 0.02), serra(1.1, 0.08, 0), serra(1.35, -0.09, -0.01), serra(1.6, 0.08, -0.02), serra(1.85, -0.09, -0.03), serra(2.1, 0.06, -0.03),
  { t: 2.35, a: [0, 0.2, 0, 1], f: [1, 0.95] },
  { t: 2.75, b: [0, -0.3, 0, 12, 0, 0], p: [24, 0, 0], c: [20, 6], a: [0, 0, 0, 0], d: [-0.24, -0.36, 0.26], e: [0.1, -0.18, 0.34], l: [0.16, 0.3, 0.9], g: [0, -0.9, 0.4] },
  { t: 3.05, b: [0, -0.12, 0, 6, 0, 0], p: [12, -8, 0], c: [4, 0], e: [0.2, -0.34, 0.1], f: [1, 0.3] },
] };
export { GUARDA };
