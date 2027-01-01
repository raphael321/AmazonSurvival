// Jogador automático para partidas longas, dentro da página aberta por aberto.mjs com VIVO=1. Só usa teclado e mouse
// (eventos de verdade na janela); o mundo ele lê, não escreve. Um vigia olha cada quadro e anota o que não devia acontecer.
(() => {
  const g = window.__game, M = 48, W = g.world, P = g.player, C = g.renderer.domElement;
  const B = (window.__bot = { log: [], t: 0, ruim: {}, ms: [], anda: 0 });
  // quadro que não vira foto não manda nada à placa: o céu pinta um pedaço por quadro e, sem placa de vídeo, minutos de jogo viravam uma fila de meia hora
  const R = g.renderer, rr = (window.__rr ||= R.render.bind(R)); R.render = (...a) => { if (B.pinta) rr(...a); };
  const diz = (...a) => { B.log.push(`[${Math.floor(B.t / 60)}:${String(Math.floor(B.t % 60)).padStart(2, '0')}] ${a.join(' ')}`); };
  B.diz = diz;
  const n1 = (v) => Math.round(v * 10) / 10, onde = () => `(${Math.round(P.x)},${Math.round(P.y)},${Math.round(P.z)})`;
  // cada problema sai uma vez por lugar (e conta quantas vezes)
  const ruim = (tipo, txt) => { const k = tipo + Math.round(P.x / 200) + ',' + Math.round(P.y / 200); const r = (B.ruim[k] ||= { tipo, n: 0, txt, t: Math.round(B.t), onde: onde() }); if (!r.n++) { diz('!!', tipo, txt, onde()); const f = (B.porTipo ||= {}); if (B.fotografa?.test(tipo) && (f[tipo] = (f[tipo] || 0) + 1) < 4) B.pede = tipo + f[tipo]; } };
  /** Foto da tela como ela está (mais três quadros, para não sair borrada). Quem grava é joga.mjs. */
  B.fotos = []; B.foto = (nome) => { B.pinta = true; for (let i = 0; i < 3; i++) window.__passa(1, true); B.pinta = false; const a = C, o = document.createElement('canvas'); o.width = innerWidth; o.height = innerHeight; const x = o.getContext('2d'); for (const q of [a, ...[...document.querySelectorAll('canvas')].filter((q) => q !== a && q.width >= innerWidth)]) x.drawImage(q, 0, 0, o.width, o.height); B.fotos.push([nome, o.toDataURL('image/jpeg', 0.86)]); diz('foto', nome); };
  B.ruimEm = ruim;
  // ---------- teclado e mouse ----------
  const ativas = new Set();
  B.segura = (c, v = true) => { if (v === ativas.has(c)) return; v ? ativas.add(c) : ativas.delete(c); window.dispatchEvent(new KeyboardEvent(v ? 'keydown' : 'keyup', { code: c, key: c, bubbles: true })); };
  B.solta = () => { for (const c of [...ativas]) B.segura(c, false); for (const b of [0, 2]) mouse(b, false); };
  const botoes = new Set();
  const mouse = (b, v) => { if (v === botoes.has(b)) return; v ? botoes.add(b) : botoes.delete(b); const o = { button: b, clientX: innerWidth / 2, clientY: innerHeight / 2, bubbles: true }; C.dispatchEvent(new PointerEvent(v ? 'pointerdown' : 'pointerup', o)); C.dispatchEvent(new MouseEvent(v ? 'mousedown' : 'mouseup', o)); g.gameCam.locked = true; };
  B.mouse = mouse;
  B.aperta = (c, n = 2) => { B.segura(c); B.passa(n); B.segura(c, false); B.passa(1); };
  B.clica = (b = 0, n = 2) => { mouse(b, true); B.passa(n); mouse(b, false); B.passa(1); };
  const dif = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  // a mão leva a mira até lá em vários quadros, como gente: no máximo uns 200 graus por segundo
  B.olha = (yaw, pitch = 0.2) => { const c = g.gameCam, dx = Math.max(-0.06, Math.min(0.06, dif(yaw, c.yaw))), dy = Math.max(-0.03, Math.min(0.03, pitch - c.pitch)); c.locked = true; window.dispatchEvent(new MouseEvent('mousemove', { movementX: Math.round(dx / c.sens), movementY: Math.round(dy / c.sens), bubbles: true })); return Math.abs(dif(yaw, c.yaw)); };
  B.mira = (x, y, pitch = 0.2, n = 90) => { for (let i = 0; i < n; i++) { const r = B.olha(Math.atan2(y - P.y, x - P.x), pitch); B.passa(1); if (r < 0.04) break; } };
  // ---------- vigia ----------
  const ant = { x: P.x, y: P.y, z: P.z, hp: P.hp, bichos: new Map(), textos: new Set(), pop: new Set(), yaw: 0, cx: 0, cy: 0, cz: 0, prog: g.renderer.info.programs.length };
  const vigia = () => {
    B.t += 1 / 60;
    const d = Math.hypot(P.x - ant.x, P.y - ant.y), dz = P.z - ant.z, pulo = B.saltoOk > B.t;
    if (![P.x, P.y, P.z, P.hp, P.angle, g.camera.position.x, g.camera.position.y].every(Number.isFinite)) ruim('NaN', JSON.stringify([P.x, P.y, P.z, P.hp]));
    if (d > 14 && !pulo) ruim('salto-de-lugar', `${n1(d)} em 1 quadro; de ${Math.round(ant.x)},${Math.round(ant.y)} estado ${B.estado()}`);
    if (Math.abs(dz) > 16 && !pulo) ruim('salto-de-altura', `${n1(dz)} em 1 quadro; ${B.estado()}`);
    if (d < 30) B.anda += d;
    if (!P.subsolo && !P.swimming && !P.salta && !P.escalada) { const h = W.groundZ(P.x, P.y); if (P.z < h - 9) ruim('enterrado', `${n1(h - P.z)} abaixo do chão; ${B.estado()}`); }
    if (!P.subsolo) { const c = g.camera.position, h = W.field.H(c.x, c.z); if (c.y < h + 2 && !g.cave.inside(c.x, c.z, c.y)) ruim('camera-no-chao', n1(c.y - h)); if (W.noTronco(c.x, c.z, c.y, 1)) ruim('camera-no-tronco', B.estado()); }
    { const c = g.camera.position, e = Math.hypot(c.x - ant.cx, c.y - ant.cy, c.z - ant.cz); if (ant.cx && e > 70 && !pulo) ruim('camera-pula', `${n1(e)}; ${B.estado()}`); [ant.cx, ant.cy, ant.cz] = [c.x, c.y, c.z]; }
    if (P.hp < ant.hp - 0.9) diz('vida', n1(ant.hp), '→', n1(P.hp));
    [ant.x, ant.y, ant.z, ant.hp] = [P.x, P.y, P.z, P.hp];
    for (const b of g.dinos.list) {
      const a = ant.bichos.get(b);
      if (a && !b.dead) { const e = Math.hypot(b.x - a[0], b.y - a[1]), dp = Math.hypot(b.x - P.x, b.y - P.y); if (e > 22 && dp < 1500 && dp > 0) ruim('bicho-pula', `${b.kind} ${n1(e)} a ${Math.round(dp / M)} m, ${b.state}`); if (!Number.isFinite(b.x + b.y + b.z)) ruim('bicho-NaN', b.kind);
        if (dp < 900 && !b.sp.cave) { const h = W.groundZ(b.x, b.y); if (b.z < h - 25 && !b.sp.swim && W.field.A(b.x, b.y) > 0) ruim('bicho-enterrado', `${b.kind} ${n1(h - b.z)}`); if (Math.abs(b.z - a[2]) > 16) ruim('bicho-sobe-de-vez', `${b.kind} ${n1(b.z - a[2])} ${b.state}`); if (dp < 12 && Math.abs(b.z - P.z) < 50) ruim('bicho-dentro-de-mim', `${b.kind} ${n1(dp)}`);
          if (!b.dead && b.speed > 40 && e < 0.1) { b.__p = (b.__p || 0) + 1; if (b.__p === 90) ruim('bicho-anda-parado', `${b.kind} ${b.state} veloc ${Math.round(b.speed)}`); } else b.__p = 0; } }
      ant.bichos.set(b, [b.x, b.y, b.z]);
    }
    const T = new Set(g.avisos.textos); for (const x of T) if (!ant.textos.has(x) && !(B.ditos ||= new Map()).has(x + Math.floor(B.t / 20))) { B.ditos.set(x + Math.floor(B.t / 20), 1); diz('  aviso:', x); } ant.textos = T;
    const pr = g.renderer.info.programs.length; if (pr !== ant.prog) { ruim('shader-novo', `${ant.prog} → ${pr}`); ant.prog = pr; }
  };
  { const add = g.vida.avisa; g.vida.avisa = g.vida.j.avisa = (...a) => { diz('  recado:', a[0]); return add(...a); }; }
  { const f = g.bolsa.diz.bind(g.bolsa); g.bolsa.diz = (t, r) => { diz('  bolsa:', t); return f(t, r); }; }
  addEventListener('error', (e) => diz('!! ERRO', e.message)); { const ce = console.error; console.error = (...a) => { diz('!! console', a.map((q) => q?.stack || q).join(' ').slice(0, 300)); ce(...a); }; }
  B.estado = () => [P.subsolo && 'caverna', P.swimming && 'nada', P.salta && 'salta', P.escalada && 'escala', g.montaria.ativo && 'montado', g.canoas.ativo && 'canoa', P.running && 'corre', P.attack && 'gesto:' + (g.vida.ato?.nome || P.attack.golpe?.nome || '?'), P.grounded === false && 'no ar'].filter(Boolean).join('+') || 'andando';
  // ---------- tempo ----------
  B.passa = (n, pinta) => { for (let i = 0; i < n; i++) { const t = performance.now(); window.__passa(1, pinta && i >= n - 3); const e = performance.now() - t; if (!pinta && e > 60) ruim('quadro-lento', `${Math.round(e)} ms de conta`); B.ms.push(e); if (B.ms.length > 20000) B.ms.shift(); vigia(); if (B.pede) { const f = B.pede; B.pede = null; B.foto(f); } B.reflexo?.(); } };
  B.espera = (s) => B.passa(Math.round(s * 60));
  B.ate = (f, s, antes) => { const n = s * 60; for (let i = 0; i < n; i++) { if (f()) return true; antes?.(); B.passa(1); } return !!f(); };
  // ---------- andar ----------
  const livre = (x, y, r = 15) => W.field.A(x, y) > (B.molha ?? -12) && W.isFree(x, y, r);
  /** Caminho numa grade de 0,75 m; só para não ficar horas batendo em árvore. */
  B.rota = (x1, y1, max = 26000, perto = 60) => {
    const G = 36, x0 = P.x, y0 = P.y, k = (i, j) => i + ',' + j, ab = [[0, 0, 0]], g0 = new Map([['0,0', 0]]), de = new Map(), h = (i, j) => Math.hypot(x1 - x0 - i * G, y1 - y0 - j * G); let n = 0, m = null, mh = 1e9;
    const poe = (e) => { let i = ab.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (ab[p][0] <= e[0]) break; ab[i] = ab[p]; i = p; } ab[i] = e; }, tira = () => { const r = ab[0], e = ab.pop(); if (ab.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= ab.length) break; if (c + 1 < ab.length && ab[c + 1][0] < ab[c][0]) c++; if (ab[c][0] >= e[0]) break; ab[i] = ab[c]; i = c; } ab[i] = e; } return r; };
    while (ab.length && n++ < max) { const [, i, j] = tira(), c0 = g0.get(k(i, j)), hh = h(i, j); if (hh < mh) { mh = hh; m = k(i, j); } if (hh < perto) break;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const q = k(i + a, j + b), x = x0 + (i + a) * G, y = y0 + (j + b) * G, L = Math.hypot(a, b) * G, sobe = Math.abs(W.groundZ(x, y) - W.groundZ(x0 + i * G, y0 + j * G)); const c = c0 + L * (1 + (sobe / L) * 1.5); if (c >= (g0.get(q) ?? 1e9) || sobe > L * 1.1 || !livre(x, y)) continue; g0.set(q, c); de.set(q, k(i, j)); poe([c + h(i + a, j + b), i + a, j + b]); } }
    const r = []; while (m && m !== '0,0') { const [i, j] = m.split(',').map(Number); r.unshift([x0 + i * G, y0 + j * G]); m = de.get(m); } B.resta = mh; return r;
  };
  /** Anda até lá. Devolve 'chegou', 'preso', 'tempo' ou o que para() disser. */
  B.vai = (x, y, { corre = false, perto = 40, tempo = 9, para = null, direto = false } = {}) => {
    const fim = B.t + tempo; let R = direto ? [] : (B.rotaDe === x + ',' + y && B.R?.length ? B.R : B.rota(x, y, 26000, Math.max(36, perto * 0.8))), ux = P.x, uy = P.y, ut = B.t, preso = 0, r = 'tempo'; B.rotaDe = x + ',' + y;
    while (B.t < fim) {
      if (Math.hypot(x - P.x, y - P.y) < perto) { r = 'chegou'; break; }
      const q = para?.(); if (q) { r = q; break; }
      while (R.length > 1 && Math.hypot(R[0][0] - P.x, R[0][1] - P.y) < 30) R.shift();
      const [ax, ay] = R.length ? R[Math.min(1, R.length - 1)] : [x, y], alvo = Math.atan2(ay - P.y, ax - P.x), e = B.olha(alvo);
      B.segura('KeyW', e < 1.2); B.segura('ShiftLeft', corre && e < 0.6);
      B.passa(1);
      if (B.t - ut > 1.2) { const d = Math.hypot(P.x - ux, P.y - uy); if (d < 12 && e < 1.2 && !g.vida.ato) { preso++; if (preso === 2) ruim('preso', `andando para ${Math.round(ax)},${Math.round(ay)} com W há 2,4 s`); B.segura(preso % 2 ? 'KeyA' : 'KeyD'); if (preso > 2) B.aperta('Space'); B.passa(35); B.segura('KeyA', false); B.segura('KeyD', false); if (preso > 5) { r = 'preso'; break; } R = B.rota(x, y); } else preso = 0; ux = P.x; uy = P.y; ut = B.t; }
    }
    B.R = R; B.segura('KeyW', false); B.segura('ShiftLeft', false); return r;
  };
  // ---------- pegar o que o jogo oferece ----------
  B.textos = () => g.avisos.textos; B.tem = (id) => g.mochila.conta(id);
  B.E = (re) => { B.passa(1); const t = B.textos().find((a) => re.test(a)); if (!t) return null; B.aperta('KeyE'); return t; };
  B.propsPerto = (f, r) => W.streamer.propsNear(P.x, P.y, r).concat(W.obras).filter((q) => !W.cut.has(q.id) && !q.picked && f(q)).map((q) => [Math.hypot(q.x - P.x, q.y - P.y), q]).filter((a) => a[0] < r).sort((a, b) => a[0] - b[0]).map((a) => a[1]);
  B.resumo = () => { const v = g.vida.v, o = {}; for (const c of g.mochila.casas) if (c) o[c.id] = (o[c.id] || 0) + c.n; return `t=${n1(B.t / 60)}min hora=${n1(g.CLIMA.hora)} ${g.CLIMA.estado} ${onde()} hp=${Math.round(P.hp)} fome=${Math.round(v.fome)} sede=${Math.round(v.sede)} desc=${Math.round(v.descanso)} febre=${Math.round(v.febre)} arma=${g.inv.id} andou=${Math.round(B.anda / M)}m ${B.estado()} ${JSON.stringify(o)}`; };
  B.bichos = (r = 1500) => g.dinos.list.map((b) => [b.kind, b.state, Math.round(Math.hypot(b.x - P.x, b.y - P.y)), b.dead ? 'morto' : '']).filter((b) => b[2] < r).sort((a, b) => a[2] - b[2]).slice(0, 8).map((b) => b.join(' ')).join('; ');
  B.sai = () => { const l = B.log; B.log = []; return l.join('\n') + '\n== ' + B.resumo() + '\n   bichos: ' + B.bichos(); };
  B.escolhe = (id) => { const i = g.inv.slots.indexOf(id); if (i < 0) return false; B.aperta('Digit' + (i + 1)); return g.inv.id === id; };
})();
// ---------- o que um jogador faz ----------
(() => {
  const B = window.__bot, g = window.__game, P = g.player, W = g.world, M = 48;
  const clica = (e) => { e.click(); B.passa(2); };
  /** Vai até cada coisa e aperta E. */
  B.junta = (alvo, ate, tempo = 60, raio = 900) => {
    const fim = B.t + tempo, fora = new Set();
    while (B.t < fim && !ate()) {
      const q = B.propsPerto((q) => !fora.has(q.id) && alvo(q), raio)[0]; if (!q) { B.diz('nada mais por perto'); return false; }
      const r = B.vai(q.x, q.y, { perto: 48, tempo: 14 }); if (r !== 'chegou') { fora.add(q.id); B.diz('não cheguei em', q.sp || q.kind, r); continue; }
      B.mira(q.x, q.y, 0.35, 40); const t = B.E(/pegar|colher|abrir|catar|recolher/);
      if (!t) { B.ruimEm('sem-aviso', `junto de ${q.sp || q.kind} a ${Math.round(Math.hypot(q.x - P.x, q.y - P.y))}, dz ${Math.round((q.z || 0) - P.z)}; na tela: ${B.textos().join(' / ')}`); fora.add(q.id); } else B.espera(0.7);
      if (q.picked || W.cut.has(q.id)) fora.add(q.id); else if (t) { q.__n = (q.__n || 0) + 1; if (q.__n > 2) { fora.add(q.id); B.ruimEm('E-nao-pega', `${q.sp}: ${t}`); } }
    }
    return !!ate();
  };
  B.planta = (re) => (q) => q.kind === 'planta' && re.test(q.sp); B.fibra = B.planta(/^(heliconia|filodendro|capim|feto|anturio)/); B.palha = B.planta(/^(ubim|sororoca)/);
  B.pedrinha = (q) => q.kind === 'catar' && (q.sp === 'pedrinha'); B.galho = (q) => q.kind === 'catar' && (q.item ? q.item === 'madeira' : q.sp !== 'pedrinha'); B.solto = (q) => q.kind === 'catar' && !!q.item;
  const abre = (tecla, aba) => { if (!g.bolsa.aberta) B.aperta(tecla); B.passa(4); if (!g.bolsa.aberta) { B.ruimEm('tela-nao-abre', aba + ' ' + B.estado()); return false; } return true; };
  B.fecha = () => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Escape', bubbles: true })); B.passa(2); g.gameCam.locked = true; };
  const peca = (nome) => [...document.querySelectorAll('.bolsa .peca')].find((e) => e.textContent.replace(/ × \d+$/, '') === nome);
  B.fabrica = (nome, vezes = 1) => {
    if (!abre('KeyC', 'fabricar')) return 0; let n = 0;
    for (let i = 0; i < vezes; i++) { const e = peca(nome); if (!e) { B.ruimEm('receita-some', nome); break; } clica(e); const b = document.querySelector('.bolsa .faz'); if (b.disabled) { B.diz(`fabricar ${nome}: ${b.textContent}`); break; } clica(b); B.ate(() => !g.bolsa.fazendo, 8); n++; }
    B.fecha(); B.diz(`fabriquei ${nome} x${n}`); return n;
  };
  /** Entra no modo de construir; quem chama mira e clica. */
  B.constroi = (nome) => { if (!abre('KeyB', 'construir')) return false; const e = peca(nome); if (!e) { B.ruimEm('obra-some', nome); return false; } clica(e); clica(document.querySelector('.bolsa .faz')); g.gameCam.locked = true; B.passa(3); return !!g.obras.modo; };
  /** Varre a mira até a peça caber, e clica. quer(alvo): aceita só um encaixe. */
  B.poe = (nome, yaws, pitchs, quer = () => true) => {
    if (!B.constroi(nome)) return false; const motivos = new Set(), antes = W.obras.length;
    for (const p of pitchs) for (const y of yaws) { for (let i = 0; i < 70 && B.olha(y, p) > 0.015; i++) B.passa(1); for (let i = 0; i < 12; i++) { B.olha(y, p); B.passa(1); } const A = g.obras.alvo; if (A.pode && quer(A)) { B.clica(0); B.espera(0.4); if (W.obras.length > antes) { B.diz('construí', nome); B.clica(2); B.passa(3); return true; } motivos.add('cliquei e não pôs: ' + A.motivo); } else if (A.motivo) motivos.add(A.motivo); }
    B.diz(`não consegui pôr ${nome}:`, [...motivos].join(' | ')); B.clica(2); B.passa(3); return false;
  };
  /** Bate até f() dizer que chega. */
  B.bate = (x, y, f, s = 12) => { const fim = B.t + s; while (B.t < fim && !f()) { B.mira(x(), y(), 0.18, 12); if (!P.attack) B.clica(0); B.passa(8); } return !!f(); };
  B.come = () => { B.aperta('KeyQ'); B.espera(5); };
  /** Vigia de vida: o que um jogador faz sem pensar. */
  B.cuida = () => { const v = g.vida.v; if (v.fome < 45 && ['carne_assada', 'peixe_assado', 'castanha', 'camucamu'].some(B.tem)) { B.diz('comendo'); B.come(); } };
  B.perto = (kind, r = 3000) => g.dinos.list.filter((d) => d.kind === kind && !d.dead).map((d) => [Math.hypot(d.x - P.x, d.y - P.y), d]).filter((a) => a[0] < r).sort((a, b) => a[0] - b[0])[0]?.[1];
})();
(() => { // a beira d'água mais perto: [x, y, rumo para o fundo]
  const B = window.__bot, g = window.__game, P = g.player, W = g.world;
  B.beira = (funda = -40, max = 7000) => {
    for (let r = 60; r < max; r += 60) { let m = null, n = 1e9; for (let a = 0; a < 6.283; a += Math.min(0.25, 90 / r)) {
      const x = P.x + Math.cos(a) * r, y = P.y + Math.sin(a) * r; if (W.field.A(x, y) > funda) continue;
      for (let k = 0; k < r; k += 6) { const u = x - Math.cos(a) * k, v = y - Math.sin(a) * k; if (W.field.A(u, v) > 3) { if (W.isFree(u, v, 14) && k < n) { n = k; m = [u, v, a]; } break; } }
    } if (m) return m; } return null; };
  B.ate_la = async (x, y, perto, dorme, vezes = 14, tempo = 7) => { let r = 'tempo'; for (let i = 0; i < vezes && r === 'tempo'; i++) { r = B.vai(x, y, { perto, tempo }); await dorme(); } return r; };
})();
