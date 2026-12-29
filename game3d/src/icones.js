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
