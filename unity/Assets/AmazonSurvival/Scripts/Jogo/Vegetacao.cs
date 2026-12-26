using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using UnityEngine;

namespace AmazonSurvival
{
    /// <summary>Planta e recolhe a mata em volta do jogador: árvores altas de longe, mato só de perto.</summary>
    public sealed class Vegetacao : MonoBehaviour
    {
        [Tooltip("Alcance de cada camada em metros: dossel, jovem, meio, chão, pedras e troncos")]
        public float[] alcance = { 300, 190, 85, 40, 110 };
        [Tooltip("Milissegundos por quadro para plantar")] public float orcamento = 1.2f;

        struct Chave : System.IEquatable<Chave>
        {
            public int i, j; public Camada c;
            public bool Equals(Chave o) => i == o.i && j == o.j && c == o.c;
            public override bool Equals(object o) => o is Chave k && Equals(k);
            public override int GetHashCode() => unchecked((i * 73856093) ^ (j * 19349663) ^ ((int)c * 83492791));
        }
        sealed class Lote { public Chave k; public List<Planta> plantas; public int feitas; public readonly List<PlantaViva> vivas = new List<PlantaViva>(); }

        readonly Dictionary<Chave, Lote> lotes = new Dictionary<Chave, Lote>();
        readonly ConcurrentQueue<Lote> prontos = new ConcurrentQueue<Lote>();
        readonly Dictionary<string, Stack<PlantaViva>> livres = new Dictionary<string, Stack<PlantaViva>>();
        readonly List<Chave> longe = new List<Chave>();
        readonly Stopwatch relogio = new Stopwatch();
        Lote emObra;
        Vector2Int centro = new Vector2Int(int.MinValue, 0);
        public bool Pronta => lotes.Count > 0 && emObra == null && prontos.IsEmpty && pendentes == 0;
        int pendentes;

        public void Acompanha(Vector3 p, bool carregando)
        {
            var c = new Vector2Int(Mathf.FloorToInt(p.x / Mundo.LOTE), Mathf.FloorToInt(p.z / Mundo.LOTE));
            if (c != centro) { centro = c; Atualiza(p); }
            relogio.Restart();
            double max = carregando ? 14 : orcamento;
            while (relogio.Elapsed.TotalMilliseconds < max)
            {
                if (emObra == null)
                {
                    if (!prontos.TryDequeue(out emObra)) { emObra = null; break; }
                    pendentes--;
                    if (!lotes.TryGetValue(emObra.k, out var atual) || atual != emObra) { emObra = null; continue; }
                }
                if (emObra.feitas >= emObra.plantas.Count) { emObra = null; continue; }
                Nasce(emObra, emObra.plantas[emObra.feitas++]);
            }
        }

        void Atualiza(Vector3 p)
        {
            longe.Clear();
            foreach (var par in lotes) if (Distancia(par.Key, p) > alcance[(int)par.Key.c] + Mundo.LOTE * 1.5f) longe.Add(par.Key);
            foreach (var k in longe)
            {
                foreach (var v in lotes[k].vivas) if (v && v.lote == (object)lotes[k]) Guarda(v);
                lotes.Remove(k);
            }
            // camadas baixas primeiro: é o que está na frente do jogador
            foreach (var cam in new[] { Camada.Chao, Camada.Solto, Camada.Meio, Camada.Dossel, Camada.Jovem })
            {
                int r = Mathf.CeilToInt(alcance[(int)cam] / Mundo.LOTE);
                var novos = new List<Chave>();
                for (int i = -r; i <= r; i++)
                    for (int j = -r; j <= r; j++)
                    {
                        var k = new Chave { i = centro.x + i, j = centro.y + j, c = cam };
                        if (!lotes.ContainsKey(k) && Distancia(k, p) <= alcance[(int)cam]) novos.Add(k);
                    }
                novos.Sort((a, b) => Distancia(a, p).CompareTo(Distancia(b, p)));
                foreach (var k in novos)
                {
                    var l = new Lote { k = k };
                    lotes[k] = l;
                    pendentes++;
                    // no gerador o eixo y cresce para o sul: a linha j do Unity é a linha -j-1 de lá
                    Jogo.I.oficina.Pede(m =>
                    {
                        var lista = new List<Planta>();
                        try { m.Plantas(k.i, -k.j - 1, k.c, lista); }
                        finally { l.plantas = lista; prontos.Enqueue(l); }
                    });
                }
            }
        }

        static float Distancia(Chave k, Vector3 p)
        {
            float x = (k.i + 0.5f) * Mundo.LOTE - p.x, z = (k.j + 0.5f) * Mundo.LOTE - p.z;
            return Mathf.Sqrt(x * x + z * z);
        }

        void Nasce(Lote l, Planta p)
        {
            var e = Jogo.I.estado;
            // clareira onde o jogador nasce: sem mato atravessando o corpo no menu
            if (p.camada != Camada.Dossel && Jogo.I.Clareira(p.x, p.z)) return;
            if (e.Cortada(p.id) || Jogo.I.obras.Ocupa(p.x, p.z, p.camada == Camada.Dossel ? 1.2f : 0.3f)) return;
            if (!livres.TryGetValue(p.especie, out var pilha)) livres[p.especie] = pilha = new Stack<PlantaViva>();
            PlantaViva v = null;
            while (pilha.Count > 0 && !v) v = pilha.Pop();
            if (!v)
            {
                var par = Jogo.I.acervo.Acha(p.especie);
                if (par == null || !par.prefab) return;
                v = Instantiate(par.prefab, transform).AddComponent<PlantaViva>();
                v.Prepara(p.especie);
            }
            v.lote = l;
            v.Nasce(p);
            l.vivas.Add(v);
        }

        /// <summary>Jogo novo: replanta tudo sem as clareiras do jogo anterior.</summary>
        public void Limpa()
        {
            foreach (var l in lotes.Values) foreach (var v in l.vivas) if (v && v.lote == (object)l) Guarda(v);
            lotes.Clear();
            emObra = null;
            centro = new Vector2Int(int.MinValue, 0);
        }

        void Guarda(PlantaViva v)
        {
            v.lote = null;
            v.gameObject.SetActive(false);
            livres[v.especie].Push(v);
        }
        /// <summary>A planta foi colhida ou derrubada.</summary>
        public void Some(PlantaViva v) { Jogo.I.estado.Corta(v.id); Guarda(v); }

        /// <summary>Limpa o terreno onde uma casa foi erguida.</summary>
        public void Abre(Vector3 p, float raio)
        {
            foreach (var l in lotes.Values)
                foreach (var v in l.vivas)
                    if (v && v.lote == l && (v.transform.position - p).XZ().sqrMagnitude < raio * raio) Some(v);
        }

        /// <summary>A planta viva mais perto entre as espécies pedidas (poleiro da harpia).</summary>
        public PlantaViva Perto(Vector3 p, float raio, params string[] especies)
        {
            PlantaViva m = null;
            float d = raio * raio;
            foreach (var l in lotes.Values)
                foreach (var v in l.vivas)
                {
                    if (!v || v.lote != l || System.Array.IndexOf(especies, v.especie) < 0) continue;
                    float q = (v.transform.position - p).XZ().sqrMagnitude;
                    if (q < d && q > 100) { d = q; m = v; }
                }
            return m;
        }
    }

    public static class Extras
    {
        public static Vector2 XZ(this Vector3 v) => new Vector2(v.x, v.z);
        public static Vector3 Plano(this Vector3 v) => new Vector3(v.x, 0, v.z);
        public static Transform Fundo(this Transform t, string nome)
        {
            if (t.name == nome || t.name.EndsWith(":" + nome)) return t;
            foreach (Transform f in t) { var r = f.Fundo(nome); if (r) return r; }
            return null;
        }
    }
}
