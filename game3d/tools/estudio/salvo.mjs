// Prova do jogo salvo sem navegador: node tools/estudio/salvo.mjs
// Navegador e conta do Claude de mentira; cada "abre" é uma página nova.
let loja = new Map(), quebrado = false, relogio = 1e12;
globalThis.localStorage = { getItem: (k) => { if (quebrado) throw 0; return loja.get(k) ?? null; }, setItem: (k, v) => { if (quebrado) throw 0; loja.set(k, v); } };
globalThis.addEventListener = () => {}; globalThis.document = { addEventListener() {} };
Date.now = () => (relogio += 1000);
const { Salvo } = await import('../../src/salvo.js');
let ruim = 0; const ok = (v, t) => { if (!v) ruim++; console.log(v ? 'ok  ' : 'ERRO', t); };
const pausa = (ms = 5) => new Promise((r) => setTimeout(r, ms));
// banco de mentira: atraso até a primeira resposta, erro ao gravar
const banco = () => { const B = { d: undefined, ouvem: [], atraso: 0, erro: null, gravou: 0 };
  const snap = (fromCache = false) => ({ exists: !!B.d, data: () => B.d, metadata: { fromCache, hasPendingWrites: false } });
  B.doc = { onSnapshot(f) { f({ exists: false, data: () => undefined, metadata: { fromCache: true } }); setTimeout(() => { B.ouvem.push(f); f(snap()); }, B.atraso); }, async set(d) { if (B.erro) throw { code: B.erro }; await pausa(1); B.d = d; B.gravou++; for (const f of B.ouvem) f(snap()); } }; return B; };
const abre = async (B, { partes, resposta = 'segue', espera = 30, juntas = false } = {}) => {
  if (B && !juntas) B.ouvem = []; // a página anterior fechou
  const e = { mochila: 0, fome: 100, perguntas: 0, recarregou: 0, avisos: [] };
  const s = new Salvo(7, { aviso: (t) => e.avisos.push(t), pergunta: async () => { e.perguntas++; return resposta; }, recarrega: () => e.recarregou++, conta: async () => (B ? B.doc : null) });
  for (const [n, p] of Object.entries(partes ? partes(e) : { mochila: { guarda: () => e.mochila, volta: (v) => { e.mochila = v; } } })) s.parte(n, p);
  await s.abre(espera, espera); s.volta(); return Object.assign(e, { s });
};
const lido = () => JSON.parse([...loja.values()][0]);

let a = await abre(null); a.mochila = 5; a.s.grava(); a = await abre(null); ok(a.mochila === 5, 'recarregar sem conta: volta do navegador');
let B = banco(); a = await abre(B); ok(a.mochila === 5, 'jogo que só estava no navegador continua'); a.mochila = 6; a.s.grava(true); await pausa(); ok(B.gravou === 1, 'e passa para a conta ao sair');
loja.clear(); a = await abre(B); ok(a.mochila === 6 && !a.perguntas, 'navegador limpo: volta da conta');
quebrado = true; a.mochila = 7; a.s.grava(true); await pausa(); a = await abre(B); ok(a.mochila === 7 && a.s.onde === 'na conta', 'navegador que não guarda nada: a conta basta'); quebrado = false;
const n = B.gravou; a.s.grava(true); await pausa(); const m = B.gravou; a.s.grava(true); a.s.update(9); a.s.update(30); await pausa(); ok(m - n <= 1 && B.gravou === m, 'parado, não grava de novo');

loja.clear(); loja.set('amazon-survival-3d:jogo:v1:7', JSON.stringify({ mochila: 3, minerio: { ferro: 2 } })); // formato do PR 24
const comFome = (e) => ({ mochila: { guarda: () => e.mochila, volta: (v) => { e.mochila = v; } }, fome: { guarda: () => ({ fome: e.fome }), volta: (d) => { e.fome = d.fome ?? 100; } } });
a = await abre(null, { partes: comFome }); ok(a.mochila === 3 && a.fome === 100, 'save antigo sem a parte nova: vale o padrão');
a.fome = 40; a.s.grava(); ok(lido().minerio.ferro === 2, 'parte que esta versão não conhece é mantida');
let ferro = 0; a.s.parte('minerio', { guarda: () => ({ ferro }), volta: (d) => { ferro = d.ferro; } }); ok(ferro === 2, 'parte registrada depois de abrir também recebe o seu estado');
console.error = () => {};
a = await abre(null, { partes: (e) => ({ fome: { guarda: () => 0, volta: () => { throw 1; } }, mochila: { guarda: () => e.mochila, volta: (v) => { e.mochila = v; } } }) }); a.mochila = 9; a.s.grava();
ok(lido().fome.fome === 40 && lido().mochila === 9 && a.avisos.length === 1, 'parte com erro não derruba as outras nem perde o que tinha');
loja.set('amazon-survival-3d:jogo:v1:7', '{quebr'); a = await abre(null); ok(a.mochila === 0, 'save corrompido: jogo novo, sem travar');

loja.clear(); B = banco(); a = await abre(B); a.mochila = 50; a.s.grava(true); await pausa();
let b = await abre(B, { resposta: 'carrega', juntas: true }); b.mochila = 51; b.s.grava(true); await pausa(); ok(a.perguntas === 1, 'outra janela gravou depois: a primeira pergunta');
await pausa(); ok(b.perguntas === 1 && b.recarregou === 1, 'quem escolhe ficar grava; a outra janela também pergunta');
loja.clear(); B.atraso = 80; a = await abre(B, { resposta: 'carrega' }); ok(a.mochila === 0, 'conta lenta: abre jogo novo'); a.mochila = 1; const antes = B.d; a.s.grava(true); await pausa(100);
ok(B.d === antes && a.perguntas === 1 && a.recarregou === 1 && lido().mochila === JSON.parse(antes.jogo).mochila, 'e não apaga o salvo da conta: pergunta e carrega');
loja.clear(); globalThis.claude = { use() {} }; B.atraso = 1e4; a = await abre(B); a.mochila = 2; a.s.grava(); B.atraso = 0; b = await abre(B); ok(b.perguntas === 1, 'sessão inteira sem resposta da conta: pergunta na abertura seguinte'); delete globalThis.claude;
loja.clear(); B = banco(); a = await abre(B); B.erro = 'quota_exceeded'; a.mochila = 4; a.s.grava(true); await pausa(); ok(a.avisos.length === 1 && a.s.onde === 'só neste aparelho', 'conta cheia: avisa e segue no aparelho');
B = banco(); a = await abre(B); B.erro = 'unavailable'; a.mochila = 8; a.s.grava(true); await pausa(); B.erro = null; a.s.update(21); await pausa(); ok(JSON.parse(B.d.jogo).mochila === 8, 'queda de rede: tenta de novo sozinho');
// a conta não responde na abertura e aparece depois
loja.clear(); B = banco(); let vezes = 0; const tardia = async () => (++vezes < 3 ? null : B.doc);
const s2 = new Salvo(7, { aviso() {}, pergunta: async () => 'segue', recarrega() {}, conta: tardia }); s2.parte('mochila', { guarda: () => 12, volta() {} }); await s2.abre(5, 5); s2.volta(); s2.grava(true); await pausa();
ok(s2.onde === 'só neste aparelho', 'conta não abre na primeira vez: joga no aparelho'); for (let i = 0; i < 70; i++) { s2.update(1); await pausa(1); } s2.grava(true); await pausa();
ok(vezes === 3 && B.gravou > 0 && JSON.parse(B.d.jogo).mochila === 12 && s2.onde === 'no aparelho e na conta', 'e tenta de novo durante o jogo, até gravar na conta');
console.log(ruim ? ruim + ' problema(s)' : 'tudo certo'); process.exit(ruim ? 1 : 0);
