using System.Collections.Concurrent;
using System.Collections.Generic;
using UnityEngine;

namespace AmazonSurvival
{
    /// <summary>Terreno infinito: ladrilhos de 128 m calculados em segundo plano em volta do jogador.</summary>
    public sealed class Terreno : MonoBehaviour
    {
        public const int LADO = 128;
        const int N = LADO + 1, CAMADAS = 6;
        const float BASE = -16, ALTO = 64;
        [Tooltip("Quantos ladrilhos para cada lado")] public int raio = 3;

        sealed class Dados { public Vector2Int c; public float[,] h; public float[,,] a; }
        readonly Dictionary<Vector2Int, Terrain> ativos = new Dictionary<Vector2Int, Terrain>();
        readonly HashSet<Vector2Int> pedidos = new HashSet<Vector2Int>();
        readonly ConcurrentQueue<Dados> prontos = new ConcurrentQueue<Dados>();
        readonly Stack<Terrain> livres = new Stack<Terrain>();
        readonly List<Vector2Int> longe = new List<Vector2Int>();
        Vector2Int centro = new Vector2Int(int.MinValue, 0);

        public static Vector2Int Celula(Vector3 p) => new Vector2Int(Mathf.FloorToInt(p.x / LADO), Mathf.FloorToInt(p.z / LADO));
        public bool Pronto(Vector3 p) => ativos.ContainsKey(Celula(p));

        /// <summary>Quantos dos 9 ladrilhos em volta já existem (0 a 1), para a tela de carregamento.</summary>
        public float Carregado(Vector3 p)
        {
            int n = 0;
            var c = Celula(p);
            for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) if (ativos.ContainsKey(c + new Vector2Int(i, j))) n++;
            return n / 9f;
        }

        public void Acompanha(Vector3 p)
        {
            var c = Celula(p);
            if (c != centro)
            {
                centro = c;
                longe.Clear();
                foreach (var k in ativos.Keys) if (Mathf.Max(Mathf.Abs(k.x - c.x), Mathf.Abs(k.y - c.y)) > raio + 1) longe.Add(k);
                foreach (var k in longe) { ativos[k].gameObject.SetActive(false); livres.Push(ativos[k]); ativos.Remove(k); }
                for (int r = 0; r <= raio; r++) // de dentro para fora
                    for (int i = -r; i <= r; i++)
                        for (int j = -r; j <= r; j++)
                        {
                            var k = c + new Vector2Int(i, j);
                            if (Mathf.Max(Mathf.Abs(i), Mathf.Abs(j)) != r || ativos.ContainsKey(k) || !pedidos.Add(k)) continue;
                            Jogo.I.oficina.Pede(m => prontos.Enqueue(Calcula(m, k)));
                        }
            }
            if (prontos.TryDequeue(out var d)) Monta(d); // um por quadro
        }

        // o primeiro e o último ponto da pintura ficam na borda: vizinhos casam sem degrau
        const float PASSO = LADO / (LADO - 1f);
        static Dados Calcula(Mundo m, Vector2Int c)
        {
            var d = new Dados { c = c, h = new float[N, N], a = new float[LADO, LADO, CAMADAS] };
            for (int j = 0; j < N; j++)
                for (int i = 0; i < N; i++) d.h[j, i] = m.Altura(c.x * LADO + i, c.y * LADO + j);
            for (int j = 0; j < LADO; j++)
                for (int i = 0; i < LADO; i++)
                {
                    float dx = d.h[j, i + 1] - d.h[j, i], dz = d.h[j + 1, i] - d.h[j, i];
                    var w = m.ChaoEm(c.x * LADO + i * PASSO, c.y * LADO + j * PASSO, Mathf.Sqrt(dx * dx + dz * dz));
                    d.a[j, i, 0] = w.folhas; d.a[j, i, 1] = w.capim; d.a[j, i, 2] = w.lama;
                    d.a[j, i, 3] = w.areia; d.a[j, i, 4] = w.rocha; d.a[j, i, 5] = w.laterita;
                }
            for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) d.h[j, i] = Mathf.Clamp01((d.h[j, i] - BASE) / ALTO);
            return d;
        }

        void Monta(Dados d)
        {
            pedidos.Remove(d.c);
            if (Mathf.Max(Mathf.Abs(d.c.x - centro.x), Mathf.Abs(d.c.y - centro.y)) > raio + 1 || ativos.ContainsKey(d.c)) return;
            Terrain t;
            if (livres.Count > 0) t = livres.Pop();
            else
            {
                var td = new TerrainData { heightmapResolution = N, alphamapResolution = LADO, baseMapResolution = 128, size = new Vector3(LADO, ALTO, LADO), terrainLayers = Jogo.I.acervo.chao };
                var go = new GameObject("Ladrilho", typeof(Terrain), typeof(TerrainCollider));
                go.transform.SetParent(transform, false);
                t = go.GetComponent<Terrain>();
                t.terrainData = td;
                t.materialTemplate = Jogo.I.acervo.terreno;
                t.drawInstanced = true;
                t.heightmapPixelError = 4;
                t.basemapDistance = 260;
                t.groupingID = 1;
                t.allowAutoConnect = true;
                go.GetComponent<TerrainCollider>().terrainData = td;
            }
            t.transform.position = new Vector3(d.c.x * LADO, BASE, d.c.y * LADO);
            t.terrainData.SetHeights(0, 0, d.h);
            t.terrainData.SetAlphamaps(0, 0, d.a);
            t.gameObject.SetActive(true);
            ativos[d.c] = t;
            Terrain.SetConnectivityDirty(); // reaproveitado, ele tem vizinhos novos
        }
    }
}
