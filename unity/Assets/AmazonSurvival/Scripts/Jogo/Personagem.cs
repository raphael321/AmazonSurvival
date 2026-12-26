using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace AmazonSurvival
{
    [Serializable]
    public class Aparencia
    {
        public string corpo = "m", cabelo = "cabelo_curto";
        public int pele = 1, corCabelo;
        public bool barba;
    }

    /// <summary>O corpo visível do sobrevivente: pele, cabelo, roupas vestidas e a ferramenta na mão.</summary>
    [DefaultExecutionOrder(50)]
    public sealed class Personagem : MonoBehaviour
    {
        public static readonly Color[] CABELOS = { Color.white, new Color(0.45f, 0.42f, 0.42f), new Color(1.5f, 1.05f, 0.7f), new Color(2.2f, 1.7f, 1f), new Color(1.6f, 0.65f, 0.4f), new Color(2.1f, 2.1f, 2.1f) };
        public Aparencia aparencia = new Aparencia();
        /// <summary>encaixe → id da peça vestida</summary>
        public readonly Dictionary<string, string> vestido = new Dictionary<string, string>();
        public Animador anim;
        public Ficha ficha;
        Acervo.Corpo corpo;
        GameObject modelo, naMao;
        string idNaMao;
        readonly Dictionary<string, SkinnedMeshRenderer> pecas = new Dictionary<string, SkinnedMeshRenderer>();
        readonly Dictionary<string, Mesh> originais = new Dictionary<string, Mesh>();
        readonly List<Mesh> copias = new List<Mesh>();
        Transform cabeca, maoD, maoE, coxaE, coxaD, pernaE, pernaD;
        // cor da peça vai numa cópia do material: com MaterialPropertyBlock o HDRP erra o vetor de movimento da malha com ossos e a roupa sai borrada
        readonly Dictionary<string, Material> panos = new Dictionary<string, Material>();
        readonly Dictionary<(Material, Color), Material> pintados = new Dictionary<(Material, Color), Material>();
        [NonSerialized] public bool montado;

        [NonSerialized] public Transform peE, peD;
        public void Monta(Aparencia a)
        {
            bool troca = corpo == null || corpo.id != a.corpo;
            aparencia = a;
            if (troca)
            {
                anim?.Dispose();
                if (modelo) Destroy(modelo);
                pecas.Clear();
                originais.Clear();
                panos.Clear();
                idNaMao = null;
                corpo = Array.Find(Jogo.I.acervo.corpos, c => c.id == a.corpo) ?? Jogo.I.acervo.corpos[0];
                ficha = JsonUtility.FromJson<Ficha>(corpo.ficha.text);
                modelo = Instantiate(corpo.prefab, transform);
                modelo.transform.localPosition = Vector3.zero;
                modelo.transform.localRotation = Quaternion.identity;
                foreach (var r in modelo.GetComponentsInChildren<SkinnedMeshRenderer>(true)) { pecas[r.name] = r; originais[r.name] = r.sharedMesh; panos[r.name] = r.sharedMaterial; }
                foreach (var t in modelo.GetComponentsInChildren<Transform>(true)) t.gameObject.layer = gameObject.layer;
                Transform O(string n) => modelo.transform.Fundo(n);
                cabeca = O("Head"); maoD = O("pega_d"); maoE = O("pega_e");
                peE = O("LeftFoot"); peD = O("RightFoot");
                coxaE = O("LeftUpLeg"); coxaD = O("RightUpLeg"); pernaE = O("LeftLeg"); pernaD = O("RightLeg");
                anim = new Animador(modelo.GetComponentInChildren<Animator>(), corpo.clipes, O("Spine"));
                anim.Corpo("parado");
            }
            var cabelos = Cabelos();
            if (!string.IsNullOrEmpty(a.cabelo) && !cabelos.Contains(a.cabelo)) a.cabelo = cabelos[0];
            Atualiza();
        }

        public string[] Cabelos() => ficha.pecas.Where(p => p.encaixe == "cabelo").Select(p => p.nome).ToArray();

        /// <summary>Mostra só o que está vestido e esconde a pele que ficaria atravessando o pano.</summary>
        public void Atualiza()
        {
            var usa = new HashSet<string>(vestido.Values.Where(v => !string.IsNullOrEmpty(v)));
            bool tem(string enc) => vestido.TryGetValue(enc, out var v) && !string.IsNullOrEmpty(v);
            vestido.TryGetValue("cabeca", out var chapeu);
            foreach (var p in ficha.pecas)
            {
                bool liga = usa.Contains(p.nome);
                switch (p.encaixe)
                {
                    case "fixo": liga = true; break;
                    case "cabelo": liga = p.nome == aparencia.cabelo && chapeu != "chapeu_mata" && !(chapeu == "chapeu" && p.nome == "cabelo_longo"); break;
                    case "barba": liga = aparencia.barba; break;
                    case "base": liga = !tem("corpo") && !tem(p.nome == "base_top" ? "torso" : "pernas"); break;
                }
                if (liga) usa.Add(p.nome); else usa.Remove(p.nome);
                if (!pecas.TryGetValue(p.nome, out var r)) continue;
                r.gameObject.SetActive(liga);
                if (!liga) continue;
                Color? tinta = null;
                if (p.encaixe == "cabelo" || p.encaixe == "barba" || p.nome == "sobrancelha") tinta = CABELOS[Mathf.Clamp(aparencia.corCabelo, 0, CABELOS.Length - 1)];
                else if (Catalogo.Itens.TryGetValue(p.nome, out var it) && ColorUtility.TryParseHtmlString(it.cor, out var cor)) tinta = cor;
                r.sharedMaterials = Enumerable.Repeat(Pintado(panos[p.nome], tinta), r.sharedMaterials.Length).ToArray();
            }
            foreach (var m in copias) Destroy(m);
            copias.Clear();
            bool cano = usa.Contains("bota_cano");
            foreach (var par in pecas)
            {
                var r = par.Value;
                r.sharedMesh = originais[par.Key];
                if (!r.gameObject.activeSelf) continue;
                if (par.Key == "corpo") Esconde(r, n => { var z = Array.Find(ficha.zonas, q => q.nome == n); return z?.somecom != null && z.somecom.Any(usa.Contains); });
                else if (cano && r.sharedMesh.subMeshCount > 1) Esconde(r, n => n.StartsWith("canela_"));
            }
            if (pecas.TryGetValue("corpo", out var pele) && corpo.peles.Length > 0)
            {
                var m = corpo.peles[Mathf.Clamp(aparencia.pele, 0, corpo.peles.Length - 1)];
                pele.sharedMaterials = Enumerable.Repeat(m, pele.sharedMesh.subMeshCount).ToArray();
            }
        }

        Material Pintado(Material m, Color? tinta)
        {
            if (!m || tinta == null) return m;
            if (!pintados.TryGetValue((m, tinta.Value), out var c)) { pintados[(m, tinta.Value)] = c = new Material(m); c.SetColor("_BaseColor", tinta.Value); }
            return c;
        }

        /// <summary>O nome de cada pedaço da malha fica guardado no prefab em NomesDasPartes.</summary>
        void Esconde(SkinnedMeshRenderer r, Func<string, bool> some)
        {
            var nomes = r.GetComponent<NomesDasPartes>();
            if (!nomes) return;
            Mesh m = null;
            for (int i = 0; i < nomes.nomes.Length && i < r.sharedMesh.subMeshCount; i++)
            {
                if (!some(nomes.nomes[i])) continue;
                if (!m) { m = Instantiate(originais[r.name]); copias.Add(m); }
                m.SetTriangles(Array.Empty<int>(), i, false);
            }
            if (m) r.sharedMesh = m;
        }

        public float Armadura => vestido.Values.Where(v => !string.IsNullOrEmpty(v) && Catalogo.Itens.ContainsKey(v)).Sum(v => Catalogo.Itens[v].armadura);

        public void Segura(string id)
        {
            if (id == idNaMao) return;
            idNaMao = id;
            if (naMao) Destroy(naMao);
            if (id == null || !Catalogo.Itens.TryGetValue(id, out var it) || (it.tipo != Tipo.Ferramenta && it.tipo != Tipo.Arma)) return;
            var par = Jogo.I.acervo.Acha(it.modelo);
            var mao = id == "arco" ? maoE : maoD;
            if (par == null || !par.prefab || !mao) return;
            naMao = Instantiate(par.prefab, mao);
            naMao.transform.localPosition = Vector3.zero;
            naMao.transform.localRotation = Quaternion.identity;
            foreach (var c in naMao.GetComponentsInChildren<Collider>()) Destroy(c);
            foreach (var t in naMao.GetComponentsInChildren<Transform>()) t.gameObject.layer = gameObject.layer;
            if (id == "tocha") Som.Laco(Efeitos.Chama(naMao.transform, new Vector3(0, 0.5f, 0), 0.35f, 45).transform, "fogo", 0.22f, 12);
        }

        void Update() => anim?.Passa(Time.deltaTime);

        Quaternion dobrada, erguida;
        void LateUpdate()
        {
            // a captura de movimento anda olhando 18 graus para o chão; ergue para o horizonte
            if (cabeca && anim != null && cabeca.localRotation != erguida)
            {
                cabeca.rotation = Quaternion.AngleAxis(-14 * anim.Calmo, transform.right) * cabeca.rotation;
                erguida = cabeca.localRotation;
            }
            if (!montado || !coxaE) return;
            // sentado na garupa: coxas para a frente e abertas, joelhos dobrados
            var d = transform.right;
            var f = transform.forward;
            // se a animação não mexeu no osso (jogo em pausa), a dobra do quadro anterior ainda está lá
            if (coxaE.localRotation == dobrada) return;
            coxaE.rotation = Quaternion.AngleAxis(-28, f) * Quaternion.AngleAxis(-62, d) * coxaE.rotation;
            coxaD.rotation = Quaternion.AngleAxis(28, f) * Quaternion.AngleAxis(-62, d) * coxaD.rotation;
            pernaE.rotation = Quaternion.AngleAxis(66, d) * pernaE.rotation;
            pernaD.rotation = Quaternion.AngleAxis(66, d) * pernaD.rotation;
            dobrada = coxaE.localRotation;
        }

        void OnDestroy() { anim?.Dispose(); foreach (var m in copias) if (m) Destroy(m); foreach (var m in pintados.Values) if (m) Destroy(m); }
    }
}
