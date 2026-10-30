'use strict';
const MAN = chrome.runtime.getManifest();
const FIXOS = (MAN.content_scripts || []).filter(c => c.js.includes('ris.js')).flatMap(c => c.matches);
const PADRAO = {padroes: FIXOS, modo: 'cursor', focar: true, formato: 'p'};
const $ = id => document.getElementById(id);
const msg = (t, err) => { $('msg').textContent = t; $('msg').className = err ? 'err' : ''; };
// padrão de correspondência do Chrome: esquema://host/caminho
const VALIDO = /^(https?|\*):\/\/(\*|(\*\.)?[a-z0-9.-]+)(:\d+)?\/.*$/i;
function normalizar(p){
  p = p.trim();
  if (!p) return '';
  if (!/^[a-z*]+:\/\//i.test(p)) p = 'https://' + p;
  if (!/^[a-z*]+:\/\/[^/]+\//i.test(p)) p += '/';
  if (!/\*$/.test(p)) p = p.replace(/\/?$/, '/*').replace(/\/\/\*$/, '/*');
  return p;
}
async function carregar(){
  const c = await chrome.storage.sync.get(PADRAO);
  if (!Array.isArray(c.padroes) || !c.padroes.length) c.padroes = FIXOS;
  return c;
}
async function render(){
  const c = await carregar();
  const ul = $('lista'); ul.textContent = '';
  for (const p of c.padroes){
    const li = document.createElement('li');
    const code = document.createElement('code'); code.textContent = p; li.appendChild(code);
    if (FIXOS.includes(p)){ const s = document.createElement('span'); s.className = 'tag'; s.textContent = 'padrão'; li.appendChild(s); }
    else {
      const ok = await chrome.permissions.contains({origins: [p]}).catch(() => false);
      if (!ok){ const s = document.createElement('span'); s.className = 'tag'; s.textContent = 'sem permissão'; li.appendChild(s); }
    }
    const b = document.createElement('button'); b.className = 'rm'; b.textContent = 'Remover'; b.dataset.p = p; li.appendChild(b);
    ul.appendChild(li);
  }
  document.querySelectorAll('input[name=modo]').forEach(r => { r.checked = r.value === c.modo; });
  $('focar').checked = !!c.focar;
  document.querySelectorAll('input[name=formato]').forEach(r => { r.checked = r.value === (c.formato === 'br' ? 'br' : 'p'); });
}
$('add').onclick = async () => {
  const p = normalizar($('novo').value);
  if (!VALIDO.test(p)){ msg('Endereço inválido. Use, por exemplo, https://ris.exemplo.com.br/*', true); return; }
  const c = await carregar();
  if (c.padroes.includes(p)){ msg('Já está na lista.'); return; }
  let ok = FIXOS.includes(p);
  if (!ok){
    try { ok = await chrome.permissions.request({origins: [p]}); } catch (e){ msg('Permissão não concedida: ' + e.message, true); return; }
  }
  if (!ok){ msg('Permissão negada para ' + p, true); return; }
  c.padroes.push(p); await chrome.storage.sync.set({padroes: c.padroes});
  $('novo').value = ''; msg('Adicionado: ' + p + ' — recarregue a aba do RIS.'); document.querySelectorAll('input[name=formato]').forEach(r => r.onchange = () => { chrome.storage.sync.set({formato: r.value}); msg('Salvo.'); });
$('diagBtn').onclick = async () => {
  $('diagBtn').disabled = true; $('diag').value = 'Diagnosticando…';
  try {
    const r = await chrome.runtime.sendMessage({type: 'DIAGNOSTICO'});
    $('diag').value = 'Diagnóstico Laudos → RIS (sem texto do laudo / sem dados do paciente)\n' + JSON.stringify(r, null, 2);
    $('diagCopiar').disabled = false;
  } catch (e){ $('diag').value = 'Erro: ' + e.message; }
  $('diagBtn').disabled = false;
};
$('diagCopiar').onclick = async () => {
  try { await navigator.clipboard.writeText($('diag').value); msg('Diagnóstico copiado.'); }
  catch (e){ $('diag').select(); document.execCommand('copy'); msg('Diagnóstico copiado.'); }
};
render();
};
$('novo').addEventListener('keydown', e => { if (e.key === 'Enter') $('add').click(); });
$('lista').addEventListener('click', async e => {
  const p = e.target.dataset && e.target.dataset.p; if (!p) return;
  const c = await carregar();
  const resto = c.padroes.filter(x => x !== p);
  if (!resto.length){ msg('Mantenha pelo menos um endereço do RIS.', true); return; }
  await chrome.storage.sync.set({padroes: resto});
  if (!FIXOS.includes(p)) { try { await chrome.permissions.remove({origins: [p]}); } catch (x){} }
  msg('Removido: ' + p); document.querySelectorAll('input[name=formato]').forEach(r => r.onchange = () => { chrome.storage.sync.set({formato: r.value}); msg('Salvo.'); });
$('diagBtn').onclick = async () => {
  $('diagBtn').disabled = true; $('diag').value = 'Diagnosticando…';
  try {
    const r = await chrome.runtime.sendMessage({type: 'DIAGNOSTICO'});
    $('diag').value = 'Diagnóstico Laudos → RIS (sem texto do laudo / sem dados do paciente)\n' + JSON.stringify(r, null, 2);
    $('diagCopiar').disabled = false;
  } catch (e){ $('diag').value = 'Erro: ' + e.message; }
  $('diagBtn').disabled = false;
};
$('diagCopiar').onclick = async () => {
  try { await navigator.clipboard.writeText($('diag').value); msg('Diagnóstico copiado.'); }
  catch (e){ $('diag').select(); document.execCommand('copy'); msg('Diagnóstico copiado.'); }
};
render();
});
document.querySelectorAll('input[name=modo]').forEach(r => r.onchange = () => { chrome.storage.sync.set({modo: r.value}); msg('Salvo.'); });
$('focar').onchange = () => { chrome.storage.sync.set({focar: $('focar').checked}); msg('Salvo.'); };
document.querySelectorAll('input[name=formato]').forEach(r => r.onchange = () => { chrome.storage.sync.set({formato: r.value}); msg('Salvo.'); });
$('diagBtn').onclick = async () => {
  $('diagBtn').disabled = true; $('diag').value = 'Diagnosticando…';
  try {
    const r = await chrome.runtime.sendMessage({type: 'DIAGNOSTICO'});
    $('diag').value = 'Diagnóstico Laudos → RIS (sem texto do laudo / sem dados do paciente)\n' + JSON.stringify(r, null, 2);
    $('diagCopiar').disabled = false;
  } catch (e){ $('diag').value = 'Erro: ' + e.message; }
  $('diagBtn').disabled = false;
};
$('diagCopiar').onclick = async () => {
  try { await navigator.clipboard.writeText($('diag').value); msg('Diagnóstico copiado.'); }
  catch (e){ $('diag').select(); document.execCommand('copy'); msg('Diagnóstico copiado.'); }
};
render();
