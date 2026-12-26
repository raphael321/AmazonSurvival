#!/usr/bin/env python3
"""Confere se todo som pedido no código existe em Sons/ e se algum arquivo ficou sem uso."""
import glob, os, re, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../Assets/AmazonSurvival/')
tem = {re.sub(r'_\d+$', '', os.path.basename(f)[:-4]) for f in glob.glob(R + 'Sons/*.ogg')}
cod = '\n'.join(open(f, encoding='utf8').read() for f in glob.glob(R + 'Scripts/Jogo/*.cs'))
usa = set()
for m in re.finditer(r'Som\.(Toca|Tela|Laco)\(', cod):  # todo texto entre aspas dentro da chamada
    i, n = m.end(), 1
    while n: n += {'(': 1, ')': -1}.get(cod[i], 0); i += 1
    usa |= set(re.findall(r'(?<![=!]= )"([a-z_]+)"', cod[m.end():i]))
som = open(R + 'Scripts/Jogo/Som.cs', encoding='utf8').read()
usa |= set(re.findall(r'"((?:amb|dia|noite)_[a-z]+|coracao)"', som))
usa |= {'passo_' + p for p in re.findall(r'"(folha|capim|areia|pedra|madeira|lama|agua)"', som)}
nucleo = '\n'.join(open(f, encoding='utf8').read() for f in glob.glob(R + 'Scripts/Nucleo/*.cs'))
esp = set(re.findall(r'new Especie\s*\{\s*id = "([a-z_]+)"', nucleo)); usa -= esp | {'passo_', 'noite_'}
bichos = {t for t in tem if t.split('_')[0] in esp}
falta = sorted(usa - tem) + [e + '_ataca' for e in sorted(esp) if e + '_ataca' not in tem]
print(len(tem), 'sons;', len(usa), 'pedidos no código; espécies:', ', '.join(sorted(esp)))
print('FALTAM:', falta or 'nenhum'); print('Sem uso:', sorted(tem - usa - bichos) or 'nenhum'); sys.exit(bool(falta))
