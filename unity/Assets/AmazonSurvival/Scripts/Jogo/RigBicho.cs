using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.Animations;
using UnityEngine.Playables;

namespace AmazonSurvival
{
    /// <summary>
    /// Dá vida ao esqueleto dos animais. Onde o modelo traz uma animação de andar, ela toca no ritmo do passo;
    /// onde não traz, pernas, pescoço, cauda e coluna são movidos por código. Modelo sem ossos balança o corpo todo.
    /// </summary>
    public sealed class RigBicho
    {
        sealed class Osso { public Transform t; public Quaternion descanso; public Vector3 lado, cima, pos; }
        sealed class Perna { public Osso[] o; public bool frente; public float fase; }

        readonly Transform raiz, modelo;
        readonly List<Osso> todos = new List<Osso>(), pescoco = new List<Osso>(), cauda = new List<Osso>(), coluna = new List<Osso>();
        readonly List<Perna> pernas = new List<Perna>();
        readonly bool serpente;
        readonly PlayableGraph grafo;
        readonly AnimationClipPlayable clipe;
        readonly bool temClipe;
        public bool TemOssos => todos.Count > 0;
        float fase, rasteja, olha, vira;
        public float virada;

        public RigBicho(Transform raiz, Transform modelo, AnimationClip andar, bool serpente)
        {
            this.raiz = raiz; this.modelo = modelo; this.serpente = serpente;
            var pele = modelo.GetComponentInChildren<SkinnedMeshRenderer>();
            if (pele)
            {
                var nomes = new Dictionary<string, Osso>();
                foreach (var b in pele.bones)
                {
                    if (!b) continue;
                    var inv = Quaternion.Inverse(b.rotation);
                    var o = new Osso { t = b, descanso = b.localRotation, lado = inv * raiz.right, cima = inv * raiz.up, pos = raiz.InverseTransformPoint(b.position) };
                    todos.Add(o);
                    string n = b.name; int k = n.LastIndexOf(':'); if (k >= 0) n = n.Substring(k + 1);
                    nomes[n] = o;
                }
                Osso A(string n) => nomes.TryGetValue(n, out var o) ? o : null;
                foreach (var pre in new[] { "0", "1" })
                    foreach (var s in new[] { "Left", "Right" })
                    {
                        var c = Enumerable.Range(0, 4).Select(i => A($"{pre}_{s}_Limb_{i}")).Where(o => o != null).ToArray();
                        if (c.Length >= 3) pernas.Add(new Perna { o = c, fase = s == "Left" ? 0 : 0.5f });
                    }
                if (pernas.Count > 0)
                {
                    float meio = pernas.Average(p => p.o[0].pos.z);
                    foreach (var p in pernas) { p.frente = pernas.Count > 2 && p.o[0].pos.z > meio; if (p.frente) p.fase += 0.25f; }
                }
                for (int i = 0; i < 3; i++) { if (A("Head_" + i) != null) pescoco.Add(A("Head_" + i)); if (A("Tail_" + i) != null) cauda.Add(A("Tail_" + i)); }
                if (serpente) coluna.AddRange(nomes.Where(x => x.Key != "Root" && !x.Key.StartsWith("Head")).Select(x => x.Value).OrderByDescending(o => o.pos.z));
            }
            var anim = modelo.GetComponentInChildren<Animator>();
            if (andar && anim && todos.Count > 0)
            {
                anim.applyRootMotion = false;
                anim.cullingMode = AnimatorCullingMode.AlwaysAnimate;
                grafo = PlayableGraph.Create("Bicho");
                grafo.SetTimeUpdateMode(DirectorUpdateMode.Manual);
                clipe = AnimationClipPlayable.Create(grafo, andar);
                AnimationPlayableOutput.Create(grafo, "Corpo", anim).SetSourcePlayable(clipe);
                grafo.Play();
                temClipe = true;
            }
            else if (anim) anim.enabled = false;
        }

        // mesmos ângulos da versão do navegador; o sinal troca porque o Unity usa a mão esquerda
        static void Gira(Osso o, Vector3 eixo, float rad) { if (o != null && rad != 0) o.t.localRotation *= Quaternion.AngleAxis(-rad * Mathf.Rad2Deg, eixo); }

        public struct Pose { public float vel, andar, correr, deita, ruge, come, agacha, t; public int id; }

        public void Anima(in Pose p, float dt, float comprimento)
        {
            float mov = Mathf.Clamp01(p.vel / 0.3f), corre = Mathf.InverseLerp(p.andar, p.correr, p.vel);
            fase += p.vel * dt / (comprimento * Mathf.Lerp(0.42f, 0.75f, corre));
            vira = Mathf.Lerp(vira, Mathf.Clamp(-virada * 0.4f, -0.5f, 0.5f), dt * 5);
            if (!TemOssos)
            {
                // sem ossos: o corpo sobe e desce com o passo e pende para os lados
                float s = Mathf.Sin(fase * Mathf.PI * 2), a = mov * (0.5f + corre);
                modelo.localRotation = Quaternion.Euler(Mathf.Abs(s) * 1.6f * a + p.ruge * -9 + p.come * 13, serpente ? Mathf.Sin(p.t * 3) * 5 * mov : s * 2.2f * a, s * 2.4f * a);
                modelo.localPosition = Vector3.up * (Mathf.Abs(Mathf.Cos(fase * Mathf.PI * 2)) * 0.018f * comprimento * a - p.deita * 0.1f * comprimento);
                return;
            }
            if (temClipe)
            {
                clipe.SetSpeed(1);
                foreach (var o in todos) o.t.localRotation = o.descanso;
                grafo.Evaluate(dt * Mathf.Clamp(p.vel / p.andar, 0.3f, 2.8f) * mov);
                float w = mov * (1 - p.deita);
                if (w < 0.999f) foreach (var o in todos) o.t.localRotation = Quaternion.Slerp(o.descanso, o.t.localRotation, w);
            }
            else
            {
                foreach (var o in todos) o.t.localRotation = o.descanso;
                float amp = (0.38f + corre * 0.25f) * mov * (1 - p.deita);
                foreach (var l in pernas)
                {
                    float ph = Mathf.PI * 2 * (fase + l.fase), s = Mathf.Sin(ph), ergue = Mathf.Max(0, Mathf.Cos(ph));
                    Gira(l.o[0], l.o[0].lado, -s * amp);
                    Gira(l.o[1], l.o[1].lado, (l.frente ? -1 : 1) * ergue * amp * 0.9f);
                    Gira(l.o[2], l.o[2].lado, (l.frente ? 1 : -1) * ergue * amp * 0.6f);
                }
            }
            if (p.deita > 0.01f)
                foreach (var l in pernas) { Gira(l.o[0], l.o[0].lado, (l.frente ? -0.9f : 0.9f) * p.deita); Gira(l.o[1], l.o[1].lado, (l.frente ? 1.5f : -1.5f) * p.deita); }
            if (serpente)
            {
                rasteja += p.vel * dt * 1.7f + dt * 0.4f * (1 - p.deita);
                float amp = 0.1f + 0.22f * mov;
                for (int i = 0; i < coluna.Count; i++) Gira(coluna[i], coluna[i].cima, Mathf.Sin(rasteja * 2.2f - i * 0.75f) * amp + vira * 0.25f);
            }
            else
                for (int i = 0; i < cauda.Count; i++)
                {
                    Gira(cauda[i], cauda[i].cima, Mathf.Sin(p.t * (1.4f + corre * 3) - i * 0.9f) * (0.1f + 0.06f * i) * (1 - p.deita * 0.8f) + vira * (0.4f + i * 0.3f));
                    Gira(cauda[i], cauda[i].lado, -p.deita * 0.15f);
                }
            float alvo = p.ruge * 0.35f - p.come * 0.45f - p.deita * 0.25f - p.agacha * 0.15f + Mathf.Sin(p.t * 0.7f) * 0.03f;
            olha = Mathf.Lerp(olha, alvo, dt * 5);
            float lado = Mathf.Sin(p.t * 0.4f + p.id) * 0.25f * (1 - mov) * (1 - p.deita) + p.ruge * Mathf.Sin(p.t * 34) * 0.06f;
            foreach (var o in pescoco) { Gira(o, o.lado, olha / pescoco.Count); Gira(o, o.cima, lado / pescoco.Count); }
        }

        public void Solta() { if (temClipe && grafo.IsValid()) grafo.Destroy(); }
    }
}
