// Documento offscreen: só copia o texto para a área de transferência (reserva) e não guarda nada.
chrome.runtime.onMessage.addListener((m, _s, reply) => {
  if (!m || m.alvo !== 'offscreen' || m.type !== 'COPIAR') return;
  const t = document.getElementById('t');
  t.value = m.texto; t.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e){}
  t.value = '';
  reply({ok});
});
