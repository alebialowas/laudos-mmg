// Teste ponta a ponta da extensão Laudos → RIS no Chrome headless (Playwright).
// Uso: node extensao/teste/e2e.js   (precisa de google-chrome e playwright-core; PW_CORE=/caminho/playwright-core)
// Usa uma CÓPIA da extensão com manifest de teste (localhost / 127.0.0.x); o manifest distribuído não muda.
const fs = require('fs'), path = require('path'), os = require('os'), {spawn, execSync} = require('child_process');
const PW = process.env.PW_CORE || '/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core';
const {chromium} = require(PW);
const ROOT = path.resolve(__dirname, '..', '..'), EXT = path.join(ROOT, 'extensao'), PORT = 8099;
let pass = 0, fail = 0; const fails = [];
const t = (n, c, info) => { if (c){ pass++; console.log('  ✓ ' + n); } else { fail++; fails.push(n + (info ? ' — ' + info : '')); console.log('  ✗ ' + n + (info ? ' — ' + info : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const norm = s => String(s).replace(/\u00a0/g, ' ').split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');

// cópia de teste da extensão
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'laudos-ris-e2e-')), EXT_T = path.join(TMP, 'ext');
fs.mkdirSync(EXT_T);
for (const f of fs.readdirSync(EXT)) if (/\.(js|json|html)$/.test(f)) fs.copyFileSync(path.join(EXT, f), path.join(EXT_T, f));
const man = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));
man.content_scripts.find(c => c.js.includes('laudos.js')).matches = ['http://localhost/*'];
man.content_scripts.find(c => c.js.includes('ris.js')).matches = ['http://127.0.0.1/*', 'http://127.0.0.2/*'];
man.host_permissions = ['http://localhost/*', 'http://127.0.0.1/*', 'http://127.0.0.2/*'];
fs.writeFileSync(path.join(EXT_T, 'manifest.json'), JSON.stringify(man, null, 2));

// raiz servida: index.html + extensao/ + vendor/tinymce (TinyMCE 5.6.2, mesma versão do OneLaudos; npm pack tinymce@5.6.2)
const TINY = process.env.TINYMCE_DIR || '/tmp/tmce/package', SRV = path.join(TMP, 'www');
fs.mkdirSync(path.join(SRV, 'vendor'), {recursive: true});
fs.symlinkSync(path.join(ROOT, 'index.html'), path.join(SRV, 'index.html'));
fs.symlinkSync(EXT, path.join(SRV, 'extensao'));
const temTiny = fs.existsSync(path.join(TINY, 'tinymce.min.js'));
if (temTiny) fs.symlinkSync(TINY, path.join(SRV, 'vendor', 'tinymce'));
const TINY6 = process.env.TINYMCE6_DIR || '/tmp/tmce6/package', temTiny6 = fs.existsSync(path.join(TINY6, 'tinymce.min.js')); // npm pack tinymce@6.8.5
if (temTiny6) fs.symlinkSync(TINY6, path.join(SRV, 'vendor', 'tinymce6'));
const CK4 = process.env.CKEDITOR4_DIR || '/tmp/ck4/package', temCk = fs.existsSync(path.join(CK4, 'ckeditor.js')); // npm pack ckeditor4@4.22.1
if (temCk) fs.symlinkSync(CK4, path.join(SRV, 'vendor', 'ckeditor4'));
const LAUDOS = `http://localhost:${PORT}/index.html`, RIS = q => `http://127.0.0.1:${PORT}/extensao/teste/ris-falso.html?only=${q}`;

(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '0.0.0.0'], {cwd: SRV, stdio: 'ignore'});
  await sleep(700);
  const ctx = await chromium.launchPersistentContext(path.join(TMP, 'perfil'), {executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true,
    ignoreDefaultArgs: ['--disable-extensions', '--disable-component-extensions-with-background-pages'],
    args: ['--enable-unsafe-extension-debugging', '--no-first-run'], viewport: {width: 1300, height: 900}});
  try {
    // aba do RIS aberta ANTES da extensão (sem script de conteúdo): testa a injeção sob demanda
    const pre = await ctx.newPage(); await pre.goto(RIS('ta'));
    const cdp = await ctx.browser().newBrowserCDPSession();
    const {id} = await cdp.send('Extensions.loadUnpacked', {path: EXT_T});
    t('extensão carregada (Extensions.loadUnpacked) id=' + id, !!id);
    let sw = ctx.serviceWorkers().find(w => w.url().includes(id));
    if (!sw) sw = await ctx.waitForEvent('serviceworker', {predicate: w => w.url().includes(id), timeout: 10000});
    t('service worker ativo', !!sw);
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], {origin: `http://localhost:${PORT}`});

    const lau = await ctx.newPage(); await lau.goto(LAUDOS);
    await lau.waitForSelector('#risBtn:not([hidden])', {timeout: 5000}).catch(() => {});
    t('Laudos MMG: data-laudos-ris="1" e botão "Enviar ao RIS" visível', await lau.evaluate(() => document.documentElement.dataset.laudosRis === '1' && !document.getElementById('risBtn').hidden));
    const texto = await lau.evaluate(() => __MMG__.cleanText(document.getElementById('report').value));
    const toast = async (re, ms = 8000) => { try { await lau.waitForFunction(r => new RegExp(r).test(document.getElementById('toast').textContent), re.source, {timeout: ms}); } catch (e){} return lau.evaluate(() => document.getElementById('toast').textContent); };
    const enviar = async () => { await lau.bringToFront(); await lau.evaluate(() => { document.getElementById('toast').textContent = ''; }); await lau.click('#risBtn'); return toast(/Enviado|Nenhuma|Campo|não/); };
    const clip = async () => { await lau.bringToFront(); try { return await lau.evaluate(() => navigator.clipboard.readText()); } catch (e){ return 'ERRO:' + e.message; } };

    // 0) aba aberta antes da extensão, sem clique: maior campo (textarea), script injetado na hora
    let m = await enviar();
    t('aba antiga (sem content script) → injeta e envia; toast "Enviado ao RIS…"', /^Enviado ao /.test(m), m);
    const pv = await pre.inputValue('#ta'); t('aba antiga: textarea recebeu o laudo no fim', pv === 'Cabeçalho do RIS\n' + texto, JSON.stringify(pv.slice(0, 80)));
    t('área de transferência = texto do laudo', (await clip()) === texto);
    await pre.close();

    // (a) textarea com cursor no meio
    const ris = await ctx.newPage(); await ris.goto(RIS('all')); await sleep(500);
    await ris.click('#ta'); await ris.evaluate(() => { const a = document.getElementById('ta'); a.setSelectionRange(3, 3); });
    const ev = ris.evaluate(() => new Promise(r => { const a = document.getElementById('ta'); let i = 0, c = 0; a.addEventListener('input', () => i++); a.addEventListener('change', () => { c++; r({i, c}); }); setTimeout(() => r({i, c}), 6000); }));
    m = await enviar();
    t('(a) textarea: toast "Enviado ao RIS (127.0.0.1)"', /^Enviado ao RIS \(127\.0\.0\.1\)/.test(m), m);
    const av = await ris.inputValue('#ta'); t('(a) textarea: inserido na posição do cursor', av === 'Cab' + texto + 'eçalho do RIS\n', JSON.stringify(av.slice(0, 80)));
    const evs = await ev; t('(a) textarea: eventos input e change disparados', evs.i >= 1 && evs.c >= 1, JSON.stringify(evs));
    t('(a) foco: aba do RIS ficou ativa após enviar', await ris.evaluate(() => document.visibilityState === 'visible' && document.hasFocus()));

    // (b) contenteditable
    await ris.bringToFront(); await ris.click('#ce'); await ris.keyboard.press('End');
    m = await enviar();
    const ce = await ris.evaluate(() => ({t: document.getElementById('ce').innerText, h: document.getElementById('ce').innerHTML}));
    t('(b) contenteditable: enviado', /^Enviado/.test(m), m);
    t('(b) contenteditable: texto e quebras de linha preservados', norm(ce.t).includes(norm(texto)) && norm(ce.t).split('\n').length >= norm(texto).split('\n').length, ce.h.slice(0, 200));
    t('(b) textarea não recebeu de novo', (await ris.inputValue('#ta')).split(texto).length === 2);

    // (c) iframe com body contenteditable (reescrito com document.open)
    await ris.bringToFront(); const fr = ris.frameLocator('#ifr'); await fr.locator('body').click(); await ris.keyboard.press('Control+End');
    m = await enviar();
    const ib = await ris.evaluate(() => document.getElementById('ifr').contentDocument.body.innerText);
    t('(c) iframe contenteditable: enviado', /^Enviado/.test(m), m);
    t('(c) iframe: texto com quebras no body do iframe, no cursor (fim do 1º parágrafo)', norm(ib) === 'Texto do iframe' + norm(texto), JSON.stringify(ib.slice(0, 120)));
    t('(c) contenteditable (b) não recebeu de novo', (await ris.evaluate(() => document.getElementById('ce').innerText)).split(norm(texto).split('\n')[0]).length === 2);

    // detalhe via service worker (método usado)
    const det = await sw.evaluate(tx => self.__laudosRis.enviar(tx, -1), 'Linha 1\nLinha 2\n\nLinha 4');
    t('(c) envio direto pelo background: ok, campo iframe-contenteditable', det.ok && det.campo === 'iframe-contenteditable', JSON.stringify(det));

    // (d) editor rico (paste tratado pelo editor), sem clique: maior campo
    const rich = await ctx.newPage(); await rich.goto(RIS('rich')); await sleep(300);
    const dr = await sw.evaluate(tx => self.__laudosRis.enviar(tx, -1), texto);
    const rt = await rich.evaluate(() => ({t: document.getElementById('rich').innerText, p: window.__pastes}));
    t('(d) editor rico: escolhe o maior campo sem clique; insertHTML <p> vence (paste sintético não foi preciso)', dr.ok && dr.metodo === 'insertHTML <p>' && rt.p === 0, JSON.stringify(dr));
    t('(d) editor rico: texto com parágrafos', norm(rt.t) === norm(texto));
    await rich.close();

    // (e) iframe de outra origem (script em all_frames)
    const xr = await ctx.newPage(); await xr.goto(RIS('x')); await sleep(800);
    await xr.frameLocator('#xf').locator('#inner').click();
    m = await enviar();
    const inner = await xr.frame({url: /ris-interno/}).inputValue('#inner');
    t('(e) iframe de outra origem: textarea interno recebeu', /^Enviado/.test(m) && inner === texto, m);
    await xr.close();

    // (f) TinyMCE em iframe com modelo estilo angular-ui-tinymce, em várias configurações (incl. as que achatam quebras)
    const linhasW = norm(texto).split('\n');
    const ultimo = async () => (await sw.evaluate(() => chrome.storage.session.get('ultimoEnvio'))).ultimoEnvio || {};
    const estadoTiny = tp => tp.evaluate(() => {
      const ed = tinymce.get('laudo'), out = [''];
      (function walk(n){ for (let c = n.firstChild; c; c = c.nextSibling){ if (c.nodeType === 3) out[out.length - 1] += c.nodeValue; else if (c.nodeType === 1){ if (c.tagName === 'BR'){ out.push(''); continue; } const b = /^(P|DIV|LI|H\d|TR|TABLE|UL|OL|BLOCKQUOTE)$/.test(c.tagName); if (b) out.push(''); walk(c); if (b) out.push(''); } } })(ed.getBody());
      const m = document.createElement('div'); m.innerHTML = window.__model.laudo.replace(/<br\s*\/?>|<\/p>|<\/div>/g, '\n');
      return {linhas: out.map(l => l.replace(/[\s\u00a0]+/g, ' ').trim()).filter(Boolean), html: ed.getContent(), cab: tinymce.get('cab').getContent(), modelTxt: m.textContent, n: window.__modelUpdates};
    });
    const semMascara = L => { const x = L.slice(); if (x.length) x[0] = x[0].replace(/^Máscara:\s*/, ''); return x.filter(Boolean); };
    const casos = [['5', 'padrao'], ['5', 'nopaste'], ['5', 'paste_as_text'], ['5', 'div'], ['5', 'false'], ['5', 'achata'], ['5', 'filtra_p'], ['5', 'mobilemed'],
      ['6', 'padrao'], ['6', 'paste_as_text'], ['6', 'div'], ['6', 'achata'], ['6', 'mobilemed']];
    if (!temTiny) t('TinyMCE 5 disponível para o teste (TINYMCE_DIR)', false, TINY);
    if (!temTiny6) t('TinyMCE 6 disponível para o teste (TINYMCE6_DIR)', false, TINY6);
    for (const [v, cfgName] of casos){
      if ((v === '5' && !temTiny) || (v === '6' && !temTiny6)) continue;
      const tag = '(f) TinyMCE ' + v + ' [' + cfgName + ']';
      const tp = await ctx.newPage(); await tp.goto(`http://127.0.0.1:${PORT}/extensao/teste/ris-tinymce.html?v=${v}&cfg=${cfgName}`);
      await tp.waitForFunction(() => window.__pronto === true, null, {timeout: 15000});
      await tp.frameLocator('#laudo_ifr').locator('body').click(); await tp.keyboard.press('Control+End');
      m = await enviar();
      await tp.waitForTimeout(700);
      const st = await estadoTiny(tp), u = await ultimo();
      t(tag + ': toast Enviado', /^Enviado/.test(m), m);
      t(tag + ': quebras mantidas (cada linha do laudo numa linha do editor)', JSON.stringify(semMascara(st.linhas)) === JSON.stringify(linhasW), st.linhas.length + ' linhas: ' + JSON.stringify(st.linhas.slice(0, 3)) + ' html ' + st.html.slice(0, 120));
      t(tag + ': API do TinyMCE ' + v + ' no mundo da página (' + u.metodo + ')', new RegExp('^tinymce ' + v + '\\.').test(u.metodo || '') && u.ok, JSON.stringify(u));
      t(tag + ': modelo (ng-model) atualizado, com as quebras', st.n > 0 && norm(st.modelTxt).replace(/^Máscara:\s*/, '') === norm(texto), 'n=' + st.n + ' ' + JSON.stringify(st.modelTxt.slice(0, 80)));
      if (cfgName === 'filtra_p') t(tag + ': 1ª estratégia perdeu as quebras → desfeita, venceu <br> (' + (u.tentativas || []).map(x => x.estrategia + (x.quebrasOk ? '✓' : '✗')).join(', ') + ')', /insertContent <br>$/.test(u.metodo) && u.tentativas[0].quebrasOk === false, JSON.stringify(u.tentativas));
      if (cfgName === 'padrao' || cfgName === 'mobilemed') t(tag + ': outro editor (cabeçalho) intacto', /CABE(Ç|&Ccedil;)ALHO/.test(st.cab) && !st.cab.includes('MAMOGRAFIA'), st.cab);
      if (v === '5' && cfgName === 'mobilemed'){
        // a causa: o método da v1.0 (colar texto puro pelo plugin paste) passa pelos handlers do OneLaudos e perde as quebras
        const velho = await tp.evaluate(tx => { const ed = tinymce.get('laudo'); ed.setContent('<p>Máscara: </p>'); ed.selection.select(ed.getBody(), true); ed.selection.collapse(false); ed.execCommand('mceInsertClipboardContent', false, {text: tx}); return ed.getBody().querySelectorAll('p').length + ' p / ' + ed.getBody().querySelectorAll('br').length + ' br'; }, texto);
        const lv = (await estadoTiny(tp)).linhas;
        t('(f) causa reproduzida: colar texto puro (v1.0) no TinyMCE com os handlers do OneLaudos junta tudo (' + lv.length + ' linha(s), ' + velho + ')', lv.length < linhasW.length, lv.length + '/' + linhasW.length + ' ' + JSON.stringify(lv.slice(0, 2)));
        // e o diagnóstico do campo nesta página
        await tp.evaluate(() => { const ed = tinymce.get('laudo'); ed.setContent('<p>Máscara: </p>'); });
        await tp.bringToFront(); await tp.frameLocator('#laudo_ifr').locator('body').click();
        const op = await ctx.newPage(); await op.goto(`chrome-extension://${id}/options.html`);
        await op.click('#diagBtn'); await op.waitForFunction(() => /\{/.test(document.getElementById('diag').value), null, {timeout: 10000});
        const dtxt = await op.inputValue('#diag');
        let dj = {}; try { dj = JSON.parse(dtxt.slice(dtxt.indexOf('{'))); } catch (e){}
        const pg = (dj.paginas || []).find(x => x.tinymce) || {}, edl = pg.tinymce && pg.tinymce.editores.find(e => e.id === 'laudo') || {};
        t('diagnóstico: TinyMCE 5.6.x, editor "laudo" escolhido, plugins (paste, fullpage), forced_root_block, ouvintes PastePreProcess', pg.tinymce && /^5\.6/.test(pg.tinymce.versao) && edl.campoEscolhido && edl.plugins.includes('paste') && edl.plugins.includes('fullpage') && edl.forced_root_block === 'p' && edl.ouvintes.PastePreProcess === true, JSON.stringify(edl.plugins) + ' ' + pg.tinymce.versao + ' ' + edl.forced_root_block + ' ' + JSON.stringify(edl.ouvintes));
        t('diagnóstico: origem do frame, campo iframe-contenteditable e estratégia prevista', pg.origem === `http://127.0.0.1:${PORT}` && dj.campo && dj.campo.campo === 'iframe-contenteditable' && /TinyMCE 5\.6.*insertContent <p>/.test(dj.estrategiaPrevista || ''), JSON.stringify(dj.campo) + ' ' + dj.estrategiaPrevista);
        t('diagnóstico: conversão de teste mantém <p>/<br>; último envio registrado (só métodos)', edl.conversaoDeTeste && edl.conversaoDeTeste.p.p === 4 && edl.conversaoDeTeste.br.br === 3 && dj.ultimoEnvio && /^tinymce/.test(dj.ultimoEnvio.metodo), JSON.stringify(edl.conversaoDeTeste) + ' ' + JSON.stringify(dj.ultimoEnvio).slice(0, 200));
        const amostras = linhasW.filter(l => l.length > 12).slice(0, 6).concat(['MAMOGRAFIA', 'Máscara']);
        t('diagnóstico: não contém texto do laudo', !amostras.some(a => dtxt.includes(a)) && dtxt.length < 20000, amostras.filter(a => dtxt.includes(a)).join(' | '));
        t('diagnóstico: botão Copiar habilitado', await op.evaluate(() => !document.getElementById('diagCopiar').disabled));
        await op.close();
        await tp.evaluate(() => document.querySelectorAll('iframe').forEach(f => { try { if (f.contentDocument.querySelector('[data-laudos-ris-alvo]')) throw 0; } catch (e){ window.__marcaSobrou = true; } }));
        t('diagnóstico: marcador removido da página', !(await tp.evaluate(() => !!window.__marcaSobrou || !!document.querySelector('[data-laudos-ris-alvo]'))));
      }
      if (v === '5' && cfgName === 'padrao'){
        // formato <br>
        await sw.evaluate(() => chrome.storage.sync.set({formato: 'br'}));
        await tp.evaluate(() => tinymce.get('laudo').setContent('<p>Máscara: </p>'));
        await tp.bringToFront(); await tp.frameLocator('#laudo_ifr').locator('body').click(); await tp.keyboard.press('Control+End');
        m = await enviar(); await tp.waitForTimeout(300);
        const sb = await estadoTiny(tp), ub = await ultimo();
        const nbr = (sb.html.match(/<br/g) || []).length, np = (sb.html.match(/<p[\s>]/g) || []).length;
        t('(f) formato <br>: quebras como <br> (' + nbr + ' br, ' + np + ' p) e linhas mantidas', /^Enviado/.test(m) && /<br>/.test(ub.metodo) && nbr >= linhasW.length - 1 && np <= 3 && JSON.stringify(semMascara(sb.linhas)) === JSON.stringify(linhasW), ub.metodo + ' ' + sb.html.slice(0, 160));
        await sw.evaluate(() => chrome.storage.sync.set({formato: 'p', modo: 'substituir'}));
        await tp.bringToFront(); await tp.frameLocator('#laudo_ifr').locator('body').click();
        m = await enviar(); await tp.waitForTimeout(600);
        const s2 = await estadoTiny(tp), u2 = await ultimo();
        t('(f) TinyMCE modo substituir: só o laudo no editor (setContent <p>), cabeçalho intacto', /^Enviado/.test(m) && JSON.stringify(s2.linhas) === JSON.stringify(linhasW) && /setContent <p>/.test(u2.metodo) && !s2.cab.includes('MAMOGRAFIA'), u2.metodo + ' ' + JSON.stringify(s2.linhas.slice(0, 2)));
        await sw.evaluate(() => chrome.storage.sync.set({modo: 'cursor'}));
      }
      await tp.close();
    }

    // (h) editores que limpam o HTML: a 1ª estratégia perde as quebras -> desfaz e tenta a próxima; se nenhuma serve, não insere nada
    {
      const sp = await ctx.newPage(); await sp.goto(RIS('sanit')); await sleep(200);
      await sp.click('#san'); await sp.keyboard.press('End');
      m = await enviar();
      const sh = await sp.evaluate(() => ({h: document.getElementById('san').innerHTML, t: document.getElementById('san').innerText}));
      const uh = await ultimo();
      const prim = linhasW[0];
      t('(h) editor que tira <p>: desfaz, usa <br> e mantém as quebras (' + uh.metodo + ')', /^Enviado/.test(m) && uh.metodo === 'insertHTML <br>' && norm(sh.t).replace(/^Laudo:\s*/, '') === norm(texto), m + ' ' + JSON.stringify(uh.tentativas));
      t('(h) tentativas desfeitas: texto aparece uma vez só', sh.t.split(prim).length === 2, sh.h.slice(0, 200));
      await sp.close();
      const sp2 = await ctx.newPage(); await sp2.goto(RIS('sanit2')); await sleep(200);
      await sp2.click('#san'); await sp2.keyboard.press('End');
      m = await enviar();
      const s2h = await sp2.evaluate(() => document.getElementById('san').innerHTML);
      t('(h) editor que achata tudo: toast "não manteve as quebras de linha — nada foi inserido (texto copiado)…"', /^O editor do RIS \(127\.0\.0\.1\) não manteve as quebras de linha — nada foi inserido \(texto copiado\)/.test(m), m);
      t('(h) editor que achata tudo: conteúdo original intacto (nada inserido)', s2h.trim() === 'Laudo:' || s2h.trim() === 'Laudo: ' || s2h === 'Laudo: ', JSON.stringify(s2h.slice(0, 120)));
      t('(h) texto ficou na área de transferência', (await clip()) === texto);
      await sp2.close();
    }

    // (g) CKEditor 4 em iframe
    if (!temCk) t('CKEditor 4 disponível para o teste (CKEDITOR4_DIR)', false, CK4);
    else {
      const cp = await ctx.newPage(); await cp.goto(`http://127.0.0.1:${PORT}/extensao/teste/ris-ckeditor4.html`);
      await cp.waitForFunction(() => window.__pronto === true, null, {timeout: 10000});
      await cp.frameLocator('iframe.cke_wysiwyg_frame').locator('body').click(); await cp.keyboard.press('Control+End');
      await cp.waitForTimeout(200);
      const d3 = await sw.evaluate(tx => self.__laudosRis.enviar(tx, -1), texto);
      await cp.waitForTimeout(300);
      const ck = await cp.evaluate(() => ({txt: CKEDITOR.instances.laudo.editable().$.innerText, data: CKEDITOR.instances.laudo.getData(), ch: window.__changes}));
      t('(g) CKEditor 4: usa a API do editor (' + d3.metodo + ')', d3.ok && /^ckeditor 4\.22\.1.*: insertHtml <p>$/.test(d3.metodo), JSON.stringify(d3));
      t('(g) CKEditor 4: texto com quebras após "Máscara:", getData() atualizado, evento change', norm(ck.txt).replace(/^Máscara:\s*/, '') === norm(texto) && /MAMOGRAFIA/.test(ck.data) && ck.ch > 0, JSON.stringify(ck.txt.slice(0, 80)) + ' ch=' + ck.ch);
      await cp.close();
    }

    // modo substituir + sem focar
    await sw.evaluate(() => chrome.storage.sync.set({modo: 'substituir', focar: false}));
    await ris.bringToFront(); await ris.click('#ta');
    m = await enviar();
    t('modo "substituir": textarea fica só com o laudo', (await ris.inputValue('#ta')) === texto, m);
    t('focar desligado: aba do Laudos continua visível', await lau.evaluate(() => document.visibilityState === 'visible'));
    await sw.evaluate(() => chrome.storage.sync.set({modo: 'cursor', focar: true}));

    // atalhos
    await ris.bringToFront(); await ris.evaluate(() => { document.getElementById('ta').value = ''; }); await ris.click('#ta');
    await lau.bringToFront(); await lau.evaluate(() => { document.getElementById('toast').textContent = ''; document.getElementById('report').blur(); });
    await lau.keyboard.press('Alt+Shift+L'); m = await toast(/Enviado|Nenhuma|Campo/);
    t('Alt+Shift+L na página do Laudos envia', /^Enviado/.test(m) && (await ris.inputValue('#ta')) === texto, m);
    await ris.evaluate(() => { document.getElementById('ta').value = ''; });
    await lau.bringToFront(); await lau.evaluate(() => { document.getElementById('toast').textContent = ''; });
    const cr = await sw.evaluate(() => self.__laudosRis.comando('enviar-laudo'));
    m = await toast(/Enviado|Nenhuma|Campo/);
    t('comando da extensão (chrome.commands "enviar-laudo") → página envia', cr.ok && /^Enviado/.test(m) && (await ris.inputValue('#ta')) === texto, JSON.stringify(cr) + ' ' + m);
    const cmds = await sw.evaluate(() => chrome.commands.getAll());
    t('atalho registrado no Chrome: Alt+Shift+L', cmds.some(c => c.name === 'enviar-laudo' && c.shortcut === 'Alt+Shift+L'), JSON.stringify(cmds));

    // segurança: postMessage de iframe de outra origem dentro do Laudos é ignorado
    await ris.evaluate(() => { document.getElementById('ta').value = 'X'; });
    await lau.evaluate(p => { const f = document.createElement('iframe'); f.src = 'http://127.0.0.2:' + p + '/extensao/teste/mal.html'; document.body.appendChild(f); }, PORT);
    await sleep(1200);
    t('segurança: mensagem de iframe de outra origem não é repassada', (await ris.inputValue('#ta')) === 'X');

    // página sem campo editável
    await ris.close();
    const none = await ctx.newPage(); await none.goto(RIS('none')); await none.evaluate(() => document.getElementById('busca').remove());
    m = await enviar();
    t('sem campo: toast "Campo do laudo não encontrado — clique… (texto copiado)"', /^Campo do laudo não encontrado — clique no campo do laudo no RIS e tente de novo \(texto copiado\)$/.test(m), m);
    t('sem campo: texto ficou na área de transferência', (await clip()) === texto);
    await none.close();

    // nenhuma aba do RIS
    await lau.evaluate(() => navigator.clipboard.writeText('outro'));
    m = await enviar();
    t('sem aba: toast "Nenhuma aba do RIS aberta — copiado para a área de transferência"', m === 'Nenhuma aba do RIS aberta — copiado para a área de transferência', m);
    t('sem aba: texto na área de transferência', (await clip()) === texto);

    // reserva de área de transferência do background (documento offscreen), sem a página copiar
    const okc = await sw.evaluate(() => self.__laudosRis.copiar('teste offscreen 123'));
    t('background copia sozinho para a área de transferência (offscreen)', okc === true && (await clip()) === 'teste offscreen 123');

    // página de opções
    const op = await ctx.newPage(); await op.goto(`chrome-extension://${id}/options.html`);
    await op.waitForSelector('#lista li');
    const lst = await op.$$eval('#lista code', a => a.map(x => x.textContent));
    t('opções: lista mostra os padrões do manifest', JSON.stringify(lst) === JSON.stringify(['http://127.0.0.1/*', 'http://127.0.0.2/*']), JSON.stringify(lst));
    t('opções: padrão = inserir no cursor, focar ligado, formato parágrafos', await op.evaluate(() => document.querySelector('input[value=cursor]').checked && document.getElementById('focar').checked && document.querySelector('input[name=formato][value=p]').checked));
    await op.check('input[name=formato][value=br]'); await sleep(150);
    t('opções: salva formato <br>', (await sw.evaluate(() => chrome.storage.sync.get('formato'))).formato === 'br');
    await op.check('input[name=formato][value=p]'); await sleep(150);
    await op.check('input[value=substituir]'); await op.uncheck('#focar'); await sleep(200);
    const st = await sw.evaluate(() => chrome.storage.sync.get(null));
    t('opções: salva modo e foco', st.modo === 'substituir' && st.focar === false, JSON.stringify(st));
    await op.fill('#novo', 'ftp://x'); await op.click('#add');
    t('opções: endereço inválido é recusado', /inválido/.test(await op.textContent('#msg')));
    await op.click('#lista button.rm >> nth=1'); await sleep(200);
    t('opções: remover padrão', (await op.$$eval('#lista code', a => a.length)) === 1);
    await op.click('#lista button.rm'); await sleep(200);
    t('opções: não deixa remover o último', /pelo menos um/.test(await op.textContent('#msg')));
    const rx = await sw.evaluate(() => [self.__laudosRis.patternToRegex('https://*.mobilemed.com.br/*').test('https://onelaudos.mobilemed.com.br/laudo/1'), self.__laudosRis.patternToRegex('https://*.mobilemed.com.br/*').test('https://mobilemed.com.br.evil.com/')]);
    t('padrões: *.mobilemed.com.br casa onelaudos e não casa domínio falso', rx[0] === true && rx[1] === false);
  } catch (e){ fail++; fails.push('exceção: ' + (e && e.stack || e)); console.log(e); }
  finally { await ctx.close().catch(() => {}); srv.kill(); }
  console.log((fail ? 'FALHOU' : 'OK') + ': ' + pass + '/' + (pass + fail) + ' testes E2E passaram');
  if (fail){ fails.forEach(f => console.log('  ✗ ' + f)); process.exit(1); }
})();
