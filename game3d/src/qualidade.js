// Segura 60 FPS sozinho: mede o tempo dos quadros e ajusta a resolução interna e, se precisar,
// a distância do detalhe máximo. Sobe de volta quando há folga; se a subida derrubar o FPS,
// demora cada vez mais para tentar de novo (não fica oscilando).
// Só baixa a resolução quando é a placa que segura o quadro. Medido: com o código em 13 ms e a placa em 9, baixar
// até 921 x 518 borrava tudo e não rendia nada. O tempo da placa vem da consulta do WebGL (inicio/fim em volta
// do desenho); onde ela não existe, a descida que não rende é desfeita.
// A conta é em pixels da tela, não em fração da janela: k é a parte da resolução cheia. Até 1920 x 1080 a imagem começa
// cheia; antes de borrar, sai o detalhe de longe e depois os reflexos caros. Janela pequena nunca borra: ali baixar a
// resolução quase não alivia a placa e era o que fazia o jogo parecer 480p dentro do aplicativo.
const NIVEIS = [
  { k: 0.72, detalhe: 0.65 }, { k: 0.85, detalhe: 0.65 }, { k: 1, detalhe: 0.65 }, { k: 1, detalhe: 0.8 },
  { k: 1, detalhe: 1 }, { k: 1.2, detalhe: 1 }, { k: 1.4, detalhe: 1 },
];
const CHEIA = 2.08e6, TETO = 3.7e6, PISO = 1.3e6; // pixels: 1920 x 1080, o máximo que se desenha, e abaixo de quanto não se baixa
/** Pixels desenhados por ponto da janela (largura x altura em pontos, escala da tela) em cada nível. */
export function proporcao(n, larg, alt, escala, piso = PISO) {
  const area = Math.max(1, larg * alt), r = (px) => Math.sqrt(px / area), cheia = Math.min(escala, r(CHEIA)), { k } = NIVEIS[n];
  if (k >= 1) return Math.min(cheia * k, Math.max(cheia, r(TETO)));
  return Math.max(cheia * k, Math.min(cheia, r(piso)));
}
export const MODOS = ['automática', 'nítida', 'leve'];

export class Qualidade {
  constructor(renderer, alvo = 60) {
    this.renderer = renderer;
    this.alvo = alvo;
    this.auto = true;
    this.max = NIVEIS.length - 1;
    this.n = 4; this.modo = 0;
    this.t = 0; this.q = 0; this.bom = 0; this.espera = 5; this.subiu = 0;
    this.gl = renderer.getContext();
    this.rel = this.gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.fila = []; this.placa = []; this.aoMedir = null;
    const d = this.gl.getExtension('WEBGL_debug_renderer_info');
    // "ANGLE (NVIDIA, NVIDIA GeForce RTX 4050 Laptop GPU (0x...) Direct3D11 ...)" -> só o nome da placa
    this.nome = String(d ? this.gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : '').replace(/^ANGLE \([^,]*, */, '').replace(/ *(\(0x|Direct3D|OpenGL|Vulkan|vs_).*$/, '').trim();
    this.integrada = /Intel(?!.*Arc.*[AB]\d{3})|Radeon(?!.*\bRX\b)(?!.*\bPro\b).*(Graphics|\b\d{3}M\b)/i.test(this.nome);
    this.aplica();
  }

  /** Automática segura 60 FPS; nítida fica na resolução cheia custe o que custar; leve troca nitidez por folga. */
  escolhe(modo) {
    this.modo = modo; this.auto = modo === 0;
    this.n = modo === 1 ? 5 : modo === 2 ? 0 : 4;
    this.prova = null; this.bom = 0; this.aplica();
  }

  inicio() {
    this.aberta = this.rel && this.fila.length < 8 ? this.gl.createQuery() : null;
    if (this.aberta) this.gl.beginQuery(this.rel.TIME_ELAPSED_EXT, this.aberta);
  }

  fim() {
    const gl = this.gl;
    if (this.aberta) { gl.endQuery(this.rel.TIME_ELAPSED_EXT); this.fila.push(this.aberta); this.aberta = null; }
    while (this.fila.length && gl.getQueryParameter(this.fila[0], gl.QUERY_RESULT_AVAILABLE)) {
      const q = this.fila.shift(), v = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
      if (!gl.getParameter(this.rel.GPU_DISJOINT_EXT) && v > 0) { this.placa.push(v); this.aoMedir?.(v); }
      gl.deleteQuery(q);
    }
  }

  get detalhe() { return NIVEIS[this.n].detalhe; }

  aplica() { this.razao = this.razaoDe(this.n); this.renderer.setPixelRatio(this.razao); }

  razaoDe(n) { const c = this.renderer.domElement.parentElement; return proporcao(n, c?.clientWidth || innerWidth, c?.clientHeight || innerHeight, Math.min(window.devicePixelRatio || 1, 2), this.modo === 2 ? 5.5e5 : PISO); }

  mede(ms) {
    if (!this.auto || ms <= 0 || ms > 250 || document.hidden) return; // aba parada ou engasgo isolado
    this.t += ms; this.q++;
    if (this.t < 1000) return;
    const fps = (this.q * 1000) / this.t, quadro = 1000 / this.alvo, L = this.placa.sort((a, b) => a - b), placa = L.length > 5 ? L[L.length >> 1] : 0;
    this.placa = [];
    this.t = this.q = 0;
    this.subiu -= 1;
    // sem o relógio da placa: a última descida rendeu? Se não, volta e só tenta de novo bem depois
    if (this.prova && --this.prova.falta <= 0) {
      const { fps: antes, n } = this.prova; this.prova = null;
      if (fps < antes * 1.05) { this.n = n; this.travada = 90; this.aplica(); return; }
    }
    this.travada = Math.max(0, (this.travada || 0) - 1);
    const daPlaca = placa ? placa > quadro * 0.8 : !this.travada;
    const cabe = placa && this.n < this.max && placa * (this.razaoDe(this.n + 1) / this.razao) ** 2 < quadro * 0.75;
    if (fps < this.alvo * 0.93 && daPlaca) {
      this.bom = 0;
      if (this.n > 0) {
        if (this.subiu > 0) this.espera = Math.min(60, this.espera * 2); // a última subida não coube
        if (!placa && !this.prova) this.prova = { fps, n: this.n, falta: 3 };
        this.n--;
        this.aplica();
      }
    } else if ((cabe || fps > this.alvo * 0.975) && this.n < this.max && ++this.bom >= this.espera) {
      this.bom = 0; this.subiu = 4; this.n++;
      this.aplica();
    }
  }
}
