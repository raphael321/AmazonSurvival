// Quanto do Mapinguari aparece da câmera de quem joga, na mata fechada. Cena para aberto.mjs (mesma PORTA):
// PORTA=9333 node tools/estudio/aberto.mjs <saída> tools/estudio/lendas-vista.js [grito|caca] [distância] [quantos lugares] [nome]
// Fotografa com e sem o bicho, e só ele, e conta os pontos: visível = o que muda com ele / o que ele ocuparia sem mata nenhuma.
export default async ({ G, passa, foto, ok, args }) => {
  const [fase = 'grito', longe = 480, n = 3, nome = 'v', como = ''] = args; let soma = 0;
  if (como === 'antes') await G(() => { const L = __game.lendas; L.abreMata = () => { L.ombro = L.zoom = 0; }; L.aVista = () => true; }); // sem a câmera por cima do ombro nem a mata que se curva
  await passa(0.1); await G(() => {
    const g = __game, p = g.player, f = g.world.field; g.lendas.larga(); g.tempo.pula('sol', 10); window.__lug = window.__lug0 ||= (() => { const L = [];
      for (let r = 700; r < 9000 && L.length < 8; r += 210) for (let a = r % 7; a < r % 7 + 6.28 && L.length < 8; a += 0.7) { const x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r, X = x + 480, bom = (x, y) => f.habitat(x, y) === 'terra' && f.forest(x, y) && f.slope(x, y) < 0.25 && g.world.isFree(x, y, 30); if (bom(x, y) && bom(X, y) && bom(x + 240, y) && !L.some((q) => Math.hypot(q[0] - x, q[1] - y) < 500)) L.push([x, y]); } return L; })();
    window.__pix = () => { const a = g.renderer.domElement, o = document.createElement('canvas'); o.width = 480; o.height = 270; const x = o.getContext('2d', { willReadFrequently: true }); x.drawImage(a, 0, 0, 480, 270); return x.getImageData(0, 0, 480, 270).data; };
  });
  for (let k = 0; k < +n; k++) {
    await G(([k]) => { const g = __game, p = g.player, [x, y] = __lug[k]; g.lendas.larga(); p.hp = p.maxHp; Object.assign(p, { x, y, z: g.world.groundZ(x, y), vx: 0, vy: 0, vz: 0, angle: 0 }); g.gameCam.yaw = 0; g.gameCam.pitch = 0.12; }, [k]);
    for (let q = 0; q < 6; q++) { await passa(0.4); await new Promise((r) => setTimeout(r, 200)); }
    const e = await G(async ([fase, longe]) => {
      const g = __game, L = g.lendas, p = g.player; L.chama('mapinguari'); const v = L.vem, d = v.d; L.poeEm(d, p.x + longe, p.y); d.a = Math.PI; v.fase = 'caca'; v.t = 0; v.tt = 20; v.fedor = true; v.proximo = fase === 'grito' ? 0 : 99;
      let q = 0; if (fase === 'grito') { while (q++ < 700 && !(v.fase === 'grito' && v.t > 1.3)) { p.hp = p.maxHp; g.gameCam.yaw = p.angle = Math.atan2(d.y - p.y, d.x - p.x); __passa(1); } } else for (; q < 40; q++) __passa(1);
      return { fase: v.fase, t: +v.t.toFixed(2), esperou: +(q / 60).toFixed(1), dp: Math.round(Math.hypot(d.x - p.x, d.y - p.y)), aberta: +(d.corpo.aberta || 0).toFixed(2) };
    }, [fase, +longe]);
    await foto(`${nome}${k}`, { painel: 1 });
    const r = await G(() => {
      const g = __game, C = g.lendas.corpos.mapinguari.group, S = g.scene || C.parent, R = (n) => { for (let i = 0; i < n; i++) g.__r(...__arg); return __pix(); };
      const com = R(3); C.visible = false; const sem = R(5); C.visible = true;
      // o corpo sozinho, sem nada na frente: a silhueta que ele teria
      const rt = new g.pos.rt.constructor(480, 270), cena = new S.constructor(), pai = C.parent, buf = new Uint8Array(480 * 270 * 4);
      cena.add(C); const antes = g.renderer.getRenderTarget(); g.renderer.setRenderTarget(rt); g.renderer.setClearColor(0, 0); g.renderer.clear(); g.renderer.render(cena, g.camera); g.renderer.readRenderTargetPixels(rt, 0, 0, 480, 270, buf); g.renderer.setRenderTarget(antes); pai.add(C);
      let inteiro = 0, visivel = 0, boca = 0, bocaVe = 0; const O = g.lendas.corpos.mapinguari.boca, c0 = O.clone().project(g.camera), c1 = O.clone(); c1.y += 18; c1.project(g.camera); const bx = (c0.x + 1) * 240, by = (c0.y + 1) * 135, ry = Math.abs(c1.y - c0.y) * 135, rx = ry * 0.55; // a boca: um oval em volta do meio dela
      for (let y = 0; y < 270; y++) for (let x = 0; x < 480; x++) if (buf[(y * 480 + x) * 4 + 3] > 0) { const nb = ((x - bx) / rx) ** 2 + ((y - by) / ry) ** 2 < 1; inteiro++; if (nb) boca++; const i = ((269 - y) * 480 + x) * 4; if (Math.abs(com[i] - sem[i]) + Math.abs(com[i + 1] - sem[i + 1]) + Math.abs(com[i + 2] - sem[i + 2]) > 21) { visivel++; if (nb) bocaVe++; } } rt.dispose();
      return { visivel, inteiro, boca, bocaVe };
    }); const f = r.visivel / Math.max(1, r.inteiro); soma += f; console.log('  ', k, JSON.stringify(e), JSON.stringify(r), 'aparece', Math.round(f * 100) + '% do corpo,', Math.round((100 * r.bocaVe) / Math.max(1, r.boca)) + '% da boca');
  }
  console.log('média', Math.round((soma / n) * 100) + '%'); await G(() => __game.lendas.larga());
};
