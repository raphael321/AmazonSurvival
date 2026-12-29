import * as clima from './clima.js';

// O que os animais precisam saber do tempo. Aceita as duas formas de clima.js que existem hoje: a
// da integradora (só uniformes) e a da frente de clima (CLIMA com números e avisos de raio e trovão).
// Quando a segunda estiver ligada no jogo, a primeira metade de cada linha pode sair.
const { CLIMA } = clima, U = clima['climaUniforms'], ouve = clima['ouveClima'];
export const uMolhadoBicho = U ? U.uMolhado : CLIMA.uMolhado;
const n = (v, u) => (typeof v === 'number' ? v : u ? u.value : 0);
export const tempo = {
  get chuva() { return n(CLIMA.chuva, CLIMA.uChuva); },
  get noite() { return n(CLIMA.noite); },
};
/** fn({ dist, forca }) quando o trovão soa. */
export function ouveTrovao(fn) { return ouve ? ouve('trovao', fn) : () => {}; }
