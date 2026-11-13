// Testes do Laudos MMG (jsdom). Uso: node tools/validate.js [caminho/para/index.html]   (padrão: ../index.html)
const fs = require('fs'), path = require('path');
let JSDOM; try { ({JSDOM} = require('jsdom')); } catch (e) { ({JSDOM} = require('/tmp/jsd/node_modules/jsdom')); }
const ROOT = path.resolve(__dirname, '..');
const HTML_PATH = process.argv[2] ? path.resolve(process.argv[2]) : path.join(ROOT, 'index.html');
const HTML = fs.readFileSync(HTML_PATH, 'utf8');
console.log('testando ' + HTML_PATH);
const EXP = JSON.parse(fs.readFileSync(path.join(__dirname, 'expected_siscan.json'), 'utf8'));
let pass = 0, fail = 0; const fails = [];
function t(name, cond, info){ if (cond){ pass++; } else { fail++; fails.push(name + (info ? '\n      ' + info : '')); } }
const NOMEM = {D: 'Mama Direita', E: 'Mama Esquerda'};
const norm = s => s.replace(/\*\*/g, '').split('\n').map(l => l.replace(/\s+/g, ' ').trim().replace(/\s+:/g, ':')).filter(Boolean);
const same = (a, b) => JSON.stringify(norm(a)) === JSON.stringify(norm(b));
function firstDiff(a, b){ const A = norm(a), B = norm(b); for (let i = 0; i < Math.max(A.length, B.length); i++) if (A[i] !== B[i]) return 'linha ' + i + ': obtido «' + A[i] + '» esperado «' + B[i] + '»'; return ''; }

function boot(){
  const errs = [];
  const dom = new JSDOM(HTML, {runScripts: 'dangerously', url: 'file:///laudos-mmg/index.html', pretendToBeVisual: true,
    beforeParse(w){ w.__clip = null; w.onerror = m => errs.push(String(m)); Object.defineProperty(w.navigator, 'clipboard', {value: {writeText: x => { w.__clip = x; return Promise.resolve(); }}}); }});
  const w = dom.window, d = w.document; let cur = 'D';
  const A = {
    w, d, errs, R: () => d.getElementById('report').value,
    click: sel => { const n = d.querySelector(sel); if (!n) throw new Error('sem elemento ' + sel); n.click(); },
    // SISCAN (máscara única): botões por mama têm data-sd; "lado" B = clicar no bloco de cada mama examinada
    btn: id => {
      if (w.__MMG__.prof === 'siscan' && d.querySelector('#sections [data-b="' + id + '"][data-sd]')){
        const ex = w.__MMG__.S.siscan.exame, sides = cur === 'B' ? (ex === 'BIL' ? ['D', 'E'] : [ex]) : [cur];
        sides.forEach(x => { const n = d.querySelector('#sections [data-b="' + id + '"][data-sd="' + x + '"]'); if (!n) throw new Error('sem botão ' + id + ' na ' + x); n.click(); });
        return;
      }
      A.click('#sections [data-b="' + id + '"], #conclSec [data-b="' + id + '"]');
    },
    sc: (id, x) => A.click('#sections [data-mama="' + x + '"] [data-b="' + id + '"]'),
    side: s => { cur = s; A.click('#sideSeg [data-v="' + s + '"]'); },
    prof: p => A.click('#profSeg [data-v="' + p + '"]'),
    variant: i => d.querySelectorAll('#varList [data-var]')[i].click(),
    apply: () => A.click('#applySug'),
    cls: (s, c) => A.click('#conclSec [data-cls="' + s + ':' + c + '"]'),
    field: (k, v, nth = 0, scope = '') => { const n = d.querySelectorAll(scope ? scope + ' [data-k="' + k + '"]' : '#itemsSec [data-k="' + k + '"], #sections [data-k="' + k + '"]')[nth]; if (!n) throw new Error('sem campo ' + k); n.value = v; n.dispatchEvent(new w.Event(n.tagName === 'SELECT' ? 'change' : 'input', {bubbles: true})); },
    // campo do último achado de uma mama (SISCAN): ['field', 'D'|'E', chave, valor]
    fieldLast: (x, k, v) => { const L = d.querySelectorAll('#sections [data-mama="' + x + '"] [data-k="' + k + '"]'), n = L[L.length - 1]; if (!n) throw new Error('sem campo ' + k + ' na ' + x); n.value = v; n.dispatchEvent(new w.Event(n.tagName === 'SELECT' ? 'change' : 'input', {bubbles: true})); },
    run: recipe => recipe.forEach(([k, a, b, c]) => { if (k === 'side') A.side(a); else if (k === 'btn') A.btn(a); else if (k === 'apply') A.apply(); else if (k === 'cls') A.cls(a, b); else if (k === 'field') { if (a === 'D' || a === 'E') A.fieldLast(a, b, c); else A.field(b, c); } }),
    // achado recém-inserido (cartão novo) e campos dentro dele
    newCard: fn => { const before = new Set([...d.querySelectorAll('[data-item]')].map(n => n.dataset.item)); fn(); const n = [...d.querySelectorAll('[data-item]')].find(c => !before.has(c.dataset.item)); if (!n) throw new Error('nenhum achado novo'); return n.dataset.item; },
    setIn: (u, k, v) => { const n = d.querySelector('[data-item="' + u + '"] [data-k="' + k + '"]'); if (!n) throw new Error('sem campo ' + k + ' no achado ' + u); n.value = v; n.dispatchEvent(new w.Event(n.tagName === 'SELECT' ? 'change' : 'input', {bubbles: true})); },
    // SISCAN: botão único "Nódulo" + seletor de contorno da linha
    nodSc: (x, contorno) => { const u = A.newCard(() => A.sc('ac-nod', x)); if (contorno) A.setIn(u, 'contorno', contorno); return u; },
    // BI-RADS: botão único "Nódulo" (lado do topo) + forma/margem/densidade na linha
    nodBr: (f = {}) => { const u = A.newCard(() => A.btn('nod-livre')); Object.entries(f).forEach(([k, v]) => A.setIn(u, k, v)); return u; },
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
  t('SISCAN: sem lista lateral de máscaras (máscara única)', A.d.querySelectorAll('#varList [data-var]').length === 0 && A.d.body.classList.contains('prof-siscan'));
  t('SISCAN: blocos Mama Direita e Mama Esquerda com pele/tipo/achados/linfonodos/benignos', ['D', 'E'].every(x => ['pe-n', 'ti-pd', 'ac-nod', 'ac-mc', 'ac-af', 'ac-dis', 'ac-duc', 'li-n', 'li-a', 'be-lin', 'be-cir', 'be-imp', 'bi1'].every(id => A.d.querySelector('[data-mama="' + x + '"] [data-b="' + id + '"][data-sd="' + x + '"]'))));
  t('SISCAN: exame, nº de imagens e magnificação acessíveis', ['ex-bil', 'ex-d', 'ex-e', 'ni-4', 'ni-8', 'ni-2', 'ob-mag'].every(id => A.d.querySelector('[data-b="' + id + '"]')));
  A.sc('ac-nod', 'D');
  const scMod = A.R();
  A.prof('birads');
  t('volta para BI-RADS mantém o laudo BI-RADS', A.R() === BR_NORMAL);
  A.prof('siscan');
  t('volta para SISCAN mantém o que foi feito no SISCAN', A.R() === scMod && /Nódulo: Localização/.test(A.R()));
}

/* ---------- 3. 18 máscaras SISCAN = base + botões (cliques reais) e como variantes ---------- */
const RECIPE = {}; EXP.variants.forEach(([name, recipe]) => RECIPE[name] = recipe);
EXP.variants.forEach(([name, recipe]) => {
  const A = boot(); A.prof('siscan');
  A.run(recipe);
  t('SISCAN máscara única + cliques reproduz «' + name + '»', same(A.R(), EXP.expected[name]), firstDiff(A.R(), EXP.expected[name]));
});
{ // as 18 em sequência na mesma sessão, com Resetar entre elas
  const A = boot(); A.prof('siscan'); let ok = 0, bad = [];
  EXP.variants.forEach(([name, recipe]) => { A.reset(); A.side('D'); A.run(recipe); if (same(A.R(), EXP.expected[name])) ok++; else bad.push(name); });
  t('SISCAN: as 18 máscaras em sequência a partir da máscara única (Resetar entre elas)', ok === 18, bad.join(', '));
}
{
  // diferenças vs texto literal: apenas as correções registradas
  const C = JSON.parse(fs.readFileSync(path.join(ROOT, 'source', 'corrections-applied.json'), 'utf8'));
  t('corrections-applied: provalvemente (2), Categoria 2 BI-RADS (1), Obs auto (6)', C.filter(c => c.antes === 'provalvemente').length === 2 && C.filter(c => c.antes === 'Categoria 2 BI-RADS').length === 1 && C.filter(c => c.campo === 'obs').length === 6);
  const A = boot(); A.prof('siscan'); A.run(RECIPE['Micro ESQ']);
  t('Micro ESQ corrigida: "Categoria BI-RADS 2" e "provavelmente"', /Mama direita: Categoria BI-RADS 2 - /.test(A.R()) && /provavelmente benignos/.test(A.R()) && !/provalvemente|Categoria 2 BI-RADS/.test(A.R()));
  t('b4 siscan mantém "Fez ultrassonografia? Não" (pendente)', (() => { A.reset(); A.run(RECIPE['b4 siscan MD']); return /Contorno: irregular[^\n]*\nFez ultrassonografia\? Não/.test(A.R()); })());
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
  A.reset(); A.side('B'); A.nodBr();
  t('Bil em achado com localização → um achado por mama', /medindo __ mm, na mama direita\./.test(A.R()) && /medindo __ mm, na mama esquerda\./.test(A.R()));
  const S = boot(); S.prof('siscan');
  S.side('E'); S.btn('ti-a');
  t('SISCAN lado E muda só a mama esquerda', /Mama Esquerda :\nPele: Normal\nTipo de mama: Adiposa/.test(S.R()) && /Mama Direita :\nPele: Normal\nTipo de mama: Predominantemente densa/.test(S.R()));
  S.side('B'); S.btn('li-nv');
  t('SISCAN Bil muda as duas mamas', (S.R().match(/Linfonodos axilares: Não visibilizados/g) || []).length === 2);
  S.btn('ex-d');
  t('SISCAN exame só direita: bloco da esquerda some (não radiografada)', !S.d.querySelector('[data-sd="E"]') && S.d.querySelector('.mask-off[data-mama="E"]') && /Mama Esquerda : não radiografada/.test(S.R()));
  S.btn('ex-bil'); t('SISCAN volta a bilateral: bloco da esquerda volta com o estado anterior', !!S.d.querySelector('[data-sd="E"]') && /Mama Esquerda :\nPele: Normal\nTipo de mama: Adiposa/.test(S.R()));
}

/* ---------- 6. substituição no mesmo lugar ---------- */
{
  const A = boot(); const L0 = A.R().split('\n'), i0 = L0.indexOf('Ausência de nódulos.');
  A.side('D'); A.nodBr(); const L1 = A.R().split('\n');
  t('BI-RADS: nódulo substitui "Ausência de nódulos." na mesma linha', !L1.includes('Ausência de nódulos.') && /^Nódulo oval/.test(L1[i0]) && L1.findIndex(l => l.startsWith('Avaliação')) === L0.findIndex(l => l.startsWith('Avaliação')));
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
  const A = boot(); A.side('E'); A.nodBr();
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

/* ---------- 9. categoria automática pelos achados (com trava manual) ---------- */
{
  const S = boot(); S.prof('siscan'); S.side('D'); S.nodSc('D', 'irregular');
  t('SISCAN: nódulo irregular → categoria 4 automática + Citopatológico / Histopatológico', /Mama direita: Categoria BI-RADS 4 - Achados mamográficos suspeitos\nRecomendação: +Citopatológico \/ Histopatológico/.test(S.R()) && S.d.querySelector('[data-cls="D:4"]').classList.contains('on') && S.d.querySelector('[data-cls="D:4"]').classList.contains('sug'));
  t('SISCAN: indicador "auto" e sem botão Aplicar sugestão', S.d.querySelector('[data-st="D"]').textContent === 'auto' && !S.d.getElementById('applySug') && !/Aplicar sugestão/.test(S.d.body.textContent));
  S.cls('D', '5'); t('clique manual na categoria 5 → "manual" + ↺ automático + aviso de divergência', /Mama direita: Categoria BI-RADS 5 - Achados mamográficos altamente suspeitos/.test(S.R()) && /manual/.test(S.d.querySelector('[data-st="D"]').textContent) && !!S.d.querySelector('[data-auto="D"]') && /automática seria 4/.test(S.d.querySelector('[data-div="D"]').textContent));
  const A = boot(); A.side('E'); A.btn('calcs-pleo');
  t('BI-RADS: calcificações finas pleomórficas → 4B automático, conclusão por mama + global', /Mama direita: BI-RADS® 1 – Negativo\.\nMama esquerda: BI-RADS® 4B – Moderada suspeita de malignidade\.\nAvaliação global: BI-RADS® 4B\./.test(A.R()) && /Mama esquerda: diagnóstico tecidual \(biópsia\)\./.test(A.R()));
  A.cls('D', '3'); t('BI-RADS: recomendação por mama para categoria 3 (manual)', /Mama direita: controle mamográfico de curto intervalo \(6 meses\)/.test(A.R()));
  A.reset(); A.side('D'); A.nodBr({margem: 'espiculadas'});
  t('BI-RADS: nódulo oval + margem espiculada → 4C automático (campo recalcula)', A.d.querySelector('[data-cls="D:4C"]').classList.contains('on') && /BI-RADS® 4C/.test(A.R()));
}

/* ---------- 10. BI-RADS 1 no SISCAN ---------- */
{
  const S = boot(); S.prof('siscan'); S.side('B'); S.btn('bi1');
  t('BI-RADS 1 (Bil): sem linha "Achados benignos"', !/Achados benignos/.test(S.R()));
  t('BI-RADS 1 (Bil): categoria 1 + Mamografia em até 2 anos nas duas mamas', (S.R().match(/Categoria BI-RADS 1 - Sem achados mamográficos\nRecomendação: +Mamografia em até 2 anos/g) || []).length === 2);
  const S2 = boot(); S2.prof('siscan'); S2.side('D'); S2.btn('ac-af'); S2.side('B'); S2.btn('bi1');
  t('BI-RADS 1 numa mama com achado: remove benignos; categoria pelo achado (assimetria → 0)', /Mama direita: Categoria BI-RADS 0/.test(S2.R()) && /Mama esquerda: Categoria BI-RADS 1/.test(S2.R()) && !/Achados benignos/.test(S2.R()));
  S.side('D'); S.btn('be-lin'); t('benigno de volta → linha recriada sem vírgula inicial', /Achados benignos: Linfonodo intramamário\n/.test(S.R()) && S.d.querySelector('[data-cls="D:2"]').classList.contains('sug'));
}

/* ---------- 11. Desfazer / Resetar ---------- */
{
  const A = boot(); A.side('D'); A.nodBr(); const t1 = A.R(); A.btn('dens-c'); A.field('tam', '9');
  A.undo(); t('Desfazer volta o campo', /medindo __ mm/.test(A.R()) && /\(C\)/.test(A.R()));
  A.undo(); t('Desfazer volta a densidade', A.R() === t1);
  A.undo(); t('Desfazer volta ao normal', A.R() === BR_NORMAL);
  A.btn('calcs-amorf'); A.btn('dens-a'); A.reset(); t('Resetar volta ao laudo normal', A.R() === BR_NORMAL && !A.d.querySelector('#itemsSec .item'));
  A.undo(); t('Desfazer depois de Resetar recupera', /Calcificações amorfas/.test(A.R()));
  const S = boot(); S.prof('siscan'); S.run(RECIPE['b4 siscan MD']); S.reset(); t('SISCAN Resetar → B2 densa', same(S.R(), EXP.expected['B2 densa']));
  S.undo(); t('SISCAN Desfazer após Resetar → b4', /Contorno: irregular/.test(S.R()));
  S.prof('birads'); S.undo(); t('Desfazer troca de perfil', S.w.__MMG__.prof === 'siscan');
}

/* ---------- 12. edição manual preservada ---------- */
{
  const A = boot(); const ta = A.d.getElementById('report');
  ta.value = ta.value.replace('Linfonodos axilares de aspecto habitual.', 'Linfonodos axilares de aspecto habitual.\nNota manual do médico.');
  ta.dispatchEvent(new A.w.Event('input', {bubbles: true}));
  A.side('D'); A.nodBr();
  t('edição manual mantida depois de clicar um achado', /Nota manual do médico\./.test(A.R()) && /^Nódulo oval/m.test(A.R()));
  A.btn('dens-c'); t('edição manual mantida depois de trocar densidade', /Nota manual do médico\./.test(A.R()) && /\(C\)/.test(A.R()));
}

/* ---------- 12b. SISCAN: vários achados, duas mamas, remoção no meio, Desfazer ---------- */
{
  const S = boot(); S.prof('siscan'); const R = S.R;
  const block = x => { const L = R().split('\n'), i = L.indexOf(NOMEM[x] + ' :'), j = L.indexOf('', i); return L.slice(i, j); };
  S.sc('ac-nod', 'D'); S.field('tam', '8', 0, '[data-mama="D"]'); S.field('loc', 'QSL', 0, '[data-mama="D"]');
  S.sc('ac-mc', 'D');
  S.nodSc('D', 'irregular'); S.field('tam', '22', 1, '[data-mama="D"]'); S.field('loc', 'QIM', 1, '[data-mama="D"]');
  let b = block('D');
  t('2 nódulos + micro na mesma mama: ordem clínica (nódulos antes da micro)', b[3].startsWith('Nódulo: Localização: QSL Tamanho (em mm) 8 Contorno: regular') && b[4] === 'Fez ultrassonografia? Não' && b[5].startsWith('Nódulo: Localização: QIM Tamanho (em mm) 22 Contorno: irregular') && b[7].startsWith('Microcalcificações:'), b.join(' | '));
  t('cartões numerados: Nódulo 1 / Nódulo 2', /Nódulo 1/.test(S.d.querySelector('[data-mama="D"]').textContent) && /Nódulo 2/.test(S.d.querySelector('[data-mama="D"]').textContent));
  t('campo do 2º nódulo não altera o 1º', (R().match(/Tamanho \(em mm\) 8 /g) || []).length === 1 && (R().match(/Tamanho \(em mm\) 22 /g) || []).length === 1);
  S.sc('ac-af', 'E'); S.sc('ac-duc', 'E'); S.sc('be-lin', 'E');
  const e = block('E');
  t('achados na esquerda ficam no bloco da esquerda', e[3] === 'Assimetria focal: Localização: QSL' && e[4] === 'Dilatação ductal isolada na região retroareolar' && /Achados benignos: Calcificações tipicamente benignas, Linfonodo intramamário/.test(e.join('\n')) && !block('D').some(l => /Assimetria|Dilatação ductal/.test(l)), e.join(' | '));
  t('vários achados → maior gravidade, automática nas duas mamas: D = 4 (irregular + micro), E = 0', /Mama direita: Categoria BI-RADS 4 - /.test(R()) && /Mama esquerda: Categoria BI-RADS 0 - /.test(R()));
  t('micro liga magnificação + US (mama densa)', /Sugere-se magnificação\.\nA ultrassonografia/.test(R()));
  const full = R();
  // remover o achado do meio (2º nódulo da direita)
  const dels = S.d.querySelectorAll('[data-mama="D"] [data-del]'); dels[1].click();
  b = block('D');
  t('remover achado do meio: sobra 1º nódulo e micro, campos preservados', b[3].startsWith('Nódulo: Localização: QSL Tamanho (em mm) 8') && b[5].startsWith('Microcalcificações:') && !/QIM Tamanho \(em mm\) 22/.test(R()), b.join(' | '));
  t('remover achado recalcula: D cai de 4 para 0 (nódulo regular + micro; 0 > 3)', /Mama direita: Categoria BI-RADS 0 - /.test(R()) && S.d.querySelector('[data-cls="D:0"]').classList.contains('on'));
  S.undo(); t('Desfazer devolve o achado removido no mesmo lugar, com os campos', R() === full);
  S.undo(); S.undo(); S.undo(); S.undo();
  t('Desfazer em sequência volta passo a passo', !/Linfonodo intramamário/.test(R()) && !/Dilatação ductal/.test(R()) && !/Assimetria focal/.test(R()) && /Mama direita: Categoria BI-RADS 4/.test(R()) && /Mama esquerda: Categoria BI-RADS 2/.test(R()));
  S.reset(); t('Resetar volta à máscara normal (B2 densa)', same(R(), EXP.expected['B2 densa']));
  // duas mamas + próteses + exame unilateral
  S.btn('ni-8'); S.sc('be-cir', 'D'); S.sc('be-imp', 'D'); S.sc('be-cir', 'E'); S.sc('be-imp', 'E');
  t('próteses: 8 imagens + cirurgia + implante nas duas mamas = máscara Próteses', same(R(), EXP.expected['Próteses']), firstDiff(R(), EXP.expected['Próteses']));
  S.reset(); S.btn('ex-e'); S.sc('ac-nod', 'E'); S.sc('ac-nod', 'E');
  t('só esquerda com 2 nódulos', /MAMOGRAFIA ESQUERDA/.test(R()) && (R().match(/^Nódulo:/gm) || []).length === 2 && /Mama Direita : não radiografada/.test(R()));
  S.sc('li-a', 'E'); S.sc('ti-a', 'E'); t('linfonodos aumentados + adiposa (sem Obs US)', /Linfonodos axilares: Aumentados/.test(R()) && !/ultrassonografia deve ser/.test(R()));
}

/* ---------- 12c. Lateralidade própria de cada achado (D / E / Bil) ---------- */
{
  // SISCAN
  const S = boot(); S.prof('siscan'); const R = S.R, q = x => S.d.querySelector(x);
  const block = x => { const L = R().split('\n'), i = L.indexOf(NOMEM[x] + ' :'), j = L.indexOf('', i); return L.slice(i, j).join('\n'); };
  const lat = (card, v) => { const n = card.querySelector('[data-lat="' + v + '"]'); if (!n) throw new Error('sem seletor ' + v); n.click(); };
  const sug = (x, c) => q('[data-cls="' + x + ':' + c + '"]').classList.contains('sug');
  S.nodSc('D', 'irregular'); S.field('tam', '15', 0, '[data-mama="D"]');
  const r0 = R();
  t('SISCAN: cada achado tem seletor D / E / Bil (D marcado)', q('[data-mama="D"] .item .lat [data-lat="D"]').classList.contains('on') && !!q('[data-mama="D"] .item [data-lat="B"]'));
  lat(q('[data-mama="D"] .item'), 'E'); const r1 = R();
  t('SISCAN D→E: achado sai do bloco direito e entra no esquerdo, com os campos', !/Nódulo/.test(block('D')) && /Nódulo: .*Tamanho \(em mm\) 15 Contorno: irregular/.test(block('E')) && !q('[data-mama="D"] .item') && q('[data-mama="E"] .item [data-lat="E"]').classList.contains('on'));
  t('SISCAN D→E: sugestão recalculada (D 2, E 4)', sug('D', '2') && sug('E', '4'));
  lat(q('[data-mama="E"] .item'), 'B'); const r2 = R();
  t('SISCAN E→Bil: achado aparece nas duas mamas', /Nódulo: .*Tamanho \(em mm\) 15/.test(block('D')) && /Nódulo: .*Tamanho \(em mm\) 15/.test(block('E')) && q('[data-mama="D"] .item [data-lat="B"]').classList.contains('on') && q('[data-mama="E"] .item [data-lat="B"]').classList.contains('on'));
  t('SISCAN Bil: sugestão 4 nas duas mamas', sug('D', '4') && sug('E', '4'));
  S.field('tam', '18', 0, '[data-mama="E"]');
  t('SISCAN Bil: campo editado vale para as duas mamas', /Tamanho \(em mm\) 18/.test(block('D')) && /Tamanho \(em mm\) 18/.test(block('E')));
  S.undo(); t('SISCAN: Desfazer da edição do campo bilateral', R() === r2);
  lat(q('[data-mama="E"] .item'), 'D');
  t('SISCAN Bil→D: só na direita, sugestão E volta a 2', /Nódulo: .*Tamanho \(em mm\) 15/.test(block('D')) && !/Nódulo/.test(block('E')) && sug('D', '4') && sug('E', '2'));
  S.undo(); t('SISCAN Desfazer (Bil→D) volta a bilateral', R() === r2);
  S.undo(); t('SISCAN Desfazer (E→Bil) volta à esquerda', R() === r1);
  S.undo(); t('SISCAN Desfazer (D→E) volta à direita', R() === r0 && q('[data-mama="D"] .item [data-lat="D"]').classList.contains('on'));
  S.reset(); S.btn('ex-d'); S.sc('ac-nod', 'D');
  t('SISCAN só direita: E e Bil desabilitados no achado', q('[data-mama="D"] .item [data-lat="E"]').disabled && q('[data-mama="D"] .item [data-lat="B"]').disabled && !q('[data-mama="D"] .item [data-lat="D"]').disabled);
  const ru = R(); q('[data-mama="D"] .item [data-lat="E"]').click(); t('SISCAN só direita: clicar E desabilitado não muda nada', R() === ru);
  t('SISCAN: sem erros de JS na lateralidade', S.errs.length === 0, S.errs.join('; '));

  // BI-RADS
  const A = boot(), Q = x => A.d.querySelector(x), BR = A.R, card = () => Q('#itemsSec .item[data-item] .lat').closest('.item');
  const bsug = (x, c) => Q('[data-cls="' + x + ':' + c + '"]').classList.contains('sug');
  A.side('D'); A.nodBr({forma: 'irregular', margem: 'espiculadas', densidade: 'hiperdenso'}); A.field('tam', '12');
  const b0 = BR();
  t('BI-RADS: achado inserido tem seletor D / E / Bil (D marcado)', card().querySelector('[data-lat="D"]').classList.contains('on'));
  t('BI-RADS: frase na mama direita e ★ D 5 / E 1', /Nódulo irregular, de margens espiculadas, hiperdenso, medindo 12 mm, na mama direita/.test(b0) && bsug('D', '5') && bsug('E', '1'));
  lat(card(), 'E'); const b1 = BR();
  t('BI-RADS D→E: frase passa para a mama esquerda', /medindo 12 mm, na mama esquerda/.test(b1) && !/na mama direita/.test(b1) && card().querySelector('[data-lat="E"]').classList.contains('on'));
  t('BI-RADS D→E: sugestão recalculada (D 1, E 5)', bsug('D', '1') && bsug('E', '5'));
  lat(card(), 'B'); const b2 = BR();
  t('BI-RADS E→Bil: frase "em ambas as mamas", ★ 5 nas duas', /medindo 12 mm, em ambas as mamas/.test(b2) && bsug('D', '5') && bsug('E', '5'));
  lat(card(), 'D');
  t('BI-RADS Bil→D: volta à mama direita, ★ E 1', /medindo 12 mm, na mama direita/.test(BR()) && bsug('D', '5') && bsug('E', '1'));
  A.undo(); t('BI-RADS Desfazer (Bil→D) volta a bilateral', BR() === b2);
  A.undo(); t('BI-RADS Desfazer (E→Bil) volta à esquerda', BR() === b1);
  A.undo(); t('BI-RADS Desfazer (D→E) volta à direita', BR() === b0);
  A.side('E'); A.nodBr();
  t('BI-RADS: lado do topo é só o padrão para novos achados (novo na E, antigo segue na D)', /Nódulo oval, de margens circunscritas, isodenso, medindo __ mm, na mama esquerda/.test(BR()) && /medindo 12 mm, na mama direita/.test(BR()));
  A.reset(); A.btn('bx-e'); A.side('E'); A.nodBr();
  const c2 = card();
  t('BI-RADS só esquerda: D e Bil desabilitados no achado', c2.querySelector('[data-lat="D"]').disabled && c2.querySelector('[data-lat="B"]').disabled && !c2.querySelector('[data-lat="E"]').disabled);
  t('BI-RADS: sem erros de JS na lateralidade', A.errs.length === 0, A.errs.join('; '));
}

/* ---------- 12d. Categoria automática + trava manual + voltar ao automático (dois perfis) ---------- */
{
  t('receitas das 18 máscaras sem passo manual de categoria (sem apply/cls)', EXP.variants.every(([n, r]) => r.every(st => st[0] !== 'apply' && st[0] !== 'cls')));
  const S = boot(); S.prof('siscan'); const R = S.R, q = x => S.d.querySelector(x);
  const cat = x => (R().match(new RegExp('^' + (x === 'D' ? 'Mama direita' : 'Mama esquerda') + ': Categoria BI-RADS (\\d)', 'm')) || [])[1];
  const stt = x => q('[data-st="' + x + '"]').textContent;
  t('SISCAN base: D 2 / E 2 automáticas', cat('D') === '2' && cat('E') === '2' && stt('D') === 'auto' && stt('E') === 'auto');
  S.sc('ac-nod', 'D'); t('SISCAN inserir nódulo regular → D 0 automático', cat('D') === '0' && cat('E') === '2');
  S.nodSc('D', 'irregular'); t('SISCAN + nódulo irregular → D 4 (maior gravidade: 4 > 0)', cat('D') === '4');
  S.sc('ac-mc', 'D'); t('SISCAN + micro → D continua 4 e liga magnificação', cat('D') === '4' && /Sugere-se magnificação/.test(R()));
  let dels = S.d.querySelectorAll('[data-mama="D"] [data-del]'); dels[1].click();
  t('SISCAN remover o irregular → D recalcula para 0 (0 > 3)', cat('D') === '0');
  dels = S.d.querySelectorAll('[data-mama="D"] [data-del]'); dels[0].click();
  t('SISCAN remover o nódulo → sobra micro → D 3', cat('D') === '3');
  S.nodSc('D', 'irregular'); q('[data-mama="D"] .item [data-lat="E"]').click();
  t('SISCAN mudar lado do irregular D→E → D 3, E 4', cat('D') === '3' && cat('E') === '4');
  q('[data-mama="E"] .item [data-lat="B"]').click(); t('SISCAN irregular em Bil → D 4, E 4', cat('D') === '4' && cat('E') === '4');
  S.cls('D', '2'); t('SISCAN override manual D=2 → indicador manual + ↺', cat('D') === '2' && /manual/.test(stt('D')) && !!q('[data-auto="D"]') && /automática seria 4/.test(q('[data-div="D"]').textContent));
  S.sc('ac-nod', 'D'); S.sc('ac-dis', 'E');
  t('SISCAN override persiste após novo achado; a outra mama segue automática', cat('D') === '2' && cat('E') === '4' && stt('E') === 'auto');
  const rMan = R();
  q('[data-auto="D"]').click(); t('SISCAN ↺ automático → D volta a 4, indicador auto, sem aviso', cat('D') === '4' && stt('D') === 'auto' && !q('[data-div="D"]'));
  S.undo(); t('SISCAN Desfazer do ↺ volta ao manual 2', R() === rMan && /manual/.test(stt('D')));
  S.cls('E', '5'); S.click('#applySug'); t('SISCAN "Todas ao automático" (Alt+S) solta as duas mamas', cat('D') === '4' && cat('E') === '4' && !q('#applySug'));
  // edição manual no texto da linha de classificação
  S.reset(); const ta = S.d.getElementById('report');
  ta.value = ta.value.replace(/^Mama direita: Categoria BI-RADS 2 - .*$/m, 'Mama direita: Categoria BI-RADS 3 - (editado no texto)'); ta.dispatchEvent(new S.w.Event('input', {bubbles: true}));
  S.nodSc('D', 'irregular'); S.nodSc('E', 'irregular');
  t('SISCAN edição da linha de classificação no texto é respeitada (D travada "manual (texto)"), E segue automática', /^Mama direita: Categoria BI-RADS 3 - \(editado no texto\)$/m.test(R()) && /manual \(texto\)/.test(stt('D')) && cat('E') === '4' && /Nódulo: .*irregular/.test(R()));
  S.reset(); S.click('#clearBtn'); S.nodSc('D', 'irregular'); t('SISCAN depois de Limpar não trava: D 4 automático', stt('D') === 'auto' && stt('E') === 'auto');
  t('SISCAN: sem erros de JS (automático)', S.errs.length === 0, S.errs.join('; '));

  // BI-RADS
  const A = boot(), BR = A.R, Q = x => A.d.querySelector(x), st2 = x => Q('[data-st="' + x + '"]').textContent;
  const bc = x => { const m = BR().match(new RegExp('^' + (x === 'D' ? 'Mama direita' : 'Mama esquerda') + ': BI-RADS® (\\w+)', 'm')); if (m) return m[1]; const g = BR().match(/^Avaliação: BI-RADS® (\w+)/m); return g ? g[1] : null; };
  t('BI-RADS base: 1 automático nas duas mamas', bc('D') === '1' && bc('E') === '1' && st2('D') === 'auto');
  A.side('D'); A.btn('calcb-esparsas'); t('BI-RADS benigno na D → D 2 (exame benigno numa linha)', bc('D') === '2' && /^Avaliação: BI-RADS® 2 – Benigno\.$/m.test(BR()));
  A.btn('calcs-pleo'); t('BI-RADS + calcificação pleomórfica → D 4B (4B > 2), E 1', bc('D') === '4B' && bc('E') === '1');
  A.nodBr({forma: 'irregular', margem: 'espiculadas', densidade: 'hiperdenso'}); t('BI-RADS + nódulo espiculado → D 5 (maior gravidade)', bc('D') === '5');
  const card = bid => [...A.d.querySelectorAll('#itemsSec .item')].find(c => c.querySelector('.ih').textContent.includes(bid));
  card('Nódulo').querySelector('[data-del]').click(); t('BI-RADS remover o espiculado → D volta a 4B', bc('D') === '4B');
  card('Finas pleomórficas').querySelector('[data-lat="E"]').click(); t('BI-RADS mudar lado D→E → D 2, E 4B', bc('D') === '2' && bc('E') === '4B');
  A.cls('E', '3'); A.side('E'); A.nodBr({forma: 'irregular', margem: 'espiculadas', densidade: 'hiperdenso'});
  t('BI-RADS override manual E=3 persiste após novo achado (aviso "automática seria 5")', bc('E') === '3' && /manual/.test(st2('E')) && /automática seria 5/.test(Q('[data-div="E"]').textContent));
  const bMan = BR();
  Q('[data-auto="E"]').click(); t('BI-RADS ↺ automático → E 5', bc('E') === '5' && st2('E') === 'auto');
  A.undo(); t('BI-RADS Desfazer do ↺ volta ao manual 3', BR() === bMan);
  A.reset(); const tb = A.d.getElementById('report');
  tb.value = tb.value.replace('Avaliação: BI-RADS® 1 – Negativo.', 'Avaliação: BI-RADS® 1 – Negativo (texto meu).'); tb.dispatchEvent(new A.w.Event('input', {bubbles: true}));
  A.side('D'); A.btn('calcs-pleo');
  t('BI-RADS edição da linha "Avaliação" no texto é respeitada (mamas travadas)', /Avaliação: BI-RADS® 1 – Negativo \(texto meu\)\./.test(BR()) && /manual \(texto\)/.test(st2('D')) && /Calcificações finas pleomórficas/.test(BR()));
  t('BI-RADS: sem erros de JS (automático)', A.errs.length === 0, A.errs.join('; '));
}

/* ---------- 12e. SISCAN sem assimetria difusa / área densa; Nódulo único com seletor de contorno (dois perfis) ---------- */
{
  const S = boot(); S.prof('siscan'); const R = S.R, q = x => S.d.querySelector(x), qa = x => [...S.d.querySelectorAll(x)];
  const SCD = S.w.__MMG__.DATA.siscan, ids = SCD.groups.flatMap(g => g.botoes.map(b => b.id)), titles = SCD.groups.flatMap(g => g.botoes.map(b => b.title));
  t('SISCAN: "Assimetria difusa" e "Área densa" removidas (botões, frases, mapa de achados)', !ids.includes('ac-ad') && !ids.includes('ac-den') && !('ad' in SCD.ach) && !('den' in SCD.ach) &&
    !titles.some(x => /Assimetria difusa|Área densa/i.test(x)) && !/Assimetria difusa|Área densa/i.test(q('#sections').textContent) && !qa('[data-b="ac-ad"],[data-b="ac-den"]').length);
  t('SISCAN: assimetria focal, distorção e dilatação ductal continuam', ['ac-af', 'ac-dis', 'ac-duc'].every(id => ['D', 'E'].every(x => q('[data-mama="' + x + '"] [data-b="' + id + '"]'))));
  t('SISCAN: um único botão "Nódulo" por mama (sem "Nódulo irregular")', ['D', 'E'].every(x => qa('[data-mama="' + x + '"] [data-b^="ac-nod"]').length === 1 && q('[data-mama="' + x + '"] [data-b="ac-nod"]').textContent === 'Nódulo') && !ids.includes('ac-nodi'));
  t('receitas das máscaras usam só o Nódulo único (b4 = Nódulo + contorno irregular)', EXP.variants.every(([n, r]) => r.every(st => st[1] !== 'ac-nodi')) &&
    ['b4 siscan MD', 'b4 siscan mEsq'].every(n => RECIPE[n].some(st => st[0] === 'field' && st[2] === 'contorno' && st[3] === 'irregular')));
  t('nenhuma máscara OneLaudos tem assimetria difusa / área densa', !Object.values(EXP.literal).some(x => /assimetria difusa|área densa/i.test(x)));
  const cat = x => (R().match(new RegExp('^' + (x === 'D' ? 'Mama direita' : 'Mama esquerda') + ': Categoria BI-RADS (\\d)', 'm')) || [])[1];
  const u = S.nodSc('D'); const sel = q('[data-item="' + u + '"] select[data-k="contorno"]');
  t('SISCAN: linha do nódulo tem seletor de contorno (regular, lobulado, irregular, espiculado), padrão regular, primeiro campo',
    !!sel && [...sel.options].map(o => o.value).join('|') === 'regular|lobulado|irregular|espiculado' && sel.value === 'regular' && q('[data-item="' + u + '"] .fl .fld select, [data-item="' + u + '"] .fl .fld input') === sel);
  t('SISCAN: nódulo regular → frase "Contorno: regular" e D 0', /Nódulo: Localização: QSL Tamanho \(em mm\) 10 Contorno: regular Limite/.test(R()) && cat('D') === '0');
  const r0 = R();
  const exp = {lobulado: '0', irregular: '4', espiculado: '4', regular: '0'};
  Object.entries(exp).forEach(([c, k]) => { S.setIn(u, 'contorno', c);
    t('SISCAN: contorno → ' + c + ' atualiza a frase e recalcula D = ' + k, new RegExp('Contorno: ' + c + ' Limite').test(R()) && (R().match(/^Nódulo:/gm) || []).length === 1 && cat('D') === k && q('[data-cls="D:' + k + '"]').classList.contains('on') && cat('E') === '2'); });
  t('SISCAN: voltar a regular reproduz o texto inicial', R() === r0);
  S.setIn(u, 'contorno', 'irregular'); const rI = R();
  t('SISCAN: categoria 4 traz recomendação Citopatológico / Histopatológico', /Mama direita: Categoria BI-RADS 4 - Achados mamográficos suspeitos\nRecomendação: +Citopatológico/.test(rI));
  S.undo(); t('SISCAN: Desfazer da troca de contorno volta a regular e a D 0', R() === r0 && cat('D') === '0' && q('[data-item="' + u + '"] [data-k="contorno"]').value === 'regular');
  S.setIn(u, 'contorno', 'irregular'); q('[data-item="' + u + '"] [data-lat="B"]').click();
  t('SISCAN: nódulo irregular em Bil → D 4 e E 4', cat('D') === '4' && cat('E') === '4' && (R().match(/Contorno: irregular/g) || []).length === 2);
  S.setIn(q('[data-mama="E"] .item').dataset.item, 'contorno', 'lobulado');
  t('SISCAN: contorno trocado na linha bilateral vale para as duas mamas (D 0, E 0)', (R().match(/Contorno: lobulado/g) || []).length === 2 && cat('D') === '0' && cat('E') === '0');
  S.cls('D', '2'); S.setIn(u, 'contorno', 'espiculado');
  t('SISCAN: com trava manual, contorno muda a frase mas não a categoria (aviso "automática seria 4")', /Contorno: espiculado/.test(R()) && cat('D') === '2' && cat('E') === '4' && /automática seria 4/.test(q('[data-div="D"]').textContent));
  const rx = R(); S.reset(); t('SISCAN: Resetar depois do contorno → B2 densa', same(R(), EXP.expected['B2 densa']) && !q('[data-item]'));
  S.undo(); t('SISCAN: Desfazer após Resetar devolve o nódulo espiculado', R() === rx && q('[data-item] [data-k="contorno"]').value === 'espiculado');
  S.reset(); S.nodSc('E', 'irregular'); S.setIn(q('[data-mama="E"] .item').dataset.item, 'tam', '12');
  S.setIn(q('[data-mama="E"] .item').dataset.item, 'loc', 'QIL');
  t('SISCAN: contorno não apaga tamanho/localização/limite/US', /Nódulo: Localização: QIL Tamanho \(em mm\) 12 Contorno: irregular Limite parcialmente definido\nFez ultrassonografia\? Não/.test(R()));
  t('SISCAN: sem erros de JS (contorno)', S.errs.length === 0, S.errs.join('; '));

  // BI-RADS
  const A = boot(), B = A.R, Q = x => A.d.querySelector(x), BRD = A.w.__MMG__.DATA.birads, bids = BRD.groups.flatMap(g => g.botoes.map(b => b.id));
  const bc = x => { const m = B().match(new RegExp('^' + (x === 'D' ? 'Mama direita' : 'Mama esquerda') + ': BI-RADS® (\\w+)', 'm')); if (m) return m[1]; const g = B().match(/^Avaliação: BI-RADS® (\w+)/m); return g ? g[1] : null; };
  t('BI-RADS: um único "Nódulo" (sem "Oval circunscrito" / "Irregular espiculado"); tipos especiais mantidos', bids.includes('nod-livre') && !bids.includes('nod-circ') && !bids.includes('nod-espic') &&
    Q('[data-b="nod-livre"]').textContent === 'Nódulo' && ['nod-gord', 'nod-calc', 'nod-dbt1'].every(id => bids.includes(id)));
  t('BI-RADS: assimetrias inalteradas (focal, global, 1 incidência, distorção)', ['as-assim', 'as-focal', 'as-global', 'as-dist'].every(id => bids.includes(id)));
  A.side('D'); const ub = A.nodBr(); const ms = Q('[data-item="' + ub + '"] select[data-k="margem"]'), fs_ = Q('[data-item="' + ub + '"] select[data-k="forma"]');
  t('BI-RADS: linha do nódulo com seletores de forma e margem (contorno), padrão oval circunscrito → 0',
    [...ms.options].map(o => o.value).join('|') === 'circunscritas|obscurecidas|indistintas|espiculadas' && [...fs_.options].map(o => o.value).join('|') === 'oval|lobulado|redondo|irregular' &&
    /^Nódulo oval, de margens circunscritas, isodenso, medindo __ mm, na mama direita\.$/m.test(B()) && bc('D') === '0' && /Margem \(contorno\)/.test(Q('[data-item="' + ub + '"]').textContent));
  const b0 = B();
  [['margem', 'obscurecidas', '0'], ['margem', 'indistintas', '4B'], ['margem', 'espiculadas', '4C'], ['forma', 'irregular', '5'], ['margem', 'circunscritas', '4B']].forEach(([k, v, c]) => { A.setIn(ub, k, v);
    t('BI-RADS: ' + k + ' → ' + v + ' atualiza a frase e recalcula D = ' + c, B().includes(k === 'margem' ? 'de margens ' + v : 'Nódulo ' + v) && bc('D') === c && Q('[data-cls="D:' + (c === '0' ? '0a' : c) + '"]').classList.contains('on')); });
  A.setIn(ub, 'margem', 'espiculadas'); A.setIn(ub, 'densidade', 'hiperdenso');
  t('BI-RADS: irregular espiculado hiperdenso = frase do antigo atalho e categoria 5', /^Nódulo irregular, de margens espiculadas, hiperdenso, medindo __ mm, na mama direita\.$/m.test(B()) && bc('D') === '5');
  A.undo(); A.undo(); t('BI-RADS: Desfazer volta margem/densidade passo a passo', /Nódulo irregular, de margens circunscritas, isodenso/.test(B()) && bc('D') === '4B');
  A.reset(); t('BI-RADS: Resetar → laudo normal', B() === BR_NORMAL);
  A.undo(); t('BI-RADS: Desfazer após Resetar recupera o nódulo', /Nódulo irregular, de margens circunscritas/.test(B()));
  t('BI-RADS: sem erros de JS (contorno)', A.errs.length === 0, A.errs.join('; '));
}

/* ---------- 12f. Sem cisto oleoso (dois perfis) ---------- */
{
  const S = boot(); S.prof('siscan'); const q = x => S.d.querySelector(x), qa = x => [...S.d.querySelectorAll(x)];
  const SCD = S.w.__MMG__.DATA.siscan, ids = SCD.groups.flatMap(g => g.botoes.map(b => b.id)), titles = SCD.groups.flatMap(g => g.botoes.map(b => b.title)), vals = SCD.groups.flatMap(g => g.botoes.map(b => String(b.val || '')));
  t('SISCAN: "Cisto oleoso" removido (be-cis, título, frase, UI)', !ids.includes('be-cis') && !titles.some(x => /cisto oleoso|esteatonecrose/i.test(x)) && !vals.some(x => /cisto oleoso|esteatonecrose/i.test(x)) && !qa('[data-b="be-cis"]').length && !/cisto oleoso|esteatonecrose/i.test(q('#sections').textContent));
  t('SISCAN: demais achados benignos continuam (lipoma, fibroadenoma, fibroadenolipoma, ginecomastia, ectasia)', ['be-lip', 'be-fad', 'be-fal', 'be-gin', 'be-ect'].every(id => ['D', 'E'].every(x => !!q('[data-mama="' + x + '"] [data-b="' + id + '"]'))));
  const A = boot(), Q = x => A.d.querySelector(x), BRD = A.w.__MMG__.DATA.birads, bids = BRD.groups.flatMap(g => g.botoes.map(b => b.id)), btitles = BRD.groups.flatMap(g => g.botoes.map(b => b.title)), btexts = BRD.groups.flatMap(g => g.botoes.map(b => b.text || ''));
  t('BI-RADS: "Cisto oleoso / necrose gordurosa" removido (es-cisto-ole)', !bids.includes('es-cisto-ole') && !btitles.some(x => /cisto oleoso|necrose gordurosa/i.test(x)) && !btexts.some(x => /cisto oleoso|necrose gordurosa/i.test(x)) && !Q('[data-b="es-cisto-ole"]'));
  t('BI-RADS: tipo_gord não contém "cisto oleoso" (mantém lipoma e fibroadenolipoma)', Array.isArray(BRD.sel.tipo_gord) && !BRD.sel.tipo_gord.some(x => /cisto oleoso/i.test(x)) && BRD.sel.tipo_gord.includes('lipoma') && BRD.sel.tipo_gord.includes('fibroadenolipoma (hamartoma)'));
  A.side('D'); const ugId = A.newCard(() => A.btn('nod-gord'));
  const ug = A.d.querySelector('[data-item="' + ugId + '"] select[data-k="tipo_gord"]');
  const opts = ug ? [...ug.options].map(o => o.value) : [];
  t('BI-RADS: seletor de "Contendo gordura" só lipoma e fibroadenolipoma (sem cisto oleoso)', !!ug && opts.join('|') === 'lipoma|fibroadenolipoma (hamartoma)' && !opts.some(x => /cisto oleoso/i.test(x)));
  t('BI-RADS: "Contendo gordura" (nod-gord), clipe e ginecomastia continuam', bids.includes('nod-gord') && bids.includes('es-clipe') && bids.includes('es-gineco'));
  t('nenhuma máscara OneLaudos cita cisto oleoso', !Object.values(EXP.literal).some(x => /cisto oleoso|esteatonecrose|necrose gordurosa/i.test(x)));
}

/* ---------- 13. Copiar para o RIS ---------- */
{
  const S = boot(); S.prof('siscan'); S.run(RECIPE['Micro DIR']); S.click('#copyBtn');
  const c = S.w.__clip;
  t('Copiar envia texto ao clipboard', typeof c === 'string' && c.length > 100);
  t('Copiar: sem espaços no fim de linha', c && !/[ \t]+\n/.test(c) && !/[ \t]$/.test(c));
  t('Copiar: sem espaços duplos', c && !/ {2,}/.test(c));
  t('Copiar: sem 3+ quebras de linha', c && !/\n{3,}/.test(c));
  t('Copiar: conteúdo igual ao laudo (normalizado)', c && same(c, EXP.expected['Micro DIR']));
  t('Copiar: "Recomendação: Mamografia em até 2 anos" (espaço único)', c && /Recomendação: Mamografia em até 2 anos/.test(c));
  const A = boot(); A.click('#copyBtn'); t('Copiar BI-RADS normal = texto exato', A.w.__clip === BR_NORMAL);
}

/* ---------- 13b. Enviar ao RIS (extensão Laudos → RIS) ---------- */
{
  // sem extensão: botão oculto e Alt+Shift+L não faz nada
  const N = boot(), nb = N.d.getElementById('risBtn'), nt = N.d.getElementById('risTopBtn');
  t('RIS: botão "Enviar ao RIS" existe ao lado de Copiar', !!nb && nb.parentElement === N.d.getElementById('copyBtn').parentElement && !!nt);
  t('RIS: sem extensão o botão fica oculto', nb.hidden === true && nt.hidden === true && N.w.__MMG__.risOn === false);
  const posted = []; N.w.addEventListener('message', e => { if (e.data && e.data.type === 'LAUDOS_ENVIAR_RIS') posted.push(e.data); });
  N.prof('siscan'); N.run(RECIPE['Nód DIR']); const r0 = N.R();
  N.d.dispatchEvent(new N.w.KeyboardEvent('keydown', {key: 'L', code: 'KeyL', altKey: true, shiftKey: true, bubbles: true}));
  t('RIS: sem extensão Alt+Shift+L não envia nem altera o laudo', N.R() === r0 && posted.length === 0);
  winMsg(N.w, {type: 'LAUDOS_RIS_PRESENTE'});
  t('RIS: mensagem sem a marca data-laudos-ris não mostra o botão', nb.hidden === true);
  t('RIS: sem erros de JS (sem extensão)', N.errs.length === 0, N.errs.join('; '));
}
function bootRis(){
  // simula a extensão: marca o <html> antes dos scripts da página (como o content script em document_start)
  const errs = [];
  const dom = new JSDOM(HTML.replace(/<html\b/i, '<html data-laudos-ris="1"'), {runScripts: 'dangerously', url: 'file:///laudos-mmg/index.html', pretendToBeVisual: true,
    beforeParse(w){ w.__clip = null; w.onerror = m => errs.push(String(m));
      Object.defineProperty(w.navigator, 'clipboard', {value: {writeText: x => { w.__clip = x; return Promise.resolve(); }}});
      w.__posted = []; w.addEventListener('message', e => { if (e.data && e.data.type === 'LAUDOS_ENVIAR_RIS') w.__posted.push(e.data); }); }});
  return {w: dom.window, d: dom.window.document, errs};
}
function winMsg(w, data){ w.dispatchEvent(new w.MessageEvent('message', {data, source: w, origin: w.location.origin})); } // como window.postMessage do content script (source === window)
const tick = () => new Promise(r => setTimeout(r, 30));
(async () => {
  const E = bootRis(), b = E.d.getElementById('risBtn');
  t('RIS: com data-laudos-ris="1" o botão aparece', b.hidden === false && E.d.getElementById('risTopBtn').hidden === false && E.w.__MMG__.risOn === true);
  // mesma receita, mesmo texto do Copiar
  const A = boot(); A.prof('siscan'); A.run(RECIPE['Micro DIR']); A.click('#copyBtn'); const copied = A.w.__clip;
  E.d.querySelector('#profSeg [data-v="siscan"]').click();
  const ta = E.d.getElementById('report'); ta.value = A.R(); ta.dispatchEvent(new E.w.Event('input', {bubbles: true}));
  b.click(); await tick();
  const p = E.w.__posted;
  t('RIS: clique envia 1 postMessage LAUDOS_ENVIAR_RIS', p.length === 1, JSON.stringify(p.map(x => x.type)));
  t('RIS: payload = exatamente o texto do Copiar', p[0] && p[0].texto === copied && typeof copied === 'string' && copied.length > 100);
  t('RIS: também copia o mesmo texto para a área de transferência', E.w.__clip === copied);
  // resposta da extensão vira toast
  winMsg(E.w, {type: 'LAUDOS_RIS_RESULTADO', id: p[0] && p[0].id, ok: true, status: 'enviado', msg: 'Enviado ao Mobilemed'}); await tick();
  t('RIS: toast "Enviado ao Mobilemed"', E.d.getElementById('toast').textContent === 'Enviado ao Mobilemed');
  E.d.dispatchEvent(new E.w.KeyboardEvent('keydown', {key: 'L', code: 'KeyL', altKey: true, shiftKey: true, bubbles: true})); await tick();
  t('RIS: Alt+Shift+L envia o mesmo texto (sem mexer no laudo)', p.length === 2 && p[1].texto === copied && ta.value === A.R());
  winMsg(E.w, {type: 'LAUDOS_RIS_RESULTADO', id: p[1] && p[1].id, ok: false, status: 'sem-aba', msg: 'Nenhuma aba do RIS aberta — copiado para a área de transferência'}); await tick();
  t('RIS: toast de falha (sem aba do RIS)', /^Nenhuma aba do RIS aberta/.test(E.d.getElementById('toast').textContent));
  winMsg(E.w, {type: 'LAUDOS_RIS_PEDIR'}); await tick();
  t('RIS: pedido do atalho da extensão (LAUDOS_RIS_PEDIR) envia o laudo', p.length === 3 && p[2].texto === copied);
  E.d.querySelector('#profSeg [data-v="birads"]').click(); const C = boot(); C.click('#copyBtn'); b.click(); await tick();
  t('RIS: BI-RADS normal enviado = texto exato do Copiar', p.length === 4 && p[3].texto === C.w.__clip && C.w.__clip === BR_NORMAL);
  t('RIS: sem erros de JS (com extensão)', E.errs.length === 0, E.errs.join('; '));
  // anúncio tardio (content script depois do carregamento)
  const L = boot(); L.d.documentElement.dataset.laudosRis = '1'; winMsg(L.w, {type: 'LAUDOS_RIS_PRESENTE'}); await tick();
  t('RIS: anúncio tardio por postMessage mostra o botão', L.d.getElementById('risBtn').hidden === false);
  t('RIS: envio não grava nada (sem localStorage/LS.set/cookie no código de envio)', !/localStorage|LS\.set|cookie|indexedDB/.test(E.w.__MMG__.sendRis.toString()));
  finish();
})();

function finish(){
/* ---------- 14. resultado ---------- */
const total = pass + fail;
console.log((fail ? 'FALHOU' : 'OK') + ': ' + pass + '/' + total + ' testes passaram');
if (fail){ fails.forEach(f => console.log('  ✗ ' + f)); process.exit(1); }
process.exit(0); // não esperar timers pendentes das janelas jsdom
}
