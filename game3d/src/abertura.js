import * as THREE from 'three';

// Tela de abertura: cobre o jogo enquanto os arquivos chegam e a placa de vídeo prepara shaders e
// texturas. Sem isto o primeiro bicho ou planta que entra na vista trava a imagem por quase um segundo.
const ESPERA_MAX = 45000;

export function abertura({ renderer, scene, camera, alvo, cargas, passes = () => [], ensaio = () => 9 }) {
  const t0 = performance.now(), tempos = (window.__abertura = {}), marca = (n) => { tempos[n] = Math.round(performance.now() - t0); };
  const d = document.createElement('div');
  d.innerHTML = '<b>Amazon Survival</b><span>Preparando a mata</span><i><u></u></i>';
  d.style.cssText = 'position:fixed;inset:0;z-index:5;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:#0d140f;color:#dfe6d6;font:15px system-ui,sans-serif;transition:opacity .7s;pointer-events:none';
  d.querySelector('b').style.cssText = 'font-size:26px;letter-spacing:.06em';
  d.querySelector('i').style.cssText = 'width:200px;height:3px;background:#263227;border-radius:2px;overflow:hidden';
  const barra = d.querySelector('u');
  barra.style.cssText = 'display:block;height:100%;width:4%;background:#8fae6b;transition:width .4s';
  document.body.append(d);
  let n = 0;
  for (const c of cargas) c.finally(() => { barra.style.width = `${4 + (76 * ++n) / cargas.length}%`; });

  const prepara = async () => {
    ensaio(1); await quadros(3); // toda peça passa a existir, ainda sem aparecer
    const vistas = new Set();
    scene.traverse((o) => {
      for (const m of o.material ? [o.material].flat() : []) for (const v of [...Object.values(m), ...Object.values(m.uniforms || {}).map((u) => u?.value)]) if (v?.isTexture && !v.isRenderTargetTexture && v.image && !vistas.has(v)) { vistas.add(v); renderer.initTexture(v); }
    });
    // o programa depende de para onde se desenha: prepara com o alvo do jogo, não com a tela
    const antes = renderer.getRenderTarget(), escondidos = [];
    scene.traverse((o) => { if (!o.visible && o.isMesh) { o.visible = true; escondidos.push(o); } });
    renderer.setRenderTarget(alvo());
    marca('texturas');
    const feito = [renderer.compileAsync(scene, camera)];
    for (const [cena, cam, rt] of passes()) { renderer.setRenderTarget(rt); feito.push(renderer.compileAsync(cena, cam)); }
    renderer.setRenderTarget(antes);
    for (const o of escondidos) o.visible = false;
    marca('pedidos');
    await Promise.all(feito);
    marca('shaders');
    // desenha de verdade o que ainda não apareceu: as sombras e as malhas só sobem para a placa assim
    ensaio(2);
    while (ensaio(2) < 5) await quadros(1);
    ensaio(0);
    marca('ensaio');
  };
  const limite = new Promise((r) => setTimeout(r, ESPERA_MAX));
  const quadros = (k) => new Promise((r) => { const f = () => (k-- > 0 ? setTimeout(f, 16) : r()); f(); });
  return Promise.race([limite, Promise.allSettled(cargas).then(() => { marca('cargas'); return quadros(30); }).then(prepara).then(() => { barra.style.width = '100%'; return quadros(20); })])
    .catch((e) => console.warn('abertura', e))
    
    .finally(() => { marca('fim'); d.style.opacity = 0; setTimeout(() => d.remove(), 750); });
}
