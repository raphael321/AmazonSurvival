#!/usr/bin/env python3
"""Baixa do archive.org as gravações livres usadas por faz_sons.py (lista e licenças em fontes.json).
Uso: python3 baixa.py PASTA_BRUTA     (a pasta bruta não vai para o git)"""
import json, os, subprocess, sys, urllib.parse
from concurrent.futures import ThreadPoolExecutor
if len(sys.argv) != 2: sys.exit(__doc__)
SAIDA = sys.argv[1]; os.makedirs(SAIDA, exist_ok=True)
FONTES = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fontes.json'), encoding='utf8'))

def baixa(f):
    destino = os.path.join(SAIDA, f['nome'])
    if os.path.exists(destino) and os.path.getsize(destino) > 1000: return f['nome'], True
    r = subprocess.run(['curl', '-sLf', '-m', '120', '--retry', '2', '-o', destino + '.parte', f"https://archive.org/download/{f['item']}/{urllib.parse.quote(f['arquivo'])}"])
    if r.returncode == 0: os.replace(destino + '.parte', destino)
    return f['nome'], r.returncode == 0

with ThreadPoolExecutor(6) as ex: ruins = [n for n, ok in ex.map(baixa, FONTES) if not ok]
print(len(FONTES) - len(ruins), 'de', len(FONTES), 'gravações em', SAIDA)
if ruins: sys.exit('Não baixaram: ' + ', '.join(ruins))
