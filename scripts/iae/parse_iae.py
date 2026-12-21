import re, json, sys
lines = open(sys.argv[1], encoding='utf-8').read().split('\n')
start = next(i for i,l in enumerate(lines) if i>250 and l.strip()=='SECCIÓN PRIMERA')
end = next(i for i,l in enumerate(lines) if i>start and l.strip()=='ANEXO II')
hdr = re.compile(r'^(Agrupación|Grupo|Ep[ií]grafe)\s+(\d{2,3}(?:\.\d+)?)\s*[.:]?\s*(.*)$')
div = re.compile(r'^DIVISIÓN\s+(\d)\.\s*(.*)$')
stop = re.compile(r'^(Se |Téngase|Seleccionar|Subir|\[|Cuota|Texto |Última|Modificación|Por |\(Supr|\(Derog|SECCIÓN|DIVISIÓN)')
items = []; sec = 0; cur_div = None; cur_agr = None; cur_grp = None; last = None; in_note = None
def clean(d):
    d = re.split(r'\s*Cuota (?:de|mínima|provincial|nacional|fija|:)', d)[0]
    d = d.replace('\u00ad','').strip()
    d = re.sub(r'\s+',' ',d)
    return d.rstrip(' :').strip()
def cap(s):
    return s[:1].upper()+s[1:] if s else s
for i in range(start, end):
    l = lines[i].strip()
    if l == 'SECCIÓN PRIMERA': sec=1; cur_div=None; continue
    if l == 'SECCIÓN SEGUNDA': sec=2; cur_div=None; continue
    if l == 'SECCIÓN TERCERA': sec=3; cur_div=None; continue
    m = div.match(l)
    if m:
        d = {'s':sec,'t':'division','c':m.group(1),'d':cap(m.group(2).rstrip('.').strip().capitalize())}
        items.append(d); cur_div=d; last=d; in_note=None; continue
    m = hdr.match(l)
    if m:
        kind = {'Agrupación':'agrupacion','Grupo':'grupo'}.get(m.group(1),'epigrafe')
        code = m.group(2)
        it = {'s':sec,'t':kind,'c':code,'d':cap(clean(m.group(3)))}
        if kind=='agrupacion': cur_agr=it
        if kind=='grupo': cur_grp=it
        it['div'] = cur_div['c'] if cur_div else None
        it['agr'] = cur_agr['c'] if cur_agr and kind!='agrupacion' else None
        if kind=='epigrafe': it['grp'] = cur_grp['c'] if cur_grp else None
        # suppressed?
        j=i+1
        while j<end and not lines[j].strip(): j+=1
        if re.match(r'^\((Suprimido|Suprimida|Derogado|Derogada)\)', lines[j].strip()): it['x']=1
        items.append(it); last=it; in_note=None; continue
    if l.startswith('Nota') and last is not None:
        tgt = last
        if re.match(r'^Notas? com[uú]n', l, re.I):
            if re.search(r'secci[oó]n', l[:60], re.I): in_note=None; continue
            if re.search(r'agrupaci', l[:60], re.I) and cur_agr: tgt=cur_agr
            elif cur_grp and last.get('t')=='epigrafe': tgt=cur_grp
        tgt.setdefault('n',[]).append(l); in_note=tgt; continue
    if in_note is not None:
        if stop.match(l) or not l: in_note=None; continue
        in_note['n'].append(l)
for it in items:
    if 'n' in it: it['n']=' '.join(it['n'])
    for k in ('div','agr','grp'):
        if k in it and it[k] is None: del it[k]
json.dump(items, open(sys.argv[2],'w'), ensure_ascii=False)
from collections import Counter
print(Counter((x['s'],x['t']) for x in items))
print('suprimidos', [ (x['s'],x['c']) for x in items if x.get('x')])
