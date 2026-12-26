using System.Collections;
using UnityEngine;

namespace AmazonSurvival
{
    /// <summary>Uma árvore, pedra ou arbusto do mapa: dá recursos, cai e volta a crescer dias depois.</summary>
    public sealed class PlantaViva : MonoBehaviour, IAlvo, IInterage
    {
        [System.NonSerialized] public object lote;
        public string especie;
        public long id;
        float vida;
        float[] resto;
        Catalogo.Recurso r;
        float tremor;
        Quaternion pose;

        public void Prepara(string e)
        {
            especie = e;
            name = e;
            Catalogo.Recursos.TryGetValue(e, out r);
            resto = new float[r?.da?.Length ?? 0];
        }

        public void Nasce(Planta p)
        {
            id = p.id;
            vida = r?.vida ?? 1;
            tremor = 0;
            System.Array.Clear(resto, 0, resto.Length);
            pose = Quaternion.Euler(0, p.giro, 0);
            // pedras acompanham a inclinação do chão
            if (r != null && (r.tipo == "pedra" || especie.StartsWith("tronco")))
            {
                var m = Jogo.I.mundo;
                var n = new Vector3(m.Altura(p.x - 0.7f, p.z) - m.Altura(p.x + 0.7f, p.z), 1.4f, m.Altura(p.x, p.z - 0.7f) - m.Altura(p.x, p.z + 0.7f));
                pose = Quaternion.FromToRotation(Vector3.up, n.normalized) * pose;
            }
            transform.SetPositionAndRotation(new Vector3(p.x, p.altura, p.z), pose);
            transform.localScale = Vector3.one * p.escala;
            gameObject.SetActive(true);
        }

        public string Dica()
        {
            if (r == null) return null;
            if (r.colhe != null && (r.tipo == "mato" || !Jogo.I.estado.Colhida(id))) return $"[E] Colher {r.nome.ToLower()}";
            return r.tipo == "pedra" ? "Quebre com a picareta" : r.tipo == "madeira" ? $"{r.nome}: derrube com o machado" : null;
        }

        public void Interage()
        {
            if (r?.colhe == null) return;
            bool mato = r.tipo == "mato";
            if (!mato && Jogo.I.estado.Colhida(id)) return;
            bool facao = Jogo.I.jogador.NaMao?.id == "facao";
            foreach (var (item, n) in r.colhe) Jogo.I.Recebe(item, facao && item == "fibra" ? n * 2 : n);
            Som.Toca("colhe", transform.position + Vector3.up * 0.6f, 0.9f, 22);
            Jogo.I.jogador.Gesto("coletar", 1.7f);
            Jogo.I.Experiencia(0.6f);
            if (mato) Jogo.I.vegetacao.Some(this); else Jogo.I.estado.Colhe(id);
        }

        public void Leva(Golpe g)
        {
            if (r == null || !g.doJogador) return;
            if (r.tipo == "mato") { Interage(); return; }
            float f = g.item == null ? (r.tipo == "madeira" ? 0.35f : 0) : r.tipo == "madeira" ? g.item.danoMadeira : g.item.danoPedra;
            bool pedra = r.tipo == "pedra";
            // ferramenta errada bate seco, sem o som cheio do corte
            Som.Toca(pedra ? "picareta" : f > 0 && g.item?.animacao == "machado" ? "machado" : "corte", g.ponto, f > 0 ? 1 : 0.45f, pedra ? 60 : 75, f > 0 ? 1 : 1.2f);
            if (f <= 0) { Jogo.I.Aviso(r.tipo == "pedra" ? "Precisa de uma picareta." : "Isso não corta madeira."); return; }
            f = Mathf.Min(f, vida);
            vida -= f;
            for (int i = 0; i < r.da.Length; i++)
            {
                resto[i] += r.da[i].n * f / r.vida;
                int n = Mathf.FloorToInt(resto[i] + 1e-3f);
                if (n > 0) { resto[i] -= n; Jogo.I.Recebe(r.da[i].id, n); }
            }
            Jogo.I.Experiencia(f * 0.35f);
            Efeitos.Lascas(g.ponto, -g.direcao, r.tipo == "pedra" ? new Color(0.42f, 0.42f, 0.4f) : new Color(0.55f, 0.38f, 0.22f), 9);
            if (vida <= 0.01f) Cai(g.direcao);
            else if (tremor <= 0) StartCoroutine(Treme(g.direcao));
        }

        IEnumerator Treme(Vector3 dir)
        {
            var eixo = Vector3.Cross(Vector3.up, dir.Plano().normalized);
            for (tremor = 0.35f; tremor > 0; tremor -= Time.deltaTime)
            {
                transform.rotation = Quaternion.AngleAxis(Mathf.Sin(tremor * 50) * tremor * 1.6f, eixo) * pose;
                yield return null;
            }
            transform.rotation = pose;
        }

        void Cai(Vector3 dir)
        {
            if (r.tipo == "madeira" && !especie.StartsWith("tronco"))
            {
                // quem cai é uma cópia; a original volta para o estoque
                Som.Toca("arvore_range", transform.position + Vector3.up * 3, 1, 90, 1, 0.02f);
                var copia = Instantiate(gameObject, transform.position, pose);
                Destroy(copia.GetComponent<PlantaViva>());
                foreach (var c in copia.GetComponentsInChildren<Collider>()) c.enabled = false;
                copia.AddComponent<Queda>().eixo = Vector3.Cross(Vector3.up, dir.Plano().normalized);
            }
            else Som.Toca(r.tipo == "pedra" ? "desmonta" : "quebra", transform.position, 0.8f, 45, r.tipo == "pedra" ? 0.7f : 0.85f);
            Jogo.I.vegetacao.Some(this);
        }
    }

    /// <summary>A árvore tomba acelerando, bate no chão, descansa e some.</summary>
    public sealed class Queda : MonoBehaviour
    {
        public Vector3 eixo;
        float ang = 1.5f, vel, t;
        bool bateu;
        Quaternion pose;
        void Start() => pose = transform.rotation;
        void Update()
        {
            if (!bateu)
            {
                vel += Mathf.Sin(ang * Mathf.Deg2Rad) * 62 * Time.deltaTime;
                ang += vel * Time.deltaTime;
                if (ang >= 86) { ang = 86; bateu = true; Som.Toca("arvore_bate", transform.position + Vector3.Cross(eixo, Vector3.up) * 5, 1, 140); Jogo.I.camera3.Treme(transform.position, 0.5f); Efeitos.Lascas(transform.position + Vector3.Cross(eixo, Vector3.up) * 4, Vector3.up, new Color(0.2f, 0.3f, 0.12f), 24); }
                transform.rotation = Quaternion.AngleAxis(ang, eixo) * pose;
            }
            else if ((t += Time.deltaTime) > 5)
            {
                transform.position += Vector3.down * Time.deltaTime * 0.6f;
                if (t > 9) Destroy(gameObject);
            }
        }
    }
}
