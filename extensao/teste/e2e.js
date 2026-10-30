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
    t('(d) editor rico: escolhe o maior campo sem clique e usa paste sintético', dr.ok && dr.metodo === 'paste' && rt.p === 1, JSON.stringify(dr));
    t('(d) editor rico: texto com parágrafos', norm(rt.t) === norm(texto));
    await rich.close();

    // (e) iframe de outra origem (script em all_frames)
    const xr = await ctx.newPage(); await xr.goto(RIS('x')); await sleep(800);
    await xr.frameLocator('#xf').locator('#inner').click();
    m = await enviar();
    const inner = await xr.frame({url: /ris-interno/}).inputValue('#inner');
    t('(e) iframe de outra origem: textarea interno recebeu', /^Enviado/.test(m) && inner === texto, m);
    await xr.close();

    // (f) TinyMCE 5.6.2 em iframe (editor do OneLaudos) com modelo estilo angular-ui-tinymce
    if (!temTiny) t('TinyMCE disponível para o teste (TINYMCE_DIR)', false, TINY);
    else for (const paste of ['1', '0']){
      const tp = await ctx.newPage(); await tp.goto(`http://127.0.0.1:${PORT}/extensao/teste/ris-tinymce.html?paste=${paste}`);
      await tp.waitForFunction(() => window.__pronto === true, null, {timeout: 10000});
      await tp.frameLocator('#laudo_ifr').locator('body').click(); await tp.keyboard.press('Control+End');
      m = await enviar();
      await tp.waitForTimeout(700);
      const st = await tp.evaluate(() => ({txt: tinymce.get('laudo').getContent({format: 'text'}), html: tinymce.get('laudo').getContent(), cab: tinymce.get('cab').getContent(), model: window.__model.laudo, modelTxt: (() => { const d = document.createElement('div'); d.innerHTML = window.__model.laudo.replace(/<br\s*\/?>|<\/p>/g, '\n'); return d.textContent; })(), n: window.__modelUpdates}));
      const tag = paste === '1' ? '(f) TinyMCE com plugin paste' : '(f) TinyMCE sem plugin paste';
      t(tag + ': toast Enviado', /^Enviado/.test(m), m);
      t(tag + ': texto no editor, após "Máscara:", com as quebras', norm(st.txt).replace(/^Máscara:\s*/, '') === norm(texto), JSON.stringify(st.txt.slice(0, 100)));
      t(tag + ': parágrafos/<br> (não tudo numa linha)', (st.html.match(/<p>/g) || []).length >= 5, st.html.slice(0, 160));
      t(tag + ': modelo (ng-model) atualizado como no Ctrl+V', st.n > 0 && norm(st.modelTxt).replace(/^Máscara:\s*/, '') === norm(texto), 'n=' + st.n + ' ' + JSON.stringify(st.model.slice(-160)));
      t(tag + ': outro editor (cabeçalho) intacto', /CABE(Ç|&Ccedil;)ALHO/.test(st.cab) && !st.cab.includes('MAMOGRAFIA'), st.cab);
      await tp.bringToFront(); await tp.frameLocator('#laudo_ifr').locator('body').click();
      const d2 = await sw.evaluate(tx => self.__laudosRis.enviar(tx, -1), 'Linha A\nLinha B');
      t(tag + ': usa a API do TinyMCE (' + d2.metodo + ')', d2.ok && /^tinymce-api/.test(d2.metodo) && (paste === '1') === /colar/.test(d2.metodo), JSON.stringify(d2));
      if (paste === '1'){
        await sw.evaluate(() => chrome.storage.sync.set({modo: 'substituir'}));
        await tp.bringToFront(); await tp.frameLocator('#laudo_ifr').locator('body').click();
        m = await enviar(); await tp.waitForTimeout(600);
        const s2 = await tp.evaluate(() => ({txt: tinymce.get('laudo').getContent({format: 'text'}), cab: tinymce.get('cab').getContent()}));
        t('(f) TinyMCE modo substituir: só o laudo no editor', norm(s2.txt) === norm(texto) && !s2.cab.includes('MAMOGRAFIA'), JSON.stringify(s2.txt.slice(0, 40)) + ' … ' + JSON.stringify(s2.txt.slice(-80)) + ' len ' + s2.txt.length + '/' + texto.length);
        await sw.evaluate(() => chrome.storage.sync.set({modo: 'cursor'}));
      }
      await tp.close();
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
      t('(g) CKEditor 4: usa a API do editor (' + d3.metodo + ')', d3.ok && d3.metodo === 'ckeditor4-api', JSON.stringify(d3));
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
    t('opções: padrão = inserir no cursor e focar ligado', await op.evaluate(() => document.querySelector('input[value=cursor]').checked && document.getElementById('focar').checked));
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
