#!/usr/bin/env node
// Manda no jogo dentro do editor do Unity (ver Scripts/Editor/Controle.cs). Abra o editor com:
//   Unity.exe -projectPath unity -controle 7708
// Um comando:  node unity/tools/controle.js '{"cmd":"estado"}'
// Vários:      node unity/tools/controle.js '{"cmd":"play"}' '{"cmd":"clica","texto":"Novo jogo"}' '{"cmd":"foto","arquivo":"C:/tmp/a.png"}'
// Comandos: estado, play, para, atualiza, fecha, logs, tamanho (largura, altura), espera (segundos), clica (texto, nome, classe,
//   indice, botao), tecla (teclas "W+LeftShift", segundos), rato (dx, dy, botao, segundos), foto (arquivo), fps (segundos),
//   sons (segundos), hora (hora), da (item, n), vai (x, z)
// "Montar jogo" abre perguntas na tela: rode em modo batch, com -executeMethod AmazonSurvival.EditorTools.Montador.Monta
const net = require('net');
const readline = require('readline');

const porta = Number(process.env.CONTROLE || 7708);
const dorme = (ms) => new Promise((ok) => setTimeout(ok, ms));

const liga = () => new Promise((ok, falha) => {
  const s = net.connect(porta, '127.0.0.1');
  const fila = [];
  readline.createInterface({ input: s }).on('line', (l) => fila.shift()?.ok(JSON.parse(l))).on('error', () => {});
  s.on('connect', () => ok({
    manda: (c) => new Promise((ok2, falha2) => { fila.push({ ok: ok2, falha: falha2 }); s.write(JSON.stringify(c) + '\n'); }),
    fecha: () => s.end(),
  }));
  s.on('error', (e) => { falha(e); fila.splice(0).forEach((f) => f.falha(e)); });
  s.on('close', () => fila.splice(0).forEach((f) => f.falha(new Error('o editor fechou a conexão'))));
});

// a conexão cai quando o editor recompila ou entra em Play: insiste até ele responder
const ate = async (serve, segundos) => {
  for (const fim = Date.now() + segundos * 1000; Date.now() < fim; await dorme(500)) {
    try {
      const u = await liga();
      if (serve(await u.manda({ cmd: 'estado' }))) return u;
      u.fecha();
    } catch { /* ainda não está ouvindo */ }
  }
  throw new Error(`o editor não respondeu na porta ${porta} em ${segundos} s`);
};

(async () => {
  const pedidos = process.argv.slice(2).map((t) => JSON.parse(t));
  if (!pedidos.length) throw new Error('diga um comando, por exemplo \'{"cmd":"estado"}\'');
  let u = await ate(() => true, 60);
  for (const p of pedidos) {
    const resp = await u.manda(p);
    // só o que veio preenchido
    console.log(p.cmd, JSON.stringify(Object.fromEntries(Object.entries(resp).filter(([k, v]) => k === 'ok' || (v && (!Array.isArray(v) || v.length))))));
    if (!resp.ok) process.exitCode = 1;
    if (!resp.ok) break;
    if (p.cmd === 'play') { u.fecha(); u = await ate((s) => s.jogando && s.fase, 120); }
    if (p.cmd === 'para') { u.fecha(); u = await ate((s) => !s.jogando, 60); }
    if (p.cmd === 'atualiza') { u.fecha(); await dorme(1500); u = await ate((s) => !s.compilando, 180); }
    if (p.cmd === 'fecha') return;
  }
  u.fecha();
})().catch((e) => { console.error(e.message); process.exit(1); });
