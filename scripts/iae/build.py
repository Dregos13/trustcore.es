import json, re, sys
sys.path.insert(0, sys.argv[1]); from map import M
iae = json.load(open(sys.argv[2])); cn = json.load(open(sys.argv[3])); out = sys.argv[4]
T = {'division':'D','agrupacion':'A','grupo':'G','epigrafe':'E'}
rows=[]
for x in iae:
    d = re.sub(r'(\.\s*)+\.$', '.', x['d']).strip()
    r = {'s':x['s'],'t':T[x['t']],'c':x['c'],'d':d}
    if x.get('div') is not None: r['v']=x['div']
    if x.get('agr'): r['a']=x['agr']
    if x.get('grp'): r['g']=x['grp']
    if x.get('n'): r['n']=re.sub(r'\s+',' ',x['n'].replace('\u00ad','')).strip()
    if x.get('x'): r['x']=1
    k=M.get(f"{x['s']}:{x['c']}")
    if k: r['k']=k
    rows.append(r)
from collections import Counter
cnt=Counter((r['s'],r['t']) for r in rows)
meta={'fuente':'Real Decreto Legislativo 1175/1990, de 28 de septiembre, Anexo I (Tarifas). Texto consolidado del BOE.',
 'url':'https://www.boe.es/buscar/act.php?id=BOE-A-1990-23930','obtenido':'2026-12-21',
 'cnae':'Correspondencias CNAE-2009 orientativas, preparadas por TrustCore. No existe una tabla oficial IAE-CNAE.',
 'cuenta':{f"{s}{t}":v for (s,t),v in sorted(cnt.items())}}
json.dump({'meta':meta,'rows':rows}, open(out+'/iae.json','w'), ensure_ascii=False, separators=(',',':'))
crow=[{'c':x['c'],'t':x['t'],'l':x['l'][0].upper(),'s':x['i'][0]} for x in cn]
cm={'fuente':'INE, Clasificación Nacional de Actividades Económicas 2009 (CNAE-2009), Real Decreto 475/2007. Estructura publicada por el INE.',
 'url':'https://www.ine.es/daco/daco42/clasificaciones/cnae09/estructura_cnae2009.xls','obtenido':'2026-12-21',
 'cuenta':dict(Counter(x['l'] for x in cn))}
json.dump({'meta':cm,'rows':crow}, open(out+'/cnae2009.json','w'), ensure_ascii=False, separators=(',',':'))
print(meta['cuenta'], cm['cuenta'], sum(1 for r in rows if 'k' in r))
