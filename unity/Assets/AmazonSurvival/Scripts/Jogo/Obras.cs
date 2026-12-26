using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.InputSystem;

namespace AmazonSurvival
{
    /// <summary>Casas e móveis: a peça fantasma que encaixa, colocar, desmontar e abrir portas.</summary>
    public sealed class Obras : MonoBehaviour
    {
        const float ESTEIO = 3.3f; // o mais alto que a fundação fica do chão
        readonly List<CasaViva> casas = new List<CasaViva>();
        readonly List<MovelVivo> moveis = new List<MovelVivo>();
        [NonSerialized] public bool Construindo;
        [NonSerialized] public string motivo;
        GameObject fantasma;
        string idFantasma;
        int giro;
        float giroLivre, proxima, desmonta;
        // onde a peça vai ficar
        bool pode;
        CasaViva casaAlvo;
        Vaga vagaAlvo;
        Vector3 posAlvo;
        Quaternion rotAlvo;

        // ---------- salvar e carregar ----------
        public void Aplica(Estado e)
        {
            foreach (var c in casas) if (c) Destroy(c.gameObject);
            foreach (var m in moveis) if (m) Destroy(m.gameObject);
            casas.Clear(); moveis.Clear();
            foreach (var s in e.casas) { var c = Nova(s.pos, s.giro, s.casa); foreach (var p in s.casa.pecas) c.Ergue(p); }
            foreach (var m in e.moveis) PoeMovel(m.tipo, m.pos, m.giro, m.bolsa, m.perdido);
        }
        public void Guarda(Estado e)
        {
            e.casas.Clear(); e.moveis.Clear();
            foreach (var c in casas) e.casas.Add(new CasaSalva { pos = c.transform.position, giro = c.transform.eulerAngles.y, casa = c.casa });
            foreach (var m in moveis) e.moveis.Add(new MovelSalvo { tipo = m.tipo, pos = m.transform.position, giro = m.transform.eulerAngles.y, bolsa = m.bolsa, perdido = m.perdido });
        }

        CasaViva Nova(Vector3 pos, float g, Casa casa)
        {
            var c = new GameObject("Casa").AddComponent<CasaViva>();
            c.transform.SetParent(transform, false);
            c.transform.SetPositionAndRotation(pos, Quaternion.Euler(0, g, 0));
            c.casa = casa;
            casas.Add(c);
            return c;
        }

        public MovelVivo PoeMovel(string tipo, Vector3 pos, float g, Inventario bolsa = null, bool perdido = false)
        {
            var par = Jogo.I.acervo.Acha(tipo);
            if (par == null || !par.prefab) return null;
            var m = Instantiate(par.prefab, pos, Quaternion.Euler(0, g, 0), transform).AddComponent<MovelVivo>();
            m.Prepara(tipo, bolsa, perdido);
            moveis.Add(m);
            return m;
        }
        public void Tira(MovelVivo m) { moveis.Remove(m); Destroy(m.gameObject); }

        // ---------- consultas ----------
        public bool Perto(string tipo, Vector3 p, float raio)
        {
            foreach (var m in moveis) if (m.tipo == tipo && !m.perdido && (m.transform.position - p).sqrMagnitude < raio * raio) return true;
            return false;
        }
        /// <summary>Há assoalho sobre este ponto? (para não nascer planta dentro de casa)</summary>
        public bool Ocupa(float x, float z, float folga)
        {
            foreach (var c in casas)
            {
                var l = c.Local(new Vector3(x, 0, z));
                foreach (var p in c.casa.pecas)
                    if (p.tipo == "fundacao" && Mathf.Abs(l.x - p.vaga.i * Casa.LADO) < Casa.LADO / 2 + folga && Mathf.Abs(l.z - p.vaga.j * Casa.LADO) < Casa.LADO / 2 + folga) return true;
            }
            foreach (var m in moveis) if ((m.transform.position - new Vector3(x, m.transform.position.y, z)).sqrMagnitude < (0.8f + folga) * (0.8f + folga)) return true;
            return false;
        }

        // ---------- modo de construção ----------
        public void Construtor(Item it, Mouse mouse, Keyboard tecla)
        {
            var j = Jogo.I;
            Construindo = it != null && (it.tipo == Tipo.Construcao || it.tipo == Tipo.Movel) && !j.jogador.montaria;
            Desmontar(tecla);
            if (!Construindo) { Limpa(); return; }
            if (idFantasma != it.id)
            {
                Limpa();
                idFantasma = it.id;
                var par = j.acervo.Acha(it.id);
                if (par == null || !par.prefab) { Construindo = false; return; }
                fantasma = new GameObject("Fantasma");
                var f = Instantiate(par.prefab, fantasma.transform);
                f.transform.localPosition = it.id == "porta" ? new Vector3(CasaViva.DOBRADICA, 0, 0) : Vector3.zero;
                f.transform.localRotation = Quaternion.identity;
                foreach (var c in fantasma.GetComponentsInChildren<Collider>()) Destroy(c);
                foreach (var l in fantasma.GetComponentsInChildren<LODGroup>()) Destroy(l);
            }
            float roda = mouse.scroll.ReadValue().y;
            if (tecla.rKey.wasPressedThisFrame || Mathf.Abs(roda) > 0.01f) { giro = (giro + (roda < 0 ? 3 : 1)) % 4; giroLivre += roda < 0 ? -15 : 15; proxima = 0; }
            if (Time.time >= proxima) { proxima = Time.time + 0.06f; Encaixa(it.id, it.tipo == Tipo.Movel); }
            fantasma.SetActive(pode || motivo != null);
            fantasma.transform.SetPositionAndRotation(posAlvo, rotAlvo);
            if (!mouse.leftButton.wasPressedThisFrame) return;
            if (!pode) { if (motivo != null) j.Aviso(motivo); Som.Tela("ui_erro"); return; }
            Coloca(it);
        }

        public void Para() { Construindo = false; if (fantasma) Limpa(); }
        void Limpa() { if (fantasma) Destroy(fantasma); fantasma = null; idFantasma = null; motivo = null; }

        void Pinta()
        {
            var m = pode ? Jogo.I.acervo.fantasma : Jogo.I.acervo.proibido;
            foreach (var r in fantasma.GetComponentsInChildren<Renderer>())
            {
                var l = r.sharedMaterials;
                for (int i = 0; i < l.Length; i++) l[i] = m;
                r.sharedMaterials = l;
                r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            }
        }

        void Encaixa(string id, bool movel)
        {
            var cam = Jogo.I.cam.transform;
            var peito = Jogo.I.jogador.Peito;
            float ini = Vector3.Distance(cam.position, peito), max = ini + 6.5f, bate = max;
            var normal = Vector3.up;
            foreach (var h in Physics.RaycastAll(cam.position, cam.forward, max, Physics.DefaultRaycastLayers, QueryTriggerInteraction.Ignore))
                if (h.distance < bate && h.distance > ini * 0.6f && !h.collider.GetComponentInParent<Criatura>()) { bate = h.distance; normal = h.normal; }
            var ponto = cam.position + cam.forward * bate;
            pode = false; motivo = null; casaAlvo = null;
            if (movel) Solto(id, ponto, normal, bate < max);
            else
            {
                // procura encaixe ao longo do olhar, do ponto batido para trás
                for (float t = bate; t > ini * 0.8f && !pode; t -= 0.45f)
                {
                    var p = cam.position + cam.forward * t;
                    foreach (var c in casas)
                    {
                        var l = c.Local(p);
                        if (Mathf.Abs(l.y) > 40 || !c.casa.Procura(id, l.x, l.y, l.z, out var v, id == "fundacao" ? 2.4f : 1.7f)) continue;
                        c.Pose(id, v, giro, out posAlvo, out rotAlvo);
                        casaAlvo = c; vagaAlvo = v; pode = true;
                        if (id == "fundacao") pode = Assenta(ref posAlvo, rotAlvo, false);
                        break;
                    }
                    if (casaAlvo) break;
                }
                if (!casaAlvo)
                {
                    if (id == "fundacao")
                    {
                        posAlvo = ponto;
                        rotAlvo = Quaternion.Euler(0, Mathf.Round(Jogo.I.camera3.yaw / 15) * 15 + giroLivre, 0);
                        pode = Assenta(ref posAlvo, rotAlvo, true);
                    }
                    else
                    {
                        posAlvo = ponto; rotAlvo = Quaternion.Euler(0, Jogo.I.camera3.yaw, 0);
                        motivo = Exige(id);
                    }
                }
            }
            Pinta();
        }

        static string Exige(string id)
        {
            switch (Casa.CamadaDe(id))
            {
                case "telhado": return "O telhado precisa de uma parede embaixo.";
                case "porta": return "A porta encaixa numa parede com vão.";
                case "escada": return "A escada encaixa na borda da fundação.";
                case "chao": return "O piso de cima precisa de paredes embaixo.";
                default: return "Encaixe na borda de uma fundação ou piso.";
            }
        }

        /// <summary>A fundação cabe no terreno? Quando é a primeira da casa, também escolhe a altura.</summary>
        bool Assenta(ref Vector3 p, Quaternion r, bool nova)
        {
            var m = Jogo.I.mundo;
            float lo = float.MaxValue, hi = float.MinValue;
            for (int i = -1; i <= 1; i++)
                for (int j = -1; j <= 1; j++) { var q = p + r * new Vector3(i * 1.45f, 0, j * 1.45f); float h = m.Altura(q.x, q.z); lo = Mathf.Min(lo, h); hi = Mathf.Max(hi, h); }
            if (nova) p.y = Mathf.Max(hi + 0.35f, 0.7f);
            if (hi > p.y - 0.02f) { motivo = "O terreno está mais alto que o piso aqui."; return false; }
            if (p.y - lo > ESTEIO) { motivo = "Fundo ou inclinado demais para os esteios."; return false; }
            foreach (var c in Physics.OverlapBox(p + Vector3.up * 0.4f, new Vector3(1.4f, 0.9f, 1.4f), r, Physics.DefaultRaycastLayers, QueryTriggerInteraction.Ignore))
            {
                if (c is TerrainCollider || casaAlvo && c.GetComponentInParent<CasaViva>() == casaAlvo) continue;
                motivo = c.GetComponentInParent<CasaViva>() ? "Perto demais de outra casa." : c.GetComponentInParent<PlantaViva>() ? "Tire a árvore ou a pedra do caminho antes." : "Tem algo no caminho.";
                return false;
            }
            return true;
        }

        void Solto(string id, Vector3 p, Vector3 normal, bool bateu)
        {
            posAlvo = p;
            rotAlvo = Quaternion.Euler(0, Mathf.Round(Jogo.I.camera3.yaw / 15) * 15 + giroLivre, 0);
            if (!bateu) { motivo = "Aponte para o chão."; return; }
            if (normal.y < 0.75f) { motivo = "Precisa de um lugar plano."; return; }
            if (p.y < 0.03f) { motivo = "Aqui é água."; return; }
            var t = Jogo.I.acervo.Acha(id).tamanho;
            foreach (var c in Physics.OverlapBox(p + Vector3.up * (t.y * 0.5f + 0.22f), new Vector3(t.x * 0.42f, t.y * 0.4f, t.z * 0.42f), rotAlvo, Physics.DefaultRaycastLayers, QueryTriggerInteraction.Ignore))
                if (!(c is TerrainCollider)) { motivo = "Tem algo no caminho."; return; }
            pode = true;
        }

        void Coloca(Item it)
        {
            var j = Jogo.I;
            if (it.tipo == Tipo.Movel) { if (PoeMovel(it.id, posAlvo, rotAlvo.eulerAngles.y) == null) return; }
            else
            {
                var c = casaAlvo;
                if (!c) { c = Nova(posAlvo, rotAlvo.eulerAngles.y, new Casa()); vagaAlvo = new Vaga(0, 0, 0); }
                var p = c.casa.Poe(it.id, vagaAlvo, giro);
                if (p == null) return;
                c.Ergue(p);
            }
            if (it.id == "fundacao" || it.tipo == Tipo.Movel) { float r = it.id == "fundacao" ? 2.3f : 1; j.vegetacao.Abre(posAlvo, r); j.relva.Refaz(posAlvo, r + 1); }
            j.mochila.Tira(it.id, 1);
            j.jogador.Gesto("martelar", 1.2f);
            Som.Toca("constroi", posAlvo + Vector3.up * 0.5f, 0.9f, 45);
            Efeitos.Lascas(posAlvo + Vector3.up * 0.3f, Vector3.up, new Color(0.6f, 0.46f, 0.3f), 8);
            j.Experiencia(3);
            proxima = 0;
        }

        // segurar X desmonta a peça mirada e devolve o material
        void Desmontar(Keyboard tecla)
        {
            if (!tecla.xKey.isPressed) { desmonta = 0; return; }
            if (desmonta < 0) return; // espera soltar
            if ((desmonta += Time.deltaTime) < 0.7f) return;
            desmonta = -1;
            var cam = Jogo.I.cam.transform;
            var hits = Physics.RaycastAll(cam.position, cam.forward, 9, Physics.DefaultRaycastLayers, QueryTriggerInteraction.Ignore);
            Array.Sort(hits, (a, b) => a.distance.CompareTo(b.distance));
            foreach (var h in hits)
            {
                if ((h.point - Jogo.I.jogador.Peito).magnitude > 4.5f) continue;
                if (h.collider.GetComponentInParent<PecaViva>() is PecaViva p) { p.dona.Desfaz(p, true); return; }
                if (h.collider.GetComponentInParent<MovelVivo>() is MovelVivo m)
                {
                    if (m.bolsa != null && Array.Exists(m.bolsa.casas, c => !Inventario.Vazia(c))) { Jogo.I.Aviso("Esvazie antes de recolher."); return; }
                    if (!m.perdido) Jogo.I.Recebe(m.tipo, 1);
                    Som.Toca("desmonta", m.transform.position, 0.6f, 35);
                    Tira(m);
                    return;
                }
                if (!(h.collider is TerrainCollider)) return;
            }
        }
        public void Acabou(CasaViva c) { casas.Remove(c); Destroy(c.gameObject); }
    }

    /// <summary>Uma casa na cena. As regras ficam em Casa (núcleo); aqui só o que se vê.</summary>
    public sealed class CasaViva : MonoBehaviour
    {
        public const float DOBRADICA = 0.51f;
        public Casa casa;
        readonly Dictionary<Peca, PecaViva> vivas = new Dictionary<Peca, PecaViva>();
        public Vector3 Local(Vector3 p) => transform.InverseTransformPoint(p);

        public void Pose(string tipo, Vaga v, int giro, out Vector3 p, out Quaternion r)
        {
            var l = Casa.Lugar(v, tipo, giro);
            p = transform.TransformPoint(new Vector3(l.x, l.y, l.z));
            r = transform.rotation * Quaternion.Euler(0, tipo == "escada" ? casa.GrausEscada(v) : l.graus, 0);
        }

        public void Ergue(Peca p)
        {
            var par = Jogo.I.acervo.Acha(p.tipo);
            if (par == null || !par.prefab) return;
            var v = new GameObject(p.tipo).AddComponent<PecaViva>();
            v.transform.SetParent(transform, false);
            Pose(p.tipo, p.vaga, p.giro, out var pos, out var rot);
            v.transform.SetPositionAndRotation(pos, rot);
            v.modelo = Instantiate(par.prefab, v.transform).transform;
            v.modelo.localPosition = p.tipo == "porta" ? new Vector3(DOBRADICA, 0, 0) : Vector3.zero;
            v.modelo.localRotation = Quaternion.identity;
            v.dona = this;
            v.dados = p;
            v.Abre(p.aberta, true);
            vivas[p] = v;
        }

        public void Desfaz(PecaViva v, bool devolve)
        {
            Som.Toca("desmonta", v.transform.position + Vector3.up, 1, 50);
            var caiu = casa.Tira(v.dados);
            if (devolve) Jogo.I.Recebe(v.dados.tipo, 1);
            Some(v.dados);
            foreach (var p in caiu) Some(p);
            if (caiu.Count > 0) Jogo.I.Aviso($"{caiu.Count} peça(s) caíram por falta de apoio.");
            if (casa.pecas.Count == 0) Jogo.I.obras.Acabou(this);
        }
        void Some(Peca p)
        {
            if (!vivas.TryGetValue(p, out var v)) return;
            vivas.Remove(p);
            Efeitos.Lascas(v.transform.position + Vector3.up, Vector3.up, new Color(0.55f, 0.42f, 0.28f), 16);
            Destroy(v.gameObject);
        }
    }

    public sealed class PecaViva : MonoBehaviour, IInterage
    {
        public CasaViva dona;
        public Peca dados;
        public Transform modelo;
        float ang;

        public string Dica() => dados.tipo == "porta" ? (dados.aberta ? "[E] Fechar" : "[E] Abrir") : null;
        public void Interage() { if (dados.tipo == "porta") Abre(!dados.aberta, false); }
        public void Abre(bool aberta, bool jaPronta)
        {
            dados.aberta = aberta;
            if (jaPronta) { ang = aberta ? 100 : 0; if (dados.tipo == "porta") modelo.localRotation = Quaternion.Euler(0, ang, 0); enabled = false; }
            else { enabled = true; Som.Toca(aberta ? "porta_abre" : "porta_fecha", transform.position + Vector3.up, 0.8f, 30); }
        }
        void Update()
        {
            float alvo = dados.aberta ? 100 : 0;
            ang = Mathf.MoveTowards(ang, alvo, Time.deltaTime * 210);
            modelo.localRotation = Quaternion.Euler(0, ang, 0);
            if (ang == alvo) enabled = false;
        }
    }

    /// <summary>Fogueira, bancada, baú e rede.</summary>
    public sealed class MovelVivo : MonoBehaviour, IInterage
    {
        public string tipo;
        public Inventario bolsa;
        public bool perdido;

        public void Prepara(string t, Inventario b, bool perdeu)
        {
            tipo = t;
            perdido = perdeu;
            if (t == "bau") bolsa = b != null && b.casas != null && b.casas.Length > 0 ? b : new Inventario(40);
            if (t == "fogueira") Som.Laco(Efeitos.Chama(transform, new Vector3(0, 0.22f, 0), 0.75f, 170).transform, "fogo", 0.9f, 26);
        }
        public string Dica()
        {
            switch (tipo)
            {
                case "fogueira": return "[E] Cozinhar";
                case "bancada": return "[E] Usar a bancada";
                case "rede": return Jogo.I.relogio.Noite ? "[E] Dormir até amanhecer" : "[E] Marcar como lar";
                default: return perdido ? "[E] Recuperar suas coisas" : "[E] Abrir o baú";
            }
        }
        public void Interage()
        {
            var j = Jogo.I;
            if (tipo == "rede")
            {
                j.estado.temCama = true;
                j.estado.cama = transform.position + transform.forward * 0.9f + Vector3.up * 0.1f;
                if (!j.relogio.Noite) { j.Aviso("Você vai renascer aqui. À noite, dá para dormir."); return; }
                if (j.fauna.Perigo(transform.position, 25)) { j.Aviso("Tem bicho perto demais para dormir."); return; }
                j.relogio.Dorme();
                j.vitais.vida = Mathf.Min(j.vitais.vidaMax, j.vitais.vida + 40);
                j.vitais.fome = Mathf.Max(5, j.vitais.fome - 18);
                j.vitais.sede = Mathf.Max(5, j.vitais.sede - 22);
                j.ui.Escurece();
                j.Salva(true);
                return;
            }
            if (tipo == "bau") Som.Toca("bau", transform.position, 0.8f, 20);
            j.ui.Abre(tipo == "bau" ? bolsa : null, tipo == "bau" ? (perdido ? "Suas coisas" : "Baú") : null, tipo);
        }
        void Update()
        {
            if (perdido && !Jogo.I.ui.Aberta && !Array.Exists(bolsa.casas, c => !Inventario.Vazia(c))) Jogo.I.obras.Tira(this);
        }
    }
}
