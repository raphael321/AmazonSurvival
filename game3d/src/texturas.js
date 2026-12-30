import * as THREE from 'three';
import { MEGASCANS } from './megascans-meta.js';

// Texturas fotográficas (Poly Haven / ambientCG, CC0; ver tools/blender/texturas.py).
// Existem na hora com uma cor lisa e trocam pela imagem quando ela chega (sem tela preta).
const LISTA = {
  folhagem: ['#35502a', 1], longe: ['#2c4524', 1], // o céu é calculado (sky.js)
  casca_clara: ['#8c8478', 1], casca_rugosa: ['#75695a', 1], casca_escura: ['#5a4c3e', 1], casca_palmeira: ['#6a5c50', 1], casca_anel: ['#857d70', 1],
  chao_folhas: ['#5d4a34', 1], chao_musgo: ['#5a5236', 1], chao_lama: ['#5b4a38', 1], chao_areia: ['#c0aa88', 1], chao_rocha: ['#6d6a5c', 1], chao_capim: ['#5b6238', 1],
  scan_anthurium_botany_01_S: ['#35502a', 1], scan_calathea_orbifolia_01_S: ['#35502a', 1], scan_fern_02_S: ['#35502a', 1], scan_potted_plant_02_S: ['#35502a', 1],
  scan_pachira_aquatica_01_B: ['#5a4c3e', 1], scan_pachira_aquatica_01_S: ['#35502a', 1], scan_rock_moss_set_02_R: ['#6d6a5c', 1],
  scan_dead_tree_trunk_R: ['#5a4c3e', 1], scan_dead_tree_trunk_02_R: ['#5a4c3e', 1], scan_boulder_01_R: ['#6d6a5c', 1],
  ...Object.fromEntries(Object.entries(MEGASCANS).map(([n, cor]) => [n, [cor, 1]])),
};
// relevo e aspereza (nome_nr.webp) de tudo o que é visto de perto; o chão usa uma pilha (CHAO_NR)
export const CAMADAS = ['chao_folhas', 'chao_musgo', 'chao_capim', 'chao_lama', 'chao_areia', 'chao_rocha'];
for (const n of Object.keys(LISTA)) if (n !== 'longe' && !CAMADAS.includes(n)) LISTA[n + '_nr'] = ['#8080cc', 0];
export const TEX = {};
// as seis texturas de relevo do chão numa pilha só: ocupa uma vaga de textura em vez de seis
const LADO = 1024, neutro = new Uint8Array(CAMADAS.length * 4).map((_, i) => [128, 128, 210, 255][i % 4]);
export const CHAO_NR = new THREE.DataArrayTexture(neutro, 1, 1, CAMADAS.length);
CHAO_NR.wrapS = CHAO_NR.wrapT = THREE.RepeatWrapping;
CHAO_NR.magFilter = THREE.LinearFilter;
CHAO_NR.minFilter = THREE.LinearMipmapLinearFilter;
CHAO_NR.generateMipmaps = true;
CHAO_NR.anisotropy = 4;
CHAO_NR.needsUpdate = true;
for (const [nome, [cor, srgb]] of Object.entries(LISTA)) {
  const n = parseInt(cor.slice(1), 16), px = new Uint8ClampedArray(16);
  for (let i = 0; i < 4; i++) px.set([n >> 16, (n >> 8) & 255, n & 255, 255], i * 4);
  const t = (TEX[nome] = new THREE.Texture(new ImageData(px, 2, 2)));
  t.wrapS = t.wrapT = nome === 'longe' || nome.startsWith('folhagem') ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (nome === 'ceu') t.wrapT = THREE.ClampToEdgeWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.flipY = false;
  t.anisotropy = nome.startsWith('chao') || nome.startsWith('casca') ? 4 : 2;
  t.generateMipmaps = nome !== 'ceu';
  t.minFilter = nome === 'ceu' ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
}

async function imagem(nome, base) {
  const f = `assets/tex/${nome}.webp`, b64 = window.__EMBEDDED_ASSETS && window.__EMBEDDED_ASSETS[f];
  const blob = b64 ? new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'image/webp' }) : await (await fetch(base + f)).blob();
  return createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

export async function carregaTexturas(base = '') {
  const pilha = Promise.all(CAMADAS.map((n) => imagem(n + '_nr', base))).then((bs) => {
    const c = new OffscreenCanvas(LADO, LADO), x = c.getContext('2d', { willReadFrequently: true }), d = new Uint8Array(LADO * LADO * 4 * bs.length);
    bs.forEach((b, i) => { x.drawImage(b, 0, 0, LADO, LADO); d.set(x.getImageData(0, 0, LADO, LADO).data, i * LADO * LADO * 4); b.close(); });
    CHAO_NR.dispose();
    CHAO_NR.image = { data: d, width: LADO, height: LADO, depth: bs.length };
    CHAO_NR.onUpdate = () => { CHAO_NR.image.data = null; CHAO_NR.onUpdate = null; }; // já está na placa
    CHAO_NR.needsUpdate = true;
  });
  await Promise.all(Object.keys(LISTA).map(async (nome) => {
    const bmp = await imagem(nome, base);
    const t = TEX[nome];
    t.dispose(); // tamanho mudou: a GPU precisa alocar de novo
    t.image = bmp;
    t.needsUpdate = true;
  }));
  await pilha;
}
