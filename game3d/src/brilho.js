// Brilho de superfície para os materiais Lambert do cenário: reflexo do sol (com a sombra já
// descontada) e um véu do céu nos ângulos rasantes. Entra em <lights_fragment_end>.
// lustro: 0 fosco a 1 encerado · liso: 0 espalhado a 1 espelhado (molhado).
export const BRILHO = (lustro, liso, n = 'normal') => /* glsl */ `
  {
    vec3 bV = normalize(vViewPosition), bN = ${n};
    float bF = pow(1.0 - min(abs(dot(bN, bV)), 1.0), 5.0), bG = ${lustro}, bL = ${liso};
    #if NUM_DIR_LIGHTS > 0
      vec3 bH = normalize(directLight.direction + bV);
      float bE = exp2(3.0 + 5.0 * bL);
      totalEmissiveRadiance += directLight.color * pow(clamp(dot(bN, bH), 0.0, 1.0), bE) * (bE + 8.0) * 0.0040 * (0.3 + bF) * clamp(dot(bN, directLight.direction) * 4.0, 0.0, 1.0) * bG;
    #endif
    #if NUM_HEMI_LIGHTS > 0
      totalEmissiveRadiance += hemisphereLights[0].skyColor * (0.004 + 0.075 * bF) * bG * (0.3 + bL);
    #endif
  }`;
