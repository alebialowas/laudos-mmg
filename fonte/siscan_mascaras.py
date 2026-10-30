#!/usr/bin/env python3
"""Perfil SISCAN a partir das máscaras OneLaudos do Alexandre (literal) + simulador que prova o mapeamento."""
import re, json
SRC='/workspace/laudos-mmg/fonte/onelaudos-mascaras-mmg.md'
raw=open(SRC,encoding='utf-8').read()
parts=re.split(r'^## (.+)$',raw,flags=re.M)
MASKS={parts[i].strip():parts[i+1].strip('\n') for i in range(1,len(parts),2)}
def clean(t):
    # remove só marcação markdown (**), mantém a redação e os espaços dele
    t=t.replace('** **',' ').replace('**- **','- ').replace('**','')
    return '\n'.join(l.rstrip() for l in t.split('\n')).strip('\n')
def norm(t):
    t=clean(t); out=[]
    for l in t.split('\n'):
        l=re.sub(r'\s+',' ',l).strip()
        l=re.sub(r'\s+:',':',l)
        if l: out.append(l)
    return out
CLEAN={k:clean(v) for k,v in MASKS.items()}
BASE_ID='B2 densa'; BASE=CLEAN[BASE_ID]

# --- literais extraídos das máscaras ---
L={
 'tipo_pd':'Tipo de mama: Predominantemente densa',
 'tipo_pa':'Tipo de mama: Predominantemente adiposa',
 'tipo_a':'Tipo de mama: Adiposa',
 'linf_n':'Linfonodos axilares: Normais',
 'linf_nv':'Linfonodos axilares: Não visibilizados',
 'ben':'Achados benignos: Calcificações tipicamente benignas',
 'nod_reg':'Nódulo: Localização: {loc} Tamanho (em mm) {tam} Contorno: {contorno} Limite {limite}\nFez ultrassonografia? {fez_us}',
 'micro':'Microcalcificações: Localização {loc}  forma: {forma_mc} distribuição: {distrib_mc}',
 'assim':'Assimetria focal: Localização: {loc}',
 'obs_us':'Obs:  A ultrassonografia deve ser considerada como adjunta a mamografia em mulheres com mamas densas.',
 'obs_mag':'Observações gerais:   Sugere-se magnificação.\nA ultrassonografia deve ser considerada como adjunta a mamografia em mulheres com mamas densas.',
 'cls':{'2':'Categoria BI-RADS 2 - Achados mamográficos benignos\nRecomendação:  Mamografia em até 2 anos',
        '0':'Categoria BI-RADS 0 - Avaliação adicional com ultrassonografia\nRecomendação: Complementação com ultrassonografia',
        '3':'Categoria BI-RADS 3 - Achados mamográficos provalvemente benignos\nRecomendação: Controle radiológico em 6 meses',
        '4':'Categoria BI-RADS 4 - Achados mamográficos suspeitos\nRecomendação:  Citopatológico / Histopatológico'},
}
# --- simulador ---
def block(text,side):
    lines=text.split('\n'); hdr='Mama Direita' if side=='D' else 'Mama Esquerda'
    s=next(i for i,l in enumerate(lines) if l.startswith(hdr) and 'não radiografada' not in l)
    e=s+1
    while e<len(lines) and lines[e].strip(): e+=1
    return lines,s,e
def in_block(text,side,fn):
    lines,s,e=block(text,side); b=fn(lines[s:e]); return '\n'.join(lines[:s]+b+lines[e:])
def replace_line(side,prefix,new):
    def f(b):
        i=next(i for i,l in enumerate(b) if l.startswith(prefix)); b[i:i+1]=new.split('\n'); return b
    return lambda t: in_block(t,side,f)
def insert_after(side,prefix,new):
    def f(b):
        i=next(i for i,l in enumerate(b) if l.startswith(prefix)); b[i+1:i+1]=new.split('\n'); return b
    return lambda t: in_block(t,side,f)
def append_ben(side,extra):
    def f(b):
        i=next(i for i,l in enumerate(b) if l.startswith('Achados benignos:')); b[i]=b[i]+extra; return b
    return lambda t: in_block(t,side,f)
def set_cls(side,cat):
    lab='Mama direita:' if side=='D' else 'Mama esquerda:'
    def f(t):
        lines=t.split('\n'); i=next(i for i,l in enumerate(lines) if l.startswith(lab) and 'Categoria' in l)
        new=L['cls'][cat].split('\n'); lines[i:i+2]=[lab+' '+new[0],new[1]]; return '\n'.join(lines)
    return f
def set_obs(kind):
    def f(t):
        t=t.replace(L['obs_us']+'\n\n','').replace(L['obs_mag']+'\n\n','')
        if kind:
            t=t.replace('Laudo estruturado', (L['obs_us'] if kind=='us' else L['obs_mag'])+'\n\nLaudo estruturado')
        return t
    return f
def sub(s,**kw):
    for k,v in kw.items(): s=s.replace('{'+k+'}',v)
    return s
NOD=lambda c: sub(L['nod_reg'],loc='QSL',tam='10',contorno=c,limite='parcialmente definido',fez_us='Não')
MIC=sub(L['micro'],loc='QSL',forma_mc='arredondadas',distrib_mc='agrupadas')
ASS=sub(L['assim'],loc='QSL')
# receitas: cada máscara = base + botões
R={
 'B2 densa':[],
 'B2 adiposa':[replace_line('D','Tipo de mama',L['tipo_pa']),replace_line('E','Tipo de mama',L['tipo_pa']),set_obs(None)],
 'Densa sem linfo':[replace_line('D','Linfonodos',L['linf_nv']),replace_line('E','Linfonodos',L['linf_nv'])],
 'Adiposa sem linfo':[replace_line('D','Tipo de mama',L['tipo_a']),replace_line('D','Linfonodos',L['linf_nv']),replace_line('E','Linfonodos',L['linf_nv'])],
 'Linfonodo':[append_ben('D',', Linfonodo intramamário'),append_ben('E',', Linfonodo intramamário')],
 'Cirurgia':[append_ben('D',',\nDistorção arquitetural por cirurgia'),append_ben('E',',\nDistorção arquitetural por cirurgia')],
 'Próteses':[lambda t:t.replace('Número de imagens: 4','Número de imagens: 8'),append_ben('D',',\nDistorção arquitetural por cirurgia, Implante sem sinais de ruptura'),append_ben('E',',\nDistorção arquitetural por cirurgia, Implante sem sinais de ruptura')],
 'Nód DIR':[insert_after('D','Tipo de mama',NOD('regular')),set_cls('D','0'),set_obs(None)],
 'Nód ESQ':[insert_after('E','Tipo de mama',NOD('regular')),set_cls('E','0'),set_obs(None)],
 'Nód bilat':[insert_after('D','Tipo de mama',NOD('regular')),insert_after('E','Tipo de mama',NOD('regular')),set_cls('D','0'),set_cls('E','0')],
 'b4 siscan MD':[insert_after('D','Tipo de mama',NOD('irregular')),replace_line('D','Linfonodos',L['linf_nv']),replace_line('E','Linfonodos',L['linf_nv']),set_cls('D','4')],
 'b4 siscan mEsq':[insert_after('E','Tipo de mama',NOD('irregular')),replace_line('D','Linfonodos',L['linf_nv']),replace_line('E','Linfonodos',L['linf_nv']),set_cls('E','4')],
 'Micro DIR':[insert_after('D','Tipo de mama',MIC),set_cls('D','3'),set_obs('mag')],
 'Micro ESQ':[insert_after('E','Tipo de mama',MIC),set_cls('E','3'),set_obs('mag')],
 'Assimetria DIR':[insert_after('D','Tipo de mama',ASS),set_cls('D','0'),set_obs(None)],
 'Assimetria ESQ':[insert_after('E','Tipo de mama',ASS),set_cls('E','0'),set_obs(None)],
}
def run(ops):
    t=BASE
    for f in ops: t=f(t)
    return t
def report():
    res={}
    for k in MASKS:
        if k not in R: res[k]='SEM RECEITA (variante própria)'; continue
        a,b=norm(run(R[k])),norm(MASKS[k])
        if a==b: res[k]='OK (idêntica após normalizar espaços/markdown)'
        else:
            import difflib
            res[k]='DIFERE: '+' | '.join(x for x in difflib.unified_diff(b,a,lineterm='',n=0) if x[:1] in '+-' and x[:3] not in ('+++','---'))
    return res
if __name__=='__main__':
    for k,v in report().items(): print(f'{k:20s} {v}')
