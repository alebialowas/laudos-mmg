# Laudos MMG — pesquisa de padrões e proposta de perfis
Gerado em 30/10/2026 (horário de Brasília, UTC-3). Status: **proposta — app NÃO construído, nada publicado, laudos-rx não tocado.**
JSON: `fonte/proposta-perfis.json` (gerado por `fonte/build_proposta.py` + `fonte/siscan_mascaras.py`). PDFs de referência em `fonte/refs/`.

App previsto: **um único HTML** (Vercel `laudos-mmg`, ainda não publicado) com seletor de perfil **BI-RADS v2025** | **SISCAN (máscaras)**; o JSON tem uma chave por perfil + `shared` (lateralidade, campos, localização/quadrantes, regras do template).

Legenda de origem: `lexico_acr_v2025` = termo do léxico ACR (tradução PT minha, sem tradução oficial v2025); `siscan_oficial` = texto do formulário MS nº 333; `mascara_onelaudos` = texto literal das máscaras do Alexandre; `rascunho` = proposta minha.

---
## 1. ACR BI-RADS® "6ª edição" (v2025)
### Confirmado (fontes primárias)
- **Lançado em 1º/12/2025** pelo ACR como *BI-RADS® v2025 Manual*. O ACR o chama de "extensão da 5ª edição" e passou a versionar por ano (v2025), não por número de edição; a literatura (ex.: revisão JKSR 2026) o chama de "6ª edição". — https://www.acr.org/News-and-Publications/Media-Center/2025/bi-rads-v2025-manual-released · https://www.acr.org/Clinical-Resources/Clinical-Tools-and-Reference/Reporting-and-Data-Systems/BI-RADS
- Mudanças em mamografia segundo o *What's New* e o *Summary Form* oficiais (PDFs em refs/): https://edge.sitecorecloud.io/americancoldf5f-acrorgf92a-productioncb02-3650/media/ACR/Files/RADS/BI-RADS/BIRADS-v2025-Whats-New.pdf · https://edge.sitecorecloud.io/americancoldf5f-acrorgf92a-productioncb02-3650/media/ACR/Files/RADS/BI-RADS/BI-RADS-Summary-Form-Mammography.pdf
  - Ordem do laudo: Indicação → Comparação → **Técnica (nova seção)** → Densidade → Achados → Avaliação → Conduta; "Structured Exam Indication".
  - "Breast composition" → **"breast density"**, com redação FDA (2024); singular permitido em exame unilateral (FDA Alt. Standard #26, jul/2025).
  - DBT e mamografia sintetizada integradas; nódulo pode ser definido numa única projeção de DBT.
  - Nódulo: forma oval / **lobulada (reintroduzida)** / redonda / irregular; margem circunscrita / obscurecida / indistinta / espiculada (**"microlobulada" removida → indistinta**); densidade gordurosa / baixa / igual / alta.
  - Calcificações: "pipoca" + "distróficas" → **"grosseiras"**; "puntiformes" removido (→ redondas); "leite de cálcio" → **"layering"**; vasculares associadas a risco cardiovascular. Suspeitas: amorfas, grosseiras heterogêneas, finas pleomórficas, finas lineares / lineares ramificadas. Distribuição: difusa / regional / agrupada / linear / segmentar.
  - **"Assimetria em desenvolvimento" descontinuada**; a mudança temporal vai em Comparação.
  - Linfonodos: achado único (intramamário/axilar; normal/anormal).
  - Ductos dilatados: múltiplos = benignos; ducto solitário pode ser benigno (assintomática, sem sinais suspeitos, não basal).
  - **Achados secundários** (distorção, adenopatia axilar, calcificações quando associados a achado primário). Características associadas: retração de pele, retração do mamilo, espessamento de pele (>2 mm), espessamento trabecular.
  - Casos especiais reintroduzidos: ginecomastia, implantes, mastectomia.
  - Localização: relógio preferido e/ou quadrante; profundidade e/ou distância do mamilo em cm inteiros; linhas de profundidade na MLO paralelas ao peitoral.
  - **Categoria 0 dividida**: "Need Additional Imaging Evaluation" e "Need Prior Mammograms for Comparison".
  - Categoria 6: "Clinical follow-up with surgeon and/or oncologist, and definitive local therapy (usually surgery) when clinically appropriate".
  - 1 vs 2: usar 2 quando ≥1 achado benigno for descrito. Categoria 3: três achados típicos (nódulo sólido circunscrito não calcificado solitário; assimetria focal sem correlato na US; grupo solitário de calcificações redondas), só após avaliação diagnóstica; controle em 6, 6 e 12 meses. Hierarquia 5 > 4 > 0 > 6 > 3 > 2 > 1. 4A/4B/4C mantidas.
- Fontes secundárias que corroboram: ACR Bulletin 2026 https://www.acr.org/Clinical-Resources/Publications-and-Research/ACR-Bulletin/2026/definitive-guide-to-breast-imaging · JKSR https://doi.org/10.3348/jksr.2026.0028 · Diagnostic Imaging https://www.diagnosticimaging.com/view/thirteen-takeaways-bi-rads-v2025-changes-mammography-ultrasound-breast-mri-reporting · Radiología (Elsevier) https://www.elsevier.es/es-revista-radiologia-119-articulo-actualizacion-bi-rads-v2025-cambios-clave-S0033833826000603 · SPR Feres Secaf 2026 https://noticias.spr.org.br/curso-feres-secaf-2026/feres-secaf-2026-modulo-de-mama-destaca-o-bi-rads-v2025/ · CBR 2026 https://congresso.cbr.org.br/subespecialidades/mama

### NÃO confirmado
- **Tradução oficial PT-BR do v2025**: não encontrada. Os termos em português são adaptação minha, com base na tradução CBR da 5ª ed. (2016), feita de memória; precisam ser conferidos.
- Texto exato do "Structured Exam Indication" e o conteúdo integral do manual (pago).
- Se o SISCAN/MS vai adotar o v2025: não confirmado; o formulário ainda usa termos da 5ª ed. (ex.: "puntiformes", "lobulado" como contorno).

---
## 2. SISCAN — formulário oficial (só referência de campos)
- Formulário MS nº 333 "Resultado de Exame de Mamografia" (cópia SESPA-PA): https://www.saude.pa.gov.br/wp-content/uploads/2022/09/Formulario_Resultado_Exame_Mamografia.pdf (em refs/)
- Manual SISCAN Módulo 2 (INCA 2021): https://ninho.inca.gov.br/jspui/handle/123456789/2475 (download direto deu timeout; usei trechos indexados) · SISMAMA 2011 (orientações de laudo): https://ninho.inca.gov.br/jspui/bitstream/123456789/11859/1/Orienta%C3%A7%C3%B5es%20para%20Elabora%C3%A7%C3%A3o%20de%20Laudo%20no%20Sistema%20de%20Informa%C3%A7%C3%A3o%20do%20Controle%20do%20C%C3%A2ncer%20de%20Mama%20-%202011.pdf
- Parâmetros técnicos 2021: https://bvsms.saude.gov.br/bvs/publicacoes/parametros_tecnicos_rastreamento_cancer_mama_2021.pdf · INCA detecção precoce (atualizada em 30/09/2025): https://www.gov.br/inca/pt-br/assuntos/gestor-e-profissional-de-saude/controle-do-cancer-de-mama/acoes/deteccao-precoce · Linha de cuidado MS: https://linhasdecuidado.saude.gov.br/portal/cancer-de-mama/atencao-especializada/planejamento-terapeutico/risco-cancer-conduta-categoria-BI-RADS/

Campos por mama: Mama não radiografada; **Pele*** (Normal/Espessada/Retraída); **Tipo de mama*** (Densa / Adiposa / Predominantemente densa / Predominantemente adiposa / Parênquima deslocado anteriormente pelo implante / Mama reconstruída); Nódulo (até 3: localização, tamanho em mm, contorno Regular/Lobulado/Irregular/Espiculado, limite Definidos/Parcialmente/Pouco definidos; se regular ou lobulado → "Fez ultrassonografia?" com resultado Hipoecoico sólido / Cisto / Cisto com vegetação / Misto / Hipoecoico (sugerindo conteúdo espesso) / Sem expressão); Microcalcificações (até 3: forma arredondadas/puntiformes/irregulares/ramificadas; distribuição agrupadas/segmento mamário/trajeto ductal); Assimetria focal, Assimetria difusa, Área densa, Distorção focal (com localização); Dilatação ductal isolada retroareolar; **Linfonodos axilares*** (Normais/Não visibilizados/Aumentados/Densos/Confluentes); Achados benignos (13 opções). Localização: QSL QIL QSM QIM UQlat UQsup UQmed UQinf RRA RC PA.
Classificação por mama 0–6 ("Categoria 3 - Achados mamográficos provalvemente benignos" — erro de digitação no próprio formulário). Recomendações: Complementação com ultrassonografia; Mamografia a cada 2 anos; Mamografia em 1 ano; Controle radiológico em 6 meses; Controle radiológico em 1 ano; Citopatológico / Histopatológico; Terapêutica específica.
Regras do sistema (Manual Mód. 2): pele, tipo de mama e linfonodos são obrigatórios; mama não radiografada = "não se aplica"; assimetria bloqueada após cirurgia (usar "área densa"); achado de implante só se o implante constar na requisição; categoria 6 bloqueada no rastreamento; categoria 0 bloqueada no controle de categoria 3; rastreamento <50 anos com categoria 1/2 bloqueia a recomendação.
**Inconsistência:** desde set/2025 o INCA/MS indica rastreamento dos 50 aos 74 anos a cada 2 anos, mas o manual e o formulário ainda dizem 50–69.

---
## 3. Perfil BI-RADS v2025 (rascunho)
8 variantes, 13 grupos, 62 frases, conclusão 0a/0b/1/2/3/4/4A/4B/4C/5/6 + 3 extras.
Variantes: NORMAL (BI-RADS 1), BENIGNO (BI-RADS 2), DIAGNÓSTICA normal (queixa clínica), IMPLANTES (bilateral), MASTECTOMIA unilateral, PÓS-CIRURGIA conservadora, MASCULINA / ginecomastia, INCOMPLETO – exames anteriores (BI-RADS 0)

| Grupo | nº | Botões |
|---|---|---|
| Indicação (estruturada v2025) | 5 | Rastreamento, Diagnóstica, Controle BI-RADS 3, Câncer conhecido, Pós-tratamento |
| Comparação | 3 | Sem prévios, Estável, Mudança |
| Técnica | 4 | 2D (DM), Tomossíntese, Incid. complementares, CAD/IA |
| Densidade mamária (a–d) | 4 | A, B, C, D |
| Nódulo (massa) | 7 | Nódulo (montar), Oval circunscrito, Irregular espiculado, Contendo gordura, Calcificado (fibroadenoma), Múltiplos bilaterais, Visto só na DBT (1 incid.) |
| Calcificações tipicamente benignas | 8 | Cutâneas, Vasculares, Grosseiras, Grandes em bastão, Redondas, Em anel, Sedimentadas, De sutura |
| Calcificações suspeitas | 5 | Calcificações (montar), Amorfas agrupadas, Finas pleomórficas, Finas lineares segmentares, Redondas agrupadas (grupo único) |
| Assimetrias e distorção | 5 | Assimetria (1 incid.), Assimetria focal, Assimetria global, Distorção arquitetural, Distorção pós-cirúrgica |
| Achados secundários (v2025) | 3 | + Calcificações no achado, + Distorção, + Adenopatia axilar |
| Linfonodos | 4 | Intramamário normal, Axilares normais, Axilar anormal, Intramamário anormal |
| Ductos dilatados | 3 | Múltiplos (benigno), Solitário (assintomática), Solitário (suspeito) |
| Características associadas | 5 | Retração da pele, Retração do mamilo, Espessamento cutâneo, Espessamento trabecular, Lesão cutânea |
| Casos especiais / pós-procedimento | 6 | Implante íntegro, Ruptura extracapsular, Silicone livre/injetável, Clipe metálico, Cisto oleoso / necrose gordurosa, Ginecomastia |

### Laudo normal BI-RADS (pronto para colar)
```
MAMOGRAFIA DIGITAL BILATERAL

Indicação: rastreamento (paciente assintomática).
Comparação: sem exames anteriores disponíveis para comparação.
Técnica: mamografia digital bilateral nas incidências craniocaudal e mediolateral oblíqua.

Densidade mamária: (B) há áreas esparsas de densidade fibroglandular.

Achados:
Ausência de nódulos.
Ausência de calcificações suspeitas.
Ausência de assimetrias ou distorção arquitetural.
Pele e complexo areolopapilar sem alterações.
Linfonodos axilares de aspecto habitual.

Avaliação: BI-RADS® 1 – Negativo.

Recomendação: rastreamento mamográfico de rotina.
```
### Conclusão (texto/recomendação por categoria — base ACR v2025 Summary Form)
| Cat | Avaliação | Recomendação |
|---|---|---|
| 0a | BI-RADS® 0 – Incompleto: necessita de avaliação adicional por imagem | Avaliação adicional por imagem ({avaliacao}). |
| 0b | BI-RADS® 0 – Incompleto: necessita de exames anteriores para comparação | Comparação com exame(s) anterior(es). |
| 1 | BI-RADS® 1 – Negativo | Rastreamento mamográfico de rotina. |
| 2 | BI-RADS® 2 – Benigno | Rastreamento mamográfico de rotina. |
| 3 | BI-RADS® 3 – Provavelmente benigno | Controle mamográfico de curto intervalo (6 meses) da {mama} ou vigilância continuada. |
| 4 | BI-RADS® 4 – Suspeito | Diagnóstico tecidual (biópsia). |
| 4A | BI-RADS® 4A – Baixa suspeita de malignidade | Diagnóstico tecidual (biópsia). |
| 4B | BI-RADS® 4B – Moderada suspeita de malignidade | Diagnóstico tecidual (biópsia). |
| 4C | BI-RADS® 4C – Alta suspeita de malignidade | Diagnóstico tecidual (biópsia). |
| 5 | BI-RADS® 5 – Altamente sugestivo de malignidade | Diagnóstico tecidual (biópsia). |
| 6 | BI-RADS® 6 – Malignidade conhecida comprovada por biópsia | Acompanhamento clínico com cirurgião e/ou oncologista e terapia local definitiva (geralmente cirurgia), quando clinicamente apropriado. |

---
## 4. Perfil SISCAN — base LITERAL nas máscaras OneLaudos
Fonte: `fonte/onelaudos-mascaras-mmg.md` (18 máscaras). Variantes = as 18 máscaras, com o texto dele intacto (só a marcação `**` do markdown foi removida). Laudo padrão = **B2 densa** (decisão pendente).
18 variantes, 7 grupos, 42 frases (18 das máscaras + 24 propostas a partir das opções do formulário) + 7 categorias por mama (0/2/3/4 das máscaras; 1/5/6 propostas no mesmo formato).

| Grupo | nº | Botões |
|---|---|---|
| Número de imagens | 4 | 4, 8 (próteses), 2 (unilateral), outro |
| Pele | 4 | Normal, Espessada, Retraída, Espessada e retraída |
| Tipo de mama | 6 | Pred. densa, Pred. adiposa, Adiposa, Densa, Parênquima deslocado (implante), Mama reconstruída |
| Achados (entram logo após "Tipo de mama", na mama escolhida) | 8 | Nódulo, + resultado da US, Microcalcificações, Assimetria focal, Assimetria difusa, Área densa, Distorção focal, Dilatação ductal isolada |
| Linfonodos axilares | 5 | Normais, Não visibilizados, Aumentados, Densos, Confluentes |
| Achados benignos (acrescenta à linha "Achados benignos:" da mama) | 12 | Linfonodo intramamário, Distorção por cirurgia, Implante sem ruptura, Implante com ruptura, Calcificações vasculares, Nód. gordura (lipoma), Nód. calcificado (fibroadenoma), Nód. heterogêneo (fibroadenolipoma), Cisto oleoso, Ginecomastia, Ectasia ductal, Outros |
| Observações | 3 | Obs US mamas densas, Sugere-se magnificação, Sem observação |

### Laudo normal SISCAN (máscara "B2 densa", literal)
```
Programa Nacional de Controle do Câncer de Mama

MAMOGRAFIA BILATERAL


Número de imagens: 4

Mama Direita :
Pele: Normal
Tipo de mama: Predominantemente densa
Linfonodos axilares: Normais
Achados benignos: Calcificações tipicamente benignas

Mama Esquerda :
Pele: Normal
Tipo de mama: Predominantemente densa
Linfonodos axilares: Normais
Achados benignos: Calcificações tipicamente benignas

CLASSIFICAÇÃO RADIOLÓGICA
Mama direita: Categoria BI-RADS 2 - Achados mamográficos benignos
Recomendação:  Mamografia em até 2 anos

Mama esquerda: Categoria BI-RADS 2 - Achados mamográficos benignos
Recomendação:  Mamografia em até 2 anos

Obs:  A ultrassonografia deve ser considerada como adjunta a mamografia em mulheres com mamas densas.

Laudo estruturado de acordo com o padrão do SISMAMA (Sistema de Informação do Câncer de Mama).
```
### Mapa: o que muda entre as máscaras (a partir de B2 densa)
Os achados **não substituem** uma frase normal, porque as máscaras dele não têm linha de "ausência de…". Eles são **inseridos** na linha seguinte a "Tipo de mama:" do bloco da mama. O que é **substituído** por mama: Pele, Tipo de mama, Linfonodos axilares, as duas linhas de classificação (categoria + recomendação) e o bloco Obs. Os achados benignos são **acrescentados** à linha "Achados benignos:".

| Máscara | Diferença em relação a B2 densa |
|---|---|
| B2 adiposa | Tipo de mama D e E → Predominantemente adiposa; sem Obs |
| Densa sem linfo | Linfonodos D e E → Não visibilizados |
| Adiposa sem linfo | Tipo D → Adiposa; Linfonodos D e E → Não visibilizados (E continua Pred. densa) |
| Linfonodo | Benignos D e E + ", Linfonodo intramamário" |
| Cirurgia | Benignos D e E + ",\nDistorção arquitetural por cirurgia" |
| Próteses | Nº imagens 8; Benignos D e E + cirurgia + ", Implante sem sinais de ruptura" |
| Nód DIR / Nód ESQ | Nódulo (QSL, 10 mm, regular, parcialmente definido, US Não) após Tipo de mama do lado; categoria do lado → 0 / Complementação com US; sem Obs |
| Nód bilat | Nódulo nos dois lados; categoria D e E → 0; com Obs |
| b4 siscan MD / mEsq | Nódulo irregular no lado; Linfonodos D e E → Não visibilizados; categoria do lado → 4 / Cito-Histo; com Obs |
| Micro DIR / Micro ESQ | Microcalcificações (QSL, arredondadas, agrupadas) após Tipo de mama; categoria do lado → 3 / Controle 6 meses; Obs → "Observações gerais: Sugere-se magnificação." + frase US |
| Assimetria DIR / ESQ | Assimetria focal (QSL) após Tipo de mama; categoria do lado → 0; sem Obs |
| SÓ DIREITA / SÓ ESQUERDA | Variante própria (título unilateral, 2 imagens, outra mama "não radiografada", uma só classificação) |

### Verificação automática (base + botões = máscara?)
| Máscara | Resultado |
|---|---|
| b4 siscan mEsq | OK (idêntica após normalizar espaços/markdown) |
| b4 siscan MD | OK (idêntica após normalizar espaços/markdown) |
| Adiposa sem linfo | OK (idêntica após normalizar espaços/markdown) |
| Densa sem linfo | OK (idêntica após normalizar espaços/markdown) |
| Nód bilat | OK (idêntica após normalizar espaços/markdown) |
| SÓ ESQUERDA | SEM RECEITA (variante própria) |
| SÓ DIREITA | SEM RECEITA (variante própria) |
| Linfonodo | OK (idêntica após normalizar espaços/markdown) |
| B2 adiposa | OK (idêntica após normalizar espaços/markdown) |
| B2 densa | OK (idêntica após normalizar espaços/markdown) |
| Cirurgia | OK (idêntica após normalizar espaços/markdown) |
| Nód ESQ | OK (idêntica após normalizar espaços/markdown) |
| Nód DIR | OK (idêntica após normalizar espaços/markdown) |
| Micro DIR | OK (idêntica após normalizar espaços/markdown) |
| Micro ESQ | DIFERE: -Mama direita: Categoria 2 BI-RADS - Achados mamográficos benignos | +Mama direita: Categoria BI-RADS 2 - Achados mamográficos benignos |
| Assimetria DIR | OK (idêntica após normalizar espaços/markdown) |
| Assimetria ESQ | OK (idêntica após normalizar espaços/markdown) |
| Próteses | OK (idêntica após normalizar espaços/markdown) |

---
## 5. Decisões para o Alexandre
1. **Laudo padrão do SISCAN**: B2 densa (com Obs de US) ou B2 adiposa (sem Obs)? E no BI-RADS, qual densidade padrão: B (atual) ou C?
2. **O padrão dele é BI-RADS 2** ("Calcificações tipicamente benignas" em todas as máscaras). Criar um botão "BI-RADS 1" que remova a linha de achados benignos?
3. **Erros nas máscaras**: corrigir "provalvemente" (vem do formulário oficial) e "Categoria 2 BI-RADS" (ordem invertida em Micro ESQ)? Hoje estão mantidos literais.
4. **"Mamografia em até 2 anos"** (máscaras) × "Mamografia a cada 2 anos" (formulário). Manter o texto dele?
5. **Obs de US em mamas densas**: aparece em algumas máscaras densas e falta em outras (Nód DIR/ESQ, Assimetria). Deixar como botão manual (proposto) ou ligar automaticamente quando o tipo for denso?
6. Ligação automática achado → categoria (nódulo regular → 0, irregular → 4, micro → 3 + magnificação, assimetria → 0, como nas máscaras): aplicar automaticamente ou só sugerir?
7. Achados que não estão nas máscaras (assimetria difusa, área densa, distorção focal, dilatação ductal, linfonodos aumentados/densos/confluentes, outros achados benignos, categorias 1/5/6): aprovar a redação proposta.
8. Usar 4A/4B/4C no SISCAN (o formulário não tem; poderia ir em "Observações gerais")?
9. Rastreamento 50–69 × 50–74 anos e recomendação abaixo de 50 anos. Recomendação de 1 ano para paciente já tratada?
10. BI-RADS: manter as linhas Comparação/Técnica no normal; termos PT (hipodenso/isodenso, "sedimentadas" para layering); densidade no singular na mastectomia/masculino; padrão DM ou DBT.
11. Nódulo: o formulário pede "Fez ultrassonografia?" só para contorno regular/lobulado, mas as máscaras "b4" (irregular) também têm a linha. Manter?
