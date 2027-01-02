// O que cada tecla, botão do mouse ou do controle faz. É o único lugar do jogo que conhece teclas:
// o resto pergunta pela ação (segura('corre'), aperta('pula')) ou pela direção (eixo()).

/** ação: { teclas (código físico ou Mouse0/Mouse2), botoes (numeração padrão do Gamepad) } */
export const LIGACOES = {
  frente: { teclas: ['KeyW', 'ArrowUp'], botoes: [] },
  tras: { teclas: ['KeyS', 'ArrowDown'], botoes: [] },
  esquerda: { teclas: ['KeyA', 'ArrowLeft'], botoes: [] },
  direita: { teclas: ['KeyD', 'ArrowRight'], botoes: [] },
  corre: { teclas: ['ShiftLeft', 'ShiftRight'], botoes: [10] }, // apertar o direcional esquerdo
  pula: { teclas: ['Space'], botoes: [0] }, // A
  interage: { teclas: ['KeyE'], botoes: [2] }, // X
  consome: { teclas: ['KeyQ'], botoes: [14] }, // direcional digital para a esquerda
  descansa: { teclas: ['KeyR'], botoes: [11] }, // apertar o direcional direito
  fabrica: { teclas: ['KeyC'], botoes: [3] }, // Y
  golpe: { teclas: ['Mouse0'], botoes: [7] }, // gatilho direito
  arremessa: { teclas: ['KeyF', 'Mouse2'], botoes: [6] }, // gatilho esquerdo
  mochila: { teclas: ['Tab', 'KeyI'], botoes: [9] }, // start
  construir: { teclas: ['KeyB'], botoes: [12] },
  gira: { teclas: ['KeyR'], botoes: [15] },
  desmonta: { teclas: ['KeyX'], botoes: [13] },
  mapa: { teclas: ['KeyM'], botoes: [8] },
  imagem: { teclas: ['KeyG'], botoes: [] },
  itemAntes: { teclas: [], botoes: [4] },
  itemDepois: { teclas: [], botoes: [5] },
  volta: { teclas: [], botoes: [1] }, // B: fecha a tela, sai do modo de construir
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => ['item' + n, { teclas: ['Digit' + n, 'Numpad' + n], botoes: [] }])),
};

/** Como cada tecla dos avisos se chama no controle. */
const NO_CONTROLE = { E: 'X', Q: '◀', R: 'R3', C: 'Y', B: '▲', X: '▼', F: 'LT', M: 'Select', Tab: 'Start', Shift: 'L3', Espaço: 'A', Clique: 'RT', clique: 'RT', 'botão direito': 'LT', Esc: 'B' };
/** Quem está jogando com o controle lê os botões dele; quem volta ao teclado, as teclas. */
export const MAOS = { controle: false, tecla: (t) => (MAOS.controle && NO_CONTROLE[t]) || t };

const MORTA = 0.18; // folga do direcional: parado, ele nunca marca zero exato

/** Direcional com folga redonda: some o tremor do centro, e a intensidade vai de 0 a 1 em qualquer direção. */
export function direcional(x, y) {
  const l = Math.hypot(x, y);
  if (!(l > MORTA)) return [0, 0];
  const k = Math.min(1, (l - MORTA) / (0.96 - MORTA)) / l;
  return [x * k, y * k];
}

/** Nunca passa de 1: W com D anda tão depressa quanto W. Abaixo de 1 fica como está (direcional pela metade). */
export function ateUm(x, y) { const l = Math.hypot(x, y); return l > 1 ? [x / l, y / l] : [x, y]; }

export class Controles {
  /** entrada: teclado e mouse crus (engine/input.js); mouse2: se o botão direito vale como ação agora */
  constructor(entrada, { mouse2 = () => true, ligacoes = LIGACOES } = {}) {
    this.e = entrada; this.mouse2 = mouse2; this.lig = ligacoes;
    this.botoes = new Set(); this.novos = new Set(); this.anda = [0, 0]; this.olha = [0, 0]; this.corrida = false;
    if (typeof window !== 'undefined') for (const q of ['keydown', 'pointerdown']) window.addEventListener?.(q, (e) => { if (e.isTrusted !== false) MAOS.controle = false; }, true);
    this.calado = null; // conjunto das únicas ações que valem agora (tela aberta); null = todas
  }

  /** Uma vez por quadro, antes de tudo: lê o controle, se houver. */
  le() {
    let pad = null;
    try { pad = [...(navigator.getGamepads?.() || [])].find((g) => g && g.connected && g.mapping === 'standard') || null; } catch { /* a página que hospeda o jogo pode proibir o controle */ }
    const antes = this.botoes;
    this.botoes = new Set(); this.novos.clear();
    this.anda = pad ? direcional(pad.axes[0], pad.axes[1]) : [0, 0];
    this.olha = pad ? direcional(pad.axes[2], pad.axes[3]) : [0, 0];
    if (pad) pad.buttons.forEach((b, i) => { if (b.value > 0.5 || b.pressed) { this.botoes.add(i); if (!antes.has(i)) this.novos.add(i); } });
    // no controle a corrida fica ligada até soltar o direcional, sem precisar segurá-lo apertado
    if (this.lig.corre.botoes.some((b) => this.novos.has(b))) this.corrida = !this.corrida;
    if (!this.anda[0] && !this.anda[1]) this.corrida = false;
    if (this.novos.size || this.anda[0] || this.anda[1] || this.olha[0] || this.olha[1]) MAOS.controle = true;
  }

  segura(acao) {
    if (this.calado && !this.calado.has(acao)) return false;
    const l = this.lig[acao];
    return this.e.down(...l.teclas) || (acao === 'corre' ? this.corrida : l.botoes.some((b) => this.botoes.has(b)));
  }

  aperta(acao) {
    if (this.calado && !this.calado.has(acao)) return false;
    const l = this.lig[acao];
    return this.e.hit(...l.teclas) || (l.teclas.includes('Mouse0') && this.e.clicked) || (l.teclas.includes('Mouse2') && this.e.clicked2 && this.mouse2()) || l.botoes.some((b) => this.novos.has(b));
  }

  /** [direita, trás], de comprimento até 1 */
  eixo() {
    const s = (a) => (this.segura(a) ? 1 : 0);
    if (this.calado) return [0, 0];
    return ateUm(s('direita') - s('esquerda') + this.anda[0], s('tras') - s('frente') + this.anda[1]);
  }
}
