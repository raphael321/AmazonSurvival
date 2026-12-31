// Cenas das lendas no jogo de verdade (aberto.mjs, mesma PORTA): PORTA=9333 node tools/estudio/aberto.mjs <saída> tools/estudio/lendas-jogo.js curupira|boitata|mapinguari [fotos]
export default async ({ G, passa, foto, ok, args }) => {
  const [quem = 'mapinguari', fotos = 'fotos'] = args, comFoto = fotos === 'fotos';
  console.log('  programas', await G(() => __game.renderer.info.programs.length));
  await G((quem) => {
    const g = __game, L = g.lendas, p = g.player, f = g.world.field; L.larga(); L.cega = L.cegueira = 0; p.hp = p.maxHp; p.attack = null; g.view.fly = false; g.tempo.pula('sol', quem === 'boitata' ? 20.2 : 10);
    if (!window.__mata) for (let r = 1500; r < 9000 && !window.__mata; r += 130) for (let a = 0; a < 6.28; a += 0.3) { const x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r; if (f.habitat(x, y) === 'terra' && f.forest(x, y) && f.slope(x, y) < 0.3 && g.world.isFree(x, y, 20) && [0, 1, 2, 3, 4, 5].every((k) => f.habitat(x + Math.cos(k) * 900, y + Math.sin(k) * 900) === 'terra')) { window.__mata = [x, y]; break; } }
    const [x, y] = window.__mata || [p.x, p.y]; Object.assign(p, { x, y, z: g.world.groundZ(x, y), vx: 0, vy: 0, vz: 0 });
  }, quem);
  for (let k = 0; k < 14; k++) { await passa(0.5); await new Promise((r) => setTimeout(r, 250)); }
  const onde = () => G(() => { const L = __game.lendas, v = L.vem, p = __game.player; return v ? { fase: v.fase, t: +v.t.toFixed(1), tt: +v.tt.toFixed(1), dp: Math.round(Math.hypot(v.d.x - p.x, v.d.y - p.y)), hp: Math.round(p.hp), vida: v.d.hp, v: Math.round(v.d.speed), z: Math.round(v.d.z - __game.world.field.H(v.d.x, v.d.y)), aviso: (__game.avisos.agora || []).map((a) => a.texto).join(' | ') } : { hp: Math.round(p.hp), nada: true }; });
  // câmera do ponto de vista pedido em volta da lenda
  const retrato = async (nome, az, el, dist, alto, extra = {}) => { if (!comFoto) return; const c = await G(([az, el, dist, alto, alvo]) => { const v = __game.lendas.vem, C = __game.lendas.corpos[v.quem], a = v.d.a + az, t = alvo && C.cabeca ? [C.cabeca.x, C.cabeca.y, C.cabeca.z] : [v.d.x, v.d.z + alto, v.d.y]; const de = [t[0] + Math.cos(a) * Math.cos(el) * dist, t[1] + Math.sin(el) * dist, t[2] + Math.sin(a) * Math.cos(el) * dist]; de[1] = Math.max(de[1], __game.world.groundZ(de[0], de[2]) + 14); return { de, para: t }; }, [az, el, dist, alto, extra.cabeca]); await foto(nome, { ...c, fov: extra.fov ?? 40 }); };
  const olhaPara = () => G(() => { const g = __game, v = g.lendas.vem, p = g.player; g.gameCam.yaw = p.angle = Math.atan2(v.d.y - p.y, v.d.x - p.x); g.gameCam.pitch = 0.12; });
  ok(await G((q) => __game.lendas.chama(q), quem), 'a lenda veio'); await passa(0.2); console.log('  ', JSON.stringify(await onde()));
  const cenas = {
    async mapinguari() {
      let gr = 0, go = 0, hp0 = await G(() => __game.player.hp), ult = ''; const fases = [];
      for (let k = 0; k < 90; k++) { await passa(0.5); const o = await onde(); if (o.fase !== ult) { fases.push(o.fase + '@' + o.tt); ult = o.fase; console.log('  ', JSON.stringify(o)); if (o.fase === 'caca' && fases.length === 2) { await olhaPara(); await passa(0.5); if (comFoto) { await foto('map-vem', { painel: 1 }); await retrato('map-anda', 0.7, 0.05, 300, 62); } }
        if (o.fase === 'grito' && !gr++) { await passa(1.0); await olhaPara(); await passa(0.2); if (comFoto) { await foto('map-grito-jogo', { painel: 1 }); await retrato('map-grito', 0.35, 0.03, 260, 70); } }
        if (o.fase === 'golpe' && !go++) { await passa(0.45); if (comFoto) await retrato('map-golpe', 1.1, 0.06, 300, 62); } } if (gr && go > 0 && k > 40) break; }
        await passa(1.5); ok(gr > 0 && go > 0, 'gritou e golpeou: ' + fases.join(' ')); ok((await onde()).hp < hp0, 'o golpe tirou vida');
      // couro e boca
      const r = await G(async () => { const g = __game, L = g.lendas, v = L.vem, d = v.d, V = g.camera.position.constructor, h0 = d.hp; v.fase = 'caca'; v.t = 0; v.proximo = 99; d.estado = 'parado'; __passa(120); d.apanha(30, d.x, d.y, d.z + 60); const couro = d.hp === h0 && d.resiste(new V(d.x, d.z + 70, d.y)); g.player.hp = 100; v.fase = 'grito'; v.t = 0; v.berrou = false; let n = 0; while (!(d.corpo.aberta > 0.5) && n++ < 120) __passa(1); const p = g.player; const de = new V(d.x + Math.cos(d.a) * 300, d.z + 80, d.y + Math.sin(d.a) * 300), bo = d.corpo.boca.clone(); return { couro, abriu: n, entra: !d.resiste(bo), voo: null }; });
      ok(r.couro, 'o couro não sente'); ok(r.entra, 'a boca aberta sente (abriu em ' + r.abriu + ' quadros)');
      await G(() => { const L = __game.lendas; while (L.vem.d.hp > 0) L.acertaBoca(L.vem, 34); }); await passa(1.8); await retrato('map-cai', 0.6, 0.08, 300, 45); await passa(3.4); console.log('  ', JSON.stringify(await onde())); ok((await onde()).fase === 'vai', 'levantou e foi embora');
      ok(await G(() => __game.world.obras.some((q) => q.item === 'garra_mapinguari')), 'a garra ficou no chão'); for (let k = 0; k < 60 && !(await onde()).nada; k++) await passa(1); ok((await onde()).nada, 'sumiu na mata');
    },
    async curupira() {
      const cam = await G(() => { const v = __game.lendas.vem; return { n: __game.lendas.pegadas.mesh.count, toca: v.toca, meio: v.rastro[v.rastro.length - 20] || v.rastro[2] }; }); console.log('  pegadas', cam.n);
      if (comFoto) { const c = await G(() => { const v = __game.lendas.vem, g = __game, i = Math.floor(v.rastro.length / 2), a = v.rastro[i], b = v.rastro[i + 2] || v.rastro[i - 2], z = g.world.field.H(...a); return { de: [a[0] - (b[0] - a[0]) * 0.8, z + 62, a[1] - (b[1] - a[1]) * 0.8], para: [b[0], z, b[1]] }; }); await foto('cur-pegadas', { ...c, fov: 50 }); }
      let viu = 0; for (let k = 0; k < 120 && viu < 1; k++) { await passa(0.25); const o = await G(() => { const v = __game.lendas.vem; return v.vulto && v.vulto.t > 0.9; }); if (o) { viu++; console.log('  ', JSON.stringify(await onde())); if (comFoto) { await foto('cur-vulto-jogo', { painel: 1 }); await retrato('cur-vulto', 0.4, 0.05, 150, 34); } } } ok(viu, 'vulto apareceu na vista');
      for (let k = 0; k < 40; k++) { await passa(0.25); const o = await onde(); if (o.fase === 'foge' && o.t > 0.7) { await retrato('cur-corre', 1.3, 0.06, 170, 32); break; } }
      await passa(5); console.log('  ', JSON.stringify(await onde())); ok(await G(() => __game.gameMap.perdido > 0.9), 'mapa perdido'); if (comFoto) await foto('cur-mapa', { painel: 1 });
      // o nó de cipó
      await G(() => { __game.mochila.poe('no_cipo', 1); }); await passa(0.2); const of = await G(() => { const a = __game.lendas.acao(); a?.faz(); return a?.texto; }); ok(of, 'oferta: ' + of); await G(() => { const g = __game, p = g.player; g.gameCam.yaw = p.angle; const a = p.angle + Math.PI; for (let r = 230; r < 420; r += 20) { const x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r; if (g.world.isFree(x, y, 14)) { Object.assign(p, { x, y, z: g.world.groundZ(x, y) }); break; } } });
      for (let k = 0; k < 80; k++) { await passa(0.5); if (await G(() => !!__game.lendas.vem.pegou)) break; } await G(() => { __game.__pn = [__game.player.x, __game.player.y]; }); console.log('  ', JSON.stringify(await onde())); ok(await G(() => __game.lendas.vem.solto), 'parou no nó e soltou o caminho'); await passa(1.2); await retrato('cur-no', 0.7, 0.15, 120, 22); await retrato('cur-rosto', 0.35, 0.05, 60, 32);
      for (let k = 0; k < 90 && !(await onde()).nada; k++) await passa(1); ok((await onde()).nada, 'foi embora'); ok(await G(() => __game.lendas.conta.divida < 100), 'a dívida baixou');
      // seguir as pegadas ao contrário
      await G(() => { __game.lendas.conta.divida = 120; __game.lendas.chama('curupira'); const g = __game, v = g.lendas.vem; Object.assign(g.player, { x: v.rastro[6][0], y: v.rastro[6][1], z: g.world.groundZ(...v.rastro[6]) }); }); await passa(1); ok(await G(() => __game.lendas.vem.naToca), 'está na toca'); await retrato('cur-toca', 0.5, 0.1, 130, 24);
      await G(() => { const g = __game, v = g.lendas.vem; Object.assign(g.player, { x: v.rastro[2][0], y: v.rastro[2][1], z: g.world.groundZ(...v.rastro[2]) }); }); await passa(1.4); await retrato('cur-encara', 0.2, 0.03, 75, 44); await olhaPara(); await passa(0.3); if (comFoto) await foto('cur-encara-jogo', { painel: 1 }); await passa(3); ok(await G(() => __game.lendas.conta.divida === 0 && __game.world.obras.some((q) => q.item === 'castanha')), 'dívida zerada e presente no chão'); for (let k = 0; k < 40 && !(await onde()).nada; k++) await passa(1);
    },
    async boitata() {
      // campo aberto com fogo posto pelo jogador
      await G(() => { __game.lendas.larga(); const g = __game, p = g.player, f = g.world.field, S = g.incendio.sim; S.seca = 0.95; let c = null; for (let r = 200; r < 9000 && !c; r += 110) for (let a = 0; a < 6.28; a += 0.25) { const x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r; if ([0, 1, 2, 3, 4, 5, 6].every((k) => { const s = S.em(Math.floor((x + Math.cos(k) * 170 * (k > 0)) / 32), Math.floor((y + Math.sin(k) * 170 * (k > 0)) / 32)); return s.capim > 0.8; })) { c = [x, y]; break; } } window.__campo = c; if (c) Object.assign(p, { x: c[0] - 260, y: c[1], z: g.world.groundZ(c[0] - 260, c[1]), vx: 0, vy: 0 }); }); ok(await G(() => !!window.__campo), 'achou capim'); for (let k = 0; k < 10; k++) { await passa(0.3); await new Promise((r) => setTimeout(r, 250)); }
      console.log('  acende:', await G(() => { const g = __game, [x, y] = window.__campo; let r = null; for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) r = g.incendio.acende(x + a * 34, y + b * 34) || r; g.lendas.conta.livre.boitata = 0; g.gameCam.yaw = g.player.angle = 0; g.lendas.horas = 5; return [r, g.incendio.sim.acesas.size, g.CLIMA.noite]; }));
      let ult = ''; const fases = []; let f1 = 0, f2 = 0, f3 = 0, ac0 = 0;
      for (let k = 0; k < 260; k++) { await passa(0.25); const o = await onde(), ac = await G(() => __game.incendio.sim.acesas.size); if (o.nada) { if (fases.length) break; continue; } if (o.fase !== ult) { ult = o.fase; fases.push(o.fase + '@' + o.tt); console.log('  ', ac, JSON.stringify(o)); ac0 ||= ac; }
        if (o.fase === 'come' && o.dp < 700 && !f1++) { await olhaPara(); await passa(0.2); if (comFoto) { await foto('boi-come-jogo', { painel: 1 }); await retrato('boi-come', 0.9, 0.35, 620, 10); } }
        if (o.fase === 'caca' && o.dp < 330 && !f2++) { console.log('  ', JSON.stringify(o)); await olhaPara(); await passa(0.1); if (comFoto) { await foto('boi-caca-jogo', { painel: 1 }); await retrato('boi-cabeca', 0.45, 0.02, 150, 40, { cabeca: 1 }); } await G(() => { __game.gameCam.yaw += 2.4; }); }
        if (args[2] === 'corre' && o.fase === 'caca') await G(() => { const g = __game, p = g.player; p.x += 14; });
        if (o.fase === 'caca' && o.t > 4 && o.aviso.includes('Quieto') && !f3++) { console.log('   parado:', JSON.stringify(o)); } }
      ok(fases.some((f) => f.startsWith('come')) && fases.some((f) => f.startsWith('caca')) && fases.some((f) => f.startsWith('vai')), 'fases: ' + fases.join(' ')); ok(await G(() => __game.incendio.sim.acesas.size) < 5, 'comeu o fogo'); console.log('  ', JSON.stringify(await onde()));
    },
  };
  await cenas[quem](); console.log('  programas', await G(() => __game.renderer.info.programs.length));
};
