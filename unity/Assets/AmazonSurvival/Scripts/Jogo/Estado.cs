using System;
using System.Collections.Generic;
using System.IO;
using UnityEngine;

namespace AmazonSurvival
{
    [Serializable] public class CasaSalva { public Vector3 pos; public float giro; public Casa casa; }
    [Serializable] public class MovelSalvo { public string tipo; public Vector3 pos; public float giro; public Inventario bolsa; public bool perdido; }
    [Serializable] public class BichoSalvo { public string especie, nome; public Vector3 pos; public float vida; public bool parado; public Inventario bolsa; }
    [Serializable] public class Registro { public List<long> ids = new List<long>(); public List<float> dias = new List<float>(); }

    /// <summary>Tudo o que vai para o arquivo de salvamento.</summary>
    [Serializable]
    public class Estado
    {
        public int versao = 1, semente = 2026;
        public Relogio relogio = new Relogio();
        public Vitais vitais = new Vitais();
        public Inventario mochila = new Inventario(40);
        public Aparencia aparencia = new Aparencia();
        public List<string> encaixes = new List<string>(), roupas = new List<string>();
        public Vector3 pos, cama;
        public float giro;
        public bool temCama;
        public List<CasaSalva> casas = new List<CasaSalva>();
        public List<MovelSalvo> moveis = new List<MovelSalvo>();
        public List<BichoSalvo> domados = new List<BichoSalvo>();
        public Registro cortadas = new Registro(), colhidas = new Registro();
        [NonSerialized] Dictionary<long, float> dCortadas = new Dictionary<long, float>(), dColhidas = new Dictionary<long, float>();

        float Agora => relogio.dia + relogio.hora / 24;
        /// <summary>Dias até voltar a crescer, por camada: dossel, jovem, meio, chão, (livre), pedras e troncos.</summary>
        static readonly float[] VOLTA = { 0, 12, 8, 2, 1.5f, 2, 3, 3 };

        public bool Cortada(long id)
        {
            if (!dCortadas.TryGetValue(id, out float d)) return false;
            if (Agora - d < VOLTA[(int)(id >> 60) & 7]) return true;
            dCortadas.Remove(id);
            return false;
        }
        public void Corta(long id) => dCortadas[id] = Agora;
        public bool Colhida(long id) => dColhidas.TryGetValue(id, out float d) && Agora - d < 1.5f;
        public void Colhe(long id) => dColhidas[id] = Agora;

        static void Guarda(Dictionary<long, float> d, Registro r) { r.ids.Clear(); r.dias.Clear(); foreach (var p in d) { r.ids.Add(p.Key); r.dias.Add(p.Value); } }
        static Dictionary<long, float> Le(Registro r) { var d = new Dictionary<long, float>(); for (int i = 0; i < r.ids.Count && i < r.dias.Count; i++) d[r.ids[i]] = r.dias[i]; return d; }

        static string Arquivo => Path.Combine(Application.persistentDataPath, "jogo.json");
        public static bool Existe => File.Exists(Arquivo);

        public void Grava()
        {
            Guarda(dCortadas, cortadas);
            Guarda(dColhidas, colhidas);
            // grava ao lado e troca no fim: se faltar luz no meio, o salvamento antigo continua inteiro
            string tmp = Arquivo + ".novo";
            File.WriteAllText(tmp, JsonUtility.ToJson(this));
            if (File.Exists(Arquivo)) File.Replace(tmp, Arquivo, Arquivo + ".anterior"); else File.Move(tmp, Arquivo);
        }

        public static Estado Carrega()
        {
            foreach (var f in new[] { Arquivo, Arquivo + ".anterior" })
                try
                {
                    if (!File.Exists(f)) continue;
                    var e = JsonUtility.FromJson<Estado>(File.ReadAllText(f));
                    if (e == null) continue;
                    e.dCortadas = Le(e.cortadas);
                    e.dColhidas = Le(e.colhidas);
                    return e;
                }
                catch (Exception x) { Debug.LogWarning("Salvamento ilegível: " + f + " (" + x.Message + ")"); }
            return null;
        }
    }
}
