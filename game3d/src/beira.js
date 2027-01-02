// Faixa molhada da margem: chão, pedras e troncos perto da água ficam escuros e lisos.
// molhaBeira(posição no mundo, tempo) = 0 seco a 1 encharcado; a linha é irregular e segue a marola.
export const BEIRA_GLSL = /* glsl */ `
uniform float uNivel;
float molhaBeira(vec3 w, float t) {
  float ir = sin(w.x * 0.047 + 1.7 * sin(w.z * 0.031)) + 0.6 * sin(w.z * 0.083 + 1.3 * sin(w.x * 0.061));
  float linha = uNivel + 10.0 + 2.6 * ir + 0.8 * sin(t * 0.9 + w.x * 0.013 + w.z * 0.017);
  return smoothstep(linha + 5.0, linha - 2.0, w.y);
}`;
