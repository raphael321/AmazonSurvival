using UnityEngine;
using UnityEngine.InputSystem;

namespace AmazonSurvival
{
    /// <summary>Câmera em terceira pessoa, por cima do ombro, que não atravessa parede nem tronco.</summary>
    [DefaultExecutionOrder(100)]
    public sealed class Camera3 : MonoBehaviour
    {
        public float yaw, pitch = 12, sensibilidade = 0.11f;
        float dist = 3.4f, tremor, giroRetrato;
        Vector3 foco;
        Camera cam;

        void Awake() => cam = GetComponent<Camera>();
        public Quaternion Giro => Quaternion.Euler(pitch, yaw, 0);
        public Vector3 FrentePlana => Quaternion.Euler(0, yaw, 0) * Vector3.forward;
        public void Treme(Vector3 p, float f) => tremor = Mathf.Max(tremor, f * Mathf.InverseLerp(40, 3, Vector3.Distance(p, transform.position)));

        void LateUpdate()
        {
            var j = Jogo.I.jogador;
            if (!j) return;
            var fase = Jogo.I.fase;
            float dt = Time.unscaledDeltaTime;
            if (fase != Fase.Jogando && fase != Fase.Morto) { Retrato(j, fase, dt); return; }
            bool livre = !Jogo.I.ui.Aberta;
            if (livre && Mouse.current != null)
            {
                var d = Mouse.current.delta.ReadValue() * sensibilidade * (j.mirando ? 0.55f : 1);
                yaw += d.x;
                pitch = Mathf.Clamp(pitch - d.y, -55, 78);
            }
            float corpo = j.montaria ? j.montaria.especie.comprimento : 0;
            float alvoDist = j.mirando ? 1.7f : 3.4f + corpo * 0.7f, lado = j.mirando ? 0.62f : corpo > 0 ? 0 : 0.42f;
            cam.fieldOfView = Mathf.Lerp(cam.fieldOfView, j.mirando ? 46 : j.correndo ? 66 : 61, dt * 7);
            var alvo = j.transform.position + Vector3.up * (j.nadando ? 1.25f : 1.55f + corpo * 0.12f);
            foco = (foco - alvo).sqrMagnitude > 100 ? alvo : Vector3.Lerp(foco, alvo, 1 - Mathf.Exp(-dt * 18));
            var g = Giro;
            var ombro = foco + g * Vector3.right * lado;
            if (Physics.Linecast(foco, ombro, out var o, Physics.DefaultRaycastLayers, QueryTriggerInteraction.Ignore) && !Dono(o.collider, j)) ombro = Vector3.Lerp(foco, o.point, 0.7f);
            float d1 = alvoDist;
            foreach (var h in Physics.SphereCastAll(ombro, 0.22f, g * Vector3.back, alvoDist, Physics.DefaultRaycastLayers, QueryTriggerInteraction.Ignore))
                if (h.distance > 0 && h.distance < d1 && !Dono(h.collider, j)) d1 = h.distance;
            dist = d1 < dist ? d1 : Mathf.Lerp(dist, d1, dt * 5);
            var p = ombro + g * Vector3.back * dist;
            float chao = Jogo.I.mundo.Altura(p.x, p.z) + 0.2f;
            if (p.y < chao) p.y = chao;
            tremor = Mathf.MoveTowards(tremor, 0, dt * 0.9f);
            float t = Time.unscaledTime * 34;
            transform.SetPositionAndRotation(p, g * Quaternion.Euler((Mathf.PerlinNoise(t, 0) - 0.5f) * tremor * 9, (Mathf.PerlinNoise(0, t) - 0.5f) * tremor * 9, 0));
        }

        static bool Dono(Collider c, Jogador j) => j.montaria && c.GetComponentInParent<Criatura>() == j.montaria;

        // menu e criação do personagem: a câmera olha para o sobrevivente
        void Retrato(Jogador j, Fase fase, float dt)
        {
            bool criando = fase == Fase.Criando;
            if (criando && Mouse.current != null && Mouse.current.rightButton.isPressed) giroRetrato += Mouse.current.delta.ReadValue().x * 0.4f;
            float a = criando ? j.transform.eulerAngles.y + 180 + giroRetrato : j.transform.eulerAngles.y + 160 + Mathf.Sin(Time.unscaledTime * 0.07f) * 30, d = criando ? 2.7f : 4.4f;
            var g = Quaternion.Euler(criando ? 6 : 9, a, 0);
            var f = j.transform.position + Vector3.up * (criando ? 1.0f : 1.5f);
            var p = f + g * Vector3.back * d + g * Vector3.right * (criando ? 0.55f : 1.1f);
            p.y = Mathf.Max(p.y, Mathf.Max(0.3f, Jogo.I.mundo.Altura(p.x, p.z) + 0.3f));
            transform.SetPositionAndRotation(p, g);
            cam.fieldOfView = 48;
            foco = f;
        }
    }
}
