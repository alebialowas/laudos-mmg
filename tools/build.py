#!/usr/bin/env python3
"""Gera ../index.html (Laudos MMG) a partir de template.html + dados dos perfis.
Caminhos relativos a este arquivo (nunca toca /workspace/laudos-rx)."""
import json, sys, re, datetime
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'fonte'))
import siscan_mascaras as M

PROP = json.load(open(ROOT / 'fonte' / 'proposta-perfis.json', encoding='utf-8'))
SH = PROP['shared']
QUADS = [{'c': q['siscan'], 'ext': q['extenso']} for q in SH['localizacao']['quadrantes']]
HORA = {k: SH['localizacao']['hora_para_quadrante'][k] for k in ('D', 'E')}
CORR = []  # registro de correções aplicadas ao texto das máscaras

def corr(campo, antes, depois, onde, motivo):
    CORR.append({'campo': campo, 'antes': antes, 'depois': depois, 'onde': onde, 'motivo': motivo})

# ---------------------------------------------------------------- SISCAN
L = M.L
CLS_SC = {
    '0': L['cls']['0'],
    '1': 'Categoria BI-RADS 1 - Sem achados mamográficos\nRecomendação:  Mamografia em até 2 anos',
    '2': L['cls']['2'],
    '3': L['cls']['3'].replace('provalvemente', 'provavelmente'),
    '4': L['cls']['4'],
    '5': 'Categoria BI-RADS 5 - Achados mamográficos altamente suspeitos\nRecomendação:  Citopatológico / Histopatológico',
    '6': 'Categoria BI-RADS 6 - Achados mamográficos já biopsiados com diagnóstico de câncer\nRecomendação: Terapêutica específica',
}
ORIG_CLS = {'0': 'mascara', '1': 'rascunho', '2': 'mascara', '3': 'mascara (corrigida)', '4': 'mascara', '5': 'rascunho', '6': 'rascunho'}
MO, PR = 'mascara_onelaudos', 'rascunho'
def sb(id, title, op, val=None, origem=MO, **kw):
    d = {'id': id, 'title': title, 'op': op, 'origem': origem}
    if val is not None: d['val'] = val
    d.update(kw); return d
SC_GROUPS = [
    {'id': 'exame', 'nome': 'Exame', 'lado': False, 'botoes': [
        sb('ex-bil', 'Bilateral', 'exame', 'BIL'), sb('ex-d', 'Só direita', 'exame', 'D'), sb('ex-e', 'Só esquerda', 'exame', 'E')]},
    {'id': 'nimg', 'nome': 'Número de imagens', 'lado': False, 'botoes': [
        sb('ni-4', '4', 'nimg', '4'), sb('ni-8', '8 (próteses)', 'nimg', '8'), sb('ni-2', '2 (unilateral)', 'nimg', '2')]},
    {'id': 'pele', 'nome': 'Pele', 'lado': True, 'botoes': [
        sb('pe-n', 'Normal', 'pele', 'Normal'), sb('pe-e', 'Espessada', 'pele', 'Espessada', PR),
        sb('pe-r', 'Retraída', 'pele', 'Retraída', PR), sb('pe-er', 'Espessada e retraída', 'pele', 'Espessada, Retraída', PR)]},
    {'id': 'tipo', 'nome': 'Tipo de mama', 'lado': True, 'botoes': [
        sb('ti-pd', 'Pred. densa', 'tipo', 'Predominantemente densa'), sb('ti-pa', 'Pred. adiposa', 'tipo', 'Predominantemente adiposa'),
        sb('ti-a', 'Adiposa', 'tipo', 'Adiposa'), sb('ti-d', 'Densa', 'tipo', 'Densa', PR),
        sb('ti-imp', 'Parênquima deslocado (implante)', 'tipo', 'Parênquima deslocado anteriormente pelo implante', PR),
        sb('ti-rec', 'Mama reconstruída', 'tipo', 'Mama reconstruída', PR)]},
    {'id': 'achados', 'nome': 'Achados (entram após “Tipo de mama”)', 'lado': True, 'botoes': [
        sb('ac-nod', 'Nódulo', 'achado', 'nod', f={'contorno': 'regular'}),
        sb('ac-nodi', 'Nódulo irregular', 'achado', 'nod', f={'contorno': 'irregular'}),
        sb('ac-mc', 'Microcalcificações', 'achado', 'mc'),
        sb('ac-af', 'Assimetria focal', 'achado', 'af'),
        sb('ac-ad', 'Assimetria difusa', 'achado', 'ad', PR), sb('ac-den', 'Área densa', 'achado', 'den', PR),
        sb('ac-dis', 'Distorção focal', 'achado', 'dis', PR), sb('ac-duc', 'Dilatação ductal isolada', 'achado', 'duc', PR)]},
    {'id': 'linf', 'nome': 'Linfonodos axilares', 'lado': True, 'botoes': [
        sb('li-n', 'Normais', 'linf', 'Normais'), sb('li-nv', 'Não visibilizados', 'linf', 'Não visibilizados'),
        sb('li-a', 'Aumentados', 'linf', 'Aumentados', PR), sb('li-d', 'Densos', 'linf', 'Densos', PR), sb('li-c', 'Confluentes', 'linf', 'Confluentes', PR)]},
    {'id': 'ben', 'nome': 'Achados benignos (liga/desliga na linha)', 'lado': True, 'botoes': [
        sb('be-calc', 'Calcificações tipicamente benignas', 'ben', 'Calcificações tipicamente benignas'),
        sb('be-lin', 'Linfonodo intramamário', 'ben', 'Linfonodo intramamário'),
        sb('be-cir', 'Distorção por cirurgia', 'ben', 'Distorção arquitetural por cirurgia'),
        sb('be-imp', 'Implante sem ruptura', 'ben', 'Implante sem sinais de ruptura'),
        sb('be-impr', 'Implante com ruptura', 'ben', 'Implante com sinais de ruptura', PR),
        sb('be-vas', 'Calcificações vasculares', 'ben', 'Calcificações vasculares', PR),
        sb('be-lip', 'Nód. gordura (lipoma)', 'ben', 'Nódulo com densidade de gordura (sugere lipoma)', PR),
        sb('be-fad', 'Nód. calcificado (fibroadenoma)', 'ben', 'Nódulo calcificado (sugere fibroadenoma)', PR),
        sb('be-fal', 'Nód. heterogêneo (fibroadenolipoma)', 'ben', 'Nódulo com densidade heterogênea (sugere fibroadenolipoma)', PR),
        sb('be-cis', 'Cisto oleoso', 'ben', 'Cisto oleoso (esteatonecrose)', PR),
        sb('be-gin', 'Ginecomastia', 'ben', 'Ginecomastia', PR), sb('be-ect', 'Ectasia ductal', 'ben', 'Ectasia ductal', PR),
        sb('bi1', 'BI-RADS 1 (sem achados benignos)', 'bi1', None, PR, nota='Remove a linha “Achados benignos” e põe Categoria 1 / Mamografia em até 2 anos na(s) mama(s) sem achados.')]},
    {'id': 'obs', 'nome': 'Observações', 'lado': False, 'botoes': [
        sb('ob-mag', 'Sugere-se magnificação', 'mag')],
     'nota': 'A frase de US em mamas densas entra/sai sozinha conforme o Tipo de mama.'},
]
SC_ACH = {  # literal das máscaras (nod/mc/af) ou proposta no mesmo padrão
    'nod': {'nome': 'Nódulo', 'tpl': L['nod_reg'], 'f': {'loc': 'QSL', 'tam': '10', 'contorno': 'regular', 'limite': 'parcialmente definido', 'fez_us': 'Não', 'us': 'Cisto'}, 'origem': MO},
    'mc': {'nome': 'Microcalcificações', 'tpl': L['micro'], 'f': {'loc': 'QSL', 'forma_mc': 'arredondadas', 'distrib_mc': 'agrupadas'}, 'origem': MO},
    'af': {'nome': 'Assimetria focal', 'tpl': L['assim'], 'f': {'loc': 'QSL'}, 'origem': MO},
    'ad': {'nome': 'Assimetria difusa', 'tpl': 'Assimetria difusa: Localização: {loc}', 'f': {'loc': 'QSL'}, 'origem': PR},
    'den': {'nome': 'Área densa', 'tpl': 'Área densa: Localização: {loc}', 'f': {'loc': 'QSL'}, 'origem': PR},
    'dis': {'nome': 'Distorção focal', 'tpl': 'Distorção focal: Localização: {loc}', 'f': {'loc': 'QSL'}, 'origem': PR},
    'duc': {'nome': 'Dilatação ductal isolada', 'tpl': 'Dilatação ductal isolada na região retroareolar', 'f': {}, 'origem': PR},
}
SC_SEL = {'contorno': ['regular', 'lobulado', 'irregular', 'espiculado'], 'limite': ['definido', 'parcialmente definido', 'pouco definido'],
          'fez_us': ['Não', 'Sim'], 'us': ['Hipoecoico sólido', 'Cisto', 'Cisto com vegetação', 'Misto (sólido com regiões císticas)', 'Hipoecoico (sugerindo conteúdo espesso)', 'Sem expressão'],
          'forma_mc': ['arredondadas', 'puntiformes', 'irregulares', 'ramificadas'], 'distrib_mc': ['agrupadas', 'segmento mamário', 'trajeto ductal']}
# receitas: máscara = base (B2 densa) + cliques
R = lambda *s: [list(x) for x in s]
SC_VARIANTS = [
    ('B2 densa', R()),
    ('B2 adiposa', R(('side', 'B'), ('btn', 'ti-pa'))),
    ('Densa sem linfo', R(('side', 'B'), ('btn', 'li-nv'))),
    ('Adiposa sem linfo', R(('side', 'D'), ('btn', 'ti-a'), ('side', 'B'), ('btn', 'li-nv'))),
    ('Linfonodo', R(('side', 'B'), ('btn', 'be-lin'))),
    ('Cirurgia', R(('side', 'B'), ('btn', 'be-cir'))),
    ('Próteses', R(('btn', 'ni-8'), ('side', 'B'), ('btn', 'be-cir'), ('btn', 'be-imp'))),
    ('Nód DIR', R(('side', 'D'), ('btn', 'ac-nod'), ('apply',))),
    ('Nód ESQ', R(('side', 'E'), ('btn', 'ac-nod'), ('apply',))),
    ('Nód bilat', R(('side', 'B'), ('btn', 'ac-nod'), ('apply',))),
    ('Micro DIR', R(('side', 'D'), ('btn', 'ac-mc'), ('apply',))),
    ('Micro ESQ', R(('side', 'E'), ('btn', 'ac-mc'), ('apply',))),
    ('Assimetria DIR', R(('side', 'D'), ('btn', 'ac-af'), ('apply',))),
    ('Assimetria ESQ', R(('side', 'E'), ('btn', 'ac-af'), ('apply',))),
    ('b4 siscan MD', R(('side', 'D'), ('btn', 'ac-nodi'), ('side', 'B'), ('btn', 'li-nv'), ('apply',))),
    ('b4 siscan mEsq', R(('side', 'E'), ('btn', 'ac-nodi'), ('side', 'B'), ('btn', 'li-nv'), ('apply',))),
    ('SÓ DIREITA', R(('btn', 'ex-d'))),
    ('SÓ ESQUERDA', R(('btn', 'ex-e'))),
]
OBS_NO = {'Nód DIR', 'Nód ESQ', 'Assimetria DIR', 'Assimetria ESQ', 'SÓ DIREITA', 'SÓ ESQUERDA'}
def expected_mask(name):
    t = M.CLEAN[name]
    if 'provalvemente' in t:
        t = t.replace('provalvemente', 'provavelmente'); corr('texto', 'provalvemente', 'provavelmente', name, 'erro de digitação (vem do formulário oficial MS nº 333); aprovado por Alexandre')
    if 'Categoria 2 BI-RADS' in t:
        t = t.replace('Categoria 2 BI-RADS', 'Categoria BI-RADS 2'); corr('texto', 'Categoria 2 BI-RADS', 'Categoria BI-RADS 2', name, 'ordem trocada; aprovado por Alexandre')
    if name in OBS_NO and L['obs_us'] not in t:
        t = t.replace('Laudo estruturado', L['obs_us'] + '\n\nLaudo estruturado')
        corr('obs', '(sem Obs)', L['obs_us'], name, 'regra aprovada: Obs de US entra automaticamente quando alguma mama é densa')
    return t
EXPECTED = {n: expected_mask(n) for n, _ in SC_VARIANTS}
SISCAN = {
    'nome': 'SISCAN / SISMAMA', 'L': {k: L[k] for k in ('obs_us',)},
    'head': 'Programa Nacional de Controle do Câncer de Mama',
    'foot': 'Laudo estruturado de acordo com o padrão do SISMAMA (Sistema de Informação do Câncer de Mama).',
    'mag': 'Observações gerais:   Sugere-se magnificação.', 'usLine': 'A ultrassonografia deve ser considerada como adjunta a mamografia em mulheres com mamas densas.',
    'cls': CLS_SC, 'clsOrig': ORIG_CLS, 'groups': SC_GROUPS, 'ach': SC_ACH, 'sel': SC_SEL,
    'variants': [{'id': 'sc' + str(i), 'title': n, 'recipe': r, 'origem': MO} for i, (n, r) in enumerate(SC_VARIANTS)],
    'base': {'nimg': '4', 'tipo': 'Predominantemente densa', 'pele': 'Normal', 'linf': 'Normais', 'ben': ['Calcificações tipicamente benignas'], 'cls': '2'},
    'dense': ['Predominantemente densa', 'Densa'],
}

# ---------------------------------------------------------------- BI-RADS v2025
LX, RS = 'lexico_acr_v2025', 'rascunho'
def bb(id, title, slot, mode, text, origem=LX, **kw):
    d = {'id': id, 'title': title, 'slot': slot, 'mode': mode, 'text': text, 'origem': origem}; d.update(kw); return d
LOC = ['tam', 'hora', 'quad', 'prof', 'dist']
BR_SEL = {
    'forma': ['oval', 'lobulado', 'redondo', 'irregular'], 'margem': ['circunscritas', 'obscurecidas', 'indistintas', 'espiculadas'],
    'densidade': ['contendo gordura', 'hipodenso', 'isodenso', 'hiperdenso'],
    'morfologia': ['amorfas', 'grosseiras heterogêneas', 'finas pleomórficas', 'finas lineares ou finas lineares ramificadas'],
    'distribuicao': ['agrupada', 'regional', 'difusa', 'linear', 'segmentar'],
    'distrib_ben': ['esparsas', 'agrupadas', 'difusas', 'regionais', 'lineares', 'segmentares'],
    'prof': ['terço anterior', 'terço médio', 'terço posterior'], 'incid': ['craniocaudal', 'mediolateral oblíqua'],
    'focal_difuso': ['focal', 'difuso'], 'tipo_implante': ['de silicone', 'salinos'], 'posicao_implante': ['retroglandulares', 'retropeitorais'],
    'alteracao_lf': ['perda do hilo adiposo', 'espessamento cortical', 'aumento de densidade', 'contornos irregulares'],
    'padrao_gineco': ['nodular', 'dendrítico', 'difuso'], 'lado_cir': ['direita', 'esquerda'],
    'tipo_gord': ['lipoma', 'fibroadenolipoma (hamartoma)', 'cisto oleoso'],
}
BR_GROUPS = [
    {'id': 'exame', 'nome': 'Exame', 'lado': False, 'botoes': [
        bb('bx-bil', 'Bilateral', 'exame', 'exame', 'BIL', RS), bb('bx-d', 'Só mama direita', 'exame', 'exame', 'D', RS), bb('bx-e', 'Só mama esquerda', 'exame', 'exame', 'E', RS)]},
    {'id': 'ind', 'nome': 'Indicação', 'lado': False, 'single': 'ind', 'botoes': [
        bb('ind-rastr', 'Rastreamento', 'ind', 'set', 'Indicação: rastreamento (paciente assintomática).', RS),
        bb('ind-diag', 'Diagnóstica', 'ind', 'set', 'Indicação: avaliação diagnóstica — {queixa}.', RS, fields=['queixa'], f={'queixa': 'nódulo palpável na mama direita'}),
        bb('ind-bi3', 'Controle BI-RADS 3', 'ind', 'set', 'Indicação: controle de curto intervalo de achado provavelmente benigno (BI-RADS® 3) descrito em exame de {data}.', RS, fields=['data']),
        bb('ind-cancer', 'Câncer conhecido', 'ind', 'set', 'Indicação: câncer de mama comprovado por biópsia, antes do tratamento definitivo.', RS),
        bb('ind-poscir', 'Pós-cirurgia conservadora', 'ind', 'set', 'Indicação: rastreamento pós-tratamento de câncer de mama (cirurgia conservadora {lado_cir}).', RS, fields=['lado_cir'], f={'lado_cir': 'direita'}),
        bb('ind-mastec', 'Pós-mastectomia', 'ind', 'set', 'Indicação: rastreamento pós-tratamento de câncer de mama (mastectomia {oposta}).', RS)]},
    {'id': 'comp', 'nome': 'Comparação', 'lado': False, 'single': 'comp', 'botoes': [
        bb('comp-sem', 'Sem prévios', 'comp', 'set', 'Comparação: sem exames anteriores disponíveis para comparação.', RS),
        bb('comp-estavel', 'Estável', 'comp', 'set', 'Comparação: exame(s) de {data}, sem alterações significativas no intervalo.', RS, fields=['data']),
        bb('comp-mudou', 'Mudança', 'comp', 'set', 'Comparação: exame(s) de {data}; {mudanca}.', RS, fields=['data', 'mudanca'], f={'mudanca': 'descrever a mudança'}),
        bb('comp-need', 'Prévios necessários (0)', 'comp', 'set', 'Comparação: exames anteriores não disponíveis; necessários para comparação.', RS, sug='0b')]},
    {'id': 'tec', 'nome': 'Técnica', 'lado': False, 'botoes': [
        bb('tec-dm', '2D (DM)', 'tec', 'tec', 'dm', RS), bb('tec-dbt', 'Tomossíntese (DBT + SM)', 'tec', 'tec', 'dbt', RS),
        bb('tec-imp', 'Implantes (Eklund)', 'tec', 'toggle', 'implantes', RS),
        bb('tec-compl', 'Incid. complementares', 'tec', 'ins', 'Incidências complementares {da_mama}: {incidencias}.', RS, lado=True, fields=['incidencias'], f={'incidencias': 'compressão localizada e magnificação'}),
        bb('tec-cad', 'CAD/IA', 'tec', 'ins', 'Utilizado sistema de detecção auxiliada por computador/inteligência artificial como ferramenta de apoio.', RS)]},
    {'id': 'dens', 'nome': 'Densidade mamária (v2025)', 'lado': False, 'botoes': [
        bb(f'dens-{k.lower()}', k, 'dens', 'dens', k) for k in 'ABCD']},
    {'id': 'nod', 'nome': 'Nódulo (massa)', 'lado': True, 'botoes': [
        bb('nod-livre', 'Nódulo (montar)', 'nod', 'rep', 'Nódulo {forma}, de margens {margem}, {densidade}, medindo {tam}, {loc}.', fields=['forma', 'margem', 'densidade'] + LOC, f={'forma': 'oval', 'margem': 'circunscritas', 'densidade': 'isodenso'}, sug='nod'),
        bb('nod-circ', 'Oval circunscrito', 'nod', 'rep', 'Nódulo oval, de margens circunscritas, isodenso, medindo {tam}, {loc}.', fields=LOC, sug='0a'),
        bb('nod-espic', 'Irregular espiculado', 'nod', 'rep', 'Nódulo irregular, de margens espiculadas, hiperdenso, medindo {tam}, {loc}.', fields=LOC, sug='5'),
        bb('nod-gord', 'Contendo gordura', 'nod', 'rep', 'Nódulo contendo gordura, de margens circunscritas, medindo {tam}, {loc}, de aspecto benigno ({tipo_gord}).', fields=['tam', 'hora', 'quad', 'tipo_gord'], sug='2'),
        bb('nod-calc', 'Calcificado (fibroadenoma)', 'nod', 'rep', 'Nódulo com calcificações grosseiras, {loc}, compatível com fibroadenoma involuído.', fields=['hora', 'quad'], sug='2'),
        bb('nod-dbt1', 'Visto só na DBT (1 incid.)', 'nod', 'rep', 'Nódulo {forma}, de margens {margem}, identificado apenas na incidência {incid} à tomossíntese, medindo {tam}, {loc}.', fields=['forma', 'margem', 'incid'] + LOC, f={'forma': 'oval', 'margem': 'circunscritas', 'incid': 'craniocaudal'}, sug='0a')]},
    {'id': 'calcb', 'nome': 'Calcificações tipicamente benignas', 'lado': True, 'botoes': [
        bb('calcb-esparsas', 'Esparsas (vasculares e grosseiras)', 'calc', 'ins', 'Calcificações tipicamente benignas esparsas (vasculares e grosseiras) {na_mama}.', RS, sug='2')] + [
        bb(f'calcb-{k}', t, 'calc', 'ins', f'Calcificações {x} {{distrib_ben}} {{na_mama}}.', fields=['distrib_ben'], f={'distrib_ben': 'esparsas'}, sug='2')
        for k, t, x in [('cutaneas', 'Cutâneas', 'cutâneas'), ('vasculares', 'Vasculares', 'vasculares'), ('grosseiras', 'Grosseiras', 'grosseiras'),
                        ('bastao', 'Grandes em bastão', 'grandes em bastão'), ('redondas', 'Redondas', 'redondas'), ('anel', 'Em anel', 'em anel'),
                        ('sedimentadas', 'Sedimentadas (layering)', 'sedimentadas (em camadas)'), ('sutura', 'De sutura', 'de sutura')]]},
    {'id': 'calcs', 'nome': 'Calcificações suspeitas', 'lado': True, 'botoes': [
        bb('calcs-livre', 'Calcificações (montar)', 'calc', 'rep', 'Calcificações {morfologia}, de distribuição {distribuicao}, ocupando área de {tam}, {loc}.', fields=['morfologia', 'distribuicao'] + LOC, f={'morfologia': 'amorfas', 'distribuicao': 'agrupada'}, sug='calc'),
        bb('calcs-amorf', 'Amorfas agrupadas', 'calc', 'rep', 'Calcificações amorfas, de distribuição agrupada, ocupando área de {tam}, {loc}.', fields=LOC, sug='4B'),
        bb('calcs-pleo', 'Finas pleomórficas', 'calc', 'rep', 'Calcificações finas pleomórficas, de distribuição agrupada, ocupando área de {tam}, {loc}.', fields=LOC, sug='4B'),
        bb('calcs-lin', 'Finas lineares segmentares', 'calc', 'rep', 'Calcificações finas lineares ramificadas, de distribuição segmentar, ocupando área de {tam}, {loc}.', fields=LOC, sug='4C'),
        bb('calcs-redgr', 'Redondas (grupo único)', 'calc', 'rep', 'Grupo único de calcificações redondas, ocupando área de {tam}, {loc}.', fields=['tam', 'hora', 'quad'], sug='3')]},
    {'id': 'assim', 'nome': 'Assimetrias e distorção', 'lado': True, 'botoes': [
        bb('as-assim', 'Assimetria (1 incid.)', 'assim', 'rep', 'Assimetria visível apenas na incidência {incid}, {loc}.', fields=['incid', 'quad', 'prof'], f={'incid': 'craniocaudal'}, sug='0a'),
        bb('as-focal', 'Assimetria focal', 'assim', 'rep', 'Assimetria focal medindo {tam}, {loc}, sem nódulo, distorção ou calcificações associadas.', fields=LOC, sug='0a'),
        bb('as-global', 'Assimetria global', 'assim', 'rep', 'Assimetria global {na_mama}, ocupando o {quad_ext}, sem nódulo, distorção ou calcificações suspeitas associadas, compatível com variação da normalidade.', fields=['quad'], sug='2'),
        bb('as-dist', 'Distorção arquitetural', 'assim', 'rep', 'Distorção arquitetural sem nódulo definido, {loc}.', fields=['hora', 'quad', 'prof', 'dist'], sug='4'),
        bb('as-distcir', 'Distorção pós-cirúrgica', 'assim', 'rep', 'Distorção arquitetural no sítio de cirurgia prévia, {loc}, compatível com alteração cicatricial.', fields=['hora', 'quad'], sug='2'),
        bb('as-poscir', 'Pós-cirurgia conservadora', 'assim', 'rep', 'Alterações pós-cirúrgicas {na_mama}, com distorção arquitetural e cicatriz cutânea no sítio cirúrgico, estáveis.', RS, sug='2', alt='Ausência de outras assimetrias ou distorção arquitetural.')]},
    {'id': 'sec', 'nome': 'Achados secundários (v2025) — ligam ao último achado', 'lado': False, 'botoes': [
        bb('sec-calc', '+ Calcificações no achado', 'sec', 'sec', 'Associam-se ao achado calcificações {morfologia}.', fields=['morfologia'], f={'morfologia': 'finas pleomórficas'}),
        bb('sec-dist', '+ Distorção', 'sec', 'sec', 'Associa-se distorção arquitetural adjacente.'),
        bb('sec-adeno', '+ Adenopatia axilar', 'sec', 'sec', 'Associa-se linfonodomegalia axilar homolateral de aspecto atípico.')]},
    {'id': 'linf', 'nome': 'Linfonodos', 'lado': True, 'botoes': [
        bb('lf-intra', 'Intramamário normal', 'nod', 'ins', 'Linfonodo intramamário de aspecto habitual (reniforme, com hilo adiposo), {loc}.', fields=['hora', 'quad'], sug='2'),
        bb('lf-intranor', 'Intramamário anormal', 'nod', 'ins', 'Linfonodo intramamário de aspecto atípico, {loc}, com {alteracao_lf}.', fields=['hora', 'quad', 'alteracao_lf'], sug='0a'),
        bb('lf-axanor', 'Axilar anormal', 'linf', 'rep', 'Linfonodo(s) axilar(es) {ax_lado} de aspecto atípico, com {alteracao_lf}, o maior medindo {tam}.', fields=['alteracao_lf', 'tam'], sug='0a')]},
    {'id': 'ductos', 'nome': 'Ductos dilatados', 'lado': True, 'botoes': [
        bb('du-mult', 'Múltiplos (benigno)', 'assim', 'ins', 'Múltiplos ductos dilatados na região retroareolar {da_mama}, de aspecto benigno.', sug='2'),
        bb('du-sol-ben', 'Solitário (assintomática)', 'assim', 'ins', 'Ducto dilatado solitário na região retroareolar {da_mama}, sem achados suspeitos associados.', sug='2'),
        bb('du-sol-sus', 'Solitário (suspeito)', 'assim', 'ins', 'Ducto dilatado solitário na região retroareolar {da_mama}, {contexto_duct}.', RS, fields=['contexto_duct'], f={'contexto_duct': 'em exame basal / com descarga papilar'}, sug='0a')]},
    {'id': 'assoc', 'nome': 'Características associadas', 'lado': True, 'botoes': [
        bb('ac-retpele', 'Retração da pele', 'pele', 'rep', 'Retração da pele {na_mama}{quad_sp}.', fields=['quad']),
        bb('ac-retmam', 'Retração do mamilo', 'pele', 'rep', 'Retração do mamilo {da_mama}.'),
        bb('ac-espele', 'Espessamento cutâneo', 'pele', 'rep', 'Espessamento cutâneo {focal_difuso} {na_mama} (espessura de {tam}).', fields=['focal_difuso', 'tam'], f={'focal_difuso': 'difuso'}),
        bb('ac-trab', 'Espessamento trabecular', 'pele', 'ins', 'Espessamento trabecular {na_mama}.'),
        bb('ac-lescut', 'Lesão cutânea', 'pele', 'ins', 'Lesão cutânea projetada sobre a {mama}{quad_sp}, marcada no exame.', fields=['quad'], sug='2')]},
    {'id': 'espec', 'nome': 'Casos especiais / pós-procedimento', 'lado': True, 'botoes': [
        bb('es-imp-int', 'Implante íntegro', 'topo', 'ins', 'Implante mamário {tipo_implante} {posicao_implante} {na_mama}, sem sinais mamográficos de ruptura extracapsular.', fields=['tipo_implante', 'posicao_implante'],
           textB='Implantes mamários {tipo_implante} {posicao_implante}, de contornos regulares, sem sinais mamográficos de ruptura extracapsular.', f={'tipo_implante': 'de silicone', 'posicao_implante': 'retroglandulares'}, sug='2'),
        bb('es-imp-rupt', 'Ruptura extracapsular', 'topo', 'ins', 'Implante mamário com silicone extracapsular, {loc}, compatível com ruptura extracapsular.', fields=['hora', 'quad'], sug='4'),
        bb('es-injet', 'Silicone livre/injetável', 'topo', 'ins', 'Densidades difusas {na_mama}, compatíveis com material injetado (silicone livre/biopolímero), que reduzem a sensibilidade do exame.', sug='2'),
        bb('es-mastec', 'Status pós-mastectomia', 'topo', 'ins', 'Status pós-mastectomia {oposta}.', RS, lado=False, sug='2'),
        bb('es-clipe', 'Clipe metálico', 'nod', 'ins', 'Clipe metálico no sítio de biópsia prévia, {loc}.', fields=['hora', 'quad'], sug='2'),
        bb('es-cisto-ole', 'Cisto oleoso / necrose gordurosa', 'nod', 'ins', 'Cisto oleoso compatível com necrose gordurosa, {loc}.', fields=['hora', 'quad'], sug='2'),
        bb('es-gineco', 'Ginecomastia', 'topo', 'ins', 'Tecido fibroglandular retroareolar {padrao_gineco} {na_mama}, compatível com ginecomastia.', fields=['padrao_gineco'], f={'padrao_gineco': 'nodular'}, sug='2'),
        bb('es-masc', 'Exame masculino', 'masc', 'toggle', 'masc', RS, lado=False)]},
]
for g in BR_GROUPS:  # lado default por grupo
    for b in g['botoes']:
        b.setdefault('lado', g['lado'])
        if 'loc' in b['text'] or 'quad' in ''.join(b.get('fields', [])): b.setdefault('split', True)  # Bilateral = 1 achado por mama
cats = {c['cat']: c for c in PROP['perfis']['birads2025']['exames'][0]['conclusao']['categorias']}
BR_CATS = []
for k in ['0a', '0b', '1', '2', '3', '4', '4A', '4B', '4C', '5', '6']:
    c = cats[k]; rec = c['recomendacao'].replace(' da {mama}', '').replace('({avaliacao})', '({avaliacao})')
    BR_CATS.append({'cat': k, 'titulo': c['titulo'], 'rec': rec, 'curto': c['titulo'].split(' – ')[0]})
BR_EXTRAS = [
    {'id': 'cc-diagneg', 'title': '+ Queixa clínica c/ exame negativo', 'text': 'A conduta diante da alteração clínica deve ser definida pelo exame físico; mamografia negativa não exclui a necessidade de avaliação complementar (ultrassonografia) ou de tecido.', 'origem': RS},
    {'id': 'cc-palp', 'title': '+ Palpável c/ imagem negativa', 'text': 'A conduta diante da alteração palpável deve ser definida clinicamente, podendo incluir avaliação cirúrgica e/ou diagnóstico tecidual.', 'origem': RS},
    {'id': 'cc-6extra', 'title': '+ Achado adicional na cat. 6', 'text': 'Recomenda-se ainda {conduta_extra} para o achado adicional, não relacionado ao câncer conhecido.', 'origem': RS, 'fields': ['conduta_extra'], 'f': {'conduta_extra': 'biópsia'}},
]
DENS = {'plural': {'A': 'Densidade mamária: (A) as mamas são quase inteiramente adiposas.', 'B': 'Densidade mamária: (B) há áreas esparsas de densidade fibroglandular.',
                   'C': 'Densidade mamária: (C) as mamas são heterogeneamente densas, o que pode ocultar pequenos nódulos.', 'D': 'Densidade mamária: (D) as mamas são extremamente densas, o que reduz a sensibilidade da mamografia.'},
        'singular': PROP['perfis']['birads2025']['densidade_singular']}
NORMAIS = {'nod': 'Ausência de nódulos.', 'calc': 'Ausência de calcificações suspeitas.', 'assim': 'Ausência de assimetrias ou distorção arquitetural.',
           'pele': 'Pele e complexo areolopapilar sem alterações.', 'linf': 'Linfonodos axilares de aspecto habitual.', 'linf1': 'Linfonodo axilar de aspecto habitual.'}
BR_VARIANTS = [
    ('NORMAL (BI-RADS 1)', R()),
    ('BENIGNO (BI-RADS 2)', R(('side', 'B'), ('btn', 'calcb-esparsas'), ('apply',))),
    ('DIAGNÓSTICA normal (queixa clínica)', R(('btn', 'ind-diag'), ('btn', 'cc-diagneg'))),
    ('IMPLANTES (bilateral)', R(('btn', 'tec-imp'), ('side', 'B'), ('btn', 'es-imp-int'), ('apply',))),
    ('MASTECTOMIA esquerda (exame da mama direita)', R(('btn', 'bx-d'), ('btn', 'ind-mastec'), ('btn', 'es-mastec'), ('apply',))),
    ('PÓS-CIRURGIA conservadora (direita)', R(('btn', 'ind-poscir'), ('side', 'D'), ('btn', 'as-poscir'), ('apply',))),
    ('MASCULINA / ginecomastia', R(('btn', 'es-masc'), ('btn', 'ind-diag'), ('field', 'ind', 'queixa', 'aumento do volume mamário'), ('side', 'B'), ('btn', 'es-gineco'), ('apply',))),
    ('INCOMPLETO – exames anteriores (BI-RADS 0)', R(('btn', 'comp-need'), ('apply',))),
]
BIRADS = {
    'nome': 'BI-RADS® v2025', 'groups': BR_GROUPS, 'sel': BR_SEL, 'cats': BR_CATS, 'extras': BR_EXTRAS, 'dens': DENS, 'normais': NORMAIS,
    'variants': [{'id': 'br' + str(i), 'title': n, 'recipe': r} for i, (n, r) in enumerate(BR_VARIANTS)],
    'base': {'tec': 'dm', 'dens': 'B', 'ind': 'ind-rastr', 'comp': 'comp-sem', 'cls': '1'},
    'hier': ['5', '4C', '4B', '4A', '4', '0a', '0b', '6', '3', '2', '1'],
    'denseCls': ['C', 'D'],
}
DATA = {'app': 'Laudos MMG', 'generated': datetime.datetime.now().strftime('%d/%m/%Y %H:%M') + ' (UTC-3)',
        'quads': QUADS, 'horaMap': HORA, 'birads': BIRADS, 'siscan': SISCAN}
js = json.dumps(DATA, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
html = (ROOT / 'tools' / 'template.html').read_text(encoding='utf-8').replace('__DATA__', js)
(ROOT / 'index.html').write_text(html, encoding='utf-8')
(ROOT / 'tools' / 'expected_siscan.json').write_text(json.dumps({'variants': SC_VARIANTS, 'expected': EXPECTED, 'literal': M.CLEAN}, ensure_ascii=False, indent=1), encoding='utf-8')
(ROOT / 'source').mkdir(exist_ok=True)
(ROOT / 'source' / 'corrections-applied.json').write_text(json.dumps(CORR, ensure_ascii=False, indent=1), encoding='utf-8')
print('ok index.html', len(html), 'bytes;', len(CORR), 'correções registradas')
