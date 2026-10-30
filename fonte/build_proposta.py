#!/usr/bin/env python3
"""Gera proposta-perfis.json (rascunho). Rodar: python3 build_proposta.py"""
import json, collections
OUT='/workspace/laudos-mmg/fonte/proposta-perfis.json'

# origem: "lexico_acr_v2025" = termo do léxico ACR v2025 (tradução PT proposta, não oficial);
#         "siscan_oficial"   = texto literal do formulário MS/INCA nº 333;
#         "rascunho"         = redação proposta, precisa de revisão do Alexandre.
def B(id, title, text, acao='substitui', ancora=None, origem='rascunho', lado=True, campos=None, cat=None, nota=None):
    d={'id':id,'title':title,'text':text,'acao':acao,'ancora':ancora,'origem':origem,'lado':lado}
    if campos: d['campos']=campos
    if cat is not None: d['birads_sugerido']=cat
    if nota: d['nota']=nota
    return d

# ---------------- COMPARTILHADO ----------------
shared = {
 'lateralidade': {
   'opcoes': {'D':{'mama':'mama direita','Mama':'Mama direita'},
              'E':{'mama':'mama esquerda','Mama':'Mama esquerda'},
              'B':{'mama':'ambas as mamas','Mama':'Ambas as mamas'}},
   'regra': 'Botão com lado=true pede D/E/B. {mama}/{Mama} recebem o texto do lado. Em B (bilateral) a frase é única, válida para os dois lados.'
 },
 'campos': {
   'tam':   {'rotulo':'Tamanho (mm)','tipo':'mm','formato':'{a} mm ou {a} x {b} mm (ou x {c})','obrig':True},
   'hora':  {'rotulo':'Hora do relógio','tipo':'int','min':1,'max':12,'saida':'às {hora} horas'},
   'quad':  {'rotulo':'Quadrante/região','tipo':'enum','ref':'localizacao.quadrantes'},
   'prof':  {'rotulo':'Profundidade','tipo':'enum','opcoes':['terço anterior','terço médio','terço posterior']},
   'dist':  {'rotulo':'Distância do mamilo (cm)','tipo':'int','nota':'ACR v2025: distância da base do mamilo ao centro do achado em centímetros inteiros'},
   'data':  {'rotulo':'Data do exame anterior','tipo':'date','saida':'dd/mm/aaaa'},
   'n':     {'rotulo':'Quantidade','tipo':'int'}
 },
 'localizacao': {
   'montagem_birads': '{Mama}, {hora} ({quad}), {prof}, a {dist} cm do mamilo',
   'montagem_siscan': '{quad_siscan}',
   'nota_acr_v2025': 'Ordem do Summary Form v2025: lado, quadrante e/ou hora (hora preferida), profundidade e/ou distância do mamilo. Qualquer combinação quadrante/hora + profundidade/distância é aceita.',
   'quadrantes': [
     {'siscan':'QSL','extenso':'quadrante superolateral','siscan_extenso':'Quadrante superior lateral'},
     {'siscan':'QIL','extenso':'quadrante inferolateral','siscan_extenso':'Quadrante inferior lateral'},
     {'siscan':'QSM','extenso':'quadrante superomedial','siscan_extenso':'Quadrante superior medial'},
     {'siscan':'QIM','extenso':'quadrante inferomedial','siscan_extenso':'Quadrante inferior medial'},
     {'siscan':'UQlat','extenso':'junção dos quadrantes laterais','siscan_extenso':'União dos quadrantes laterais'},
     {'siscan':'UQsup','extenso':'junção dos quadrantes superiores','siscan_extenso':'União dos quadrantes superiores'},
     {'siscan':'UQmed','extenso':'junção dos quadrantes mediais','siscan_extenso':'União dos quadrantes mediais'},
     {'siscan':'UQinf','extenso':'junção dos quadrantes inferiores','siscan_extenso':'União dos quadrantes inferiores'},
     {'siscan':'RRA','extenso':'região retroareolar','siscan_extenso':'Região retroareolar'},
     {'siscan':'RC','extenso':'região central','siscan_extenso':'Região central (união de todos os quadrantes)'},
     {'siscan':'PA','extenso':'prolongamento axilar','siscan_extenso':'Prolongamento axilar'}
   ],
   'hora_para_quadrante': {
     'nota':'Convenção do observador de frente para a paciente. Proposta de conversão automática hora→quadrante (rascunho).',
     'D': {'12':'UQsup','1':'QSM','2':'QSM','3':'UQmed','4':'QIM','5':'QIM','6':'UQinf','7':'QIL','8':'QIL','9':'UQlat','10':'QSL','11':'QSL'},
     'E': {'12':'UQsup','1':'QSL','2':'QSL','3':'UQlat','4':'QIL','5':'QIL','6':'UQinf','7':'QIM','8':'QIM','9':'UQmed','10':'QSM','11':'QSM'}
   }
 },
 'regras_template': {
   'laudo': 'Botão role=laudo substitui o texto inteiro do editor.',
   'substitui': 'Frase de achado substitui a frase âncora (frase normal) no mesmo lugar. Se a âncora já foi substituída, a nova frase entra na linha seguinte ao último achado do mesmo grupo. Remover todos os achados do grupo restaura a âncora.',
   'insere_apos': 'Frase entra na linha seguinte à âncora, sem apagá-la (achado benigno que não contradiz a frase normal).',
   'conclusao': 'Bloco de conclusão é exclusivo: escolher outra categoria troca o bloco inteiro (categoria + recomendação).',
   'escopo_ancora': 'No perfil SISCAN as âncoras se repetem por mama: o botão com lado D/E procura a âncora apenas dentro do bloco "MAMA DIREITA:" ou "MAMA ESQUERDA:" (até a próxima linha em branco). No perfil BI-RADS a âncora é única no laudo.',
   'perfil': 'Seletor de perfil no topo (BI-RADS v2025 | SISCAN). Trocar de perfil recarrega o laudo normal do perfil escolhido (com confirmação se houver edição).'
 }
}

# ---------------- PERFIL BI-RADS v2025 ----------------
A = { # âncoras (frases normais)
 'ind':'Indicação: rastreamento (paciente assintomática).',
 'comp':'Comparação: sem exames anteriores disponíveis para comparação.',
 'tec':'Técnica: mamografia digital bilateral nas incidências craniocaudal e mediolateral oblíqua.',
 'dens':'Densidade mamária: (B) há áreas esparsas de densidade fibroglandular.',
 'nod':'Ausência de nódulos.',
 'calc':'Ausência de calcificações suspeitas.',
 'assim':'Ausência de assimetrias ou distorção arquitetural.',
 'pele':'Pele e complexo areolopapilar sem alterações.',
 'linf':'Linfonodos axilares de aspecto habitual.',
}
NORMAL_BR = (
"MAMOGRAFIA DIGITAL BILATERAL\n\n"
f"{A['ind']}\n{A['comp']}\n{A['tec']}\n\n"
f"{A['dens']}\n\n"
"Achados:\n"
f"{A['nod']}\n{A['calc']}\n{A['assim']}\n{A['pele']}\n{A['linf']}\n\n"
"Avaliação: BI-RADS® 1 – Negativo.\n\n"
"Recomendação: rastreamento mamográfico de rotina."
)
def br_variant(id,title,text,nota=None):
    d={'id':id,'title':title,'role':'laudo','text':text,'origem':'rascunho'}
    if nota:d['nota']=nota
    return d
V_BR = [
 br_variant('br-normal','NORMAL (BI-RADS 1)',NORMAL_BR),
 br_variant('br-benigno','BENIGNO (BI-RADS 2)', NORMAL_BR
   .replace(A['calc'], A['calc']+'\nCalcificações tipicamente benignas esparsas (vasculares e grosseiras) em ambas as mamas.')
   .replace('BI-RADS® 1 – Negativo','BI-RADS® 2 – Benigno'),
   'v2025: categoria 2 quando pelo menos um achado benigno é DESCRITO no laudo; 1 quando nenhum é descrito.'),
 br_variant('br-diag','DIAGNÓSTICA normal (queixa clínica)', NORMAL_BR
   .replace(A['ind'],'Indicação: avaliação diagnóstica — {queixa} na {mama}.')
   .replace('Recomendação: rastreamento mamográfico de rotina.',
            'Recomendação: rastreamento mamográfico de rotina. A conduta diante da alteração clínica deve ser definida pelo exame físico; mamografia negativa não exclui a necessidade de avaliação complementar (ultrassonografia) ou de tecido.'),
   'v2025 orienta categoria 1/2 + recomendação concordante, seguida de frase de conduta clínica para achado palpável com imagem negativa.'),
 br_variant('br-implante','IMPLANTES (bilateral)', NORMAL_BR
   .replace('MAMOGRAFIA DIGITAL BILATERAL','MAMOGRAFIA DIGITAL BILATERAL COM IMPLANTES')
   .replace(A['tec'],'Técnica: mamografia digital bilateral nas incidências craniocaudal e mediolateral oblíqua, complementadas por incidências com deslocamento dos implantes (manobra de Eklund).')
   .replace(A['nod'],'Implantes mamários {tipo_implante} {posicao_implante}, de contornos regulares, sem sinais mamográficos de ruptura extracapsular.\n'+A['nod'])
   .replace('BI-RADS® 1 – Negativo','BI-RADS® 2 – Benigno'),
   'v2025: Implantes = Special Case (Implants and other forms of augmentation: saline, silicone, other). Mamografia não avalia ruptura intracapsular.'),
 br_variant('br-mastec','MASTECTOMIA unilateral',
   "MAMOGRAFIA DIGITAL UNILATERAL — {Mama_restante}\n\n"
   "Indicação: rastreamento pós-tratamento de câncer de mama (mastectomia {lado_mastec}).\n"+A['comp']+"\n"
   "Técnica: mamografia digital da {mama_restante} nas incidências craniocaudal e mediolateral oblíqua.\n\n"
   "Densidade mamária: (B) há áreas esparsas de densidade fibroglandular.\n\n"
   "Achados:\nStatus pós-mastectomia {lado_mastec}.\n"+A['nod']+"\n"+A['calc']+"\n"+A['assim']+"\n"+A['pele']+"\n"
   "Linfonodo axilar de aspecto habitual.\n\n"
   "Avaliação: BI-RADS® 2 – Benigno.\n\nRecomendação: rastreamento mamográfico de rotina.",
   'Densidade no singular (FDA Alternative Standard #26, incorporado no v2025): ex. "a mama é heterogeneamente densa...". Mastectomia = Special Case v2025. Ver bloco densidade_singular.'),
 br_variant('br-poscir','PÓS-CIRURGIA conservadora', NORMAL_BR
   .replace(A['ind'],'Indicação: rastreamento pós-tratamento de câncer de mama (cirurgia conservadora {lado_cir}).')
   .replace(A['assim'],'Alterações pós-cirúrgicas na {mama}, com distorção arquitetural e cicatriz cutânea no sítio cirúrgico, estáveis.\n'+A['assim'].replace('Ausência','Ausência de outras'))
   .replace('BI-RADS® 1 – Negativo','BI-RADS® 2 – Benigno')),
 br_variant('br-masc','MASCULINA / ginecomastia',
   "MAMOGRAFIA DIGITAL BILATERAL\n\nIndicação: avaliação diagnóstica — {queixa}.\n"+A['comp']+"\n"+A['tec']+"\n\n"
   "Achados:\nTecido fibroglandular retroareolar {padrao_gineco} na {mama}, compatível com ginecomastia.\n"+A['nod']+"\n"+A['calc']+"\n"+A['pele']+"\n"+A['linf']+"\n\n"
   "Avaliação: BI-RADS® 2 – Benigno.\n\nRecomendação: seguimento clínico.",
   'v2025: Gynecomastia = Special Case ("cisgender males"). Densidade não se aplica (decisão).'),
 br_variant('br-zero-prev','INCOMPLETO – exames anteriores (BI-RADS 0)', NORMAL_BR
   .replace(A['comp'],'Comparação: exames anteriores não disponíveis; necessários para comparação.')
   .replace('Avaliação: BI-RADS® 1 – Negativo.','Avaliação: BI-RADS® 0 – Incompleto: necessita de exames anteriores para comparação.')
   .replace('Recomendação: rastreamento mamográfico de rotina.','Recomendação: comparação com exame(s) anterior(es).'),
   'v2025 separa o 0 em "necessita avaliação adicional por imagem" e "necessita exames anteriores para comparação" (FDA MQSA 2024).'),
]
DENS = [
 ('A','(A) as mamas são quase inteiramente adiposas.','(A) a mama é quase inteiramente adiposa.'),
 ('B','(B) há áreas esparsas de densidade fibroglandular.','(B) há áreas esparsas de densidade fibroglandular.'),
 ('C','(C) as mamas são heterogeneamente densas, o que pode ocultar pequenos nódulos.','(C) a mama é heterogeneamente densa, o que pode ocultar pequenos nódulos.'),
 ('D','(D) as mamas são extremamente densas, o que reduz a sensibilidade da mamografia.','(D) a mama é extremamente densa, o que reduz a sensibilidade da mamografia.'),
]
G_BR = []
G_BR.append({'id':'br-ind','nome':'Indicação (estruturada v2025)','lado':False,'botoes':[
 B('ind-rastr','Rastreamento',A['ind'],ancora=A['ind'],lado=False),
 B('ind-diag','Diagnóstica','Indicação: avaliação diagnóstica — {queixa} na {mama}.',ancora=A['ind'],campos=['queixa']),
 B('ind-bi3','Controle BI-RADS 3','Indicação: controle de curto intervalo de achado provavelmente benigno (BI-RADS® 3) na {mama}, descrito em exame de {data}.',ancora=A['ind'],campos=['data']),
 B('ind-cancer','Câncer conhecido','Indicação: câncer de mama comprovado por biópsia na {mama}, antes do tratamento definitivo.',ancora=A['ind']),
 B('ind-postrat','Pós-tratamento','Indicação: rastreamento pós-tratamento de câncer de mama ({tratamento} da {mama}).',ancora=A['ind'],campos=['tratamento']),
], 'nota':'v2025 introduz "Structured Exam Indication": categorias principais asymptomatic screening / diagnostic workup / diagnosis of current breast cancer + subcategorias opcionais. A verbiagem exata em inglês NÃO foi confirmada (manual pago).'})
G_BR.append({'id':'br-comp','nome':'Comparação','lado':False,'botoes':[
 B('comp-sem','Sem prévios',A['comp'],ancora=A['comp'],lado=False),
 B('comp-estavel','Estável','Comparação: exame(s) de {data}, sem alterações significativas no intervalo.',ancora=A['comp'],lado=False,campos=['data']),
 B('comp-mudou','Mudança','Comparação: exame(s) de {data}; {mudanca}.',ancora=A['comp'],lado=False,campos=['data','mudanca'],nota='v2025: mudança no tempo vai na comparação, não no descritor (fim de "assimetria em desenvolvimento").'),
]})
G_BR.append({'id':'br-tec','nome':'Técnica','lado':False,'botoes':[
 B('tec-dm','2D (DM)',A['tec'],ancora=A['tec'],lado=False),
 B('tec-dbt','Tomossíntese','Técnica: tomossíntese mamária (DBT) bilateral com imagens sintetizadas (SM), nas incidências craniocaudal e mediolateral oblíqua.',ancora=A['tec'],lado=False),
 B('tec-compl','Incid. complementares','Incidências complementares da {mama}: {incidencias}.',acao='insere_apos',ancora=A['tec'],campos=['incidencias'],nota='ex.: compressão localizada, magnificação, perfil absoluto (ML/LM)'),
 B('tec-cad','CAD/IA','Utilizado sistema de detecção auxiliada por computador/inteligência artificial como ferramenta de apoio.',acao='insere_apos',ancora=A['tec'],lado=False),
], 'nota':'"Technique" passou a ser seção obrigatória do laudo no v2025.'})
G_BR.append({'id':'br-dens','nome':'Densidade mamária (a–d)','lado':False,'botoes':[
 B('dens-'+k.lower(),k,'Densidade mamária: '+pl,ancora=A['dens'],origem='lexico_acr_v2025',lado=False,nota='singular: Densidade mamária: '+sg) for k,pl,sg in DENS],
 'nota':'v2025: "breast composition" → "breast density". Frases conforme FDA 2024; singular permitido em exame unilateral (Alt. Standard #26). Tradução PT = versão CBR 2016 da 5ª ed. (adaptada; conferir com a tradução oficial).'})
NOD_FORMA=['oval','lobulado','redondo','irregular']
NOD_MARG=['circunscritas','obscurecidas','indistintas','espiculadas']
NOD_DENS=['contendo gordura','hipodenso','isodenso','hiperdenso']
G_BR.append({'id':'br-nod','nome':'Nódulo (massa)','lado':True,
 'seletores':{'forma':NOD_FORMA,'margem':NOD_MARG,'densidade':NOD_DENS},
 'montagem':'Nódulo {forma}, de margens {margem}, {densidade}, medindo {tam}, {loc}.',
 'botoes':[
 B('nod-livre','Nódulo (montar)','Nódulo {forma}, de margens {margem}, {densidade}, medindo {tam}, {loc}.',ancora=A['nod'],origem='lexico_acr_v2025',campos=['forma','margem','densidade','tam','hora','quad','prof','dist']),
 B('nod-circ','Oval circunscrito','Nódulo oval, de margens circunscritas, isodenso, medindo {tam}, {loc}.',ancora=A['nod'],campos=['tam','hora','quad','prof','dist'],cat='0 (rastreamento) / 3 (após avaliação diagnóstica)'),
 B('nod-espic','Irregular espiculado','Nódulo irregular, de margens espiculadas, hiperdenso, medindo {tam}, {loc}.',ancora=A['nod'],campos=['tam','hora','quad','prof','dist'],cat='4C/5'),
 B('nod-gord','Contendo gordura','Nódulo contendo gordura, de margens circunscritas, medindo {tam}, {loc}, de aspecto benigno ({tipo_gord}).',ancora=A['nod'],campos=['tam','hora','quad','tipo_gord'],cat=2,nota='tipo_gord: lipoma | cisto oleoso | hamartoma | galactocele'),
 B('nod-calc','Calcificado (fibroadenoma)','Nódulo com calcificações grosseiras, {loc}, compatível com fibroadenoma involuído.',ancora=A['nod'],campos=['hora','quad'],cat=2,nota='v2025: "pipoca" foi incorporado em "grosseiras" (coarse).'),
 B('nod-mult','Múltiplos bilaterais','Múltiplos nódulos circunscritos bilaterais, semelhantes entre si, o maior medindo {tam} na {mama_maior}.',ancora=A['nod'],lado=False,campos=['tam','mama_maior'],cat=2),
 B('nod-dbt1','Visto só na DBT (1 incid.)','Nódulo {forma}, de margens {margem}, identificado apenas na incidência {incid} à tomossíntese, medindo {tam}, {loc}.',ancora=A['nod'],campos=['forma','margem','incid','tam','hora','quad'],nota='v2025: massa pode ser definida em uma única projeção de DBT.'),
 ],
 'nota':'Forma (v2025): oval, lobulada (reintroduzida), redonda, irregular. Margem: circunscrita, obscurecida, indistinta, espiculada ("microlobulada" removida → usar indistinta). Densidade: contendo gordura, baixa, igual, alta. "hipodenso/isodenso/hiperdenso" é redação proposta para baixa/igual/alta densidade.'})
CALC_BEN=[('cutaneas','cutâneas'),('vasculares','vasculares'),('grosseiras','grosseiras'),('bastao','grandes em bastão'),('redondas','redondas'),('anel','em anel'),('sedimentadas','sedimentadas (em camadas)'),('sutura','de sutura')]
G_BR.append({'id':'br-calcben','nome':'Calcificações tipicamente benignas','lado':True,'botoes':[
 B('calcb-'+k,v.split(' (')[0].capitalize(),'Calcificações '+v+' {distrib_ben} na {mama}.',acao='insere_apos',ancora=A['calc'],origem='lexico_acr_v2025',campos=['distrib_ben'],cat=2) for k,v in CALC_BEN],
 'nota':'v2025: "pipoca" e "distróficas" → grosseiras; "puntiformes" removido (tudo é "redondas"); "leite de cálcio" → layering (proposta PT: sedimentadas/em camadas); vasculares associadas a maior risco cardiovascular (sem consenso sobre reportar). distrib_ben: esparsas | agrupadas | difusas.'})
CALC_SUS=['amorfas','grosseiras heterogêneas','finas pleomórficas','finas lineares ou finas lineares ramificadas']
CALC_DIST=['difusa','regional','agrupada','linear','segmentar']
G_BR.append({'id':'br-calcsus','nome':'Calcificações suspeitas','lado':True,
 'seletores':{'morfologia':CALC_SUS,'distribuicao':CALC_DIST},
 'botoes':[
 B('calcs-livre','Calcificações (montar)','Calcificações {morfologia}, de distribuição {distribuicao}, ocupando área de {tam}, {loc}.',ancora=A['calc'],origem='lexico_acr_v2025',campos=['morfologia','distribuicao','tam','hora','quad','prof','dist']),
 B('calcs-amorf','Amorfas agrupadas','Calcificações amorfas, de distribuição agrupada, ocupando área de {tam}, {loc}.',ancora=A['calc'],campos=['tam','hora','quad','prof','dist'],cat='4B'),
 B('calcs-pleo','Finas pleomórficas','Calcificações finas pleomórficas, de distribuição agrupada, ocupando área de {tam}, {loc}.',ancora=A['calc'],campos=['tam','hora','quad','prof','dist'],cat='4B/4C'),
 B('calcs-lin','Finas lineares segmentares','Calcificações finas lineares ramificadas, de distribuição segmentar, ocupando área de {tam}, {loc}.',ancora=A['calc'],campos=['tam','hora','quad','prof','dist'],cat='4C/5'),
 B('calcs-redgr','Redondas agrupadas (grupo único)','Grupo único de calcificações redondas, ocupando área de {tam}, {loc}.',ancora=A['calc'],campos=['tam','hora','quad'],cat='3 (após avaliação diagnóstica com magnificação)',nota='v2025: grupo solitário de calcificações redondas é um dos 3 achados típicos de categoria 3.'),
 ]})
G_BR.append({'id':'br-assim','nome':'Assimetrias e distorção','lado':True,'botoes':[
 B('as-assim','Assimetria (1 incid.)','Assimetria na {mama}, visível apenas na incidência {incid}, {loc}.',ancora=A['assim'],origem='lexico_acr_v2025',campos=['incid','quad','prof'],cat='0 (rastreamento)'),
 B('as-focal','Assimetria focal','Assimetria focal na {mama}, {loc}, medindo {tam}, sem nódulo, distorção ou calcificações associadas.',ancora=A['assim'],origem='lexico_acr_v2025',campos=['tam','hora','quad','prof','dist']),
 B('as-global','Assimetria global','Assimetria global na {mama}, ocupando o {quad}, sem nódulo, distorção ou calcificações suspeitas associadas, compatível com variação da normalidade.',ancora=A['assim'],origem='lexico_acr_v2025',campos=['quad'],cat=2),
 B('as-dist','Distorção arquitetural','Distorção arquitetural na {mama}, {loc}, sem nódulo definido.',ancora=A['assim'],origem='lexico_acr_v2025',campos=['hora','quad','prof','dist'],cat='4'),
 B('as-distcir','Distorção pós-cirúrgica','Distorção arquitetural na {mama}, {loc}, no sítio de cirurgia prévia, compatível com alteração cicatricial.',ancora=A['assim'],campos=['hora','quad'],cat=2),
 ],'nota':'"Assimetria em desenvolvimento" descontinuada no v2025: descrever como assimetria focal e registrar que é nova/maior na Comparação. Distorção com nódulo/calcificações vira achado secundário.'})
G_BR.append({'id':'br-secund','nome':'Achados secundários (v2025)','lado':True,'botoes':[
 B('sec-calc','+ Calcificações no achado','Associam-se ao achado calcificações {morfologia}.',acao='insere_apos',ancora=None,campos=['morfologia'],nota='insere após o último achado primário'),
 B('sec-dist','+ Distorção','Associa-se distorção arquitetural adjacente.',acao='insere_apos',ancora=None),
 B('sec-adeno','+ Adenopatia axilar','Associa-se linfonodomegalia axilar {mama} de aspecto atípico.',acao='insere_apos',ancora=None),
 ],'nota':'Conceito novo v2025: achado secundário = anormalidade associada ao achado primário (que define a conduta).'})
G_BR.append({'id':'br-linf','nome':'Linfonodos','lado':True,'botoes':[
 B('lf-intra','Intramamário normal','Linfonodo intramamário de aspecto habitual (reniforme, com hilo adiposo) na {mama}, {loc}.',acao='insere_apos',ancora=A['nod'],origem='lexico_acr_v2025',campos=['hora','quad'],cat=2),
 B('lf-axnl','Axilares normais',A['linf'],ancora=A['linf'],lado=False),
 B('lf-axanor','Axilar anormal','Linfonodo(s) axilar(es) {mama} de aspecto atípico, com {alteracao_lf}, o maior medindo {tam}.',ancora=A['linf'],origem='lexico_acr_v2025',campos=['alteracao_lf','tam'],nota='alteracao_lf: morfologia arredondada | espessamento cortical | perda do hilo adiposo'),
 B('lf-intranor','Intramamário anormal','Linfonodo intramamário de aspecto atípico na {mama}, {loc}, com {alteracao_lf}.',acao='insere_apos',ancora=A['nod'],campos=['hora','quad','alteracao_lf']),
 ],'nota':'v2025: linfonodos viram um único achado ("Lymph nodes") com subachados intramamário e axilar; adenopatia axilar saiu de "associated features".'})
G_BR.append({'id':'br-ductos','nome':'Ductos dilatados','lado':True,'botoes':[
 B('du-mult','Múltiplos (benigno)','Múltiplos ductos dilatados na região retroareolar {mama_ou_ambas}, de aspecto benigno.',acao='insere_apos',ancora=A['assim'],origem='lexico_acr_v2025',cat=2),
 B('du-sol-ben','Solitário (assintomática)','Ducto dilatado solitário na região retroareolar da {mama}, sem achados suspeitos associados.',acao='insere_apos',ancora=A['assim'],origem='lexico_acr_v2025',cat=2,nota='v2025: benigno se assintomática, sem achados suspeitos e não for exame basal'),
 B('du-sol-sus','Solitário (suspeito)','Ducto dilatado solitário na região retroareolar da {mama}, {contexto_duct}.',acao='insere_apos',ancora=A['assim'],cat='0/4',nota='contexto_duct: novo | em paciente sintomática | associado a calcificações'),
 ]})
G_BR.append({'id':'br-assoc','nome':'Características associadas','lado':True,'botoes':[
 B('ac-retpele','Retração da pele','Retração da pele na {mama}, {loc}.',ancora=A['pele'],origem='lexico_acr_v2025',campos=['quad']),
 B('ac-retmam','Retração do mamilo','Retração do mamilo da {mama}.',ancora=A['pele'],origem='lexico_acr_v2025'),
 B('ac-espele','Espessamento cutâneo','Espessamento cutâneo {focal_difuso} na {mama} (espessura de {tam}).',ancora=A['pele'],origem='lexico_acr_v2025',campos=['focal_difuso','tam'],nota='>2 mm'),
 B('ac-trab','Espessamento trabecular','Espessamento trabecular na {mama}.',acao='insere_apos',ancora=A['pele'],origem='lexico_acr_v2025'),
 B('ac-lescut','Lesão cutânea','Lesão cutânea projetada sobre a {mama}, {loc}, marcada no exame.',acao='insere_apos',ancora=A['pele'],origem='lexico_acr_v2025',campos=['quad'],cat=2),
 ]})
G_BR.append({'id':'br-espec','nome':'Casos especiais / pós-procedimento','lado':True,'botoes':[
 B('es-imp-int','Implante íntegro','Implante mamário {tipo_implante} {posicao_implante} na {mama}, sem sinais mamográficos de ruptura extracapsular.',acao='insere_apos',ancora=A['tec'],campos=['tipo_implante','posicao_implante'],cat=2,nota='tipo_implante: de silicone | salino; posicao_implante: retroglandular | retropeitoral'),
 B('es-imp-rupt','Ruptura extracapsular','Implante mamário na {mama} com silicone extracapsular {loc}, compatível com ruptura extracapsular.',acao='insere_apos',ancora=A['tec'],campos=['quad']),
 B('es-injet','Silicone livre/injetável','Densidades difusas na {mama}, compatíveis com material injetado (silicone livre/biopolímero), que reduzem a sensibilidade do exame.',acao='insere_apos',ancora=A['tec'],nota='v2025: "other forms of augmentation"'),
 B('es-clipe','Clipe metálico','Clipe metálico na {mama}, {loc}, no sítio de biópsia prévia.',acao='insere_apos',ancora=A['nod'],campos=['hora','quad'],cat=2),
 B('es-cisto-ole','Cisto oleoso / necrose gordurosa','Cisto oleoso na {mama}, {loc}, compatível com necrose gordurosa.',acao='insere_apos',ancora=A['nod'],campos=['hora','quad'],cat=2),
 B('es-gineco','Ginecomastia','Tecido fibroglandular retroareolar na {mama}, compatível com ginecomastia.',acao='insere_apos',ancora=A['nod'],cat=2),
 ]})
CAT_BR = [
 {'cat':'0a','titulo':'BI-RADS® 0 – Incompleto: necessita de avaliação adicional por imagem','recomendacao':'Avaliação adicional por imagem ({avaliacao}).','fonte':'ACR v2025 Summary Form: "Incomplete: Need Additional Imaging Evaluation — Recall for additional imaging"'},
 {'cat':'0b','titulo':'BI-RADS® 0 – Incompleto: necessita de exames anteriores para comparação','recomendacao':'Comparação com exame(s) anterior(es).','fonte':'ACR v2025 Summary Form: "Incomplete: Need Prior Mammograms for Comparison — Need comparison to prior examination(s)"'},
 {'cat':'1','titulo':'BI-RADS® 1 – Negativo','recomendacao':'Rastreamento mamográfico de rotina.','risco':'essencialmente 0%','fonte':'ACR v2025 Summary Form: "Routine mammography screening"'},
 {'cat':'2','titulo':'BI-RADS® 2 – Benigno','recomendacao':'Rastreamento mamográfico de rotina.','risco':'essencialmente 0%','fonte':'ACR v2025 Summary Form'},
 {'cat':'3','titulo':'BI-RADS® 3 – Provavelmente benigno','recomendacao':'Controle mamográfico de curto intervalo (6 meses) da {mama} ou vigilância continuada.','risco':'>0% e ≤2%','fonte':'ACR v2025 Summary Form: "Short-interval (6-month) follow-up or continued surveillance mammography". Esquema usual 6-6-12(-12) meses (JKSR 2026).'},
 {'cat':'4','titulo':'BI-RADS® 4 – Suspeito','recomendacao':'Diagnóstico tecidual (biópsia).','risco':'>2% e <95%','fonte':'ACR v2025 Summary Form: "Tissue diagnosis"'},
 {'cat':'4A','titulo':'BI-RADS® 4A – Baixa suspeita de malignidade','recomendacao':'Diagnóstico tecidual (biópsia).','risco':'>2% a ≤10%','fonte':'ACR v2025 Summary Form'},
 {'cat':'4B','titulo':'BI-RADS® 4B – Moderada suspeita de malignidade','recomendacao':'Diagnóstico tecidual (biópsia).','risco':'>10% a ≤50%','fonte':'ACR v2025 Summary Form'},
 {'cat':'4C','titulo':'BI-RADS® 4C – Alta suspeita de malignidade','recomendacao':'Diagnóstico tecidual (biópsia).','risco':'>50% a <95%','fonte':'ACR v2025 Summary Form'},
 {'cat':'5','titulo':'BI-RADS® 5 – Altamente sugestivo de malignidade','recomendacao':'Diagnóstico tecidual (biópsia).','risco':'≥95%','fonte':'ACR v2025 Summary Form'},
 {'cat':'6','titulo':'BI-RADS® 6 – Malignidade conhecida comprovada por biópsia','recomendacao':'Acompanhamento clínico com cirurgião e/ou oncologista e terapia local definitiva (geralmente cirurgia), quando clinicamente apropriado.','fonte':'ACR v2025 Summary Form / What\'s New (texto novo da conduta da categoria 6)'},
]
for c in CAT_BR: c['origem']='lexico_acr_v2025 (tradução PT proposta)'
conclusao_br={'ancora_inicio':'Avaliação:','formato':'Avaliação: {titulo}\n\nRecomendação: {recomendacao}','categorias':CAT_BR,
 'extras':[
  B('cc-palp','+ Palpável c/ imagem negativa','A conduta diante da alteração palpável deve ser definida clinicamente, podendo incluir avaliação cirúrgica e/ou diagnóstico tecidual.',acao='insere_apos',ancora='Recomendação:',lado=False,nota='v2025: conduta discordante explícita em frase separada'),
  B('cc-6extra','+ Achado adicional na cat. 6','Recomenda-se ainda {conduta_extra} para o achado adicional na {mama}, não relacionado ao câncer conhecido.',acao='insere_apos',ancora='Recomendação:',nota='v2025: categoria 6 + frase de conduta para outro achado'),
  B('cc-porlado','Avaliação por mama','Avaliação: mama direita – {cat_D}; mama esquerda – {cat_E}. Avaliação global: {cat_global}.',acao='substitui',ancora='Avaliação:',lado=False,nota='Hierarquia v2025 para avaliação global: 5 > 4 > 0 > 6 > 3 > 2 > 1'),
 ],
 'hierarquia_global':['5','4','0','6','3','2','1']}
perfil_br={'id':'birads2025','nome':'BI-RADS® v2025 (ACR, "6ª edição")',
 'estrutura_laudo':['Indicação','Comparação','Técnica','Densidade mamária','Achados','Avaliação','Recomendação'],
 'densidade_singular':{k:'Densidade mamária: '+sg for k,pl,sg in DENS},
 'exames':[{'id':'mmg','nome':'MAMOGRAFIA','path':['MAMOGRAFIA'],'variantes':V_BR,'grupos':G_BR,'conclusao':conclusao_br}]}

# ---------------- PERFIL SISCAN ----------------
SA = {
 'ind':'Indicação clínica: mamografia de rastreamento.',
 'pele':'Pele: normal.',
 'tipo':'Tipo de mama: predominantemente adiposa.',
 'achado':'Ausência de nódulos, microcalcificações, assimetrias, áreas densas ou distorção focal.',
 'linf':'Linfonodos axilares: normais.',
}
def siscan_mama(lado):
    return (f"{lado.upper()}:\n{SA['pele']}\n{SA['tipo']}\n{SA['achado']}\n{SA['linf']}")
NORMAL_SC = ("MAMOGRAFIA BILATERAL\n\n"+SA['ind']+"\n\n"+siscan_mama('Mama direita')+"\n\n"+siscan_mama('Mama esquerda')+"\n\n"
 "CLASSIFICAÇÃO RADIOLÓGICA (BI-RADS®):\nMama direita: Categoria 1 - Sem achados mamográficos.\nMama esquerda: Categoria 1 - Sem achados mamográficos.\n\n"
 "RECOMENDAÇÕES:\nMama direita: Mamografia a cada 2 anos.\nMama esquerda: Mamografia a cada 2 anos.")
SC_CAT=[('0','Categoria 0 - Avaliação adicional com ultrassonografia'),('1','Categoria 1 - Sem achados mamográficos'),('2','Categoria 2 - Achados mamográficos benignos'),
 ('3','Categoria 3 - Achados mamográficos provavelmente benignos'),('4','Categoria 4 - Achados mamográficos suspeitos'),('5','Categoria 5 - Achados mamográficos altamente suspeitos'),
 ('6','Categoria 6 - Achados mamográficos já biopsiados com diagnóstico de câncer')]
SC_REC=['Complementação com ultrassonografia','Mamografia a cada 2 anos','Mamografia em 1 ano','Controle radiológico em 6 meses','Controle radiológico em 1 ano','Citopatológico / Histopatológico','Terapêutica específica']
SC_REC_MAP={'0':['Complementação com ultrassonografia'],'1':['Mamografia a cada 2 anos','Mamografia em 1 ano'],'2':['Mamografia a cada 2 anos','Mamografia em 1 ano'],
 '3':['Controle radiológico em 6 meses','Controle radiológico em 1 ano'],'4':['Citopatológico / Histopatológico'],'5':['Citopatológico / Histopatológico'],'6':['Terapêutica específica']}
V_SC=[
 {'id':'sc-normal','title':'NORMAL (cat. 1)','role':'laudo','text':NORMAL_SC,'origem':'rascunho (campos e opções = siscan_oficial)'},
 {'id':'sc-benigno','title':'BENIGNO (cat. 2)','role':'laudo','origem':'rascunho','text':NORMAL_SC.replace('Categoria 1 - Sem achados mamográficos','Categoria 2 - Achados mamográficos benignos')
    .replace(SA['achado'],SA['achado']+'\nAchados benignos: calcificações vasculares.',2)},
 {'id':'sc-diag','title':'DIAGNÓSTICA','role':'laudo','origem':'rascunho','text':NORMAL_SC.replace(SA['ind'],'Indicação clínica: mamografia diagnóstica — {motivo_diag}.')},
 {'id':'sc-implante','title':'IMPLANTES','role':'laudo','origem':'rascunho','text':NORMAL_SC.replace(SA['tipo'],'Tipo de mama: parênquima deslocado anteriormente pelo implante.\nAchados benignos: implante sem sinais de ruptura.')
    .replace('Categoria 1 - Sem achados mamográficos','Categoria 2 - Achados mamográficos benignos')},
 {'id':'sc-mastec','title':'MASTECTOMIA (mama não radiografada)','role':'laudo','origem':'rascunho',
  'text':"MAMOGRAFIA UNILATERAL\n\nIndicação clínica: mamografia de rastreamento — paciente já tratada de câncer de mama.\n\n{MAMA_MASTEC}: não radiografada (mastectomia).\n\n"+siscan_mama('{Mama_restante}')+
   "\n\nCLASSIFICAÇÃO RADIOLÓGICA (BI-RADS®):\n{MAMA_MASTEC}: não se aplica.\n{Mama_restante}: Categoria 1 - Sem achados mamográficos.\n\nRECOMENDAÇÕES:\n{MAMA_MASTEC}: não se aplica.\n{Mama_restante}: Mamografia em 1 ano.",
  'nota':'SISCAN: mama não radiografada → categoria e recomendação "não se aplica". Recomendação de 1 ano para paciente tratada = proposta (confirmar).'},
 {'id':'sc-reconst','title':'MAMA RECONSTRUÍDA','role':'laudo','origem':'rascunho','text':NORMAL_SC.replace(SA['tipo'],'Tipo de mama: mama reconstruída.',1)},
 {'id':'sc-masc','title':'MASCULINA (ginecomastia)','role':'laudo','origem':'rascunho','text':NORMAL_SC.replace(SA['ind'],'Indicação clínica: mamografia diagnóstica — {motivo_diag}.').replace(SA['achado'],SA['achado']+'\nAchados benignos: ginecomastia.').replace('Categoria 1 - Sem achados mamográficos','Categoria 2 - Achados mamográficos benignos').replace('Mamografia a cada 2 anos','{rec}')},
]
G_SC=[]
G_SC.append({'id':'sc-ind','nome':'Indicação clínica (requisição)','lado':False,'botoes':[
 B('sci-alvo','Rastreamento – população-alvo','Indicação clínica: mamografia de rastreamento — população-alvo.',ancora=SA['ind'],origem='siscan_oficial',lado=False),
 B('sci-risco','Rastreamento – risco elevado','Indicação clínica: mamografia de rastreamento — população de risco elevado.',ancora=SA['ind'],origem='siscan_oficial',lado=False),
 B('sci-tratada','Rastreamento – já tratada','Indicação clínica: mamografia de rastreamento — paciente já tratada de câncer de mama.',ancora=SA['ind'],origem='siscan_oficial',lado=False),
 B('scd-clin','Diag. – achado no exame clínico','Indicação clínica: mamografia diagnóstica — achados no exame clínico ({achado_clinico}) na {mama}.',ancora=SA['ind'],origem='siscan_oficial'),
 B('scd-bi3','Diag. – controle cat. 3','Indicação clínica: mamografia diagnóstica — controle radiológico de lesão categoria BI-RADS® 3.',ancora=SA['ind'],origem='siscan_oficial',lado=False,nota='SISCAN: categoria 0 bloqueada nesta indicação'),
 B('scd-cancer','Diag. – lesão c/ diagnóstico de câncer','Indicação clínica: mamografia diagnóstica — lesão com diagnóstico de câncer.',ancora=SA['ind'],origem='siscan_oficial',lado=False),
 B('scd-neo','Diag. – resposta à QT neoadjuvante','Indicação clínica: mamografia diagnóstica — avaliação de resposta à quimioterapia neoadjuvante.',ancora=SA['ind'],origem='siscan_oficial',lado=False),
 B('scd-rev','Diag. – revisão de mamografia c/ lesão','Indicação clínica: mamografia diagnóstica — revisão de mamografia com lesão (categoria {cat_prev}).',ancora=SA['ind'],origem='siscan_oficial',lado=False),
 B('scd-posbx','Diag. – controle pós-biópsia benigna','Indicação clínica: mamografia diagnóstica — controle de lesão após biópsia ou PAAF com resultado benigno.',ancora=SA['ind'],origem='siscan_oficial',lado=False),
 ],'nota':'Opções da requisição SISCAN (Manual SISCAN Mód. 2, 2021). Rastreamento: 3 opções excludentes. Diagnóstica: não excludentes.'})
G_SC.append({'id':'sc-pele','nome':'Pele* (por mama)','lado':True,'botoes':[
 B('scp-nl','Normal','Pele: normal.',ancora=SA['pele'],origem='siscan_oficial'),
 B('scp-esp','Espessada','Pele: espessada.',ancora=SA['pele'],origem='siscan_oficial'),
 B('scp-ret','Retraída','Pele: retraída.',ancora=SA['pele'],origem='siscan_oficial'),
 B('scp-espret','Espessada e retraída','Pele: espessada e retraída.',ancora=SA['pele'],origem='siscan_oficial',nota='opções não excludentes'),
 ]})
G_SC.append({'id':'sc-tipo','nome':'Tipo de mama* (por mama)','lado':True,'botoes':[
 B('sct-'+k,t,'Tipo de mama: '+t.lower()+'.',ancora=SA['tipo'],origem='siscan_oficial') for k,t in
 [('adip','Adiposa'),('predadip','Predominantemente adiposa'),('preddens','Predominantemente densa'),('densa','Densa'),('implante','Parênquima deslocado anteriormente pelo implante'),('reconst','Mama reconstruída')]],
 'nota':'Equivalência proposta (não oficial) com densidade ACR: adiposa≈A, predominantemente adiposa≈B, predominantemente densa≈C, densa≈D. "Parênquima deslocado" só se houver implante na requisição.'})
G_SC.append({'id':'sc-linf','nome':'Linfonodos axilares* (por mama)','lado':True,'botoes':[
 B('scl-'+k,t,'Linfonodos axilares: '+t.lower()+'.',ancora=SA['linf'],origem='siscan_oficial') for k,t in
 [('nl','Normais'),('nv','Não visibilizados'),('aum','Aumentados'),('dens','Densos'),('conf','Confluentes')]]})
SC_CONT=['regular','lobulado','irregular','espiculado']; SC_LIM=['definidos','parcialmente definidos','pouco definidos']
SC_US=['hipoecoico sólido','cisto','cisto com vegetação','misto (sólido com regiões císticas)','hipoecoico (sugerindo conteúdo espesso)','sem expressão']
G_SC.append({'id':'sc-achados','nome':'Achados radiológicos (por mama)','lado':True,
 'seletores':{'contorno':SC_CONT,'limite':SC_LIM,'us':SC_US,'forma_mc':['arredondadas','puntiformes','irregulares','ramificadas'],'distrib_mc':['agrupadas','segmento mamário','trajeto ductal'],'loc':[q['siscan'] for q in shared['localizacao']['quadrantes']]},
 'botoes':[
 B('sca-nod','Nódulo','Nódulo no {loc_siscan}, medindo {tam}, de contorno {contorno} e limites {limite}.',ancora=SA['achado'],origem='siscan_oficial (campos) / rascunho (frase)',campos=['loc','tam','contorno','limite'],nota='até 3 nódulos por mama; se contorno regular ou lobulado: obrigatório "Fez ultrassonografia?" e resultado'),
 B('sca-nod-us','+ US do nódulo','Ultrassonografia: {us}.',acao='insere_apos',ancora=None,origem='siscan_oficial',campos=['us']),
 B('sca-mc','Microcalcificações','Microcalcificações no {loc_siscan}, de forma {forma_mc} e distribuição {distrib_mc}.',ancora=SA['achado'],origem='siscan_oficial (campos) / rascunho (frase)',campos=['loc','forma_mc','distrib_mc'],nota='até 3 grupos por mama. Atenção: "puntiformes" saiu do léxico ACR v2025, mas continua opção oficial no SISCAN.'),
 B('sca-af','Assimetria focal','Assimetria focal no {loc_siscan}.',ancora=SA['achado'],origem='siscan_oficial',campos=['loc'],nota='bloqueada se houver cirurgia na requisição (exceto linfonodo sentinela/linfadenectomia) → usar área densa'),
 B('sca-ad','Assimetria difusa','Assimetria difusa no {loc_siscan}.',ancora=SA['achado'],origem='siscan_oficial',campos=['loc']),
 B('sca-dens','Área densa','Área densa no {loc_siscan}.',ancora=SA['achado'],origem='siscan_oficial',campos=['loc']),
 B('sca-dist','Distorção focal','Distorção focal no {loc_siscan}.',ancora=SA['achado'],origem='siscan_oficial',campos=['loc']),
 B('sca-duct','Dilatação ductal isolada','Dilatação ductal isolada na região retroareolar.',ancora=SA['achado'],origem='siscan_oficial'),
 ]})
BEN=['Nódulo com densidade de gordura (sugere lipoma)','Nódulo calcificado (sugere fibroadenoma)','Nódulo com densidade heterogênea (sugere fibroadenolipoma)','Cisto oleoso (esteatonecrose)',
     'Calcificações vasculares','Calcificações tipicamente benignas','Ginecomastia','Linfonodos intramamários','Distorção arquitetural por cirurgia','Implante sem sinais de ruptura','Implante com sinais de ruptura','Ectasia ductal','Outros']
G_SC.append({'id':'sc-benignos','nome':'Achados benignos (por mama)','lado':True,'botoes':[
 B('scb-%02d'%i, t.split(' (')[0], 'Achados benignos: '+t[0].lower()+t[1:]+('.' if t!='Outros' else ': {outros}.'), acao='insere_apos', ancora=SA['achado'], origem='siscan_oficial', campos=(['outros'] if t=='Outros' else None),
   nota=('só se implante informado na requisição' if 'Implante' in t else None)) for i,t in enumerate(BEN)]})
conclusao_sc={'formato':'CLASSIFICAÇÃO RADIOLÓGICA (BI-RADS®):\nMama direita: {cat_D}\nMama esquerda: {cat_E}\n\nRECOMENDAÇÕES:\nMama direita: {rec_D}\nMama esquerda: {rec_E}',
 'por_mama':True,
 'categorias':[{'cat':k,'texto':t,'origem':'siscan_oficial','recomendacoes_permitidas':SC_REC_MAP[k]} for k,t in SC_CAT],
 'recomendacoes':[{'texto':r,'origem':'siscan_oficial'} for r in SC_REC],
 'regras':[
  'Categoria 6 indisponível em mamografia de rastreamento (Manual SISCAN Mód. 2).',
  'Categoria 0 indisponível em mamografia diagnóstica de controle de categoria 3 (Manual SISCAN Mód. 2).',
  'Rastreamento em <50 anos com categoria 1 ou 2: campo recomendação bloqueado — não constar "Mamografia a cada 2 anos" (Manual SISCAN Mód. 2).',
  'Mama não radiografada: categoria e recomendação "não se aplica".',
  'Mapeamento categoria→recomendações permitidas acima = PROPOSTA; o manual diz só que "as recomendações ficam disponíveis de acordo com a categoria marcada" (tabela exata não confirmada).'],
 'nota':'Formulário nº 333 traz o erro de digitação "provalvemente"; proposta usa "provavelmente".'}
perfil_sc={'id':'siscan','nome':'SISCAN / SISMAMA (INCA/MS)',
 'status':'Campos e opções = formulário oficial. Frases = rascunho mínimo; substituir pelas máscaras OneLaudos/Mobilemed do Alexandre (fonte/onelaudos-mascaras-mmg.md) quando disponível.',
 'estrutura_laudo':['Indicação clínica','Mama direita (pele, tipo de mama, achados, linfonodos axilares, achados benignos)','Mama esquerda (idem)','Classificação radiológica por mama','Recomendações por mama','Observações gerais'],
 'exames':[{'id':'mmg','nome':'MAMOGRAFIA','path':['MAMOGRAFIA'],'variantes':V_SC,'grupos':G_SC,'conclusao':conclusao_sc}]}


# ======== PERFIL SISCAN — BASE LITERAL: máscaras OneLaudos do Alexandre ========
import sys; sys.path.insert(0,'/workspace/laudos-mmg/fonte')
import siscan_mascaras as M
perfil_sc_form = perfil_sc   # versão anterior (só formulário) guardada como referência
def BL(id,title,text,acao,ancora,origem,lado=True,campos=None,cat=None,nota=None,escopo='mama'):
    d=B(id,title,text,acao=acao,ancora=ancora,origem=origem,lado=lado,campos=campos,cat=cat,nota=nota); d['escopo']=escopo; return d
MO='mascara_onelaudos'; PR='rascunho (proposta no padrão das máscaras; opção do formulário oficial)'
order=['B2 densa','B2 adiposa','Densa sem linfo','Adiposa sem linfo','Linfonodo','Cirurgia','Próteses','Nód DIR','Nód ESQ','Nód bilat','Micro DIR','Micro ESQ','Assimetria DIR','Assimetria ESQ','b4 siscan MD','b4 siscan mEsq','SÓ DIREITA','SÓ ESQUERDA']
V_SC=[{'id':'sc-'+str(i).zfill(2),'title':k,'role':'laudo','text':M.CLEAN[k],'origem':MO,
       **({'padrao':True} if k==M.BASE_ID else {}),
       **({'nota':'texto original tem "Categoria 2 BI-RADS" (ordem invertida) na mama direita — mantido literal'} if k=='Micro ESQ' else {})}
      for i,k in enumerate(order)]
L=M.L
G_SC=[
 {'id':'sc-nimg','nome':'Número de imagens','lado':False,'botoes':[
   BL('sci-4','4','Número de imagens: 4','substitui','Número de imagens:',MO,lado=False,escopo='laudo'),
   BL('sci-8','8 (próteses)','Número de imagens: 8','substitui','Número de imagens:',MO,lado=False,escopo='laudo'),
   BL('sci-2','2 (unilateral)','Número de imagens: 2','substitui','Número de imagens:',MO,lado=False,escopo='laudo'),
   BL('sci-n','outro','Número de imagens: {n}','substitui','Número de imagens:',PR,lado=False,campos=['n'],escopo='laudo')]},
 {'id':'sc-pele','nome':'Pele','lado':True,'botoes':[
   BL('scp-n','Normal','Pele: Normal','substitui','Pele:',MO),
   BL('scp-e','Espessada','Pele: Espessada','substitui','Pele:',PR),
   BL('scp-r','Retraída','Pele: Retraída','substitui','Pele:',PR),
   BL('scp-er','Espessada e retraída','Pele: Espessada, Retraída','substitui','Pele:',PR)]},
 {'id':'sc-tipo','nome':'Tipo de mama','lado':True,'botoes':[
   BL('sct-pd','Pred. densa',L['tipo_pd'],'substitui','Tipo de mama:',MO),
   BL('sct-pa','Pred. adiposa',L['tipo_pa'],'substitui','Tipo de mama:',MO),
   BL('sct-a','Adiposa',L['tipo_a'],'substitui','Tipo de mama:',MO),
   BL('sct-d','Densa','Tipo de mama: Densa','substitui','Tipo de mama:',PR),
   BL('sct-imp','Parênquima deslocado (implante)','Tipo de mama: Parênquima deslocado anteriormente pelo implante','substitui','Tipo de mama:',PR),
   BL('sct-rec','Mama reconstruída','Tipo de mama: Mama reconstruída','substitui','Tipo de mama:',PR)],
  'nota':'Nenhuma máscara usa "Densa"; equivalência aproximada com densidade ACR: Adiposa≈A, Pred. adiposa≈B, Pred. densa≈C, Densa≈D (não oficial).'},
 {'id':'sc-achados','nome':'Achados (entram logo após "Tipo de mama", na mama escolhida)','lado':True,
  'seletores':{'loc':[q['siscan'] for q in shared['localizacao']['quadrantes']],'contorno':['regular','lobulado','irregular','espiculado'],
               'limite':['definido','parcialmente definido','pouco definido'],'fez_us':['Não','Sim'],
               'forma_mc':['arredondadas','puntiformes','irregulares','ramificadas'],'distrib_mc':['agrupadas','segmento mamário','trajeto ductal']},
  'botoes':[
   BL('sca-nod','Nódulo',L['nod_reg'],'insere_apos','Tipo de mama:',MO,campos=['loc','tam','contorno','limite','fez_us'],cat='regular/lobulado → 0; irregular/espiculado → 4 (como nas máscaras)',
      nota='Máscaras: "Nód DIR/ESQ/bilat" (contorno regular → BI-RADS 0) e "b4 siscan" (irregular → BI-RADS 4). Até 3 nódulos por mama no SISCAN. Limite no singular, como nas máscaras ("Limite parcialmente definido"); o formulário usa plural.'),
   BL('sca-nod-us','+ resultado da US','Fez ultrassonografia? Sim — {us}','substitui','Fez ultrassonografia?',PR,campos=['us'],nota='us: Hipoecoico sólido | Cisto | Cisto com vegetação | Misto (sólido com regiões císticas) | Hipoecoico (sugerindo conteúdo espesso) | Sem expressão'),
   BL('sca-mc','Microcalcificações',L['micro'],'insere_apos','Tipo de mama:',MO,campos=['loc','forma_mc','distrib_mc'],cat='3 + Observações "Sugere-se magnificação." (como nas máscaras)'),
   BL('sca-af','Assimetria focal',L['assim'],'insere_apos','Tipo de mama:',MO,campos=['loc'],cat='0 (como nas máscaras)'),
   BL('sca-ad','Assimetria difusa','Assimetria difusa: Localização: {loc}','insere_apos','Tipo de mama:',PR,campos=['loc']),
   BL('sca-den','Área densa','Área densa: Localização: {loc}','insere_apos','Tipo de mama:',PR,campos=['loc']),
   BL('sca-dis','Distorção focal','Distorção focal: Localização: {loc}','insere_apos','Tipo de mama:',PR,campos=['loc']),
   BL('sca-duc','Dilatação ductal isolada','Dilatação ductal isolada na região retroareolar','insere_apos','Tipo de mama:',PR)],
  'nota':'As máscaras NÃO têm frase normal de "ausência de achados": o achado é INSERIDO na linha após "Tipo de mama" da mama escolhida (não substitui nada). Proposta: manter assim, para ficar igual às máscaras.'},
 {'id':'sc-linf','nome':'Linfonodos axilares','lado':True,'botoes':[
   BL('scl-n','Normais',L['linf_n'],'substitui','Linfonodos axilares:',MO),
   BL('scl-nv','Não visibilizados',L['linf_nv'],'substitui','Linfonodos axilares:',MO),
   BL('scl-a','Aumentados','Linfonodos axilares: Aumentados','substitui','Linfonodos axilares:',PR),
   BL('scl-d','Densos','Linfonodos axilares: Densos','substitui','Linfonodos axilares:',PR),
   BL('scl-c','Confluentes','Linfonodos axilares: Confluentes','substitui','Linfonodos axilares:',PR)]},
 {'id':'sc-ben','nome':'Achados benignos (acrescenta à linha "Achados benignos:" da mama)','lado':True,'botoes':[
   BL('scb-lin','Linfonodo intramamário',', Linfonodo intramamário','acrescenta_na_linha','Achados benignos:',MO),
   BL('scb-cir','Distorção por cirurgia',',\nDistorção arquitetural por cirurgia','acrescenta_na_linha','Achados benignos:',MO),
   BL('scb-imp','Implante sem ruptura',', Implante sem sinais de ruptura','acrescenta_na_linha','Achados benignos:',MO,nota='máscara Próteses = cirurgia + implante + 8 imagens'),
   BL('scb-impr','Implante com ruptura',', Implante com sinais de ruptura','acrescenta_na_linha','Achados benignos:',PR),
   BL('scb-vas','Calcificações vasculares',', Calcificações vasculares','acrescenta_na_linha','Achados benignos:',PR),
   BL('scb-lip','Nód. gordura (lipoma)',', Nódulo com densidade de gordura (sugere lipoma)','acrescenta_na_linha','Achados benignos:',PR),
   BL('scb-fad','Nód. calcificado (fibroadenoma)',', Nódulo calcificado (sugere fibroadenoma)','acrescenta_na_linha','Achados benignos:',PR),
   BL('scb-fal','Nód. heterogêneo (fibroadenolipoma)',', Nódulo com densidade heterogênea (sugere fibroadenolipoma)','acrescenta_na_linha','Achados benignos:',PR),
   BL('scb-cis','Cisto oleoso',', Cisto oleoso (esteatonecrose)','acrescenta_na_linha','Achados benignos:',PR),
   BL('scb-gin','Ginecomastia',', Ginecomastia','acrescenta_na_linha','Achados benignos:',PR),
   BL('scb-ect','Ectasia ductal',', Ectasia ductal','acrescenta_na_linha','Achados benignos:',PR),
   BL('scb-out','Outros',', {outros}','acrescenta_na_linha','Achados benignos:',PR,campos=['outros'])],
  'nota':'Todas as máscaras começam com "Achados benignos: Calcificações tipicamente benignas" (por isso o padrão dele é BI-RADS 2, não 1).'},
 {'id':'sc-obs','nome':'Observações','lado':False,'botoes':[
   BL('sco-us','Obs US mamas densas',L['obs_us'],'substitui_bloco_obs','antes de "Laudo estruturado"',MO,lado=False,escopo='laudo'),
   BL('sco-mag','Sugere-se magnificação',L['obs_mag'],'substitui_bloco_obs','antes de "Laudo estruturado"',MO,lado=False,escopo='laudo',nota='máscaras Micro DIR/ESQ'),
   BL('sco-nada','Sem observação','','substitui_bloco_obs','antes de "Laudo estruturado"',MO,lado=False,escopo='laudo',nota='máscaras B2 adiposa, Nód DIR/ESQ, Assimetria DIR/ESQ, SÓ D/E não têm Obs')],
  'nota':'A presença do Obs não segue uma regra fixa nas máscaras (algumas densas não têm). Proposta: deixar como botão (liga/desliga), sem automatismo.'},
]
CLS_SC=[('0',L['cls']['0'],MO),('1','Categoria BI-RADS 1 - Sem achados mamográficos\nRecomendação:  Mamografia em até 2 anos',PR),('2',L['cls']['2'],MO),('3',L['cls']['3'],MO),('4',L['cls']['4'],MO),
        ('5','Categoria BI-RADS 5 - Achados mamográficos altamente suspeitos\nRecomendação:  Citopatológico / Histopatológico',PR),
        ('6','Categoria BI-RADS 6 - Achados mamográficos já biopsiados com diagnóstico de câncer\nRecomendação: Terapêutica específica',PR)]
conclusao_sc={'por_mama':True,'formato':'{Mama_lower}: {linha_categoria}\n{linha_recomendacao}','ancora':'linhas "Mama direita: Categoria..." / "Mama esquerda: Categoria..." + linha "Recomendação:" seguinte',
 'categorias':[{'cat':c,'texto':t,'origem':o} for c,t,o in CLS_SC],
 'regras':perfil_sc_form['exames'][0]['conclusao']['regras'],
 'nota':'"provalvemente" e "Mamografia em até 2 anos" estão nas máscaras dele (o formulário diz "Mamografia a cada 2 anos" e também tem o erro "provalvemente"). Mantidos literais; ver decisões.'}
perfil_sc={'id':'siscan','nome':'SISCAN / SISMAMA (máscaras OneLaudos do Alexandre)',
 'fonte_texto':'/workspace/laudos-mmg/fonte/onelaudos-mascaras-mmg.md (18 máscaras)',
 'laudo_padrao':M.BASE_ID,
 'estrutura_laudo':['Cabeçalho "Programa Nacional de Controle do Câncer de Mama"','Título MAMOGRAFIA BILATERAL/DIREITA/ESQUERDA','Número de imagens','Mama Direita : (Pele, Tipo de mama, [achados], Linfonodos axilares, Achados benignos)','Mama Esquerda : (idem)','CLASSIFICAÇÃO RADIOLÓGICA por mama (categoria + recomendação)','Obs / Observações gerais','Rodapé "Laudo estruturado de acordo com o padrão do SISMAMA..."'],
 'mapa_mascaras':{k:v for k,v in M.report().items()},
 'receitas':{
  'B2 adiposa':'Tipo de mama D e E → Predominantemente adiposa; sem Obs',
  'Densa sem linfo':'Linfonodos D e E → Não visibilizados',
  'Adiposa sem linfo':'Tipo D → Adiposa; Linfonodos D e E → Não visibilizados (E continua Pred. densa)',
  'Linfonodo':'Benignos D e E + ", Linfonodo intramamário"',
  'Cirurgia':'Benignos D e E + ",\\nDistorção arquitetural por cirurgia"',
  'Próteses':'Nº imagens 8; Benignos D e E + cirurgia + ", Implante sem sinais de ruptura"',
  'Nód DIR / Nód ESQ':'Nódulo (QSL, 10 mm, regular, parcialmente definido, US Não) após Tipo de mama do lado; categoria do lado → 0 / Complementação com US; sem Obs',
  'Nód bilat':'Nódulo nos dois lados; categoria D e E → 0; com Obs',
  'b4 siscan MD / mEsq':'Nódulo irregular no lado; Linfonodos D e E → Não visibilizados; categoria do lado → 4 / Cito-Histo; com Obs',
  'Micro DIR / Micro ESQ':'Microcalcificações (QSL, arredondadas, agrupadas) após Tipo de mama; categoria do lado → 3 / Controle 6 meses; Obs → "Observações gerais: Sugere-se magnificação." + frase US',
  'Assimetria DIR / ESQ':'Assimetria focal (QSL) após Tipo de mama; categoria do lado → 0; sem Obs',
  'SÓ DIREITA / SÓ ESQUERDA':'Variante própria (título unilateral, 2 imagens, outra mama "não radiografada", uma só classificação)'},
 'referencia_formulario_oficial':{'categorias':perfil_sc_form['exames'][0]['conclusao']['categorias'],'recomendacoes':perfil_sc_form['exames'][0]['conclusao']['recomendacoes'],'indicacoes':perfil_sc_form['exames'][0]['grupos'][0]['botoes'],'variantes_rascunho_anteriores':'substituídas pelas máscaras'},
 'exames':[{'id':'mmg','nome':'MAMOGRAFIA','path':['MAMOGRAFIA'],'variantes':V_SC,'grupos':G_SC,'conclusao':conclusao_sc}]}

# mapeamento v2025 <-> SISCAN
mapa = [
 {'birads2025':'Densidade A/B/C/D','siscan':'Tipo de mama: adiposa / predominantemente adiposa / predominantemente densa / densa','status':'equivalência aproximada (não oficial)'},
 {'birads2025':'Nódulo: forma oval/lobulada/redonda/irregular + margem','siscan':'Contorno: regular / lobulado / irregular / espiculado','status':'SISCAN mistura forma e margem em "contorno"'},
 {'birads2025':'Margem circunscrita/obscurecida/indistinta','siscan':'Limites: definidos / parcialmente definidos / pouco definidos','status':'aproximado'},
 {'birads2025':'Calcificações (morfologia típica benigna x suspeita)','siscan':'Microcalcificações forma: arredondadas / puntiformes / irregulares / ramificadas; benignas vão em "Achados benignos"','status':'"puntiformes" removido no v2025'},
 {'birads2025':'Distribuição difusa/regional/agrupada/linear/segmentar','siscan':'Agrupadas / segmento mamário / trajeto ductal','status':'aproximado (linear≈trajeto ductal, segmentar≈segmento mamário)'},
 {'birads2025':'Assimetria / focal / global','siscan':'Assimetria focal / assimetria difusa / área densa (pós-cirurgia)','status':'global≈difusa'},
 {'birads2025':'Distorção arquitetural','siscan':'Distorção focal / Distorção arquitetural por cirurgia (benigno)','status':'equivalente'},
 {'birads2025':'Linfonodos (intramamário/axilar, normal/anormal)','siscan':'Linfonodos axilares: normais/não visibilizados/aumentados/densos/confluentes; Linfonodos intramamários em benignos','status':'equivalente parcial'},
 {'birads2025':'Ductos dilatados múltiplos / solitário','siscan':'Ectasia ductal (benigno) / Dilatação ductal isolada na região retroareolar','status':'equivalente'},
 {'birads2025':'Características associadas: retração/espessamento de pele, retração de mamilo','siscan':'Pele: normal/espessada/retraída','status':'parcial (sem mamilo/trabecular no SISCAN → Observações gerais)'},
 {'birads2025':'Categoria 0 (2 tipos)','siscan':'Categoria 0 - Avaliação adicional com ultrassonografia','status':'SISCAN não tem o 0 "exames anteriores"'},
 {'birads2025':'4A/4B/4C','siscan':'Categoria 4 (sem subcategoria no formulário)','status':'subcategoria pode ir em Observações gerais (proposta)'},
]

def count(p):
    ex=p['exames'][0]; n=sum(len(g['botoes']) for g in ex['grupos'])
    return {'variantes':len(ex['variantes']),'grupos':len(ex['grupos']),'frases':n,'categorias_conclusao':len(ex['conclusao']['categorias']),'origem':dict(__import__('collections').Counter(b['origem'].split(' (')[0] for g in ex['grupos'] for b in g['botoes'])),'extras_conclusao':len(ex['conclusao'].get('extras',[]))}
data={'schema':'laudos-mmg/proposta-perfis@1','gerado':'2026-10-30 (UTC-3)','status':'RASCUNHO — não usar em laudo real sem revisão do Alexandre',
 'app':{'nome':'Laudos MMG','perfis_no_mesmo_html':True,'seletor_perfil':['birads2025','siscan'],'perfil_padrao':'birads2025','deploy_previsto':'Vercel laudos-mmg (não publicado)'},
 'legenda_origem':{'mascara_onelaudos':'texto literal das máscaras OneLaudos/Mobilemed do Alexandre (só ** de markdown removido)','lexico_acr_v2025':'termo do léxico ACR BI-RADS v2025 (tradução PT proposta — não há tradução oficial do v2025 confirmada)','siscan_oficial':'texto literal do formulário MS/INCA nº 333 ou do Manual SISCAN','rascunho':'redação proposta para revisão'},
 'shared':shared,'perfis':{'birads2025':perfil_br,'siscan':perfil_sc},'mapa_birads2025_siscan':mapa}
data['contagem']={k:count(v) for k,v in data['perfis'].items()}
json.dump(data,open(OUT,'w',encoding='utf-8'),ensure_ascii=False,indent=1)
print(json.dumps(data['contagem'],ensure_ascii=False))
print('--- NORMAL BI-RADS ---\n'+NORMAL_BR+'\n--- NORMAL SISCAN (máscara '+M.BASE_ID+') ---\n'+M.BASE)
