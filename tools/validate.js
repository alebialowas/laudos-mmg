// Testes do Laudos MMG (jsdom). Uso: node tools/validate.js   (caminhos relativos a este arquivo)
const fs = require('fs'), path = require('path');
let JSDOM; try { ({JSDOM} = require('jsdom')); } catch (e) { ({JSDOM} = require('/tmp/jsd/node_modules/jsdom')); }
const ROOT = path.resolve(__dirname, '..');
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const EXP = JSON.parse(fs.readFileSync(path.join(__dirname, 'expected_siscan.json'), 'utf8'));
let pass = 0, fail = 0; const fails = [];
function t(name, cond, info){ if (cond){ pass++; } else { fail++; fails.push(name + (info ? '\n      ' + info : '')); } }
const norm = s => s.replace(/\*\*/g, '').split('\n').map(l => l.replace(/\s+/g, ' ').trim().replace(/\s+:/g, ':')).filter(Boolean);
const same = (a, b) => JSON.stringify(norm(a)) === JSON.stringify(norm(b));
function firstDiff(a, b){ const A = norm(a), B = norm(b); for (let i = 0; i < Math.max(A.length, B.length); i++) if (A[i] !== B[i]) return 'linha ' + i + ': obtido «' + A[i] + '» esperado «' + B[i] + '»'; return ''; }

function boot(){
  const errs = [];
  const dom = new JSDOM(HTML, {runScripts: 'dangerously', url: 'file:///laudos-mmg/index.html', pretendToBeVisual: true,
    beforeParse(w){ w.__clip = null; w.onerror = m => errs.push(String(m)); Object.defineProperty(w.navigator, 'clipboard', {value: {writeText: x => { w.__clip = x; return Promise.resolve(); }}}); }});
  const w = dom.window, d = w.document;
  const A = {
    w, d, errs, R: () => d.getElementById('report').value,
    click: sel => { const n = d.querySelector(sel); if (!n) throw new Error('sem elemento ' + sel); n.click(); },
    btn: id => A.click('#sections [data-b="' + id + '"], #conclSec [data-b="' + id + '"]'),
    side: s => A.click('#sideSeg [data-v="' + s + '"]'),
    prof: p => A.click('#profSeg [data-v="' + p + '"]'),
    variant: i => d.querySelectorAll('#varList [data-var]')[i].click(),
    apply: () => A.click('#applySug'),
    cls: (s, c) => A.click('#conclSec [data-cls="' + s + ':' + c + '"]'),
    field: (k, v, nth = 0) => { const n = d.querySelectorAll('#itemsSec [data-k="' + k + '"]')[nth]; if (!n) throw new Error('sem campo ' + k); n.value = v; n.dispatchEvent(new w.Event(n.tagName === 'SELECT' ? 'change' : 'input', {bubbles: true})); },
    run: recipe => recipe.forEach(([k, a, b, c]) => { if (k === 'side') A.side(a); else if (k === 'btn') A.btn(a); else if (k === 'apply') A.apply(); else if (k === 'cls') A.cls(a, b); else if (k === 'field') { A.field(b, c); } }),
    reset: () => A.click('#resetBtn'), undo: () => A.click('#undoBtn'),
  };
  return A;
}

/* ---------- 0. arquivo único / offline ---------- */
t('arquivo único: sem <script src>, <link>, http(s) externos', !/<script[^>]+src=|<link[^>]+href=|https?:\/\/(?!www\.w3\.org)/i.test(HTML));
t('título "Laudos MMG"', /<title>Laudos MMG<\/title>/.test(HTML));
t('sem fetch/XMLHttpRequest', !/\bfetch\(|XMLHttpRequest/.test(HTML));

/* ---------- 1. abertura: BI-RADS normal ---------- */
const BR_NORMAL = `MAMOGRAFIA DIGITAL BILATERAL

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

Recomendação: rastreamento mamográfico de rotina.`;
{
  const A = boot();
  t('sem erros de JS na carga', A.errs.length === 0, A.errs.join('; '));
  t('abre no perfil BI-RADS', A.w.__MMG__.prof === 'birads');
  t('abre com o laudo normal BI-RADS (densidade B, DM, Comparação e Técnica)', A.R() === BR_NORMAL, firstDiff(A.R(), BR_NORMAL));
  t('chip DM e densidade B marcados', A.d.querySelector('[data-b="tec-dm"]').classList.contains('on') && A.d.querySelector('[data-b="dens-b"]').classList.contains('on'));

  /* ---------- 2. troca de perfil ---------- */
  A.prof('siscan');
  t('troca para SISCAN abre a máscara B2 densa', same(A.R(), EXP.expected['B2 densa']), firstDiff(A.R(), EXP.expected['B2 densa']));
  t('B2 densa: texto literal da máscara (só espaços/markdown)', same(A.R(), EXP.literal['B2 densa']));
  t('SISCAN: 18 variantes na lista', A.d.querySelectorAll('#varList [data-var]').length === 18);
  A.side('D'); A.btn('ac-nod');
  const scMod = A.R();
  A.prof('birads');
  t('volta para BI-RADS mantém o laudo BI-RADS', A.R() === BR_NORMAL);
  A.prof('siscan');
  t('volta para SISCAN mantém o que foi feito no SISCAN', A.R() === scMod && /Nódulo: Localização/.test(A.R()));
}

/* ---------- 3. 18 máscaras SISCAN = base + botões (cliques reais) e como variantes ---------- */
EXP.variants.forEach(([name, recipe], i) => {
  const A = boot(); A.prof('siscan');
  A.run(recipe);
  t('SISCAN base+botões reproduz «' + name + '»', same(A.R(), EXP.expected[name]), firstDiff(A.R(), EXP.expected[name]));
  const B = boot(); B.prof('siscan'); B.variant(i);
  t('SISCAN variante «' + name + '» = máscara', same(B.R(), EXP.expected[name]), firstDiff(B.R(), EXP.expected[name]));
});
{
  // diferenças vs texto literal: apenas as correções registradas
  const C = JSON.parse(fs.readFileSync(path.join(ROOT, 'source', 'corrections-applied.json'), 'utf8'));
  t('corrections-applied: provalvemente (2), Categoria 2 BI-RADS (1), Obs auto (6)', C.filter(c => c.antes === 'provalvemente').length === 2 && C.filter(c => c.antes === 'Categoria 2 BI-RADS').length === 1 && C.filter(c => c.campo === 'obs').length === 6);
  const A = boot(); A.prof('siscan'); A.variant(11);
  t('Micro ESQ corrigida: "Categoria BI-RADS 2" e "provavelmente"', /Mama direita: Categoria BI-RADS 2 - /.test(A.R()) && /provavelmente benignos/.test(A.R()) && !/provalvemente|Categoria 2 BI-RADS/.test(A.R()));
  t('b4 siscan mantém "Fez ultrassonografia? Não" (pendente)', (() => { A.variant(14); return /Contorno: irregular[^\n]*\nFez ultrassonografia\? Não/.test(A.R()); })());
}

/* ---------- 4. troca de variante BI-RADS ---------- */
{
  const A = boot(); const n = A.d.querySelectorAll('#varList [data-var]').length;
  t('BI-RADS: 8 variantes', n === 8);
  const seen = new Set([A.R()]);
  for (let i = 1; i < n; i++){ A.variant(i); seen.add(A.R()); }
  t('cada variante BI-RADS gera texto diferente', seen.size === n);
  A.variant(1); t('variante BENIGNO: linha de calcificações benignas e BI-RADS 2', /Calcificações tipicamente benignas esparsas \(vasculares e grosseiras\) em ambas as mamas\./.test(A.R()) && /Avaliação: BI-RADS® 2 – Benigno\./.test(A.R()));
  A.variant(4); t('variante MASTECTOMIA: unilateral, densidade no singular, linfonodo no singular', /MAMOGRAFIA DIGITAL DA MAMA DIREITA/.test(A.R()) && /\(B\) há áreas esparsas/.test(A.R()) && /Linfonodo axilar de aspecto habitual\./.test(A.R()) && /mastectomia esquerda/.test(A.R()));
  A.variant(7); t('variante BI-RADS 0 (prévios): categoria 0b', /BI-RADS® 0 – Incompleto: necessita de exames anteriores/.test(A.R()));
  A.variant(0); t('volta à variante NORMAL', A.R() === BR_NORMAL);
}

/* ---------- 5. D / E / bilateral ---------- */
{
  const A = boot();
  A.side('D'); A.btn('calcb-vasculares');
  t('BI-RADS lado D → "na mama direita"', /Calcificações vasculares esparsas na mama direita\./.test(A.R()));
  A.btn('calcb-vasculares');
  t('clicar de novo (sem campos) remove a frase', !/Calcificações vasculares/.test(A.R()));
  A.side('E'); A.btn('calcb-vasculares'); t('lado E → "na mama esquerda"', /vasculares esparsas na mama esquerda/.test(A.R()));
  A.reset(); A.side('B'); A.btn('calcb-vasculares'); t('Bil → "em ambas as mamas"', /vasculares esparsas em ambas as mamas\./.test(A.R()));
  A.reset(); A.side('B'); A.btn('nod-circ');
  t('Bil em achado com localização → um achado por mama', /medindo __ mm, na mama direita\./.test(A.R()) && /medindo __ mm, na mama esquerda\./.test(A.R()));
  const S = boot(); S.prof('siscan');
  S.side('E'); S.btn('ti-a');
  t('SISCAN lado E muda só a mama esquerda', /Mama Esquerda :\nPele: Normal\nTipo de mama: Adiposa/.test(S.R()) && /Mama Direita :\nPele: Normal\nTipo de mama: Predominantemente densa/.test(S.R()));
  S.side('B'); S.btn('li-nv');
  t('SISCAN Bil muda as duas mamas', (S.R().match(/Linfonodos axilares: Não visibilizados/g) || []).length === 2);
  S.btn('ex-d'); S.side('E'); const before = S.R(); S.btn('ti-pa');
  t('SISCAN exame só direita: clique na esquerda é ignorado', S.R() === before && /Mama Esquerda : não radiografada/.test(S.R()));
}

/* ---------- 6. substituição no mesmo lugar ---------- */
{
  const A = boot(); const L0 = A.R().split('\n'), i0 = L0.indexOf('Ausência de nódulos.');
  A.side('D'); A.btn('nod-circ'); const L1 = A.R().split('\n');
  t('BI-RADS: nódulo substitui "Ausência de nódulos." na mesma linha', !L1.includes('Ausência de nódulos.') && /^Nódulo oval/.test(L1[i0]) && L1.length === L0.length);
  A.click('#itemsSec [data-del]');
  t('remover o achado devolve a frase normal', A.R() === BR_NORMAL);
  A.btn('calcs-pleo'); const L2 = A.R().split('\n'), i1 = L0.indexOf('Ausência de calcificações suspeitas.');
  t('calcificação suspeita substitui a frase normal no lugar', /^Calcificações finas pleomórficas/.test(L2[i1]) && !A.R().includes('Ausência de calcificações suspeitas.'));
  A.reset(); A.btn('as-dist'); t('distorção substitui "Ausência de assimetrias…"', !A.R().includes('Ausência de assimetrias') && /Distorção arquitetural sem nódulo definido, na mama direita\./.test(A.R()));
  A.reset(); A.btn('ac-retmam'); t('retração do mamilo substitui a frase de pele', !A.R().includes('Pele e complexo areolopapilar sem alterações.') && /Retração do mamilo da mama direita\./.test(A.R()));
  A.reset(); A.btn('lf-axanor'); t('linfonodo axilar anormal substitui a frase normal', !A.R().includes('Linfonodos axilares de aspecto habitual.') && /axilar\(es\) à direita de aspecto atípico/.test(A.R()));
  A.reset(); A.btn('dens-d'); t('densidade D substitui a linha de densidade', /\(D\) as mamas são extremamente densas/.test(A.R()) && !/\(B\) há áreas/.test(A.R()));
  A.btn('tec-dbt'); t('DBT substitui a linha de técnica e o título', /Técnica: tomossíntese mamária \(DBT\) bilateral/.test(A.R()) && /BILATERAL COM TOMOSSÍNTESE/.test(A.R()));
  const S = boot(); S.prof('siscan'); const s0 = S.R().split('\n'), j = s0.indexOf('Tipo de mama: Predominantemente densa');
  S.side('D'); S.btn('ti-pa'); const s1 = S.R().split('\n');
  t('SISCAN: tipo de mama trocado na mesma linha', s1[j] === 'Tipo de mama: Predominantemente adiposa');
  S.btn('ac-af'); const s2 = S.R().split('\n');
  t('SISCAN: achado entra logo após "Tipo de mama" da mama', s2[j + 1] === 'Assimetria focal: Localização: QSL');
}

/* ---------- 7. campos numéricos ao vivo ---------- */
{
  const A = boot(); A.side('E'); A.btn('nod-circ');
  A.field('tam', '14'); t('BI-RADS: tamanho ao vivo', /medindo 14 mm, na mama esquerda/.test(A.R()));
  A.field('hora', '2'); t('BI-RADS: hora → quadrante automático (E 2h = superolateral)', /às 2 horas, no quadrante superolateral/.test(A.R()));
  A.field('dist', '5'); t('BI-RADS: distância do mamilo ao vivo', /a 5 cm do mamilo\./.test(A.R()));
  A.field('quad', 'RRA'); t('BI-RADS: quadrante escolhido sobrepõe o automático', /às 2 horas, na região retroareolar, a 5 cm/.test(A.R()));
  A.field('prof', 'terço posterior'); t('BI-RADS: profundidade', /no terço posterior/.test(A.R()));
  const S = boot(); S.prof('siscan'); S.side('D'); S.btn('ac-nod');
  S.field('tam', '15'); S.field('loc', 'QIM'); S.field('contorno', 'lobulado');
  t('SISCAN: tamanho/localização/contorno ao vivo', /Nódulo: Localização: QIM Tamanho \(em mm\) 15 Contorno: lobulado Limite parcialmente definido/.test(S.R()));
  S.field('fez_us', 'Sim'); S.field('us', 'Cisto');
  t('SISCAN: "Fez ultrassonografia? Sim — Cisto"', /Fez ultrassonografia\? Sim — Cisto/.test(S.R()));
  S.side('E'); S.btn('ac-mc'); S.field('forma_mc', 'puntiformes', 0);
  t('SISCAN: campos de microcalcificações', /Microcalcificações: Localização QSL +forma: puntiformes/.test(S.R()));
}

/* ---------- 8. observação de US automática ---------- */
{
  const S = boot(); S.prof('siscan'); const OBS = 'Obs:  A ultrassonografia deve ser considerada';
  t('Obs presente na base (densa)', S.R().includes(OBS));
  S.side('B'); S.btn('ti-pa'); t('Obs sai quando nenhuma mama é densa', !/ultrassonografia deve ser considerada/.test(S.R()));
  S.side('D'); S.btn('ti-d'); t('Obs volta quando uma mama fica "Densa"', S.R().includes(OBS));
  S.btn('ti-a'); S.side('E'); S.btn('ti-pd'); t('Obs com "Predominantemente densa" em uma só mama', S.R().includes(OBS));
  S.btn('ac-mc'); t('microcalcificação: "Sugere-se magnificação" + frase de US', /Observações gerais: +Sugere-se magnificação\.\nA ultrassonografia/.test(S.R()) && !S.R().includes(OBS));
  S.btn('ti-pa'); t('magnificação sem frase de US quando nenhuma é densa', /Sugere-se magnificação\.\n\nLaudo estruturado/.test(S.R()));
}

/* ---------- 9. sugestão de categoria (não troca sozinha) ---------- */
{
  const S = boot(); S.prof('siscan'); S.side('D'); S.btn('ac-nodi');
  t('SISCAN: nódulo irregular sugere 4 (★) sem trocar a categoria', S.d.querySelector('[data-cls="D:4"]').classList.contains('sug') && S.d.querySelector('[data-cls="D:2"]').classList.contains('on') && /Mama direita: Categoria BI-RADS 2/.test(S.R()));
  t('SISCAN: botão Aplicar sugestão habilitado', !S.d.getElementById('applySug').disabled);
  S.apply(); t('Aplicar sugestão → Categoria 4 + Citopatológico / Histopatológico', /Mama direita: Categoria BI-RADS 4 - Achados mamográficos suspeitos\nRecomendação: +Citopatológico \/ Histopatológico/.test(S.R()));
  S.cls('D', '5'); t('clique manual na categoria 5', /Mama direita: Categoria BI-RADS 5 - Achados mamográficos altamente suspeitos/.test(S.R()));
  const A = boot(); A.side('E'); A.btn('calcs-pleo');
  t('BI-RADS: calcificações finas pleomórficas sugerem 4B (sem trocar)', A.d.querySelector('[data-cls="E:4B"]').classList.contains('sug') && /Avaliação: BI-RADS® 1 – Negativo\./.test(A.R()));
  A.apply(); t('BI-RADS: aplicar → conclusão por mama + global', /Mama direita: BI-RADS® 1 – Negativo\.\nMama esquerda: BI-RADS® 4B – Moderada suspeita de malignidade\.\nAvaliação global: BI-RADS® 4B\./.test(A.R()) && /Mama esquerda: diagnóstico tecidual \(biópsia\)\./.test(A.R()));
  A.cls('D', '3'); t('BI-RADS: recomendação por mama para categoria 3', /Mama direita: controle mamográfico de curto intervalo \(6 meses\)/.test(A.R()));
  A.reset(); A.side('D'); A.btn('nod-livre'); A.field('margem', 'espiculadas');
  t('BI-RADS: "montar" nódulo espiculado sugere 4C', A.d.querySelector('[data-cls="D:4C"]').classList.contains('sug'));
}

/* ---------- 10. BI-RADS 1 no SISCAN ---------- */
{
  const S = boot(); S.prof('siscan'); S.side('B'); S.btn('bi1');
  t('BI-RADS 1 (Bil): sem linha "Achados benignos"', !/Achados benignos/.test(S.R()));
  t('BI-RADS 1 (Bil): categoria 1 + Mamografia em até 2 anos nas duas mamas', (S.R().match(/Categoria BI-RADS 1 - Sem achados mamográficos\nRecomendação: +Mamografia em até 2 anos/g) || []).length === 2);
  const S2 = boot(); S2.prof('siscan'); S2.side('D'); S2.btn('ac-af'); S2.side('B'); S2.btn('bi1');
  t('BI-RADS 1 numa mama com achado: remove benignos mas mantém categoria', /Mama direita: Categoria BI-RADS 2/.test(S2.R()) && /Mama esquerda: Categoria BI-RADS 1/.test(S2.R()) && !/Achados benignos/.test(S2.R()));
  S.side('D'); S.btn('be-lin'); t('benigno de volta → linha recriada sem vírgula inicial', /Achados benignos: Linfonodo intramamário\n/.test(S.R()) && S.d.querySelector('[data-cls="D:2"]').classList.contains('sug'));
}

/* ---------- 11. Desfazer / Resetar ---------- */
{
  const A = boot(); A.side('D'); A.btn('nod-circ'); const t1 = A.R(); A.btn('dens-c'); A.field('tam', '9');
  A.undo(); t('Desfazer volta o campo', /medindo __ mm/.test(A.R()) && /\(C\)/.test(A.R()));
  A.undo(); t('Desfazer volta a densidade', A.R() === t1);
  A.undo(); t('Desfazer volta ao normal', A.R() === BR_NORMAL);
  A.btn('calcs-amorf'); A.btn('dens-a'); A.reset(); t('Resetar volta ao laudo normal', A.R() === BR_NORMAL && !A.d.querySelector('#itemsSec .item'));
  A.undo(); t('Desfazer depois de Resetar recupera', /Calcificações amorfas/.test(A.R()));
  const S = boot(); S.prof('siscan'); S.variant(14); S.reset(); t('SISCAN Resetar → B2 densa', same(S.R(), EXP.expected['B2 densa']));
  S.undo(); t('SISCAN Desfazer após Resetar → b4', /Contorno: irregular/.test(S.R()));
  S.prof('birads'); S.undo(); t('Desfazer troca de perfil', S.w.__MMG__.prof === 'siscan');
}

/* ---------- 12. edição manual preservada ---------- */
{
  const A = boot(); const ta = A.d.getElementById('report');
  ta.value = ta.value.replace('Linfonodos axilares de aspecto habitual.', 'Linfonodos axilares de aspecto habitual.\nNota manual do médico.');
  ta.dispatchEvent(new A.w.Event('input', {bubbles: true}));
  A.side('D'); A.btn('nod-circ');
  t('edição manual mantida depois de clicar um achado', /Nota manual do médico\./.test(A.R()) && /^Nódulo oval/m.test(A.R()));
  A.btn('dens-c'); t('edição manual mantida depois de trocar densidade', /Nota manual do médico\./.test(A.R()) && /\(C\)/.test(A.R()));
}

/* ---------- 13. Copiar para o RIS ---------- */
{
  const S = boot(); S.prof('siscan'); S.variant(10); S.click('#copyBtn');
  const c = S.w.__clip;
  t('Copiar envia texto ao clipboard', typeof c === 'string' && c.length > 100);
  t('Copiar: sem espaços no fim de linha', c && !/[ \t]+\n/.test(c) && !/[ \t]$/.test(c));
  t('Copiar: sem espaços duplos', c && !/ {2,}/.test(c));
  t('Copiar: sem 3+ quebras de linha', c && !/\n{3,}/.test(c));
  t('Copiar: conteúdo igual ao laudo (normalizado)', c && same(c, EXP.expected['Micro DIR']));
  t('Copiar: "Recomendação: Mamografia em até 2 anos" (espaço único)', c && /Recomendação: Mamografia em até 2 anos/.test(c));
  const A = boot(); A.click('#copyBtn'); t('Copiar BI-RADS normal = texto exato', A.w.__clip === BR_NORMAL);
}

/* ---------- 14. resultado ---------- */
const total = pass + fail;
console.log((fail ? 'FALHOU' : 'OK') + ': ' + pass + '/' + total + ' testes passaram');
if (fail){ fails.forEach(f => console.log('  ✗ ' + f)); process.exit(1); }
