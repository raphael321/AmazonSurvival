import * as THREE from 'three';

// Texturas fotográficas (Poly Haven / ambientCG, CC0; ver tools/blender/texturas.py).
// Existem na hora com uma cor lisa e trocam pela imagem quando ela chega (sem tela preta).
const LISTA = {
  folhagem: ['#35502a', 1], longe: ['#2c4524', 1], // o céu é calculado (sky.js)
  casca_clara: ['#8c8478', 1], casca_rugosa: ['#75695a', 1], casca_escura: ['#5a4c3e', 1], casca_palmeira: ['#6a5c50', 1],
  casca_clara_n: ['#8080ff', 0], casca_rugosa_n: ['#8080ff', 0], casca_escura_n: ['#8080ff', 0], casca_palmeira_n: ['#8080ff', 0],
  chao_folhas: ['#5d4a34', 1], chao_musgo: ['#5a5236', 1], chao_lama: ['#5b4a38', 1], chao_areia: ['#c0aa88', 1], chao_rocha: ['#6d6a5c', 1], chao_capim: ['#5b6238', 1],
  chao_folhas_n: ['#8080ff', 0], chao_rocha_n: ['#8080ff', 0],
  scan_anthurium_botany_01_S: ['#35502a', 1], scan_calathea_orbifolia_01_S: ['#35502a', 1], scan_fern_02_S: ['#35502a', 1], scan_potted_plant_02_S: ['#35502a', 1],
  scan_pachira_aquatica_01_B: ['#5a4c3e', 1], scan_pachira_aquatica_01_S: ['#35502a', 1], scan_rock_moss_set_02_R: ['#6d6a5c', 1],
  scan_dead_tree_trunk_R: ['#5a4c3e', 1], scan_dead_tree_trunk_02_R: ['#5a4c3e', 1], scan_boulder_01_R: ['#6d6a5c', 1],
};
export const TEX = {};
for (const [nome, [cor, srgb]] of Object.entries(LISTA)) {
  const n = parseInt(cor.slice(1), 16), px = new Uint8ClampedArray(16);
  for (let i = 0; i < 4; i++) px.set([n >> 16, (n >> 8) & 255, n & 255, 255], i * 4);
  const t = (TEX[nome] = new THREE.Texture(new ImageData(px, 2, 2)));
  t.wrapS = t.wrapT = nome === 'longe' || nome === 'folhagem' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (nome === 'ceu') t.wrapT = THREE.ClampToEdgeWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.flipY = false;
  t.anisotropy = nome.startsWith('chao') || nome.startsWith('casca') ? 4 : 2;
  t.generateMipmaps = nome !== 'ceu';
  t.minFilter = nome === 'ceu' ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
}

export async function carregaTexturas(base = '') {
  await Promise.all(Object.keys(LISTA).map(async (nome) => {
    const f = `assets/tex/${nome}.webp`, b64 = window.__EMBEDDED_ASSETS && window.__EMBEDDED_ASSETS[f];
    const blob = b64 ? new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'image/webp' }) : await (await fetch(base + f)).blob();
    const bmp = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const t = TEX[nome];
    t.dispose(); // tamanho mudou: a GPU precisa alocar de novo
    t.image = bmp;
    t.needsUpdate = true;
  }));
}
