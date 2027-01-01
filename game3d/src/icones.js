import { ITENS, OBRAS } from './itens.js';

// Ícones dos itens (www/assets/icones, 128 px). `tom` tinge a foto: os cinco minérios saem de uma só.
const guardados = new Map();
let raiz = '';
export function baseDosIcones(base) { raiz = base; for (const id of [...Object.keys(ITENS), ...Object.keys(OBRAS)]) icone(id); }

/** Tela com o ícone; enquanto a foto não chega ela tem largura 0. */
export function icone(id) {
  let c = guardados.get(id);
  if (c) return c;
  guardados.set(id, (c = document.createElement('canvas'))); c.width = c.height = 0;
  if (id === 'espada') { espada(c); return c; }
  if (id === 'tocha') { tocha(c); return c; }
  if (id === 'arco') { arco(c); return c; }
  if (id === 'lanca') { lanca(c); return c; }
  if (id === 'garra_mapinguari') { garra(c); return c; }
  const I = ITENS[id] || OBRAS[id], f = `assets/icones/${I.icone}.png`, b64 = window.__EMBEDDED_ASSETS?.[f], im = new Image();
  im.onload = () => {
    c.width = c.height = 128;
    const x = c.getContext('2d'); x.drawImage(im, 0, 0, 128, 128);
    if (I.tom) { x.globalCompositeOperation = 'color'; x.fillStyle = I.tom; x.globalAlpha = 0.85; x.fillRect(0, 0, 128, 128); x.globalAlpha = 1; x.globalCompositeOperation = 'destination-in'; x.drawImage(im, 0, 0, 128, 128); }
    c.dispatchEvent(new Event('pronto'));
  };
  im.src = b64 ? 'data:image/png;base64,' + b64 : raiz + f;
  return c;
}

/** Cópia para pôr na página. */
export function iconeNaTela(id, tam) {
  const de = icone(id), c = document.createElement('canvas'), pinta = () => { c.width = c.height = 128; c.getContext('2d').drawImage(de, 0, 0); };
  c.style.cssText = `width:${tam}px;height:${tam}px;display:block`;
  if (de.width) pinta(); else de.addEventListener('pronto', pinta, { once: true });
  return c;
}

function garra(c) {
  c.width = c.height = 128; const x = c.getContext('2d'), g = x.createLinearGradient(20, 30, 100, 110); g.addColorStop(0, '#2b211a'); g.addColorStop(0.45, '#8d7554'); g.addColorStop(1, '#e6d3a6'); x.lineJoin = 'round';
  x.fillStyle = g; x.strokeStyle = 'rgba(20,14,9,0.8)'; x.lineWidth = 3; x.beginPath(); x.moveTo(18, 40); x.bezierCurveTo(52, 6, 112, 28, 112, 112); x.bezierCurveTo(98, 72, 72, 58, 40, 68); x.quadraticCurveTo(20, 62, 18, 40); x.fill(); x.stroke();
  x.strokeStyle = 'rgba(255,240,205,0.45)'; x.lineWidth = 4; x.beginPath(); x.moveTo(42, 33); x.bezierCurveTo(74, 22, 98, 50, 105, 84); x.stroke();
  x.fillStyle = '#3a281b'; for (let i = 0; i < 26; i++) { const a = 2.2 + (i / 26) * 2.1; x.beginPath(); x.moveTo(30 + 12 * Math.cos(a), 54 + 16 * Math.sin(a)); x.lineTo(30 + 24 * Math.cos(a + 0.1), 54 + 30 * Math.sin(a + 0.1)); x.lineTo(33 + 12 * Math.cos(a + 0.25), 55 + 16 * Math.sin(a + 0.25)); x.fill(); }
}

function tocha(c) {
  c.width = c.height = 128;
  const x = c.getContext('2d'); x.translate(64, 64); x.rotate(Math.PI / 5); x.lineCap = 'round';
  const cabo = x.createLinearGradient(-6, 0, 6, 0); cabo.addColorStop(0, '#8d6d45'); cabo.addColorStop(0.45, '#b08c5c'); cabo.addColorStop(1, '#513a22');
  x.fillStyle = cabo; x.beginPath(); x.moveTo(-5, 2); x.lineTo(-6, 58); x.quadraticCurveTo(0, 62, 6, 58); x.lineTo(5, 2); x.fill();
  // labareda: três línguas, da borda vermelha ao miolo claro
  for (const [cor, k] of [['#c8330c', 1], ['#f0701a', 0.78], ['#fbb440', 0.52], ['#fff0b8', 0.26]]) { x.fillStyle = cor; x.beginPath(); x.moveTo(-19 * k, -8); x.bezierCurveTo(-30 * k, -30 * k - 8, -8 * k, -34 * k - 8, -12 * k, -50 * k - 6); x.bezierCurveTo(2 * k, -42 * k - 6, 1 * k, -34 * k - 6, 5 * k, -57 * k - 4); x.bezierCurveTo(22 * k, -40 * k - 6, 27 * k, -22 * k - 6, 18 * k, -8); x.quadraticCurveTo(0, 6, -19 * k, -8); x.fill(); }
  x.fillStyle = '#2b2019'; x.beginPath(); x.roundRect(-12, -14, 24, 27, 8); x.fill();
  x.strokeStyle = '#7a5c36'; x.lineWidth = 2.4; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(-11, -6 + i * 6); x.lineTo(11, -10 + i * 6); x.stroke(); }
}

// a foto do arco e a da lança viravam um fio na barra: aqui a madeira tem a grossura que dá para ler em 40 px
function arco(c) {
  c.width = c.height = 128;
  const x = c.getContext('2d'); x.translate(66, 62); x.rotate(-Math.PI / 4); x.scale(0.86, 0.86); x.lineCap = x.lineJoin = 'round'; // folga para o número da casa e o das flechas
  const vara = (w, cor) => { x.strokeStyle = cor; x.lineWidth = w; x.beginPath(); x.moveTo(-8, -58); x.bezierCurveTo(20, -42, 26, -16, 20, 0); x.bezierCurveTo(26, 16, 20, 42, -8, 58); x.stroke(); };
  x.strokeStyle = '#d9cfae'; x.lineWidth = 1.8; x.beginPath(); x.moveTo(-8, -57); x.lineTo(-8, 57); x.stroke();
  vara(10, '#33210f'); vara(7, '#8a5f33'); vara(2.2, '#c99a5e');
  x.strokeStyle = '#33210f'; x.lineWidth = 15; x.beginPath(); x.moveTo(20.5, -9); x.lineTo(20.5, 9); x.stroke(); x.strokeStyle = '#a8814f'; x.lineWidth = 11; x.beginPath(); x.moveTo(20.5, -9); x.lineTo(20.5, 9); x.stroke();
  x.strokeStyle = '#a98a58'; x.lineWidth = 4; x.beginPath(); x.moveTo(-34, 0); x.lineTo(44, 0); x.stroke();
  x.fillStyle = '#d8d2bd'; x.beginPath(); x.moveTo(60, 0); x.lineTo(42, -7); x.lineTo(46, 0); x.lineTo(42, 7); x.fill();
  x.fillStyle = '#6a5f54'; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(-34, 0); x.lineTo(-42, s * 8); x.lineTo(-26, s * 8); x.lineTo(-18, 0); x.fill(); }
}

function lanca(c) {
  c.width = c.height = 128;
  const x = c.getContext('2d'); x.translate(64, 64); x.rotate(Math.PI / 4); x.lineCap = 'round';
  const v = x.createLinearGradient(-4, 0, 4, 0); v.addColorStop(0, '#a07a4a'); v.addColorStop(0.4, '#c7a06a'); v.addColorStop(1, '#4f3820');
  x.fillStyle = v; x.beginPath(); x.roundRect(-4, -34, 8, 112, 4); x.fill();
  const p = x.createLinearGradient(-11, 0, 11, 0); p.addColorStop(0, '#9aa19f'); p.addColorStop(0.48, '#e3e6e0'); p.addColorStop(0.52, '#777e7e'); p.addColorStop(1, '#b0b6b3');
  x.fillStyle = p; x.beginPath(); x.moveTo(0, -80); x.quadraticCurveTo(12, -54, 9, -38); x.lineTo(0, -30); x.lineTo(-9, -38); x.quadraticCurveTo(-12, -54, 0, -80); x.fill();
  x.strokeStyle = '#3b2c1e'; x.lineWidth = 3.4; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(-5.5, -29 + i * 5); x.lineTo(5.5, -31 + i * 5); x.stroke(); }
}

function espada(c) {
  c.width = c.height = 128;
  const x = c.getContext('2d'); x.translate(64, 64); x.rotate(Math.PI / 4);
  const l = x.createLinearGradient(-7, 0, 7, 0); l.addColorStop(0, '#8f979a'); l.addColorStop(0.48, '#e6eaea'); l.addColorStop(0.52, '#6d7578'); l.addColorStop(1, '#a9b0b2');
  x.fillStyle = l; x.beginPath(); x.moveTo(-6, 22); x.lineTo(-5, -48); x.lineTo(0, -60); x.lineTo(5, -48); x.lineTo(6, 22); x.fill();
  const g = x.createLinearGradient(0, 21, 0, 28); g.addColorStop(0, '#b3945a'); g.addColorStop(1, '#5e4a28');
  x.fillStyle = g; x.beginPath(); x.roundRect(-20, 21, 40, 7, 3); x.fill();
  x.fillStyle = '#4b3423'; x.fillRect(-4, 28, 8, 25); x.fillStyle = '#2f2016'; for (let i = 0; i < 5; i++) x.fillRect(-4, 31 + i * 5, 8, 1.6);
  x.fillStyle = '#8a7142'; x.beginPath(); x.arc(0, 56, 6, 0, 7); x.fill();
}
