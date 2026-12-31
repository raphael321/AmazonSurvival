// Progresso guardado, um por mundo (semente). Quem sabe o que guardar são as partes; aqui fica só quando e onde.
//
// Para uma parte nova entrar no jogo salvo, uma linha:
//   salvo.parte('fome', { guarda: () => ({ fome, sede }), volta: (d) => { fome = d.fome ?? 100; sede = d.sede ?? 100; } });
// - guarda() devolve dados simples (JSON). volta(d) só é chamada se o jogo salvo tem essa parte: num jogo salvo
//   antigo ela não é chamada e valem os valores de um jogo novo. Campo novo dentro da parte: use d.campo ?? padrão.
// - As partes voltam na ordem em que entraram. Registrar depois de o jogo abrir também serve.
// - passivo: true é para o que muda sem o jogador fazer nada (hora do dia): vai junto, mas sozinho só é gravado ao sair.
// - Dados de uma parte que esta versão não conhece, ou que deu erro ao voltar, são mantidos como estavam.
//
// Lugares: este navegador (na hora, até ao fechar) e a conta do Claude (banco da página, quando ela o tem). O segundo
// existe porque o navegador do aplicativo pode ser limpo. Vale o mais recente dos dois.
const CHAVE = (semente) => 'amazon-survival-3d:jogo:v1:' + semente;
const FIXOS = new Set(['v', 'quando', 'sessao', 'incerto']);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const quando = (d) => (d && Number.isFinite(d.quando) ? d.quando : 0);
const valido = (d) => (d && typeof d === 'object' && !Array.isArray(d) ? d : null);

/** localStorage: pode faltar ou recusar. */
const navegador = (chave) => ({
  le() { try { return valido(JSON.parse(localStorage.getItem(chave))); } catch { return null; } },
  grava(texto) { try { localStorage.setItem(chave, texto); return true; } catch { return false; } },
});

/** Banco da página publicada no Claude, na parte que só o próprio jogador vê. null fora de lá. */
async function abreConta(semente) {
  const claude = globalThis.claude;
  if (!claude?.use) return null;
  try {
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]), id = await user?.id();
    motivo = !db ? 'banco' : !id ? 'usuário' : '';
    return db && id ? db.doc(`data/users/${id}/jogo-${semente}`) : null;
  } catch (e) { motivo = e?.code || 'erro'; return null; }
}
let motivo = ''; // por que a conta não abriu: aparece no canto da tela, para se ver numa foto
const daConta = (snap) => { try { return snap.exists ? valido(JSON.parse(snap.data().jogo)) : null; } catch { return null; } };

export class Salvo {
  /** vale(): false enquanto não se deve gravar. aviso(texto, ruim). pergunta(): promessa de 'carrega' ou 'segue'. */
  constructor(semente, { vale = () => true, aviso = () => {}, pergunta = async () => 'segue', recarrega = () => location.reload(), conta = abreConta } = {}) {
    Object.assign(this, { semente, vale, aviso, pergunta, recarrega });
    this.partes = new Map(); this.dados = {}; this.presas = new Set();
    this.sessao = Math.random().toString(36).slice(2); this.origem = this.base = 0; // hora do jogo salvo de onde esta sessão veio e do último que ela gravou
    this.respondeu = false; this.incerto = false; this.outro = null; // incerto: jogo começado do zero sem a conta ter dito se havia um salvo
    this.pronto = false; this.parado = false; this.achou = false; this.ultimo = this.ultimoTudo = '';
    this.t = 0; this.tConta = 0; this.falta = null; this.enviando = false;
    this.aqui = navegador(CHAVE(semente)); this.noAparelho = this.naConta = false;
    this.conta = null; this.fonte = conta; this.recusou = this.abrindo = false; this.tNova = 0; this.cada = 20; this.porque = ''; this.procura();
    addEventListener('pagehide', () => this.grava(true));
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.grava(true); });
    try { globalThis.claude?.hot?.snapshot?.(() => (this.pronto && !this.parado ? this.junta() : null)); } catch { /* só existe na página publicada */ }
  }

  parte(nome, p) {
    if (FIXOS.has(nome) || this.partes.has(nome)) throw new Error('parte do jogo salvo repetida ou reservada: ' + nome);
    this.partes.set(nome, p);
    if (this.pronto) this.devolve(nome, p);
  }

  // ---------- ler ----------
  /** Procura a conta. Na abertura a página está ocupada e ela pode não responder; a ligação também cai no meio do jogo: update() tenta de novo. */
  procura() {
    this.abrindo = true; motivo = '';
    this.lida = this.fonte(this.semente).then((doc) => { this.porque = motivo; return doc && this.escuta(doc); }).catch(() => null).finally(() => { this.abrindo = false; });
  }
  /** Só considera a conta lida depois da primeira resposta de verdade: cópia velha ou "nada" sem confirmação não valem. */
  escuta(doc) {
    return new Promise((resolve) => {
      doc.onSnapshot((snap) => {
        if (snap.metadata?.fromCache || snap.metadata?.hasPendingWrites) return;
        const d = daConta(snap), limite = this.respondeu ? this.base : this.origem;
        this.naConta ||= !this.conta; this.conta = doc; this.respondeu = true; this.porque = ''; this.cada = 20;
        if (this.pronto) this.incerto = false;
        resolve(d);
        // chegou tarde, ou outro aparelho gravou depois desta sessão começar: quem joga escolhe
        if (this.pronto && d && d.sessao !== this.sessao && quando(d) > limite) this.conflito(d);
      }, (e) => { console.warn('jogo salvo na conta', e?.code); this.porque = e?.code || 'erro'; this.conta = null; this.naConta = false; resolve(null); });
    });
  }

  /** Procura o jogo salvo. Sem nada neste aparelho, espera mais pela conta. */
  async abre(curta = 8000, longa = 25000) {
    const hot = globalThis.claude?.hot, daTroca = hot?.ready ? await Promise.race([new Promise((r) => { try { hot.ready(r); } catch { r(null); } }), espera(1000)]) : null;
    const aqui = this.aqui.le(), conta = await Promise.race([this.lida, espera(aqui ? curta : longa)]);
    let melhor = aqui;
    for (const d of [conta, valido(daTroca)]) if (d && quando(d) >= quando(melhor) && Object.keys(d).some((k) => !FIXOS.has(k))) melhor = d;
    this.achou = !!melhor; this.dados = melhor || {}; this.origem = this.base = quando(melhor);
    if (melhor && melhor === aqui && aqui.incerto && conta && conta.sessao !== aqui.sessao) this.outro = conta;
    this.incerto = !this.respondeu && !!globalThis.claude?.use && (!melhor || !!melhor.incerto);
  }

  volta() {
    this.pronto = true;
    for (const [nome, p] of this.partes) this.devolve(nome, p);
    if (this.outro) this.conflito(this.outro);
  }
  devolve(nome, p) {
    if (this.dados[nome] === undefined || this.dados[nome] === null) return;
    try { p.volta(this.dados[nome]); } catch (e) { console.error(`jogo salvo: "${nome}" não voltou`, e); this.presas.add(nome); this.aviso('Uma parte do jogo salvo não voltou; ela continua guardada', true); }
  }

  // ---------- gravar ----------
  junta() {
    const d = { ...this.dados, v: 1 };
    let ativo = '', tudo = '';
    for (const [nome, p] of this.partes) {
      if (this.presas.has(nome)) continue;
      try { d[nome] = p.guarda(); } catch (e) { if (!p.falhou) console.error(`jogo salvo: "${nome}" não foi guardada`, e); p.falhou = true; continue; }
      const t = nome + JSON.stringify(d[nome]);
      tudo += t; if (!p.passivo) ativo += t;
    }
    this.ativo = ativo; this.tudo = tudo;
    return Object.assign(d, { quando: Date.now(), sessao: this.sessao, incerto: this.incerto });
  }
  /** saindo: manda para a conta agora, sem esperar a vez. */
  grava(saindo = false) {
    if (!this.pronto || this.parado || !this.vale()) return;
    const d = this.junta();
    if (this.ativo !== this.ultimo || (saindo && this.tudo !== this.ultimoTudo)) {
      this.ultimo = this.ativo; this.ultimoTudo = this.tudo; this.dados = d; this.base = d.quando;
      this.falta = JSON.stringify(d); this.noAparelho = this.aqui.grava(this.falta);
    }
    if (saindo) this.envia();
  }
  async envia() {
    if (!this.conta || !this.falta || this.enviando || this.parado) return;
    const jogo = this.falta; this.falta = null; this.enviando = true; this.tConta = 0;
    try { await this.conta.set({ jogo }); this.naConta = true; } catch (e) {
      console.warn('jogo salvo na conta', e?.code, e?.message); this.naConta = false;
      if (['unavailable', 'resource_exhausted'].includes(e?.code)) this.falta ??= jogo; // passa sozinho: tenta de novo na próxima vez
      else { this.conta = null; this.recusou = true; this.porque = e?.code || 'erro'; this.aviso(this.noAparelho ? 'A conta não aceitou o jogo salvo: guardando só neste aparelho' : 'O progresso não está sendo salvo', true); }
    }
    this.enviando = false;
  }
  update(dt) {
    this.tConta += dt;
    if ((this.t += dt) > 3) { this.t = 0; this.grava(); } // se o aplicativo cair, perde-se mais ou menos isto
    if (this.tConta > 20) this.envia();
    if (!this.conta && !this.recusou && !this.abrindo && this.pronto && (this.tNova += dt) > this.cada) { this.tNova = 0; this.cada = Math.min(300, this.cada * 2); this.procura(); }
  }

  /** Há outro jogo na conta que esta sessão não conhecia. Nada é gravado até a escolha, para não apagar nenhum dos dois. */
  async conflito(d) {
    if (this.parado) return;
    this.parado = true;
    if (await this.pergunta() === 'carrega') { this.aqui.grava(JSON.stringify(d)); this.recarrega(); return; }
    this.base = quando(d); this.parado = false; this.ultimo = ''; this.grava(true);
  }

  get onde() { return this.noAparelho && this.naConta ? 'no aparelho e na conta' : this.naConta ? 'na conta' : this.noAparelho ? 'só neste aparelho' + (globalThis.claude?.use ? ` (conta: ${this.porque || 'esperando'})` : '') : ''; }
}

/** Faixa com a pergunta do conflito. Solta o mouse para dar para clicar. */
export function perguntaNaTela() {
  if (document.pointerLockElement) document.exitPointerLock();
  return new Promise((r) => {
    const d = document.createElement('div'), t = document.createElement('div');
    d.className = 'salvo-pergunta';
    d.style.cssText = 'position:fixed;top:14%;left:50%;transform:translateX(-50%);z-index:45;max-width:min(460px,92vw);padding:16px 20px;background:rgba(30,34,27,.95);border:1px solid #c9b27a;border-radius:4px;color:#e9e6d6;font:15px/1.45 "Segoe UI",system-ui,sans-serif;text-align:center';
    t.textContent = 'Achei outro jogo salvo, feito em outra janela ou aparelho. Se você ficar neste, o outro será substituído.';
    d.append(t);
    for (const [nome, valor] of [['Carregar o outro', 'carrega'], ['Ficar neste', 'segue']]) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = nome;
      b.style.cssText = 'margin:12px 6px 0;min-height:44px;padding:0 16px;background:#4a5040;border:1px solid #8b8a70;border-radius:3px;color:inherit;font:inherit;cursor:pointer';
      b.onclick = (e) => { e.stopPropagation(); d.remove(); r(valor); };
      d.append(b);
    }
    for (const e of ['mousedown', 'pointerdown']) d.addEventListener(e, (x) => x.stopPropagation());
    document.body.append(d);
  });
}
