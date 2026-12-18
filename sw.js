// Guarda as telas do sistema no aparelho pra ele abrir mesmo sem internet.
// Com internet, sempre busca a versão nova. Só usa a cópia guardada quando a rede falha ou demora.
// Os dados (banco, fotos, login) não passam por aqui: quem cuida deles é o js/nuvem.js.
const NOME = 'estetiz-telas-v2';
const TELAS = ['./', 'index.html', 'api/config', 'css/app.css', 'js/vendor/supabase.js', 'js/dados.js', 'js/nuvem.js', 'js/ui.js', 'js/funil.js', 'js/agenda.js',
  'js/pedidos.js', 'js/clientes.js', 'js/ficha.js', 'js/conversas.js', 'js/orcamentos.js', 'js/financeiro.js', 'js/relatorios.js', 'js/inicio.js', 'js/config.js'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(NOME).then((c) => Promise.all(TELAS.map((t) => c.add(t).catch(() => null)))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('estetiz-telas-') && k !== NOME).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.startsWith('/a/') || u.pathname.startsWith('/agendar')) return; // a página pública de agendamento não passa por aqui
  e.respondWith((async () => {
    const cache = await caches.open(NOME);
    const guardada = async () => (await cache.match(r, { ignoreSearch: true })) || (r.mode === 'navigate' ? cache.match('./') : undefined);
    const rede = fetch(r).then((resp) => { if (resp.ok) cache.put(r, resp.clone()); return resp; });
    try {
      return await Promise.race([rede, new Promise((ok, nao) => setTimeout(() => nao(new Error('rede lenta')), 6000))]);
    } catch (erro) {
      const copia = await guardada();
      if (copia) { rede.catch(() => null); return copia; }
      return rede;
    }
  })());
});
