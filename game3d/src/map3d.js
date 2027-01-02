// Mapa do jogo: minimapa no canto e mapa grande (tecla M), com relevo sombreado, rios,
// mata fechada, pontes marcadas e o jogador. A imagem do relevo é refeita só quando o
// jogador anda (amostragem do campo de altura), e as pontes são buscadas aos poucos.

import { LIMITE } from './andar.js';
import { RIO } from './nivel.js';

const MINI = { samples: 96, step: 64, px: 176 }; // 96 amostras × 64 u ≈ 6 km de lado
const BIG = { samples: 220, step: 160, px: 560 }; // ≈ 35 km de lado

// cores por ambiente (visão de satélite)
const COR = { rio: [122, 98, 62], igarape: [122, 98, 62], lago: [52, 92, 104], praia: [222, 200, 150], igapo: [38, 66, 52], varzea: [70, 108, 54], buritizal: [132, 156, 70], clareira: [156, 164, 92], serra: [150, 142, 126], terra: [36, 74, 38] };

const CSS = `
#map-mini{position:fixed;bottom:max(12px,env(safe-area-inset-bottom,0px));right:max(12px,env(safe-area-inset-right,0px));z-index:15;
  width:${MINI.px}px;height:${MINI.px}px;border:3px solid #1d1a12;border-radius:10px;box-shadow:0 0 0 2px rgba(217,192,138,.45);background:#2a2418;cursor:pointer}
@media (max-width:760px){#map-mini{width:104px;height:104px;bottom:max(84px,calc(env(safe-area-inset-bottom,0px) + 76px))}}
#map-big{position:fixed;inset:0;z-index:35;display:grid;place-items:center;background:rgba(11,17,12,.72)}
#map-big[hidden]{display:none!important}
#map-big figure{margin:0;padding:12px;background:#3a2a1c;border:3px solid #1d1a12;border-radius:10px;color:#f4ead2;font:600 13px "Trebuchet MS",system-ui,sans-serif;max-width:calc(100vw - 32px)}
#map-big canvas{display:block;width:min(${BIG.px}px,calc(100vw - 60px),calc(100vh - 140px));aspect-ratio:1;border-radius:6px}
#map-big figcaption{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:8px;color:#d9c08a}
#map-big figcaption span{line-height:1.7}
#map-big figcaption i{display:inline-block;width:10px;height:10px;border:1px solid #1d1a12;margin:0 4px 0 10px;vertical-align:-1px}
`;

export class GameMap {
  constructor(world) {
    this.world = world;
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);
    this.mini = this.makeCanvas(MINI);
    this.mini.id = 'map-mini';
    this.mini.title = 'Mapa (M)';
    this.mini.addEventListener('click', () => this.toggle());
    document.body.appendChild(this.mini);
    this.bigWrap = document.createElement('div');
    this.bigWrap.id = 'map-big';
    this.bigWrap.hidden = true;
    this.bigWrap.innerHTML = `<figure><div class="cv"></div><figcaption><span>Mapa · M fecha</span>
      <span><i style="background:#c9893b"></i>ponte<i style="background:#96764e"></i>rio barrento<i style="background:#346e7e"></i>rio azul<i style="background:#dec896"></i>praia<i style="background:#466c36"></i>várzea<i style="background:#264234"></i>igapó<i style="background:#244a26"></i>terra firme<i style="background:#849c46"></i>buritizal<i style="background:#968e7e"></i>serra<i style="background:#e3743b"></i>você</span></figcaption></figure>`;
    this.big = this.makeCanvas(BIG);
    this.bigWrap.querySelector('.cv').appendChild(this.big);
    this.bigWrap.addEventListener('click', (e) => { if (e.target === this.bigWrap) this.toggle(false); });
    document.body.appendChild(this.bigWrap);
    this.layers = { mini: null, big: null };
    this.obras = {}; // imagem do relevo sendo refeita
    this.timer = 0;
  }

  makeCanvas(cfg) {
    const c = document.createElement('canvas');
    c.width = cfg.px * 2;
    c.height = cfg.px * 2;
    return c;
  }

  toggle(v) {
    this.bigWrap.hidden = v === undefined ? !this.bigWrap.hidden : !v;
    if (!this.bigWrap.hidden) this.layers.big = this.obras.big = null; // refaz ao abrir
  }

  // relevo em ImageData: cor por altitude/bioma + sombreamento pela inclinação (luz do noroeste)
  // gerador: uma fileira por passo, para o minimapa não parar o jogo ao ser refeito
  *terrainImage(cfg, cx, cy) {
    const N = RIO.z, f = this.world.field, n = cfg.samples, step = cfg.step;
    const img = new ImageData(n, n);
    const x0 = cx - (n / 2) * step, y0 = cy - (n / 2) * step;
    const H = new Float32Array((n + 1) * (n + 1));
    for (let j = 0; j <= n; j++) { for (let i = 0; i <= n; i++) H[j * (n + 1) + i] = f.H(x0 + i * step, y0 + j * step); yield; }
    for (let j = 1; j <= n; j++) {
      yield;
      for (let i = 1; i <= n; i++) {
        const h = H[j * (n + 1) + i], x = x0 + i * step, y = y0 + j * step, hab = f.habitat(x, y);
        let c = COR[hab];
        // rio barrento ou azul, como na água de verdade
        if (hab === 'rio' || hab === 'igarape' || hab === 'lago') { const k = f.waterType(x, y); c = [150 - 98 * k, 118 - 8 * k, 78 + 48 * k]; }
        const agua = h < N - 1;
        if (agua && !(hab === 'rio' || hab === 'igarape' || hab === 'lago')) { const k = f.waterType(x, y); c = [128 - 72 * k, 116 - 6 * k, 72 + 40 * k]; } // mata alagada
        else if (!agua && h < 0) c = [176, 152, 104]; // praia e leito que a seca descobriu
        if (!agua) {
          const slope = h - H[(j - 1) * (n + 1) + (i - 1)];
          const k = 1 + Math.max(-0.35, Math.min(0.35, slope / (step * 0.6)));
          c = c.map((v) => v * k);
        }
        const o = ((j - 1) * n + (i - 1)) * 4;
        img.data[o] = c[0];
        img.data[o + 1] = c[1];
        img.data[o + 2] = c[2];
        img.data[o + 3] = 255;
      }
    }
    const layer = document.createElement('canvas');
    layer.width = n;
    layer.height = n;
    layer.getContext('2d').putImageData(img, 0, 0);
    return { layer, N, cx, cy, x0, y0, w: n * step };
  }

  draw(canvas, cfg, layerKey, player, budgetMs) {
    const L = this.layers[layerKey];
    const g = canvas.getContext('2d');
    const S = canvas.width;
    // relevo: refeito quando o jogador se afasta de 1/6 do mapa do centro da última imagem
    if (!L || Math.hypot(player.x - L.cx, player.y - L.cy) > L.w / 6 || Math.abs(L.N - RIO.z) > 3) {
      const o = (this.obras[layerKey] ||= this.terrainImage(cfg, player.x, player.y)), longe = !L || Math.hypot(player.x - L.cx, player.y - L.cy) > L.w / 3;
      const t0 = performance.now(); let p;
      do p = o.next(); while (!p.done && (longe || performance.now() - t0 < 1.5)); // sem imagem que sirva (abriu, saltou de lugar): inteira já
      if (p.done) { this.layers[layerKey] = p.value; this.obras[layerKey] = null; }
    }
    const lay = this.layers[layerKey];
    const sc = S / lay.w; // px por unidade do mundo
    // centro no jogador
    const ox = S / 2 - (player.x - lay.x0) * sc, oy = S / 2 - (player.y - lay.y0) * sc;
    g.fillStyle = '#2a2418';
    g.fillRect(0, 0, S, S);
    g.imageSmoothingEnabled = true;
    g.drawImage(lay.layer, ox, oy, lay.w * sc, lay.w * sc);
    // pontes (buscadas aos poucos na área do mapa)
    const half = (S / 2) / sc;
    const br = this.world.bridges;
    br.prefetch(player.x - half, player.y - half, player.x + half, player.y + half, budgetMs);
    const toMap = (x, y) => [S / 2 + (x - player.x) * sc, S / 2 + (y - player.y) * sc];
    for (const b of br.inRect(player.x - half, player.y - half, player.x + half, player.y + half)) {
      const [a, c] = b.ends.map(([x, y]) => toMap(x, y));
      const w = Math.max(5, S / 70);
      g.lineCap = 'round';
      g.strokeStyle = '#1d1a12';
      g.lineWidth = w + 4;
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(c[0], c[1]); g.stroke();
      g.strokeStyle = '#c9893b';
      g.lineWidth = w;
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(c[0], c[1]); g.stroke();
    }
    // limite do mapa: de fora para dentro, escuro e com um risco
    const [lx, ly] = toMap(-LIMITE, -LIMITE), ll = LIMITE * 2 * sc;
    if (lx > 0 || ly > 0 || lx + ll < S || ly + ll < S) {
      g.fillStyle = 'rgba(20,18,12,.6)'; g.beginPath(); g.rect(0, 0, S, S); g.rect(lx, ly, ll, ll); g.fill('evenodd');
      g.strokeStyle = '#d9c08a'; g.lineWidth = Math.max(2, S / 220); g.strokeRect(lx, ly, ll, ll);
    }
    // lugares que ele já viu (escalada.js): pedra alta, caverna e queda; o nome só no mapa grande e onde couber
    const postas = [], mr = Math.max(5, S / 62);
    for (const m of this.world.marcas || []) {
      const [x, y] = toMap(m.x, m.y); if (x < mr || y < mr || x > S - mr || y > S - mr) continue;
      g.beginPath(); if (m.tipo === 'pedra') { g.moveTo(x - mr, y + mr * 0.75); g.lineTo(x - mr * 0.5, y - mr * 0.8); g.lineTo(x + mr * 0.5, y - mr * 0.8); g.lineTo(x + mr, y + mr * 0.75); g.closePath(); } else if (m.tipo === 'gruta') { g.arc(x, y, mr * 0.85, Math.PI, 0); g.lineTo(x + mr * 0.85, y + mr * 0.7); g.lineTo(x - mr * 0.85, y + mr * 0.7); g.closePath(); } else g.arc(x, y, mr * 0.75, 0, 6.2832);
      g.fillStyle = { pedra: '#e9dfc4', gruta: '#4a3b2c', queda: '#8fd0e0' }[m.tipo]; g.fill(); g.lineWidth = Math.max(1.5, S / 300); g.strokeStyle = '#1d1a12'; g.stroke();
      if (cfg === BIG) {
        g.font = `600 ${Math.round(S / 42)}px "Trebuchet MS",system-ui,sans-serif`; g.textBaseline = 'middle'; const w = g.measureText(m.nome).width, h = S / 34;
        const lugar = [[x + mr * 1.4, y], [x - mr * 1.4 - w, y], [x - w / 2, y - mr - h * 0.6], [x - w / 2, y + mr + h * 0.6]].find(([a, b]) => a > 2 && a + w < S - 2 && Math.hypot(a + w / 2 - S / 2, (b - S / 2) * 3) > w / 2 + S / 32 && !postas.some((q) => a < q[0] + q[2] && a + w > q[0] && Math.abs(b - q[1]) < h));
        if (lugar) { postas.push([lugar[0], lugar[1], w]); g.lineWidth = 3.5; g.strokeText(m.nome, ...lugar); g.fillStyle = '#f4ead2'; g.fillText(m.nome, ...lugar); }
      }
    }
    if (this.perdido > 0) this.perde(g, S, cfg); // o Curupira embaralhou o caminho
    // jogador: seta na direção em que olha
    const ang = Math.atan2(Math.sin(player.angle), Math.cos(player.angle));
    const r = Math.max(7, S / 32);
    if (this.perdido > 0.5) return;
    g.save();
    g.translate(S / 2, S / 2);
    g.rotate(ang);
    g.beginPath();
    g.moveTo(r, 0); g.lineTo(-r * 0.7, r * 0.6); g.lineTo(-r * 0.35, 0); g.lineTo(-r * 0.7, -r * 0.6); g.closePath();
    g.fillStyle = '#e3743b'; g.fill();
    g.lineWidth = 2.5; g.strokeStyle = '#1d1a12'; g.stroke();
    g.restore();
  }

  /** Perdido na mata: a névoa cobre o papel e a seta some. */
  perde(g, S, cfg) {
    const k = Math.min(1, this.perdido), t = performance.now() / 1000; g.fillStyle = `rgba(150,160,146,${0.72 * k})`; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 16; i++) { const x = S * (0.5 + 0.62 * Math.sin(i * 2.4 + t * 0.11)), y = S * (0.5 + 0.62 * Math.cos(i * 1.7 - t * 0.09)), r = S * (0.18 + 0.1 * Math.sin(i * 5.1)), q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(206,214,200,${0.5 * k})`); q.addColorStop(1, 'rgba(206,214,200,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    g.fillStyle = `rgba(38,34,24,${0.85 * k})`; g.font = `600 ${Math.round(S * (cfg === BIG ? 0.05 : 0.11))}px "Trebuchet MS",system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(cfg === BIG ? 'O caminho se embaralhou' : 'perdido', S / 2, S / 2); g.textAlign = 'left';
  }

  update(dt, player) {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = this.obras.mini ? 0.05 : 0.25;
    this.draw(this.mini, MINI, 'mini', player, 2);
    if (!this.bigWrap.hidden) this.draw(this.big, BIG, 'big', player, 6);
  }
}
