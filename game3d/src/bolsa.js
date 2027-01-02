import { MAOS } from './controles.js';
import { ITENS, OBRAS, RECEITAS, mochila } from './itens.js';
import { iconeNaTela } from './icones.js';

// A tela da mochila (Tab), da fabricação (C) e da construção (B), e os avisos do canto ("+2 Hematita").
// É página comum por cima do jogo: nada dela passa pela placa de vídeo.
const CSS = `
.bolsa{position:fixed;inset:0;z-index:20;display:none;align-items:center;justify-content:center;background:radial-gradient(ellipse at center,rgba(6,8,6,.35),rgba(4,6,4,.72));font:14px/1.45 "Segoe UI",system-ui,sans-serif;color:#dcd9cb;user-select:none}
.bolsa.aberta{display:flex}
.bolsa .quadro{width:min(940px,94vw);max-height:88vh;display:flex;flex-direction:column;background:rgba(17,20,16,.93);border:1px solid rgba(214,205,170,.14);box-shadow:0 24px 70px rgba(0,0,0,.55)}
.bolsa nav{display:flex;border-bottom:1px solid rgba(214,205,170,.12)}
.bolsa nav button{all:unset;cursor:pointer;padding:14px 22px 12px;color:#99988a;border-bottom:2px solid transparent;font-weight:600}
.bolsa nav button:hover{color:#dcd9cb}
.bolsa nav button.eu{color:#efe9d2;border-color:#c9b27a}
.bolsa nav button:focus-visible,.bolsa .casa:focus-visible,.bolsa .faz:focus-visible{outline:2px solid #c9b27a;outline-offset:-2px}
.bolsa nav kbd{font:600 11px "Segoe UI",sans-serif;color:#7d7c70;margin-left:8px}
.bolsa nav .fecha{margin-left:auto;font-weight:400}
.bolsa .corpo{display:grid;grid-template-columns:1fr 268px;min-height:392px;overflow:hidden}
.bolsa .lado{padding:20px;border-left:1px solid rgba(214,205,170,.1);background:rgba(0,0,0,.16);display:flex;flex-direction:column;gap:10px;overflow:auto}
.bolsa .lado h3{margin:0;font-size:18px;font-weight:600;color:#efe9d2}
.bolsa .lado p{margin:0;color:#a9a797}
.bolsa .meio{padding:18px 20px 22px;overflow:auto}
.bolsa h4{margin:0 0 8px;font-size:13px;font-weight:600;color:#99988a}
.bolsa h4:not(:first-child){margin-top:18px}
.bolsa .grade{display:grid;grid-template-columns:repeat(auto-fill,minmax(68px,1fr));gap:5px;max-width:600px}
.bolsa .casa{position:relative;aspect-ratio:1;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.05);display:flex;align-items:center;justify-content:center;cursor:pointer}
.bolsa .casa:hover{background:rgba(255,255,255,.075)}
.bolsa .foco{outline:2px solid #f2e3b0;outline-offset:1px}
.bolsa .casa.eu{border-color:#c9b27a;background:rgba(201,178,122,.12)}
.bolsa .casa.alvo{background:rgba(201,178,122,.24)}
.bolsa .casa b{position:absolute;right:5px;bottom:2px;font-size:12px;font-weight:600;color:#efe9d2;text-shadow:0 1px 3px #000}
.bolsa .casa canvas{pointer-events:none}
.bolsa .linha{display:grid;grid-template-columns:repeat(auto-fill,minmax(172px,1fr));gap:5px}
.bolsa .peca{display:flex;align-items:center;gap:10px;padding:7px 10px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.05);cursor:pointer}
.bolsa .peca:hover{background:rgba(255,255,255,.075)}
.bolsa .peca.eu{border-color:#c9b27a;background:rgba(201,178,122,.12)}
.bolsa .peca.nao{color:#838276}.bolsa .peca.nao canvas{opacity:.45}
.bolsa ul{list-style:none;margin:4px 0;padding:0}
.bolsa li{display:flex;align-items:center;gap:8px;padding:2px 0}
.bolsa li span{margin-left:auto;font-variant-numeric:tabular-nums}
.bolsa li.falta span{color:#e08a62}
.bolsa .faz{all:unset;cursor:pointer;position:relative;overflow:hidden;text-align:center;padding:10px;background:#5d6a3d;color:#f3efdd;font-weight:600}
.bolsa .faz:hover{background:#6c7a48}
.bolsa .faz.fraco{background:rgba(255,255,255,.07);color:#cfcdbf}.bolsa .faz.fraco:hover{background:rgba(255,255,255,.13)}
.bolsa .faz[disabled]{background:rgba(255,255,255,.05);color:#838276;cursor:default}
.bolsa .faz i{position:absolute;left:0;top:0;bottom:0;width:0;background:rgba(255,255,255,.18)}
.bolsa .fim{margin-top:auto;display:flex;flex-direction:column;gap:6px}
@media(max-width:720px){.bolsa .corpo{grid-template-columns:1fr;overflow:auto}.bolsa .lado{border-left:0;border-top:1px solid rgba(214,205,170,.1)}}
.avisos{position:fixed;right:20px;top:38%;z-index:6;display:flex;flex-direction:column;align-items:flex-end;gap:5px;pointer-events:none;font:600 14px "Segoe UI",system-ui,sans-serif;color:#efe9d2}
.avisos div{display:flex;align-items:center;gap:8px;padding:4px 12px 4px 6px;background:rgba(14,17,13,.66);text-shadow:0 1px 2px #000}
.avisos .texto{padding-left:12px}.avisos .ruim{color:#f0b08c}
.obra-dica{position:fixed;left:50%;top:64px;transform:translateX(-50%);z-index:6;display:none;pointer-events:none;text-align:center;font:14px "Segoe UI",system-ui,sans-serif;color:#dcd9cb;background:rgba(14,17,13,.7);padding:9px 18px}
.obra-dica b{color:#efe9d2;font-size:16px}.obra-dica em{font-style:normal;color:#f0b08c}
.obra-dica .barra{height:3px;background:#c9b27a;width:0;margin-top:6px}`;

const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
const ONDE = { maos: 'Com as mãos', bancada: 'Na bancada', fogueira: 'Na fogueira' };

export class Bolsa {
  /** perto(tipo): há bancada/fogueira por perto? · constroi(id): entra no modo de construir · larga(id, n) */
  constructor({ perto, constroi, larga, som, aoAbrir, aoFechar }) {
    Object.assign(this, { perto, constroi, larga, som, aoAbrir, aoFechar });
    this.aberta = false; this.aba = 'mochila'; this.bau = null; this.casa = null; this.receita = null; this.obra = 'fundacao'; this.fazendo = null;
    document.head.append(el('style', '', CSS));
    this.raiz = el('div', 'bolsa'); this.raiz.setAttribute('role', 'dialog'); this.raiz.setAttribute('aria-label', 'Mochila');
    const q = el('div', 'quadro'), nav = el('nav');
    this.abas = {};
    for (const [id, nome, tecla] of [['mochila', 'Mochila', 'Tab'], ['fabrica', 'Fabricar', 'C'], ['constroi', 'Construir', 'B']]) {
      const b = (this.abas[id] = el('button', '', nome)); b.append(el('kbd', '', tecla)); b.onclick = () => { this.aba = id; this.bau = null; this.desenha(); }; nav.append(b);
    }
    const x = el('button', 'fecha', 'Fechar'); x.append(el('kbd', '', 'Esc')); x.onclick = () => this.fecha(); nav.append(x);
    this.meio = el('div', 'meio'); this.lado = el('div', 'lado'); const c = el('div', 'corpo'); c.append(this.meio, this.lado); q.append(nav, c); this.raiz.append(q);
    this.raiz.addEventListener('pointerdown', (e) => { if (e.target === this.raiz) this.fecha(); });
    this.avisos = el('div', 'avisos'); this.dica = el('div', 'obra-dica');
    document.body.append(this.raiz, this.avisos, this.dica);
    addEventListener('keydown', (e) => { if (e.code === 'Tab') e.preventDefault(); if (e.code === 'Escape' && this.aberta) this.fecha(); });
    this.novos = new Map(); this.mudo = true;
    mochila.ouve((id, n) => { if (n > 0 && !this.mudo) this.chegou(id, n); if (this.aberta) this.suja = true; });
  }

  // ---------- avisos ----------
  chegou(id, n) {
    let a = this.novos.get(id);
    if (!a) {
      a = { n: 0, e: el('div') }; a.t = el('span'); a.e.append(iconeNaTela(id, 28), a.t); this.novos.set(id, a); this.avisos.append(a.e);
      a.e.animate([{ opacity: 0, transform: 'translateX(14px)' }, { opacity: 1, transform: 'none' }], { duration: 160, easing: 'ease-out' });
    }
    a.n += n; a.t.textContent = `+${a.n} ${ITENS[id].nome}`;
    clearTimeout(a.fim); a.fim = setTimeout(() => { this.novos.delete(id); this.apaga(a.e); }, 2600);
  }
  diz(texto, ruim) {
    if (this.ultimo && this.ultimo.textContent === texto && this.ultimo.isConnected) return;
    const e = (this.ultimo = el('div', 'texto' + (ruim ? ' ruim' : ''), texto)); this.avisos.append(e); setTimeout(() => this.apaga(e), 2600);
  }
  apaga(e) { e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: 'forwards' }).onfinish = () => e.remove(); }

  /** Faixa do alto no modo de construir. */
  modo(id, motivo, desmonta) {
    const k = `${MAOS.controle}|${id}|${motivo}|${id && Object.keys(OBRAS[id].pede).map((i) => mochila.conta(i))}|${desmonta === null}`;
    if (k !== this.kModo) {
      this.kModo = k; const d = this.dica; d.replaceChildren(); d.style.display = id || desmonta !== null ? 'block' : 'none';
      if (id) {
        const O = OBRAS[id]; d.append(el('b', '', O.nome), document.createTextNode('  '));
        for (const [i, n] of Object.entries(O.pede)) d.append(el(mochila.conta(i) < n ? 'em' : 'span', '', `  ${ITENS[i].nome} ${mochila.conta(i)}/${n}`));
        d.append(el('div', '', motivo || (MAOS.controle ? 'RT coloca · ▶ gira · ▼ segurado desmonta · ▲ troca · B sai' : 'Clique coloca · R ou roda gira · X segurado desmonta · B troca · botão direito sai')));
      } else if (desmonta !== null) d.append(el('div', '', 'Desmontando…'));
      this.barra = el('div', 'barra'); d.append(this.barra);
    }
    if (this.barra) this.barra.style.width = `${(desmonta || 0) * 100}%`;
  }

  // ---------- abrir e fechar ----------
  abre(aba, bau = null) {
    if (this.aberta && this.aba === aba && !bau) { this.fecha(); return; }
    const era = this.aberta;
    this.aba = aba; this.bau = bau; this.casa = this.foco = null; this.aberta = true; this.raiz.classList.add('aberta');
    if (aba === 'fabrica' && !this.receita) this.receita = RECEITAS[0];
    this.desenha(); if (!era) this.aoAbrir();
  }
  fecha() {
    if (!this.aberta) return;
    this.aberta = false; this.bau = null; this.fazendo = null; this.raiz.classList.remove('aberta'); document.activeElement?.blur?.(); this.aoFechar();
  }

  desenha() {
    this.suja = false;
    for (const [id, b] of Object.entries(this.abas)) { b.classList.toggle('eu', id === this.aba); b.lastChild.textContent = MAOS.tecla({ mochila: 'Tab', fabrica: 'C', constroi: 'B' }[id]); }
    const rola = this.meio.scrollTop;
    this.meio.replaceChildren(); this.lado.replaceChildren(); this.botao = null;
    this[{ mochila: 'desenhaMochila', fabrica: 'desenhaFabrica', constroi: 'desenhaConstroi' }[this.aba]]();
    this.meio.scrollTop = rola; this.marca();
  }

  grade(m, dona) {
    const g = el('div', 'grade');
    m.casas.forEach((c, i) => {
      const e = el('div', 'casa'); e.tabIndex = c ? 0 : -1;
      const eu = this.casa && this.casa.m === m && this.casa.i === i; e.classList.toggle('eu', !!eu);
      if (c) {
        e.append(iconeNaTela(c.id, 50)); if (c.n > 1) e.append(el('b', '', c.n)); e.title = ITENS[c.id].nome; e.setAttribute('aria-label', `${ITENS[c.id].nome}, ${c.n}`);
        e.draggable = true; e.ondragstart = (ev) => { this.arrasta = { m, i }; ev.dataTransfer.setData('text/plain', c.id); ev.dataTransfer.setDragImage(e.firstChild, 25, 25); };
      }
      e.ondragend = () => { this.arrasta = null; };
      const usa = (ev) => {
        if (c && this.bau && ev.shiftKey) { this.passa(m, i, dona ? this.bau.mochila : mochila); return; }
        this.casa = c ? { m, i } : null; this.desenha();
      };
      e.onclick = usa; e.onkeydown = (ev) => { if (ev.key === 'Enter') usa(ev); };
      e.ondblclick = () => { if (c && this.bau) this.passa(m, i, dona ? this.bau.mochila : mochila); };
      e.ondragover = (ev) => { ev.preventDefault(); e.classList.add('alvo'); }; e.ondragleave = () => e.classList.remove('alvo');
      e.ondrop = (ev) => { ev.preventDefault(); const a = this.arrasta; if (!a) return; this.arrasta = null; this.casa = null; this.calado(() => a.m.move(a.i, i, m)); this.desenha(); };
      g.append(e);
    });
    return g;
  }
  calado(f) { const m = this.mudo; this.mudo = true; f(); this.mudo = m; }
  passa(de, i, para) {
    const c = de.casas[i]; if (!c) return;
    const { id, n } = c;
    this.calado(() => { const sobra = para.poe(id, n); de.casas[i] = sobra ? { id, n: sobra } : null; de.avisa(id, 0); if (sobra) this.diz('Não coube tudo', true); });
    this.casa = null; this.som('madeira', 0.1, 1.7); this.desenha();
  }

  desenhaMochila() {
    if (this.bau) this.meio.append(el('h4', '', 'Baú'), this.grade(this.bau.mochila, false), el('h4', '', 'Mochila'));
    this.meio.append(this.grade(mochila, true));
    const L = this.lado, s = this.casa, c = s && s.m.casas[s.i];
    if (!c) { L.append(el('p', '', mochila.casas.some(Boolean) ? 'Escolha um item. Arraste para mudar de lugar.' : 'A mochila está vazia. Pegue galhos, pedras e folhas com E.')); if (this.bau) L.append(el('p', '', 'Clique duas vezes para passar de um lado para o outro.')); return; }
    const I = ITENS[c.id];
    L.append(iconeNaTela(c.id, 96), el('h3', '', I.nome), el('p', '', I.sobre));
    const fim = el('div', 'fim'), b = (t, f, fraco) => { const e = el('button', 'faz' + (fraco ? ' fraco' : ''), t); e.onclick = f; fim.append(e); };
    if (['comida', 'remedio', 'utensilio'].includes(I.tipo) && s.m === mochila && mochila.aoUsar) b(I.tipo === 'comida' ? 'Comer' : 'Usar', () => { if (mochila.aoUsar(c.id) === true) mochila.tira(c.id, 1); this.desenha(); });
    if (this.bau) b(s.m === mochila ? 'Guardar no baú' : 'Pegar', () => this.passa(s.m, s.i, s.m === mochila ? this.bau.mochila : mochila));
    if (s.m === mochila) {
      const solta = (n) => { const { id } = c; if (n >= c.n) { mochila.casas[s.i] = null; mochila.avisa(id, -c.n); this.casa = null; } else { c.n -= n; mochila.avisa(id, -n); } this.larga(id, n); this.desenha(); };
      if (c.n > 1) b('Largar um', () => solta(1), true);
      b(c.n > 1 ? `Largar ${c.n}` : 'Largar', () => solta(c.n), true);
    }
    L.append(fim);
  }

  custo(pede) {
    const u = el('ul');
    for (const [id, n] of Object.entries(pede)) { const tem = mochila.conta(id), l = el('li', tem < n ? 'falta' : ''); l.append(iconeNaTela(id, 26), document.createTextNode(ITENS[id].nome), el('span', '', `${tem} / ${n}`)); u.append(l); }
    return u;
  }

  desenhaFabrica() {
    for (const onde of ['maos', 'bancada', 'fogueira']) {
      const pode = onde === 'maos' || this.perto(onde), l = el('div', 'linha');
      this.meio.append(el('h4', '', ONDE[onde] + (pode ? '' : ' (chegue perto de uma)')), l);
      for (const r of RECEITAS.filter((q) => q.onde === onde)) {
        const e = el('div', 'peca' + (r === this.receita ? ' eu' : '') + (pode && mochila.tem(r.pede) ? '' : ' nao')); e.append(iconeNaTela(r.faz, 38), el('span', '', ITENS[r.faz].nome + (r.qtd > 1 ? ` × ${r.qtd}` : '')));
        e.onclick = () => { this.receita = r; this.fazendo = null; this.desenha(); }; l.append(e);
      }
    }
    const r = this.receita, pode = r.onde === 'maos' || this.perto(r.onde), tem = mochila.tem(r.pede), fim = el('div', 'fim');
    this.lado.append(iconeNaTela(r.faz, 96), el('h3', '', ITENS[r.faz].nome + (r.qtd > 1 ? ` × ${r.qtd}` : '')), el('p', '', ITENS[r.faz].sobre), this.custo(r.pede), fim);
    const b = (this.botao = el('button', 'faz', !pode ? `Precisa de uma ${r.onde}` : tem ? 'Fabricar' : 'Falta material')); b.append(el('i'));
    b.disabled = !pode || !tem; b.onclick = () => { if (!this.fazendo) this.fazendo = { r, t: 0 }; }; fim.append(b);
  }

  desenhaConstroi() {
    for (const [nome, f] of [['Casa', (o) => !o.movel], ['Defesa', (o) => o.linha], ['Móveis e fogo', (o) => o.movel && !o.linha]]) {
      const l = el('div', 'linha'); this.meio.append(el('h4', '', nome), l);
      for (const o of Object.values(OBRAS).filter(f)) {
        const e = el('div', 'peca' + (o.id === this.obra ? ' eu' : '') + (mochila.tem(o.pede) ? '' : ' nao')); e.append(iconeNaTela(o.id, 38), el('span', '', o.nome));
        e.onclick = () => { this.obra = o.id; this.desenha(); }; e.ondblclick = () => this.vai(o.id); l.append(e);
      }
    }
    const o = OBRAS[this.obra], fim = el('div', 'fim'), b = el('button', 'faz', 'Escolher o lugar');
    b.onclick = () => this.vai(o.id); fim.append(b); this.lado.append(iconeNaTela(o.id, 96), el('h3', '', o.nome), el('p', '', o.sobre), this.custo(o.pede), fim);
  }
  vai(id) { this.fecha(); this.constroi(id); }

  // ---------- com o controle ----------
  get focaveis() { return [...this.meio.querySelectorAll('.casa, .peca')].map((e) => ['meio', e]).concat([...this.lado.querySelectorAll('button')].map((e) => ['lado', e])); }
  get focado() { const f = this.foco, L = this.focaveis.filter(([q]) => q === (f?.onde || 'meio')); return L[Math.min(f?.i || 0, L.length - 1)]?.[1] || this.focaveis[0]?.[1]; }
  /** A tela se refaz a cada escolha: o lugar marcado é guardado por posição, não pelo elemento. */
  marca() { if (!MAOS.controle) return; const e = this.focado; for (const q of this.raiz.querySelectorAll('.foco')) q.classList.remove('foco'); if (e) { e.classList.add('foco'); e.scrollIntoView?.({ block: 'nearest' }); } }
  vaiPara(e) { for (const onde of ['meio', 'lado']) { const i = this.focaveis.filter(([q]) => q === onde).findIndex(([, q]) => q === e); if (i >= 0) this.foco = { onde, i }; } this.marca(); }
  /** Direcional move a marca, A escolhe, B volta, LB e RB trocam de aba, X passa de um lado do baú para o outro. */
  comControle(c, dt) {
    if (!this.aberta || !MAOS.controle) { this.repete = 0; return; }
    const N = c.novos, B = c.botoes, D = Math.hypot(...c.anda) > 0.45 ? c.anda : [(B.has(15) ? 1 : 0) - (B.has(14) ? 1 : 0), (B.has(13) ? 1 : 0) - (B.has(12) ? 1 : 0)];
    if (!this.raiz.querySelector('.foco')) this.marca();
    if (!D[0] && !D[1]) this.repete = 0;
    else if ((this.repete -= dt) <= 0) {
      this.repete = this.andou ? 0.13 : 0.32; const e = this.focado, a = e?.getBoundingClientRect(); let m = null, nota = 1e9;
      const h = Math.abs(D[0]) > Math.abs(D[1]), s = Math.sign(h ? D[0] : D[1]);
      if (a) for (const [, q] of this.focaveis) { if (q === e) continue; const b = q.getBoundingClientRect(), dx = b.x + b.width / 2 - a.x - a.width / 2, dy = b.y + b.height / 2 - a.y - a.height / 2, f = (h ? dx : dy) * s, l = Math.abs(h ? dy : dx); if (f > 6 && f + l * 2.2 < nota) { nota = f + l * 2.2; m = q; } }
      if (m) this.vaiPara(m);
      this.andou = true;
    }
    if (!D[0] && !D[1]) this.andou = false;
    const aba = (N.has(5) ? 1 : 0) - (N.has(4) ? 1 : 0), escolheu = N.delete(0), voltou = N.delete(1); // gastos aqui: o A que fecha a tela não pode virar pulo
    if (aba) { const A = Object.keys(this.abas); this.aba = A[(A.indexOf(this.aba) + aba + A.length) % A.length]; this.bau = null; this.foco = null; this.desenha(); } else if (voltou) { if (this.foco?.onde === 'lado') { this.foco = this.volta; this.marca(); } else this.fecha(); } else if (escolheu) {
      const e = this.focado; if (!e || e.disabled) return;
      const noMeio = this.foco?.onde !== 'lado'; if (noMeio) this.volta = this.foco;
      e.click(); if (!this.aberta) return;
      const b = this.lado.querySelector('button:not(:disabled)'); if (noMeio && b) this.vaiPara(b); else if (!this.lado.querySelector('button')) { this.foco = this.volta; this.marca(); }
    } else if (N.has(2) && this.bau && this.foco?.onde !== 'lado') this.focado?.ondblclick?.();
  }

  update(dt) {
    if (!this.aberta) return;
    const f = this.fazendo;
    if (f) {
      f.t += dt / f.r.segundos;
      if (f.t >= 1) {
        this.fazendo = null;
        const res = mochila.fabrica(f.r); this.som(res === 'fez' ? 'madeira' : 'baque', 0.3, 1.2);
        if (res !== 'fez') this.diz(res === 'cheia' ? 'Mochila cheia' : 'Falta material', true);
        this.suja = true;
      } else if (this.botao) this.botao.lastChild.style.width = `${f.t * 100}%`;
    }
    if (this.suja && !this.arrasta) { this.desenha(); if (this.fazendo && this.botao) this.botao.lastChild.style.width = `${this.fazendo.t * 100}%`; }
  }
}
