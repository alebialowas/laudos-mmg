// Laudos → RIS — service worker.
// Recebe o texto do Laudos MMG, acha a aba do RIS mais recente, foca e insere o texto no campo do laudo.
// Sempre copia o texto para a área de transferência também (documento offscreen). Nada é guardado.
'use strict';

const MAN = chrome.runtime.getManifest();
const csMatches = file => (MAN.content_scripts || []).filter(c => c.js.includes(file)).flatMap(c => c.matches);
const LAUDOS_MATCHES = csMatches('laudos.js');           // site do Laudos MMG
const RIS_PADRAO = csMatches('ris.js');                  // https://*.mobilemed.com.br/*
const PADRAO = {padroes: RIS_PADRAO, modo: 'cursor', focar: true};
const DYN_ID = 'laudos-ris-extra';

async function cfg(){
  const c = await chrome.storage.sync.get(PADRAO);
  if (!Array.isArray(c.padroes) || !c.padroes.length) c.padroes = RIS_PADRAO;
  return c;
}

/* ---------- área de transferência (offscreen) ---------- */
let creating = null;
async function copiar(texto){
  try {
    if (!(await chrome.offscreen.hasDocument())){
      creating = creating || chrome.offscreen.createDocument({url: 'offscreen.html', reasons: ['CLIPBOARD'], justification: 'Copiar o laudo para a área de transferência como reserva'});
      await creating; creating = null;
    }
    const r = await chrome.runtime.sendMessage({alvo: 'offscreen', type: 'COPIAR', texto});
    return !!(r && r.ok);
  } catch (e){ creating = null; return false; }
}

/* ---------- abas do RIS ---------- */
function nomeRis(url){
  try { const h = new URL(url).hostname; return /(^|\.)mobilemed\.com\.br$/.test(h) ? 'Mobilemed' : 'RIS (' + h + ')'; } catch (e){ return 'RIS'; }
}
async function abasRis(padroes, excluir){
  let tabs = [];
  try { tabs = await chrome.tabs.query({url: padroes}); } catch (e){
    for (const p of padroes){ try { tabs.push(...await chrome.tabs.query({url: p})); } catch (x){} } // padrão inválido não derruba os outros
  }
  const seen = new Set();
  return tabs.filter(t => t.id !== excluir && !seen.has(t.id) && seen.add(t.id) && !t.discarded)
    .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
}
async function garantirScript(tabId){
  try { await chrome.scripting.executeScript({target: {tabId, allFrames: true}, files: ['ris.js']}); } catch (e){}
}
async function sondar(tabId){
  const res = await chrome.scripting.executeScript({target: {tabId, allFrames: true}, func: () => window.__laudosRis ? window.__laudosRis.probe() : null});
  return res.filter(r => r && r.result).map(r => Object.assign({frameId: r.frameId}, r.result));
}
// frame com o campo focado por último; sem nenhum, a frame com o maior campo editável
function escolherFrame(frames){
  const comFoco = frames.filter(f => f.lastTs > 0).sort((a, b) => b.lastTs - a.lastTs);
  if (comFoco.length) return comFoco[0];
  const ativos = frames.filter(f => f.ativo);
  if (ativos.length) return ativos[0];
  const big = frames.filter(f => f.maior > 0).sort((a, b) => b.maior - a.maior);
  return big[0] || null;
}

async function enviar(texto, origemTabId){
  const c = await cfg();
  const copiado = await copiar(texto);
  const sufixoCopia = copiado ? 'copiado para a área de transferência' : 'copie com o botão Copiar';
  const tabs = await abasRis(c.padroes, origemTabId);
  if (!tabs.length) return {ok: false, status: 'sem-aba', copiado, msg: 'Nenhuma aba do RIS aberta — ' + sufixoCopia};
  let ultimaFalha = null;
  for (const tab of tabs.slice(0, 3)){
    try {
      await garantirScript(tab.id);
      const frames = await sondar(tab.id);
      const f = escolherFrame(frames);
      if (!f){ ultimaFalha = {tab, motivo: 'sem-campo'}; continue; }
      if (c.focar){
        try { await chrome.windows.update(tab.windowId, {focused: true}); } catch (e){}
        try { await chrome.tabs.update(tab.id, {active: true}); } catch (e){}
        await new Promise(r => setTimeout(r, 120));
      }
      const alvo = {tabId: tab.id, frameIds: [f.frameId]};
      const [mk] = await chrome.scripting.executeScript({target: alvo, func: () => window.__laudosRis.marcar()});
      if (!mk || !mk.result || !mk.result.ok){ ultimaFalha = {tab, motivo: 'sem-campo'}; continue; }
      let out = null;
      if (mk.result.rico){
        // editor rico conhecido (TinyMCE do Mobilemed/OneLaudos, CKEditor 4): usar a API dele no mundo da página,
        // para o modelo do editor (e o ng-model do AngularJS) ser atualizado como num Ctrl+V
        try { const [api] = await chrome.scripting.executeScript({target: alvo, world: 'MAIN', func: inserirViaEditor, args: [texto, c.modo]}); out = api && api.result; } catch (e){ out = null; }
        if (out && out.ok) out.campo = mk.result.campo;
        else if (out && out.mexeu) out = {ok: true, campo: mk.result.campo, metodo: out.metodo, aviso: 'confira o texto no RIS'};
        else out = null;
      }
      if (!out){
        const [r] = await chrome.scripting.executeScript({target: alvo, func: (t, m) => window.__laudosRis.insert(t, m), args: [texto, c.modo]});
        out = r && r.result;
      }
      try { await chrome.scripting.executeScript({target: alvo, func: () => document.querySelectorAll('[data-laudos-ris-alvo]').forEach(n => n.removeAttribute('data-laudos-ris-alvo'))}); } catch (e){}
      if (out && out.ok){
        return {ok: true, status: 'enviado', copiado, campo: out.campo, metodo: out.metodo, aviso: out.aviso || '', tabId: tab.id,
          msg: 'Enviado ao ' + nomeRis(tab.url) + (out.aviso ? ' — ' + out.aviso : '')};
      }
      ultimaFalha = {tab, motivo: (out && out.motivo) || 'falhou', erro: out && out.erro};
      break; // achou a aba certa mas o campo recusou: não tentar outras abas
    } catch (e){ ultimaFalha = {tab, motivo: 'erro', erro: String(e && e.message || e)}; }
  }
  return {ok: false, status: 'sem-campo', copiado, erro: ultimaFalha && ultimaFalha.erro,
    msg: 'Campo do laudo não encontrado — clique no campo do laudo no RIS e tente de novo (texto ' + (copiado ? 'copiado' : 'não copiado') + ')'};
}

// Roda no mundo da PÁGINA do RIS (world: 'MAIN'): só usa APIs públicas do editor. Retorna null se não for editor conhecido.
function inserirViaEditor(texto, modo){
  const MARCA = 'data-laudos-ris-alvo';
  const norm = s => String(s || '').replace(/\u00a0/g, ' ').split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  // como o TinyMCE converte texto puro colado: linha em branco separa parágrafos, quebra simples vira <br>
  const html = texto.split(/\n{2,}/).map(b => '<p>' + b.split('\n').map(esc).join('<br>') + '</p>').join('');
  const want = norm(texto);
  const T = window.tinymce || window.tinyMCE;
  if (T){
    const eds = (T.get && T.get()) || T.editors || [];
    const lista = Array.prototype.slice.call(eds);
    const ed = lista.find(e => { try { const b = e.getBody && e.getBody(); return b && b.hasAttribute(MARCA); } catch (x){ return false; } });
    if (ed){
      const antes = ed.getContent();
      const conta = () => { const n = norm(ed.getContent({format: 'text'})); let k = 0, i = 0; if (!want) return 0; while ((i = n.indexOf(want, i)) !== -1){ k++; i += want.length; } return k; };
      const n0 = conta();
      try {
        ed.focus();
        if (modo === 'substituir') ed.setContent('');
        if (ed.plugins && ed.plugins.paste) ed.execCommand('mceInsertClipboardContent', false, {text: texto});
        else ed.execCommand('mceInsertContent', false, html);
        try { ed.undoManager && ed.undoManager.add(); } catch (x){}
        // sem ed.save(): ele zera o "dirty" e o angular-ui-tinymce (Mobilemed) só atualiza o ng-model se isDirty()
        ed.setDirty && ed.setDirty(true);
        ed.fire && ed.fire('change');
        try { ed.nodeChanged(); } catch (x){}
      } catch (e){ return {ok: false, mexeu: ed.getContent() !== antes, metodo: 'tinymce-api', erro: String(e && e.message || e)}; }
      const ok = modo === 'substituir' ? norm(ed.getContent({format: 'text'})).includes(want) : conta() > n0;
      return {ok, mexeu: ed.getContent() !== antes, metodo: 'tinymce-api' + (ed.plugins && ed.plugins.paste ? ' (colar texto)' : '')};
    }
  }
  const C = window.CKEDITOR;
  if (C && C.instances){
    for (const k in C.instances){
      const ed = C.instances[k];
      let el = null; try { el = ed.editable && ed.editable() && ed.editable().$; } catch (x){}
      if (!el || !el.hasAttribute(MARCA)) continue;
      const antes = ed.getData();
      return new Promise(res => {
        const fazer = () => {
          try {
            ed.focus();
            ed.insertText(texto); // CKEditor 4 converte \n conforme o enterMode do editor
            ed.fire('change'); ed.fire('saveSnapshot');
            try { ed.updateElement(); } catch (x){}
            res({ok: norm(el.innerText).includes(want), mexeu: ed.getData() !== antes, metodo: 'ckeditor4-api'});
          } catch (e){ res({ok: false, mexeu: ed.getData() !== antes, metodo: 'ckeditor4-api', erro: String(e && e.message || e)}); }
        };
        if (modo === 'substituir') ed.setData('', {callback: () => { try { el = ed.editable().$; } catch (x){} fazer(); }}); else fazer();
      });
    }
  }
  return null;
}

/* ---------- mensagens ---------- */
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (!m || m.alvo === 'offscreen') return;
  if (m.type === 'ENVIAR' && sender.tab && typeof m.texto === 'string'){
    const url = sender.url || sender.tab.url || '';
    if (!ehLaudos(url)){ reply({ok: false, status: 'origem', msg: 'Origem não autorizada'}); return; }
    enviar(m.texto, sender.tab.id).then(reply, e => reply({ok: false, status: 'erro', msg: 'Erro na extensão: ' + e.message}));
    return true;
  }
});
function patternToRegex(p){
  if (p === '<all_urls>') return /^(https?|file):/;
  const m = /^(\*|https?|file):\/\/(\*|\*\.[^/*]+|[^/*]+)?(\/.*)$/.exec(p);
  if (!m) return null;
  const esc = s => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  const scheme = m[1] === '*' ? 'https?' : m[1];
  let host = m[2] || '';
  host = host === '*' ? '[^/]*' : host.startsWith('*.') ? '([^/]*\\.)?' + esc(host.slice(2)) : esc(host);
  return new RegExp('^' + scheme + '://' + host + '(:\\d+)?' + esc(m[3]).replace(/\\\*/g, '.*').replace(/\*/g, '.*') + '$');
}
function ehLaudos(url){ return LAUDOS_MATCHES.some(p => { const r = patternToRegex(p); return r && r.test(url); }); }

/* ---------- atalho Alt+Shift+L (chrome.commands) ---------- */
async function comando(nome){
  if (nome !== 'enviar-laudo') return;
  const [ativa] = await chrome.tabs.query({active: true, lastFocusedWindow: true});
  let alvo = ativa && ehLaudos(ativa.url || '') ? ativa : null;
  if (!alvo){ const ts = await chrome.tabs.query({url: LAUDOS_MATCHES}); ts.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0)); alvo = ts[0]; }
  if (!alvo){ sinal('!', '#b91c1c'); return {ok: false, motivo: 'sem-laudos'}; }
  try { await chrome.tabs.sendMessage(alvo.id, {type: 'PEDIR_ENVIO'}); return {ok: true, tabId: alvo.id}; }
  catch (e){ sinal('!', '#b91c1c'); return {ok: false, motivo: 'sem-script'}; }
}
chrome.commands.onCommand.addListener(n => { comando(n); });
function sinal(txt, cor){ try { chrome.action.setBadgeBackgroundColor({color: cor}); chrome.action.setBadgeText({text: txt}); setTimeout(() => chrome.action.setBadgeText({text: ''}), 3000); } catch (e){} }

/* ---------- hosts extras de RIS (opções) ---------- */
async function sincronizarScripts(){
  const c = await cfg();
  const extras = c.padroes.filter(p => !RIS_PADRAO.includes(p));
  const ok = [];
  for (const p of extras){ try { if (await chrome.permissions.contains({origins: [p]})) ok.push(p); } catch (e){} }
  try { await chrome.scripting.unregisterContentScripts({ids: [DYN_ID]}); } catch (e){}
  if (ok.length){
    try { await chrome.scripting.registerContentScripts([{id: DYN_ID, matches: ok, js: ['ris.js'], allFrames: true, runAt: 'document_idle', persistAcrossSessions: true}]); } catch (e){ console.warn('registerContentScripts', e); }
  }
  return ok;
}
chrome.runtime.onInstalled.addListener(() => { sincronizarScripts(); });
chrome.runtime.onStartup.addListener(() => { sincronizarScripts(); });
chrome.storage.onChanged.addListener((ch, area) => { if (area === 'sync' && ch.padroes) sincronizarScripts(); });
chrome.permissions.onAdded.addListener(() => sincronizarScripts());
chrome.permissions.onRemoved.addListener(() => sincronizarScripts());
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());

// exposto para testes e para a página de opções
self.__laudosRis = {enviar, copiar, comando, cfg, sincronizarScripts, patternToRegex, escolherFrame};
