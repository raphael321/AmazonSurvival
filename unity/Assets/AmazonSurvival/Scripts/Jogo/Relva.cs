using System.Collections.Concurrent;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace AmazonSurvival
{
    /// <summary>Capim denso perto do jogador, desenhado em lotes na placa de vídeo (sem um objeto por touceira).</summary>
    public sealed class Relva : MonoBehaviour
    {
        const float CEL = 8;
        const int LINHA = 11; // touceiras por lado da célula
        public float raio = 60;
        sealed class Tufo { public Matrix4x4[] m; public Bounds b; }
        readonly Dictionary<Vector2Int, Tufo> celulas = new Dictionary<Vector2Int, Tufo>();
        readonly ConcurrentQueue<(Vector2Int, Tufo)> prontos = new ConcurrentQueue<(Vector2Int, Tufo)>();
        readonly List<Vector2Int> longe = new List<Vector2Int>();
        Vector2Int centro = new Vector2Int(int.MinValue, 0);
        Mesh malha;
        Material material;
        Matrix4x4 local;

        void Start()
        {
            var par = Jogo.I.acervo.Acha("capim");
            var r = par?.prefab ? par.prefab.GetComponentInChildren<MeshRenderer>(true) : null;
            if (!r) { enabled = false; return; }
            malha = r.GetComponent<MeshFilter>().sharedMesh;
            material = r.sharedMaterial;
            local = par.prefab.transform.worldToLocalMatrix * r.transform.localToWorldMatrix;
            if (!material || !material.enableInstancing) enabled = false;
        }

        public void Limpa() { celulas.Clear(); centro = new Vector2Int(int.MinValue, 0); }
        public void Refaz(Vector3 p, float r)
        {
            int n = Mathf.CeilToInt(r / CEL);
            var c = Cel(p);
            for (int i = -n; i <= n; i++) for (int j = -n; j <= n; j++) celulas.Remove(c + new Vector2Int(i, j));
            centro = new Vector2Int(int.MinValue, 0);
        }
        static Vector2Int Cel(Vector3 p) => new Vector2Int(Mathf.FloorToInt(p.x / CEL), Mathf.FloorToInt(p.z / CEL));

        void LateUpdate()
        {
            if (Jogo.I == null || Jogo.I.jogador == null) return;
            var p = Jogo.I.jogador.transform.position;
            var c = Cel(p);
            if (c != centro)
            {
                centro = c;
                longe.Clear();
                foreach (var k in celulas.Keys) if (((Vector2)(k - c)).magnitude * CEL > raio + CEL * 2) longe.Add(k);
                foreach (var k in longe) celulas.Remove(k);
                int n = Mathf.CeilToInt(raio / CEL);
                for (int i = -n; i <= n; i++)
                    for (int j = -n; j <= n; j++)
                    {
                        var k = c + new Vector2Int(i, j);
                        if (new Vector2(i, j).magnitude * CEL > raio || celulas.ContainsKey(k)) continue;
                        celulas[k] = null; // pedido
                        var l = local;
                        Jogo.I.oficina.Pede(m => prontos.Enqueue((k, Calcula(m, k, l))));
                    }
            }
            while (prontos.TryDequeue(out var x)) if (celulas.ContainsKey(x.Item1)) celulas[x.Item1] = Filtra(x.Item2);
            var rp = new RenderParams(material) { shadowCastingMode = ShadowCastingMode.Off, receiveShadows = true, layer = gameObject.layer };
            foreach (var t in celulas.Values)
            {
                if (t == null || t.m.Length == 0) continue;
                rp.worldBounds = t.b;
                Graphics.RenderMeshInstanced(rp, malha, 0, t.m);
            }
        }

        static Tufo Filtra(Tufo t)
        {
            // nada de capim atravessando o piso das casas
            var fica = new List<Matrix4x4>(t.m.Length);
            foreach (var m in t.m) if (!Jogo.I.obras.Ocupa(m.m03, m.m23, 0.2f)) fica.Add(m);
            if (fica.Count != t.m.Length) t.m = fica.ToArray();
            return t;
        }

        static Tufo Calcula(Mundo m, Vector2Int c, Matrix4x4 local)
        {
            var l = new List<Matrix4x4>();
            float passo = CEL / LINHA, min = float.MaxValue, max = float.MinValue;
            for (int i = 0; i < LINHA; i++)
                for (int j = 0; j < LINHA; j++)
                {
                    int a = c.x * LINHA + i, b = c.y * LINHA + j;
                    float x = (a + (float)Mat.Hash(a, b, 71)) * passo, z = (b + (float)Mat.Hash(a, b, 72)) * passo, s = (float)Mat.Hash(a, b, 73);
                    float h = m.Altura(x, z);
                    if (h < 0.06f) continue;
                    var w = m.ChaoEm(x, z, 0.1f);
                    float d = w.capim + w.lama * 0.22f + w.folhas * 0.07f;
                    if (s > d) continue;
                    float e = (0.45f + 0.75f * (float)Mat.Hash(a, b, 74)) * Mathf.Lerp(0.55f, 1, w.capim), g = (float)Mat.Hash(a, b, 75) * 6.2832f, cs = Mathf.Cos(g) * e, sn = Mathf.Sin(g) * e;
                    // giro em torno de Y montado à mão (as funções de Quaternion do Unity não rodam fora da thread principal com segurança)
                    var q = new Matrix4x4(new Vector4(cs, 0, -sn, 0), new Vector4(0, e, 0, 0), new Vector4(sn, 0, cs, 0), new Vector4(x, h, z, 1));
                    l.Add(q * local);
                    min = Mathf.Min(min, h); max = Mathf.Max(max, h);
                }
            var t = new Tufo { m = l.ToArray() };
            if (l.Count > 0) t.b = new Bounds(new Vector3((c.x + 0.5f) * CEL, (min + max) / 2 + 0.6f, (c.y + 0.5f) * CEL), new Vector3(CEL + 2, max - min + 2.5f, CEL + 2));
            return t;
        }
    }
}
