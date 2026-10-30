// E2E com o manifest DISTRIBUÍDO (sem alterações): o Laudos MMG em https://laudos-mmg-online.vercel.app
// (ao vivo, ou o index.html local com LOCAL=1) e um RIS falso com TinyMCE 5.6.2 servido como https://teste.mobilemed.com.br
// (interceptado pelo Playwright; nada sai para o Mobilemed de verdade).
const fs = require('fs'), path = require('path'), os = require('os');
const PW = process.env.PW_CORE || '/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core';
const {chromium} = require(PW);
const ROOT = path.resolve(__dirname, '..', '..'), EXT = process.env.EXT_DIR || path.join(ROOT, 'extensao'), TINY = process.env.TINYMCE_DIR || '/tmp/tmce/package';
const LOCAL = process.env.LOCAL === '1';
let pass = 0, fail = 0;
const t = (n, c, info) => { if (c){ pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (info ? ' — ' + info : '')); } };
const norm = s => String(s).replace(/\u00a0/g, ' ').split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
const type = f => /\.js$/.test(f) ? 'application/javascript' : /\.css$/.test(f) ? 'text/css' : 'text/html; charset=utf-8';
(async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'laudos-ris-prod-'));
  const ctx = await chromium.launchPersistentContext(path.join(TMP, 'perfil'), {executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true,
    ignoreDefaultArgs: ['--disable-extensions', '--disable-component-extensions-with-background-pages'], args: ['--enable-unsafe-extension-debugging', '--no-first-run'], viewport: {width: 1300, height: 900}});
  try {
    if (LOCAL) await ctx.route('https://laudos-mmg-online.vercel.app/**', r => r.fulfill({body: fs.readFileSync(path.join(ROOT, 'index.html')), contentType: 'text/html; charset=utf-8'}));
    await ctx.route('https://teste.mobilemed.com.br/**', r => {
      const u = new URL(r.request().url());
      if (u.pathname.startsWith('/vendor/tinymce/')){ const f = path.join(TINY, u.pathname.slice('/vendor/tinymce/'.length)); return fs.existsSync(f) ? r.fulfill({body: fs.readFileSync(f), contentType: type(f)}) : r.fulfill({status: 404, body: ''}); }
      return r.fulfill({body: fs.readFileSync(path.join(__dirname, 'ris-tinymce.html')), contentType: 'text/html; charset=utf-8'});
    });
    const cdp = await ctx.browser().newBrowserCDPSession();
    const {id} = await cdp.send('Extensions.loadUnpacked', {path: EXT});
    t('extensão distribuída carregada (manifest sem alterações)', !!id);
    const sw = ctx.serviceWorkers().find(w => w.url().includes(id)) || await ctx.waitForEvent('serviceworker', {predicate: w => w.url().includes(id), timeout: 10000});
    const cmds = await sw.evaluate(() => chrome.commands.getAll());
    t('atalho Alt+Shift+L registrado', cmds.some(c => c.name === 'enviar-laudo' && c.shortcut === 'Alt+Shift+L'), JSON.stringify(cmds));
    const ris = await ctx.newPage(); await ris.goto('https://teste.mobilemed.com.br/laudo');
    await ris.waitForFunction(() => window.__pronto === true, null, {timeout: 15000});
    await ris.frameLocator('#laudo_ifr').locator('body').click(); await ris.keyboard.press('Control+End');
    const lau = await ctx.newPage(); await lau.goto('https://laudos-mmg-online.vercel.app/');
    await lau.waitForSelector('#risBtn:not([hidden])', {timeout: 8000}).catch(() => {});
    t('Laudos MMG ' + (LOCAL ? '(index local na URL de produção)' : '(ao vivo)') + ': botão Enviar ao RIS visível', await lau.evaluate(() => !document.getElementById('risBtn').hidden));
    await lau.click('#profSeg [data-v="siscan"]');
    const texto = await lau.evaluate(() => __MMG__.cleanText(document.getElementById('report').value));
    await lau.click('#risBtn');
    await lau.waitForFunction(() => /Enviado|Nenhuma|Campo/.test(document.getElementById('toast').textContent), null, {timeout: 8000}).catch(() => {});
    const m = await lau.evaluate(() => document.getElementById('toast').textContent);
    t('toast "Enviado ao Mobilemed"', m === 'Enviado ao Mobilemed', m);
    await ris.waitForTimeout(700);
    const st = await ris.evaluate(() => ({txt: tinymce.get('laudo').getContent({format: 'text'}), n: window.__modelUpdates}));
    t('SISCAN inserido no TinyMCE de *.mobilemed.com.br, com quebras, e modelo atualizado', norm(st.txt).replace(/^Máscara:\s*/, '') === norm(texto) && st.n > 0, JSON.stringify(st.txt.slice(0, 80)));
  } catch (e){ fail++; console.log(e); }
  finally { await ctx.close().catch(() => {}); }
  console.log((fail ? 'FALHOU' : 'OK') + ': ' + pass + '/' + (pass + fail) + ' testes E2E (manifest distribuído)');
  process.exit(fail ? 1 : 0);
})();
