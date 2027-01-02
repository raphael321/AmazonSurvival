// Avisos de ação ("E colher ubim") no próprio lugar da planta, da árvore, da porta ou da pedra, pequenos e sem caixa.
// Uso, a cada quadro: avisos.poe('E — colher ubim', { x, y, z }) com o lugar no mundo (coordenadas do jogo).
// Bicho ou coisa que se move: junte anda: true ao lugar, para o aviso acompanhar em vez de piscar.
// Sem lugar, o texto vai para o pé da tela. Texto: 'Tecla — ação', com ' · ' entre duas ações; sem ' — ' é só um recado.
const FONTE = '"Segoe UI", system-ui, sans-serif', ALTURA = 30, GIRO = 9;

import { MAOS } from './controles.js';
const TECLA = /^(.|Espaço|Tab|Esc|Shift|clique|botão direito)$/i; // 'Onça — carnívoro' não tem tecla
const partes = (texto) => texto.split(' · ').map((p) => { const i = p.indexOf(' — '), t = i > 0 ? p.slice(0, i).split(' ou ') : []; return t.length && t.every((k) => TECLA.test(k)) ? [t, p.slice(i + 3)] : [[], p]; });

/** Desenha uma vez só; depois é uma imagem pronta. */
function pinta(texto, dpr) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), L = [];
  let w = 8;
  for (const [teclas, acao] of partes(texto)) {
    for (const k of teclas) { const t = MAOS.tecla(k); x.font = `600 12px ${FONTE}`; const l = Math.max(20, x.measureText(t).width + 11); L.push([t, w, l]); w += l + 5; }
    x.font = `600 14px ${FONTE}`; L.push([acao, w, 0]); w += x.measureText(acao).width + 14;
  }
  w = Math.ceil(w - 6); c.width = Math.ceil(w * dpr); c.height = Math.ceil(ALTURA * dpr); c.larg = w;
  x.scale(dpr, dpr); x.textBaseline = 'middle'; x.lineJoin = 'round';
  const m = ALTURA / 2;
  for (const [t, px, l] of L) {
    if (l) {
      x.fillStyle = 'rgba(16,19,15,0.78)'; x.beginPath(); x.roundRect(px, m - 10, l, 20, 4); x.fill();
      x.strokeStyle = 'rgba(239,233,210,0.75)'; x.lineWidth = 1; x.stroke();
      x.font = `600 12px ${FONTE}`; x.textAlign = 'center'; x.fillStyle = '#efe9d2'; x.fillText(t, px + l / 2, m + 0.5);
    } else {
      x.font = `600 14px ${FONTE}`; x.textAlign = 'left'; x.shadowColor = 'rgba(0,0,0,0.9)'; x.shadowBlur = 4 * dpr;
      x.strokeStyle = 'rgba(10,12,9,0.7)'; x.lineWidth = 2.5; x.strokeText(t, px, m + 0.5);
      x.shadowBlur = 0; x.fillStyle = '#f4efdc'; x.fillText(t, px, m + 0.5);
    }
  }
  return c;
}

export class Avisos {
  constructor() { this.agora = []; this.vistos = new Map(); this.fotos = new Map(); this.dpr = 0; }

  poe(texto, onde = null) { if (texto) this.agora.push({ texto, onde: onde && { x: onde.x, y: onde.y, z: onde.z || 0, anda: onde.anda } }); }
  limpa() { this.agora.length = 0; }
  /** O que está escrito agora (para os testes). */
  get textos() { return this.agora.map((a) => a.texto); }

  /** naTela(x, y, z) -> [px, py, à frente da câmera?]; corpo: retângulo [x0, x1, y0, y1] do personagem na tela, que o aviso não cobre. */
  desenha(ctx, sw, sh, dt, dpr, naTela, corpo) {
    if (dpr !== this.dpr || MAOS.controle !== this.pad) { this.fotos.clear(); this.dpr = dpr; this.pad = MAOS.controle; }
    for (const v of this.vistos.values()) v.quer = 0;
    for (const a of this.agora) {
      const k = a.texto + (a.onde ? `|${Math.round(a.onde.x / 8)},${Math.round(a.onde.y / 8)}` : ''), chave = a.onde?.anda ? a.texto : k;
      let v = this.vistos.get(chave); if (!v) this.vistos.set(chave, (v = { alfa: 0, dx: 0, novo: true }));
      v.quer = 1; v.texto = a.texto; v.onde = a.onde;
    }
    const pes = [], ocupados = [];
    for (const [k, v] of this.vistos) {
      v.alfa += Math.sign(v.quer - v.alfa) * Math.min(Math.abs(v.quer - v.alfa), dt * 8);
      if (v.alfa <= 0 && !v.quer) { this.vistos.delete(k); continue; }
      let f = this.fotos.get(v.texto);
      if (!f) { if (this.fotos.size > 80) this.fotos.clear(); this.fotos.set(v.texto, (f = pinta(v.texto, dpr))); }
      if (!v.onde) { if (v.quer) pes.push([v, f]); continue; }
      let [x, y, frente] = naTela(v.onde.x, v.onde.y, v.onde.z);
      if (!frente) { x = sw / 2; y = sh; } // atrás da câmera: encosta embaixo, no meio
      const meia = f.larg / 2;
      // na frente do personagem, o aviso escorrega para o lado mais perto
      let dx = 0;
      if (corpo && y > corpo[2] - 12 && y < corpo[3] + 12 && x + meia > corpo[0] && x - meia < corpo[1]) dx = v.lado ||= x < (corpo[0] + corpo[1]) / 2 ? -1 : 1;
      if (dx) dx = dx < 0 ? corpo[0] - meia - x : corpo[1] + meia - x; else v.lado = 0;
      v.dx = v.novo ? dx : v.dx + (dx - v.dx) * Math.min(1, dt * GIRO); v.novo = false;
      x = Math.max(meia + 10, Math.min(sw - meia - 10, x + v.dx)); y = Math.max(130, Math.min(sh - 160, y));
      // dois avisos no mesmo lugar: o segundo sobe
      for (const o of ocupados) if (Math.abs(o[0] - x) < o[2] + meia && Math.abs(o[1] - y) < ALTURA) y = o[1] - ALTURA;
      ocupados.push([x, y, meia]);
      ctx.globalAlpha = v.alfa; ctx.drawImage(f, x - meia, y - ALTURA / 2, f.larg, ALTURA);
    }
    pes.forEach(([v, f], i) => { ctx.globalAlpha = v.alfa; ctx.drawImage(f, sw / 2 - f.larg / 2, sh - 66 - i * ALTURA, f.larg, ALTURA); });
    ctx.globalAlpha = 1;
  }
}
