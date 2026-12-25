using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;

namespace AmazonSurvival
{
    /// <summary>Sol, lua, neblina da manhã, vento e a cor da água do rio em que o jogador está.</summary>
    public sealed class Ceu : MonoBehaviour
    {
        public Light sol, lua;
        public Volume volume;
        public WaterSurface agua;
        [Range(0, 2)] public float vento = 1;
        Fog neblina;
        float tipo = -1;
        static readonly int VENTO = Shader.PropertyToID("_VentoForca"), PISA = Shader.PropertyToID("_VentoPisa");

        // barrenta (Solimões) e preta-azulada (Negro)
        static readonly Color BARRO_R = new Color(0.46f, 0.31f, 0.15f), BARRO_S = new Color(0.36f, 0.22f, 0.10f), AZUL_R = new Color(0.03f, 0.36f, 0.50f), AZUL_S = new Color(0.0f, 0.15f, 0.22f);

        void Start() { if (volume) volume.profile.TryGet(out neblina); }

        void Update()
        {
            if (Jogo.I == null || Jogo.I.relogio == null) return;
            float h = Jogo.I.relogio.hora, ang = (h - 6) * 15; // 0 = nascer, 90 = meio-dia, 180 = pôr do sol
            float alt = Mathf.Sin(ang * Mathf.Deg2Rad);
            bool dia = alt > -0.03f;
            if (sol)
            {
                sol.transform.rotation = Quaternion.Euler(0, 24, 0) * Quaternion.Euler(ang, -90, 0);
                sol.intensity = 95000 * Mathf.SmoothStep(0, 1, Mathf.InverseLerp(-0.03f, 0.35f, alt));
                sol.colorTemperature = Mathf.Lerp(2600, 5900, Mathf.InverseLerp(0, 0.45f, alt));
                sol.enabled = dia;
                sol.shadows = LightShadows.Soft;
            }
            if (lua)
            {
                lua.transform.rotation = Quaternion.Euler(0, 24, 0) * Quaternion.Euler(Mathf.Clamp(ang - 180 < 0 ? ang + 180 : ang - 180, 25, 155), -90, 0);
                lua.enabled = !dia;
                lua.shadows = LightShadows.Soft;
            }
            if (neblina)
            {
                // a mata amanhece com neblina baixa e limpa ao meio-dia
                float manha = Mathf.Exp(-Mathf.Pow((h - 6.8f) / 1.7f, 2)), noite = Jogo.I.relogio.Noite ? 1 : 0;
                neblina.meanFreePath.value = Mathf.Lerp(420, 95, Mathf.Max(manha, noite * 0.35f));
            }
            Shader.SetGlobalFloat(VENTO, vento * (0.75f + 0.5f * Mathf.PerlinNoise(Time.time * 0.05f, 3)));
            if (Jogo.I.jogador)
            {
                var p = Jogo.I.jogador.transform.position;
                Shader.SetGlobalVector(PISA, new Vector4(p.x, p.y, p.z, 1));
                if (agua)
                {
                    float alvo = Jogo.I.mundo.TipoAgua(p.x, p.z);
                    tipo = tipo < 0 ? alvo : Mathf.MoveTowards(tipo, alvo, Time.deltaTime * 0.15f);
                    agua.refractionColor = Color.Lerp(BARRO_R, AZUL_R, tipo);
                    agua.scatteringColor = Color.Lerp(BARRO_S, AZUL_S, tipo);
                    agua.absorptionDistance = Mathf.Lerp(0.45f, 3.2f, tipo);
                }
            }
        }
    }
}
