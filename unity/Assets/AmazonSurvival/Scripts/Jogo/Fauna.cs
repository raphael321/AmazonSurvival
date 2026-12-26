using System;
using System.Collections.Generic;
using UnityEngine;

namespace AmazonSurvival
{
    /// <summary>Povoa a mata em volta do jogador conforme o ambiente e recolhe quem ficou para trás.</summary>
    public sealed class Fauna : MonoBehaviour
    {
        public int maximo = 11, peixesMax = 14;
        public readonly List<Criatura> todas = new List<Criatura>();
        readonly List<Peixe> peixes = new List<Peixe>();
        GameObject harpia;
        RigBicho corpoHarpia;
        float mira, miraAlvo, tMira;
        PlantaViva poleiro;
        long idPoleiro;
        float relogio = 1, tPeixe, tHarpia = 6, tAssobio = 20;

        public void Aplica(Estado e)
        {
            foreach (var c in todas) if (c) Destroy(c.gameObject);
            foreach (var p in peixes) if (p) Destroy(p.gameObject);
            todas.Clear(); peixes.Clear();
            foreach (var s in e.domados)
            {
                var esp = Especie.Por(s.especie);
                var c = esp == null ? null : Criatura.Cria(esp, s.pos, transform);
                if (!c) continue;
                c.Restaura(s);
                todas.Add(c);
            }
        }
        public void Guarda(Estado e) { e.domados.Clear(); foreach (var c in todas) if (c && c.doma.domado && !c.morto) e.domados.Add(c.Salvo()); }
        public void Remove(Criatura c) { todas.Remove(c); if (c) Destroy(c.gameObject); }
        public void Domou(Criatura c) { }
        public bool Perigo(Vector3 p, float raio) { foreach (var c in todas) if (c && c.Hostil && (c.transform.position - p).sqrMagnitude < raio * raio) return true; return false; }

        /// <summary>No máximo dois caçam ao mesmo tempo; os outros esperam a vez.</summary>
        public bool PodeCacar(Criatura quem)
        {
            int n = 0;
            foreach (var c in todas) if (c && c != quem && !c.morto && !c.doma.domado && c.modo >= Criatura.Modo.Ronda && c.modo <= Criatura.Modo.Ruge) n++;
            return n < 2;
        }

        void Update()
        {
            var j = Jogo.I;
            if (j.fase != Fase.Jogando && j.fase != Fase.Morto) return;
            var p = j.jogador.transform.position;
            for (int i = todas.Count - 1; i >= 0; i--)
            {
                var c = todas[i];
                if (!c) { todas.RemoveAt(i); continue; }
                if (!c.doma.domado && (c.transform.position - p).XZ().sqrMagnitude > 170 * 170) Remove(c);
            }
            if ((relogio -= Time.deltaTime) < 0) { relogio = 2.2f; Nasce(p); }
            if ((tPeixe -= Time.deltaTime) < 0) { tPeixe = 0.8f; Cardume(p); }
            if ((tHarpia -= Time.deltaTime) < 0) { tHarpia = 5; Pousa(p); }
            if ((tAssobio -= Time.deltaTime) < 0)
            {
                tAssobio = UnityEngine.Random.Range(22f, 60f);
                if (harpia && !j.relogio.Noite) Som.Toca("harpia", harpia.transform.position + Vector3.up * 0.8f, 1, 130, 1, 0.04f);
            }
        }

        // a harpia segue o jogador com a cabeça, aos trancos, como as aves fazem
        void LateUpdate()
        {
            if (!harpia || corpoHarpia == null || !corpoHarpia.TemOssos) return;
            float dt = Mathf.Min(Time.deltaTime, 0.05f);
            if (dt <= 0) return;
            if ((tMira -= dt) < 0)
            {
                tMira = UnityEngine.Random.Range(0.8f, 2.6f);
                var d = (Jogo.I.jogador.transform.position - harpia.transform.position).Plano();
                bool olhaJogador = d.magnitude < 40 && UnityEngine.Random.value < 0.7f;
                float g = olhaJogador ? Vector3.SignedAngle(harpia.transform.forward, d, Vector3.up) : UnityEngine.Random.Range(-70f, 70f);
                miraAlvo = -Mathf.Clamp(g, -80, 80) * Mathf.Deg2Rad;
            }
            mira = Mathf.Lerp(mira, miraAlvo, 1 - Mathf.Exp(-14 * dt));
            corpoHarpia.Anima(new RigBicho.Pose { vel = 0, andar = 1, correr = 2, t = Time.time, mira = mira }, dt, 1);
        }

        void Nasce(Vector3 p)
        {
            int n = 0;
            foreach (var c in todas) if (!c.doma.domado && !c.morto) n++;
            if (n >= maximo) return;
            // sorteia uma espécie que viva no lugar sorteado
            for (int k = 0; k < 6; k++)
            {
                var e = Especie.Todas[UnityEngine.Random.Range(0, Especie.Todas.Length)];
                float peso = e.raridade * (e.noturno && Jogo.I.relogio.Noite ? 1.8f : 1);
                if (UnityEngine.Random.value > peso) continue;
                int iguais = 0, grandes = 0;
                foreach (var c in todas) { if (c.especie == e && !c.doma.domado) iguais++; if (c.especie.comprimento > 5 && c.especie.dieta == Dieta.Carnivoro && !c.doma.domado) grandes++; }
                if (iguais >= (e.comprimento > 5 ? 2 : 3) || (e.comprimento > 5 && e.dieta == Dieta.Carnivoro && grandes >= 1)) continue;
                // nos primeiros minutos, nada de gigante carnívoro por perto
                if (Jogo.I.vitais.nivel < 3 && e.comprimento > 5 && e.dieta == Dieta.Carnivoro) continue;
                if (!(Lugar(p, e.comprimento < 3 ? 32 : 60, 115, e) is Vector3 l)) continue;
                var novo = Criatura.Cria(e, l, transform);
                if (novo) todas.Add(novo);
                return;
            }
        }

        /// <summary>Um ponto livre a certa distância, no ambiente da espécie.</summary>
        public Vector3? Lugar(Vector3 p, float min, float max, Especie e)
        {
            var m = Jogo.I.mundo;
            for (int k = 0; k < 14; k++)
            {
                float a = UnityEngine.Random.value * Mathf.PI * 2, d = UnityEngine.Random.Range(min, max), x = p.x + Mathf.Cos(a) * d, z = p.z + Mathf.Sin(a) * d, h = m.Altura(x, z);
                if (Array.IndexOf(e.onde, m.AmbienteEm(x, z)) < 0 || (!e.aquatico && h < 0.05f) || m.Inclinacao(x, z) > 0.6f || Jogo.I.obras.Ocupa(x, z, 3)) continue;
                return new Vector3(x, h, z);
            }
            return null;
        }

        void Cardume(Vector3 p)
        {
            for (int i = peixes.Count - 1; i >= 0; i--)
                if (!peixes[i]) peixes.RemoveAt(i);
                else if ((peixes[i].transform.position - p).XZ().sqrMagnitude > 42 * 42) { Destroy(peixes[i].gameObject); peixes.RemoveAt(i); }
            if (peixes.Count >= peixesMax) return;
            for (int k = 0; k < 5; k++)
            {
                float a = UnityEngine.Random.value * Mathf.PI * 2, d = UnityEngine.Random.Range(9, 34f), x = p.x + Mathf.Cos(a) * d, z = p.z + Mathf.Sin(a) * d, h = Jogo.I.mundo.Altura(x, z);
                if (h > -0.7f) continue;
                var f = Peixe.Cria(new Vector3(x, UnityEngine.Random.Range(Mathf.Max(h + 0.25f, -2.2f), -0.3f), z), transform);
                if (f) peixes.Add(f);
                return;
            }
        }

        // a harpia espera pousada numa pedra ou tronco e muda de poleiro quando o jogador se afasta
        void Pousa(Vector3 p)
        {
            bool firme = poleiro && poleiro.gameObject.activeSelf && poleiro.id == idPoleiro; // alguém pode ter quebrado a pedra
            if (harpia && firme && (harpia.transform.position - p).XZ().sqrMagnitude < 75 * 75) return;
            var v = Jogo.I.vegetacao.Perto(p, 70, "matacao", "tronco_a", "tronco_b", "pedra_a", "pedra_b");
            var par = Jogo.I.acervo.Acha("harpia");
            if (!v || par == null || !par.prefab) return;
            if (!harpia) { harpia = Instantiate(par.prefab, transform); corpoHarpia = new RigBicho(harpia.transform, harpia.transform, null, false); }
            poleiro = v; idPoleiro = v.id;
            var c = v.GetComponentInChildren<Collider>();
            float topo = c ? c.bounds.max.y + 0.1f : v.transform.position.y + 0.5f;
            var o = c ? c.bounds.center : v.transform.position;
            if (Physics.Raycast(new Vector3(o.x, topo + 1, o.z), Vector3.down, out var h, 6, Physics.DefaultRaycastLayers, QueryTriggerInteraction.Ignore)) topo = h.point.y;
            harpia.transform.SetPositionAndRotation(new Vector3(o.x, topo - 0.03f, o.z), Quaternion.LookRotation((p - o).Plano()));
        }
    }

    /// <summary>Peixe do rio. Pesque com lança, facão ou flecha.</summary>
    public sealed class Peixe : MonoBehaviour, IAlvo
    {
        Transform modelo;
        float rumo, alvo, vel, t, susto, fundo;

        public static Peixe Cria(Vector3 p, Transform pai)
        {
            var par = Jogo.I.acervo.Acha("peixe");
            if (par == null || !par.prefab) return null;
            var f = new GameObject("Peixe").AddComponent<Peixe>();
            f.transform.SetParent(pai, false);
            f.transform.position = p;
            f.modelo = Instantiate(par.prefab, f.transform).transform;
            f.modelo.localPosition = Vector3.zero;
            f.modelo.localRotation = Quaternion.identity;
            f.transform.localScale = Vector3.one * UnityEngine.Random.Range(0.7f, 1.35f);
            foreach (var c in f.GetComponentsInChildren<Collider>()) Destroy(c);
            var s = f.gameObject.AddComponent<SphereCollider>();
            s.radius = 0.32f;
            s.isTrigger = true;
            f.rumo = f.alvo = UnityEngine.Random.value * 360;
            f.fundo = p.y;
            return f;
        }

        void Update()
        {
            float dt = Time.deltaTime;
            t += dt * (2 + vel * 3);
            susto -= dt;
            var m = Jogo.I.mundo;
            var p = transform.position;
            var d = (p - Jogo.I.jogador.transform.position).Plano();
            if (d.sqrMagnitude < 2.2f && susto < 0) { susto = 1.4f; alvo = Mathf.Atan2(d.x, d.z) * Mathf.Rad2Deg + UnityEngine.Random.Range(-40, 40f); }
            else if (UnityEngine.Random.value < dt * 0.5f) { alvo += UnityEngine.Random.Range(-70, 70f); fundo = Mathf.Clamp(fundo + UnityEngine.Random.Range(-0.4f, 0.4f), -2.6f, -0.25f); }
            vel = Mathf.Lerp(vel, susto > 0 ? 3.4f : 0.55f, dt * 3);
            rumo = Mathf.MoveTowardsAngle(rumo, alvo, dt * (susto > 0 ? 300 : 90));
            var f = Quaternion.Euler(0, rumo, 0) * Vector3.forward;
            if (m.Altura(p.x + f.x * 1.1f, p.z + f.z * 1.1f) > -0.55f) alvo = rumo + 120;
            else p += f * vel * dt;
            p.y = Mathf.Lerp(p.y, Mathf.Max(fundo, m.Altura(p.x, p.z) + 0.18f), dt * 2);
            transform.SetPositionAndRotation(p, Quaternion.Euler(0, rumo + Mathf.Sin(t * 2.4f) * 9, 0));
        }

        public void Leva(Golpe g)
        {
            if (g.item == null) { susto = 1.6f; Jogo.I.Aviso("Com as mãos ele escapa. Use lança, facão ou flecha."); return; }
            Som.Toca("nado", transform.position, 0.9f, 30, 1.25f);
            Jogo.I.Recebe("peixe_cru", 1);
            Jogo.I.Experiencia(3);
            Efeitos.Lascas(transform.position, Vector3.up, new Color(0.7f, 0.75f, 0.8f), 8);
            Destroy(gameObject);
        }
    }
}
