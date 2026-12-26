using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Animations;
using UnityEngine.Playables;

namespace AmazonSurvival
{
    /// <summary>
    /// Toca os clipes do personagem sem Animator Controller: camada 0 = corpo todo (andar, correr, nadar),
    /// camada 1 = da cintura para cima (golpes, beber, coletar em movimento).
    /// </summary>
    public sealed class Animador : IDisposable
    {
        readonly PlayableGraph grafo;
        readonly AnimationLayerMixerPlayable camadas;
        readonly AnimationMixerPlayable[] mix = new AnimationMixerPlayable[2];
        readonly AnimationClipPlayable[][] tocando = new AnimationClipPlayable[2][];
        readonly float[][] peso = new float[2][];
        readonly int[] atual = { -1, -1 };
        readonly float[] mistura = { 0.18f, 0.1f };
        readonly Dictionary<string, int> indice = new Dictionary<string, int>();
        readonly AnimationClip[] clipes;
        float pesoCima;

        public Animador(Animator animator, AnimationClip[] c, Transform cintura)
        {
            clipes = c;
            animator.applyRootMotion = false;
            animator.cullingMode = AnimatorCullingMode.AlwaysAnimate;
            grafo = PlayableGraph.Create("Personagem");
            grafo.SetTimeUpdateMode(DirectorUpdateMode.GameTime);
            camadas = AnimationLayerMixerPlayable.Create(grafo, 2);
            for (int k = 0; k < 2; k++)
            {
                mix[k] = AnimationMixerPlayable.Create(grafo, c.Length);
                tocando[k] = new AnimationClipPlayable[c.Length];
                peso[k] = new float[c.Length];
                for (int i = 0; i < c.Length; i++)
                {
                    tocando[k][i] = AnimationClipPlayable.Create(grafo, c[i]);
                    grafo.Connect(tocando[k][i], 0, mix[k], i);
                    mix[k].SetInputWeight(i, 0);
                    indice[c[i].name] = i;
                }
                grafo.Connect(mix[k], 0, camadas, k);
            }
            camadas.SetInputWeight(0, 1);
            camadas.SetInputWeight(1, 0);
            // máscara: só os ossos da cintura para cima
            var ossos = animator.GetComponentsInChildren<Transform>(true);
            mascara = new AvatarMask { transformCount = ossos.Length };
            for (int i = 0; i < ossos.Length; i++)
            {
                mascara.SetTransformPath(i, Caminho(ossos[i], animator.transform));
                mascara.SetTransformActive(i, cintura && ossos[i].IsChildOf(cintura));
            }
            camadas.SetLayerMaskFromAvatarMask(1, mascara);
            var saida = AnimationPlayableOutput.Create(grafo, "Corpo", animator);
            saida.SetSourcePlayable(camadas);
            grafo.Play();
        }

        static string Caminho(Transform t, Transform raiz)
        {
            if (t == raiz) return "";
            var s = t.name;
            for (t = t.parent; t && t != raiz; t = t.parent) s = t.name + "/" + s;
            return s;
        }

        public float Duracao(string nome) => indice.TryGetValue(nome, out int i) ? clipes[i].length : 1;

        public void Corpo(string nome, float velocidade = 1, float transicao = 0.18f) => Toca(0, nome, velocidade, transicao, false);
        /// <summary>Gesto que toca uma vez. Parado usa o corpo inteiro; andando, só a parte de cima.</summary>
        public void Gesto(string nome, float velocidade = 1) => Toca(1, nome, velocidade, 0.08f, true);
        public void ParaGesto() => atual[1] = -1;
        public bool EmGesto => atual[1] >= 0;
        /// <summary>Quanto do corpo está parado ou andando, sem gesto por cima (0 a 1).</summary>
        public float Calmo
        {
            get
            {
                float s = 0, c = 0;
                for (int i = 0; i < peso[0].Length; i++) { s += peso[0][i]; if (clipes[i].name == "parado" || clipes[i].name == "andar") c += peso[0][i]; }
                return s > 0 ? c / s * (1 - pesoCima) : 0;
            }
        }

        void Toca(int k, string nome, float vel, float trans, bool reinicia)
        {
            if (!indice.TryGetValue(nome, out int i)) return;
            if (atual[k] != i || reinicia) { if (atual[k] != i && peso[k][i] < 0.05f || reinicia) tocando[k][i].SetTime(0); atual[k] = i; mistura[k] = trans; }
            tocando[k][i].SetSpeed(vel);
        }

        public void Passa(float dt)
        {
            for (int k = 0; k < 2; k++)
            {
                if (atual[k] < 0) continue;
                float soma = 0;
                for (int i = 0; i < peso[k].Length; i++) { peso[k][i] = Mathf.MoveTowards(peso[k][i], i == atual[k] ? 1 : 0, dt / Mathf.Max(0.01f, mistura[k])); soma += peso[k][i]; }
                for (int i = 0; i < peso[k].Length; i++) mix[k].SetInputWeight(i, soma > 0 ? peso[k][i] / soma : 0);
            }
            if (atual[1] >= 0 && tocando[1][atual[1]].GetTime() >= clipes[atual[1]].length - 0.12f) atual[1] = -1;
            pesoCima = Mathf.MoveTowards(pesoCima, atual[1] >= 0 ? 1 : 0, dt / 0.12f);
            camadas.SetInputWeight(1, pesoCima);
        }

        AvatarMask mascara;
        public void Dispose() { if (mascara) UnityEngine.Object.Destroy(mascara); if (grafo.IsValid()) grafo.Destroy(); }
    }
}
