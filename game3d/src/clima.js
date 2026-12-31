// Estado do tempo: a ÚNICA fonte para saber se chove, venta ou escurece. Só este módulo escreve;
// terreno, água, animais e som apenas leem. Tudo muda aos poucos, nunca de um quadro para o outro.
//
// No JavaScript: CLIMA.chuva, CLIMA.molhado...   Num shader: ...climaUniforms + CLIMA_GLSL.
// Vento continua em wind.js (windUniforms / windAt) e a cor da luz em luz.js (LUZ): o clima
// escreve neles, então quem já os usa reage sem mudar nada.
export const CLIMA = {
  estado: 'sol', // para onde o tempo caminha: sol, nublado, chuva, tempestade, abrindo
  hora: 15, // 0 a 24
  chuva: 0, // 0 a 1: água caindo agora (0,3 garoa · 0,6 chuva · 1 temporal)
  molhado: 0, // 0 a 1: água acumulada nas superfícies; sobe na chuva e seca devagar depois
  estiagem: 0.5, // 0 a 1: o ano do rio, do auge da cheia (0) ao auge da seca (1); quem escreve é main.js, a partir de nivel.js
  nuvens: 0.35, // 0 a 1: quanto do céu está coberto
  vento: 0.3, // 0 a 1: força do vento já normalizada (para animais e som)
  nevoa: 0, // 0 a 1: névoa baixa
  relampago: 0, // 0 a 1: clarão deste quadro
  noite: 0, // 0 dia a 1 noite fechada
};

export const climaUniforms = {
  uChuva: { value: 0 },
  uMolhado: { value: 0 },
  uNuvens: { value: 0.35 },
  uRelampago: { value: 0 },
  uNoite: { value: 0 },
  uNevoa: { value: 0 },
};
export const CLIMA_GLSL = /* glsl */ `
uniform float uChuva, uMolhado, uNuvens, uRelampago, uNoite;
`;

// avisos: 'raio' { x, y, dist, forca } no clarão · 'trovao' { dist, forca } quando o som chega ·
// 'muda' { de, para } quando o tempo começa a virar. Devolve a função que cancela.
const ouvintes = new Map();
export function ouveClima(nome, fn) {
  if (!ouvintes.has(nome)) ouvintes.set(nome, new Set());
  ouvintes.get(nome).add(fn);
  return () => ouvintes.get(nome).delete(fn);
}
export function avisaClima(nome, dados) {
  for (const fn of ouvintes.get(nome) || []) fn(dados);
}

/** Copia o estado para os shaders. Chamado uma vez por quadro. */
export function publicaClima() {
  climaUniforms.uChuva.value = CLIMA.chuva;
  climaUniforms.uMolhado.value = CLIMA.molhado;
  climaUniforms.uNuvens.value = CLIMA.nuvens;
  climaUniforms.uRelampago.value = CLIMA.relampago;
  climaUniforms.uNoite.value = CLIMA.noite;
  climaUniforms.uNevoa.value = CLIMA.nevoa;
}
